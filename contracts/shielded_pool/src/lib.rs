//! ShieldedPool — main entry point contract.
//!
//! Orchestrates: USDC custody, proof verification,
//! commitment insertion, nullifier recording.
//!
//! Three actions:
//!   shield()    — lock USDC, add commitment to tree
//!   transfer()  — swap commitments with ZK proof (private → private)
//!   unshield()  — burn commitment, release USDC to recipient

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, symbol_short,
    Address, BytesN, Env, Vec,
    panic_with_error, token,
};

#[contracttype]
#[derive(Clone, Debug)]
pub enum PoolError {
    NotInitialized    = 1,
    AlreadyInit       = 2,
    Unauthorized      = 3,
    InvalidProof      = 4,
    NullifierSpent    = 5,
    UnknownRoot       = 6,
    InvalidAmount     = 7,
    InsufficientFunds = 8,
}

#[contracttype]
enum DataKey {
    Admin,
    Initialized,
    UsdcToken,         // SAC address of USDC on Stellar
    VerifierContract,
    TreeContract,
    NullifierContract,
    TotalShielded,     // total USDC locked in pool
}

// ── Proof type (mirrors verifier contract) ──────────────────
#[contracttype]
#[derive(Clone, Debug)]
pub struct G1Point {
    pub x: BytesN<32>,
    pub y: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct G2Point {
    pub x0: BytesN<32>,
    pub x1: BytesN<32>,
    pub y0: BytesN<32>,
    pub y1: BytesN<32>,
}

#[contracttype]
#[derive(Clone, Debug)]
pub struct Groth16Proof {
    pub pi_a: G1Point,
    pub pi_b: G2Point,
    pub pi_c: G1Point,
}

#[contract]
pub struct ShieldedPoolContract;

#[contractimpl]
impl ShieldedPoolContract {

    /// Deploy and initialize the pool.
    pub fn initialize(
        env: Env,
        admin: Address,
        usdc_token: Address,
        verifier: Address,
        tree: Address,
        nullifier_set: Address,
    ) {
        if env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, PoolError::AlreadyInit);
        }
        admin.require_auth();

