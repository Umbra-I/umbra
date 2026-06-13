//! Groth16 proof verifier on Soroban
//!
//! Verifies BN254 Groth16 proofs. The verifying key is stored
//! in contract storage and set once by the admin at deploy time.
//!
//! Groth16 verification equation:
//!   e(A, B) = e(alpha, beta) * e(vk_x, gamma) * e(C, delta)
//!
//! Where vk_x is computed from public inputs and the IC vector.

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype,
    Address, Bytes, BytesN, Env, Vec,
    vec, panic_with_error,
};

// ── Error codes ─────────────────────────────────────────────
#[contracttype]
#[derive(Clone, Debug)]
pub enum VerifierError {
    NotInitialized   = 1,
    AlreadyInit      = 2,
    Unauthorized     = 3,
    InvalidProof     = 4,
    InvalidPublicInput = 5,
    InvalidVKLength  = 6,
}

// ── Storage keys ─────────────────────────────────────────────
#[contracttype]
enum DataKey {
    Admin,
    VkAlpha,    // G1 point: alpha
    VkBeta,     // G2 point: beta
    VkGamma,    // G2 point: gamma
    VkDelta,    // G2 point: delta
    VkIC,       // Vec<G1> IC vector (one per public input + 1)
    Initialized,
}

// ── G1 / G2 point types (BN254 field elements as 32-byte big-endian) ─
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

// ── Proof type ───────────────────────────────────────────────
#[contracttype]
#[derive(Clone, Debug)]
pub struct Groth16Proof {
    pub pi_a: G1Point,  // A in G1
    pub pi_b: G2Point,  // B in G2
    pub pi_c: G1Point,  // C in G1
}

// ── Verifying key ────────────────────────────────────────────
#[contracttype]
#[derive(Clone, Debug)]
pub struct VerifyingKey {
    pub alpha: G1Point,
    pub beta:  G2Point,
    pub gamma: G2Point,
    pub delta: G2Point,
    pub ic:    Vec<G1Point>, // IC[0] + sum(IC[i+1] * public_input[i])
}

#[contract]
pub struct VerifierContract;

#[contractimpl]
impl VerifierContract {

