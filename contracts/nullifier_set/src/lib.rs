//! Nullifier registry — prevents double-spending.
//!
//! When a note is spent, its nullifier is recorded here.
//! A nullifier is: Poseidon(spending_key, rho)
//! It reveals nothing about the note, but cannot be duplicated.

#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype,
    Address, BytesN, Env,
    panic_with_error,
};

#[contracttype]
#[derive(Clone, Debug)]
pub enum NullifierError {
    NotInitialized    = 1,
    AlreadyInit       = 2,
    Unauthorized      = 3,
    AlreadySpent      = 4,
}

#[contracttype]
enum DataKey {
    Admin,
    Initialized,
    Nullifier(BytesN<32>), // key per nullifier
}

#[contract]
pub struct NullifierSetContract;

#[contractimpl]
impl NullifierSetContract {

    pub fn initialize(env: Env, admin: Address) {
        if env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, NullifierError::AlreadyInit);
        }
        admin.require_auth();
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Initialized, &true);
    }

    /// Check if a nullifier has already been spent.
    pub fn is_spent(env: Env, nullifier: BytesN<32>) -> bool {
        env.storage().persistent().has(&DataKey::Nullifier(nullifier))
    }

    /// Mark a nullifier as spent. Only callable by ShieldedPool (admin).
    /// Panics if already spent (double-spend attempt).
    pub fn spend(env: Env, nullifier: BytesN<32>) {
        if !env.storage().instance().has(&DataKey::Initialized) {
            panic_with_error!(&env, NullifierError::NotInitialized);
        }

        let admin: Address = env.storage().instance().get(&DataKey::Admin).unwrap();
        admin.require_auth();

        if env.storage().persistent().has(&DataKey::Nullifier(nullifier.clone())) {
            panic_with_error!(&env, NullifierError::AlreadySpent);
        }

        // Store nullifier permanently — persistent storage survives ledger archival
        env.storage().persistent().set(&DataKey::Nullifier(nullifier), &true);
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Env};

    #[test]
    fn test_spend_and_double_spend() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, NullifierSetContract);
        let client = NullifierSetContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);

        client.initialize(&admin);

        let nullifier = BytesN::from_array(&env, &[42u8; 32]);
        assert!(!client.is_spent(&nullifier));

        client.spend(&nullifier);
        assert!(client.is_spent(&nullifier));
    }

    #[test]
    #[should_panic]
    fn test_double_spend_rejected() {
        let env = Env::default();
        env.mock_all_auths();

        let contract_id = env.register_contract(None, NullifierSetContract);
        let client = NullifierSetContractClient::new(&env, &contract_id);
        let admin = Address::generate(&env);

        client.initialize(&admin);

        let nullifier = BytesN::from_array(&env, &[7u8; 32]);
        client.spend(&nullifier);
        client.spend(&nullifier); // must panic
    }
}