        env.storage().instance().set(&DataKey::Admin,             &admin);
        env.storage().instance().set(&DataKey::UsdcToken,         &usdc_token);
        env.storage().instance().set(&DataKey::VerifierContract,  &verifier);
        env.storage().instance().set(&DataKey::TreeContract,      &tree);
        env.storage().instance().set(&DataKey::NullifierContract, &nullifier_set);
        env.storage().instance().set(&DataKey::TotalShielded,     &0i128);
        env.storage().instance().set(&DataKey::Initialized,       &true);
    }

    /// Shield: deposit USDC and record a commitment.
    ///
    /// User computes: commitment = Poseidon(amount, rho, r) off-chain
    /// Contract: transfers USDC in, inserts commitment into tree
    /// User: stores the note (amount, rho, r) locally — DO NOT LOSE
    pub fn shield(
        env: Env,
        depositor: Address,
        amount: i128,
        commitment: BytesN<32>,
    ) -> BytesN<32> {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, PoolError::NotInitialized);
        }
        if amount <= 0 {
            panic_with_error!(&env, PoolError::InvalidAmount);
        }

        depositor.require_auth();

        // Transfer USDC from depositor to this contract
        let usdc: Address = env.storage().instance().get(&DataKey::UsdcToken).unwrap();
        let token_client = token::Client::new(&env, &usdc);
        token_client.transfer(&depositor, &env.current_contract_address(), &amount);

        // Insert commitment into Merkle tree
        let tree: Address = env.storage().instance().get(&DataKey::TreeContract).unwrap();
        let new_root: BytesN<32> = env.invoke_contract(
            &tree,
            &symbol_short!("insert"),
            soroban_sdk::vec![&env, commitment.into_val(&env)],
        );

        // Update total shielded
        let total: i128 = env.storage().instance().get(&DataKey::TotalShielded).unwrap();
        env.storage().instance().set(&DataKey::TotalShielded, &(total + amount));

        // Emit event so backend indexer can update the Merkle tree
        env.events().publish(
            (symbol_short!("shield"), depositor),
            (commitment.clone(), amount, new_root.clone()),
        );

        new_root
    }

    /// Transfer: private → private.
    ///
    /// Verifies ZK proof that:
    ///   - sender owns a note in the tree (via Merkle proof)
    ///   - nullifier is correctly derived (spend authority)
    ///   - new output commitment is well-formed for recipient
    ///   - amounts balance (in = out + fee)
    ///
    /// No USDC moves — only commitments swap.
    pub fn transfer(
        env: Env,
        proof: Groth16Proof,
        merkle_root: BytesN<32>,
        nullifier: BytesN<32>,
        output_commitment: BytesN<32>,
        fee: i128,
    ) -> BytesN<32> {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, PoolError::NotInitialized);
        }

        // 1. Check root is known (prevents stale root attacks)
        Self::assert_known_root(&env, &merkle_root);

        // 2. Check nullifier not spent (prevents double spend)
        Self::assert_nullifier_unspent(&env, &nullifier);

        // 3. Verify ZK proof
        // Public inputs: [merkle_root, nullifier, output_commitment, fee_as_bytes]
        let public_inputs = Self::encode_public_inputs(
            &env,
            &merkle_root,
            &nullifier,
            &output_commitment,
            fee,
        );
        Self::assert_valid_proof(&env, &proof, public_inputs);

        // 4. Mark nullifier as spent
        Self::mark_nullifier_spent(&env, nullifier.clone());

        // 5. Insert output commitment into tree
        let tree: Address = env.storage().instance().get(&DataKey::TreeContract).unwrap();
        let new_root: BytesN<32> = env.invoke_contract(
            &tree,
            &symbol_short!("insert"),
            soroban_sdk::vec![&env, output_commitment.clone().into_val(&env)],
        );

        env.events().publish(
            (symbol_short!("transfer"),),
            (nullifier, output_commitment, new_root.clone()),
        );

        new_root
    }

    /// Unshield: private → transparent.
    ///
    /// Verifies proof of note ownership,
    /// marks nullifier spent, releases USDC to recipient.
    pub fn unshield(
        env: Env,
        proof: Groth16Proof,
        merkle_root: BytesN<32>,
        nullifier: BytesN<32>,
        recipient: Address,
        amount: i128,
    ) {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, PoolError::NotInitialized);
        }
        if amount <= 0 {
            panic_with_error!(&env, PoolError::InvalidAmount);
        }

        // Check pool has enough
        let total: i128 = env.storage().instance().get(&DataKey::TotalShielded).unwrap();
        if total < amount {
            panic_with_error!(&env, PoolError::InsufficientFunds);
        }

        Self::assert_known_root(&env, &merkle_root);
        Self::assert_nullifier_unspent(&env, &nullifier);

        // Encode public inputs for unshield circuit
        // [merkle_root, nullifier, recipient_hash, amount_bytes]
        let recipient_hash = env.crypto().sha256(
            &recipient.to_string().into_bytes(&env)
        );
        let recipient_bytes = BytesN::from_array(&env, &recipient_hash.to_array());
        let amount_bytes = BytesN::from_array(&env, &Self::i128_to_bytes32(amount));

        let public_inputs = soroban_sdk::vec![
            &env,
            merkle_root.clone(),
            nullifier.clone(),
            recipient_bytes,
            amount_bytes,
        ];

        Self::assert_valid_proof(&env, &proof, public_inputs);
        Self::mark_nullifier_spent(&env, nullifier.clone());

        // Release USDC
        let usdc: Address = env.storage().instance().get(&DataKey::UsdcToken).unwrap();
        let token_client = token::Client::new(&env, &usdc);
        token_client.transfer(&env.current_contract_address(), &recipient, &amount);

        env.storage().instance().set(&DataKey::TotalShielded, &(total - amount));

        env.events().publish(
            (symbol_short!("unshield"), recipient.clone()),
            (nullifier, amount),
        );
    }

    /// Get total USDC locked in the pool.
    pub fn total_shielded(env: Env) -> i128 {
        env.storage().instance().get(&DataKey::TotalShielded).unwrap_or(0)
    }

    // ── Internal helpers ─────────────────────────────────────

    fn assert_known_root(env: &Env, root: &BytesN<32>) {
        let tree: Address = env.storage().instance().get(&DataKey::TreeContract).unwrap();
        let known: bool = env.invoke_contract(
            &tree,
            &symbol_short!("isknwnrt"),
            soroban_sdk::vec![env, root.clone().into_val(env)],
        );
        if !known {
            panic_with_error!(env, PoolError::UnknownRoot);
        }
    }

    fn assert_nullifier_unspent(env: &Env, nullifier: &BytesN<32>) {
        let ns: Address = env.storage().instance().get(&DataKey::NullifierContract).unwrap();
        let spent: bool = env.invoke_contract(
            &ns,
            &symbol_short!("isspent"),
            soroban_sdk::vec![env, nullifier.clone().into_val(env)],
        );
        if spent {
            panic_with_error!(env, PoolError::NullifierSpent);
        }
    }

    fn mark_nullifier_spent(env: &Env, nullifier: BytesN<32>) {
        let ns: Address = env.storage().instance().get(&DataKey::NullifierContract).unwrap();
        env.invoke_contract::<()>(
            &ns,
            &symbol_short!("spend"),
            soroban_sdk::vec![env, nullifier.into_val(env)],
        );
    }

    fn assert_valid_proof(env: &Env, proof: &Groth16Proof, public_inputs: Vec<BytesN<32>>) {
        let verifier: Address = env.storage().instance().get(&DataKey::VerifierContract).unwrap();
        let valid: bool = env.invoke_contract(
            &verifier,
            &symbol_short!("verify"),
            soroban_sdk::vec![env, proof.clone().into_val(env), public_inputs.into_val(env)],
        );
        if !valid {
            panic_with_error!(env, PoolError::InvalidProof);
        }
    }

    fn encode_public_inputs(
        env: &Env,
        merkle_root: &BytesN<32>,
        nullifier: &BytesN<32>,
        output_commitment: &BytesN<32>,
        fee: i128,
    ) -> Vec<BytesN<32>> {
        let fee_bytes = BytesN::from_array(env, &Self::i128_to_bytes32(fee));
        soroban_sdk::vec![
            env,
            merkle_root.clone(),
            nullifier.clone(),
            output_commitment.clone(),
            fee_bytes,
        ]
    }

    fn i128_to_bytes32(val: i128) -> [u8; 32] {
        let mut bytes = [0u8; 32];
        let val_bytes = val.to_be_bytes();
        bytes[16..].copy_from_slice(&val_bytes);
        bytes
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    #[test]
    fn test_initialize() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, ShieldedPoolContract);
        let client = ShieldedPoolContractClient::new(&env, &contract_id);

        let admin    = Address::generate(&env);
        let usdc     = Address::generate(&env);
        let verifier = Address::generate(&env);
        let tree     = Address::generate(&env);
        let ns       = Address::generate(&env);

        client.initialize(&admin, &usdc, &verifier, &tree, &ns);
        assert_eq!(client.total_shielded(), 0);
    }
}
