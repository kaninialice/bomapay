#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};

#[test]
fn test_usdc_mint_faucet_and_transfer() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(TestUsdcContract, ());
    let client = TestUsdcContractClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let alice = Address::generate(&env);
    let bob = Address::generate(&env);

    client.initialize(
        &admin,
        &7,
        &String::from_str(&env, "BomaPay Testnet USDC"),
        &String::from_str(&env, "USDC"),
    );

    assert_eq!(client.decimals(), 7);
    assert_eq!(client.symbol(), String::from_str(&env, "USDC"));

    client.faucet(&alice, &500_0000000);
    assert_eq!(client.balance(&alice), 500_0000000);

    // Exceeding faucet cap fails
    assert_eq!(
        client.try_faucet(&alice, &20_000_0000000),
        Err(Ok(TokenError::FaucetLimitExceeded))
    );

    client.transfer(&alice, &bob, &125_0000000);
    assert_eq!(client.balance(&alice), 375_0000000);
    assert_eq!(client.balance(&bob), 125_0000000);
}
