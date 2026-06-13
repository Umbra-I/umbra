//! Incremental Merkle tree for storing note commitments.
//!
//! Stores only the frontier (rightmost nodes at each level)
//! which allows O(depth) insertion without storing all leaves.
//!
//! Tree depth: 20 levels → capacity of 2^20 ≈ 1,048,576 deposits
//! Zero value: Poseidon(0, 0) propagated up each level

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype,
    Address, BytesN, Env, Vec, vec,
    panic_with_error,
};

pub const TREE_DEPTH: u32 = 20;

#[contracttype]
#[derive(Clone, Debug)]
pub enum TreeError {
    NotInitialized  = 1,
    AlreadyInit     = 2,
    Unauthorized    = 3,
    TreeFull        = 4,
    InvalidRoot     = 5,
}

#[contracttype]
enum DataKey {
    Admin,
    Initialized,
    NextIndex,          // next leaf index
    FilledSubtrees,     // frontier: Vec<BytesN<32>> of length TREE_DEPTH
    Roots,              // ring buffer of recent roots (last 30)
    RootIndex,          // current position in ring buffer
    ZeroValues,         // precomputed zero hashes at each level
}

#[contract]
pub struct CommitmentTreeContract;

#[contractimpl]
impl CommitmentTreeContract {

    /// Initialize the Merkle tree.
    /// Precomputes zero values: zeros[i] = Poseidon(zeros[i-1], zeros[i-1])
    pub fn initialize(env: Env, admin: Address) {
        if env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, TreeError::AlreadyInit);
        }
        admin.require_auth();

        let zeros = Self::compute_zero_values(&env);
        let root = zeros.get(TREE_DEPTH).unwrap();

        // Initialize frontier with zero values
        env.storage().instance().set(&DataKey::FilledSubtrees, &zeros);
        env.storage().instance().set(&DataKey::ZeroValues, &zeros);
        env.storage().instance().set(&DataKey::NextIndex, &0u32);
        env.storage().instance().set(&DataKey::Admin, &admin);

        // Initialize root ring buffer with the empty root
        let mut roots: Vec<BytesN<32>> = vec![&env];
        for _ in 0..30u32 {
            roots.push_back(root.clone());
        }
        env.storage().instance().set(&DataKey::Roots, &roots);
        env.storage().instance().set(&DataKey::RootIndex, &0u32);
        env.storage().instance().set(&DataKey::Initialized, &true);
    }

    /// Insert a new commitment leaf. Returns the new tree root.
    /// Only callable by the ShieldedPool contract (admin).
    pub fn insert(env: Env, commitment: BytesN<32>) -> BytesN<32> {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, TreeError::NotInitialized);
        }

        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();

        let next_index: u32 = env.storage().instance().get(&DataKey::NextIndex).unwrap();

        if next_index >= (1u32 << TREE_DEPTH) {
            panic_with_error!(&env, TreeError::TreeFull);
        }

        let zeros: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::ZeroValues).unwrap();
        let mut filled: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::FilledSubtrees).unwrap();

        let mut current_index = next_index;
        let mut current_hash  = commitment;

        for i in 0..TREE_DEPTH {
            let left: BytesN<32>;
            let right: BytesN<32>;

            if current_index % 2 == 0 {
                // current node is a left child
                left  = current_hash.clone();
                right = zeros.get(i).unwrap();
                filled.set(i, current_hash.clone());
            } else {
                // current node is a right child
                left  = filled.get(i).unwrap();
                right = current_hash.clone();
            }

            current_hash  = Self::poseidon_hash(&env, &left, &right);
            current_index /= 2;
        }

        // current_hash is now the new root
        let new_root = current_hash;

        // Update ring buffer
        let mut root_index: u32 = env.storage().instance().get(&DataKey::RootIndex).unwrap();
        root_index = (root_index + 1) % 30;
        let mut roots: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap();
        roots.set(root_index, new_root.clone());

        env.storage().instance().set(&DataKey::FilledSubtrees, &filled);
        env.storage().instance().set(&DataKey::Roots, &roots);
        env.storage().instance().set(&DataKey::RootIndex, &root_index);
        env.storage().instance().set(&DataKey::NextIndex, &(next_index + 1));

        new_root
    }

    /// Check if a root is in the recent roots ring buffer.
    /// We keep 30 roots so pending transactions still work.
    pub fn is_known_root(env: Env, root: BytesN<32>) -> bool {
        if !env.storage().instance().has(&DataKey::Initialized) {
            return false;
        }
        let roots: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap();
        for i in 0..roots.len() {
            if roots.get(i).unwrap() == root {
                return true;
            }
        }
        false
    }

    /// Get the current (latest) Merkle root.
    pub fn get_root(env: Env) -> BytesN<32> {
        let root_index: u32 = env.storage().instance().get(&DataKey::RootIndex).unwrap();
        let roots: Vec<BytesN<32>> = env.storage().instance().get(&DataKey::Roots).unwrap();
        roots.get(root_index).unwrap()
    }

    /// Get the next leaf insertion index.
    pub fn get_next_index(env: Env) -> u32 {
        env.storage().instance().get(&DataKey::NextIndex).unwrap_or(0)
    }

    /// Poseidon(a, b) — ZK-friendly hash.
    /// Placeholder: in production use the full Poseidon implementation
    /// matching the circom circuit parameters exactly.
    fn poseidon_hash(env: &Env, left: &BytesN<32>, right: &BytesN<32>) -> BytesN<32> {
        // Production: use poseidon-rs crate or inline the BN254 Poseidon
        // The constants MUST match the circom circuit poseidon.circom
        //
        // For now: SHA-256 of concatenation as placeholder
        // REPLACE before deployment
        let mut data = soroban_sdk::Bytes::new(env);
        data.append(&left.clone().into());
        data.append(&right.clone().into());
        let hash = env.crypto().sha256(&data);
        BytesN::from_array(env, &hash.to_array())
    }

    /// Precompute zero hashes for each level.
    /// zeros[0] = 0 (empty leaf)
    /// zeros[i] = Poseidon(zeros[i-1], zeros[i-1])
    fn compute_zero_values(env: &Env) -> Vec<BytesN<32>> {
        let mut zeros: Vec<BytesN<32>> = vec![env];
        let zero = BytesN::from_array(env, &[0u8; 32]);
        zeros.push_back(zero.clone());

        let mut prev = zero;
        for _ in 1..=TREE_DEPTH {
            let next = Self::poseidon_hash(env, &prev, &prev.clone());
            zeros.push_back(next.clone());
            prev = next;
        }
        zeros
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    #[test]
    fn test_insert_and_root() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, CommitmentTreeContract);
        let client = CommitmentTreeContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);

        client.initialize(&admin);

        let root0 = client.get_root();
        let cm = BytesN::from_array(&env, &[1u8; 32]);
        let root1 = client.insert(&cm);

        assert_ne!(root0, root1);
        assert!(client.is_known_root(&root1));
        assert_eq!(client.get_next_index(), 1);
    }
}