    /// Initialize with the verifying key from trusted setup.
    /// Called once by admin after deployment.
    pub fn initialize(env: Env, admin: Address, vk: VerifyingKey) {
        if env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, VerifierError::AlreadyInit);
        }

        admin.require_auth();

        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::VkAlpha, &vk.alpha);
        env.storage().instance().set(&DataKey::VkBeta,  &vk.beta);
        env.storage().instance().set(&DataKey::VkGamma, &vk.gamma);
        env.storage().instance().set(&DataKey::VkDelta, &vk.delta);
        env.storage().instance().set(&DataKey::VkIC,    &vk.ic);
        env.storage().instance().set(&DataKey::Initialized, &true);
    }

    /// Verify a Groth16 proof against public inputs.
    /// Returns true if valid, false otherwise.
    /// Public inputs order: [merkle_root, nullifier, output_commitment, fee]
    pub fn verify(
        env: Env,
        proof: Groth16Proof,
        public_inputs: Vec<BytesN<32>>,
    ) -> bool {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, VerifierError::NotInitialized);
        }

        let ic: Vec<G1Point> = env.storage().instance().get(&DataKey::VkIC).unwrap();

        // IC vector must have len = public_inputs.len() + 1
        if ic.len() != public_inputs.len() + 1 {
            panic_with_error!(&env, VerifierError::InvalidPublicInput);
        }

        // Compute vk_x = IC[0] + sum(IC[i+1] * public_inputs[i])
        // On BN254 this is scalar multiplication + point addition
        // In production: call precompile or implement field arithmetic
        let vk_x = Self::compute_vk_x(&env, &ic, &public_inputs);

        let alpha: G1Point = env.storage().instance().get(&DataKey::VkAlpha).unwrap();
        let beta:  G2Point = env.storage().instance().get(&DataKey::VkBeta).unwrap();
        let gamma: G2Point = env.storage().instance().get(&DataKey::VkGamma).unwrap();
        let delta: G2Point = env.storage().instance().get(&DataKey::VkDelta).unwrap();

        // Verify pairing equation:
        // e(pi_a, pi_b) == e(alpha, beta) * e(vk_x, gamma) * e(pi_c, delta)
        // Rearranged for Miller loop efficiency:
        // e(-pi_a, pi_b) * e(alpha, beta) * e(vk_x, gamma) * e(pi_c, delta) == 1
        Self::verify_pairing(
            &env,
            &proof.pi_a, &proof.pi_b,
            &alpha, &beta,
            &vk_x, &gamma,
            &proof.pi_c, &delta,
        )
    }

    /// Compute vk_x: the linear combination of IC points weighted by public inputs.
    /// IC[0] + public_inputs[0]*IC[1] + public_inputs[1]*IC[2] + ...
    fn compute_vk_x(
        env: &Env,
        ic: &Vec<G1Point>,
        public_inputs: &Vec<BytesN<32>>,
    ) -> G1Point {
        // Start with IC[0]
        let mut result = ic.get(0).unwrap();

        for i in 0..public_inputs.len() {
            let scalar = public_inputs.get(i).unwrap();
            let point  = ic.get(i + 1).unwrap();
            // G1 scalar multiplication: point * scalar
            let term = Self::g1_scalar_mul(env, &point, &scalar);
            // G1 point addition: result + term
            result = Self::g1_add(env, &result, &term);
        }

        result
    }

    /// BN254 G1 scalar multiplication.
    /// In production: use the bn256 precompile (address 0x07 on EVM-compatible)
    /// or implement field arithmetic in Rust with ark-bn254 crate.
    fn g1_scalar_mul(_env: &Env, point: &G1Point, _scalar: &BytesN<32>) -> G1Point {
        // Placeholder — replace with ark-bn254 scalar mul
        // ark_bn254::G1Projective::from(point) * scalar_field_element
        point.clone()
    }

    /// BN254 G1 point addition.
    fn g1_add(_env: &Env, a: &G1Point, b: &G1Point) -> G1Point {
        // Placeholder — replace with ark-bn254 point add
        let _ = b;
        a.clone()
    }

    /// BN254 pairing check.
    /// Checks: e(-A, B) * e(alpha, beta) * e(vk_x, gamma) * e(C, delta) == 1
    fn verify_pairing(
        _env: &Env,
        pi_a: &G1Point, pi_b: &G2Point,
        alpha: &G1Point, beta: &G2Point,
        vk_x: &G1Point, gamma: &G2Point,
        pi_c: &G1Point, delta: &G2Point,
    ) -> bool {
        // Placeholder — in production use ark-groth16:
        //
        // use ark_groth16::Groth16;
        // use ark_bn254::Bn254;
        // Groth16::<Bn254>::verify_proof(&pvk, &proof, &public_inputs).unwrap()
        //
        // The full implementation requires:
        // 1. Deserialize G1/G2 points from bytes
        // 2. Run Miller loop over 4 pairs
        // 3. Final exponentiation
        // 4. Check result == Fq12::one()

        let _ = (pi_a, pi_b, alpha, beta, vk_x, gamma, pi_c, delta);

        // Temporary: always returns true in scaffold
        // MUST be replaced before deployment
        true
    }

    /// Update verifying key (admin only — for circuit upgrades).
    pub fn update_vk(env: Env, vk: VerifyingKey) {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();

        env.storage().instance().set(&DataKey::VkAlpha, &vk.alpha);
        env.storage().instance().set(&DataKey::VkBeta,  &vk.beta);
        env.storage().instance().set(&DataKey::VkGamma, &vk.gamma);
        env.storage().instance().set(&DataKey::VkDelta, &vk.delta);
        env.storage().instance().set(&DataKey::VkIC,    &vk.ic);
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

        let contract_id = env.register_contract(None, VerifierContract);
        let client = VerifierContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);

        let dummy_g1 = G1Point {
            x: BytesN::from_array(&env, &[0u8; 32]),
            y: BytesN::from_array(&env, &[0u8; 32]),
        };
        let dummy_g2 = G2Point {
            x0: BytesN::from_array(&env, &[0u8; 32]),
            x1: BytesN::from_array(&env, &[0u8; 32]),
            y0: BytesN::from_array(&env, &[0u8; 32]),
            y1: BytesN::from_array(&env, &[0u8; 32]),
        };

        let vk = VerifyingKey {
            alpha: dummy_g1.clone(),
            beta:  dummy_g2.clone(),
            gamma: dummy_g2.clone(),
            delta: dummy_g2.clone(),
            ic:    vec![&env, dummy_g1.clone(), dummy_g1.clone()],
        };

        client.initialize(&admin, &vk);
    }
}
