#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{Client as TokenClient, StellarAssetClient},
    Address, Env, String,
};

fn setup_test<'a>() -> (
    Env,
    BomaPayPotContractClient<'a>,
    Address,
    TokenClient<'a>,
    StellarAssetClient<'a>,
) {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(BomaPayPotContract, ());
    let client = BomaPayPotContractClient::new(&env, &contract_id);

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_address = sac.address();
    let token_client = TokenClient::new(&env, &token_address);
    let token_admin_client = StellarAssetClient::new(&env, &token_address);

    (env, client, token_address, token_client, token_admin_client)
}

#[test]
fn test_full_contribution_and_release_flow() {
    let (env, client, token_addr, token, token_admin) = setup_test();

    let alice = Address::generate(&env);
    let onyinye = Address::generate(&env);
    let landlord = Address::generate(&env);

    // Mint 500 USDC (7 decimals) to Alice and Onyinye
    token_admin.mint(&alice, &500_0000000);
    token_admin.mint(&onyinye, &500_0000000);

    let pot_id = client.create_pot(
        &alice,
        &landlord,
        &token_addr,
        &String::from_str(&env, "Nairobi Family Rent - Dec"),
        &String::from_str(&env, "Rent"),
        &300_0000000,
        &0,
    );
    assert_eq!(pot_id, 1);
    assert_eq!(client.get_pot_count(), 1);

    // Alice contributes 120 USDC
    let pot = client.contribute(
        &pot_id,
        &alice,
        &120_0000000,
        &String::from_str(&env, "From Nairobi"),
    );
    assert_eq!(pot.total_contributed, 120_0000000);
    assert_eq!(pot.contributor_count, 1);

    // Releasing early fails because target (300) is not reached
    let early_release = client.try_release(&pot_id, &alice);
    assert_eq!(early_release, Err(Ok(Error::TargetNotReached)));

    // Onyinye contributes 180 USDC -> target met!
    let pot = client.contribute(
        &pot_id,
        &onyinye,
        &180_0000000,
        &String::from_str(&env, "From Lagos"),
    );
    assert_eq!(pot.total_contributed, 300_0000000);
    assert_eq!(pot.contributor_count, 2);

    // Check history and per-contributor balances
    assert_eq!(client.get_contribution(&pot_id, &alice), 120_0000000);
    assert_eq!(client.get_contribution(&pot_id, &onyinye), 180_0000000);
    assert_eq!(client.get_contributors(&pot_id).len(), 2);
    assert_eq!(client.get_history(&pot_id).len(), 2);

    // Unauthorized party cannot release
    let stranger = Address::generate(&env);
    assert_eq!(
        client.try_release(&pot_id, &stranger),
        Err(Ok(Error::Unauthorized))
    );

    // Creator releases pooled funds to landlord
    let released = client.release(&pot_id, &alice);
    assert_eq!(released.status, PotStatus::Released);
    assert_eq!(token.balance(&landlord), 300_0000000);
    assert_eq!(token.balance(&alice), 380_0000000);
    assert_eq!(token.balance(&onyinye), 320_0000000);

    // Cannot contribute or refund after release
    assert_eq!(
        client.try_contribute(&pot_id, &alice, &10_0000000, &String::from_str(&env, "")),
        Err(Ok(Error::PotNotActive))
    );
    assert_eq!(
        client.try_refund(&pot_id, &alice),
        Err(Ok(Error::PotNotRefundable))
    );
}

#[test]
fn test_cancel_and_refund_flow() {
    let (env, client, token_addr, token, token_admin) = setup_test();

    let creator = Address::generate(&env);
    let contributor_b = Address::generate(&env);
    let hospital = Address::generate(&env);

    token_admin.mint(&creator, &200_0000000);
    token_admin.mint(&contributor_b, &200_0000000);

    let pot_id = client.create_pot(
        &creator,
        &hospital,
        &token_addr,
        &String::from_str(&env, "Medical Checkup Fund"),
        &String::from_str(&env, "Medical"),
        &400_0000000,
        &0,
    );

    client.contribute(
        &pot_id,
        &creator,
        &50_0000000,
        &String::from_str(&env, "Initial"),
    );
    client.contribute(
        &pot_id,
        &creator,
        &25_0000000,
        &String::from_str(&env, "Top-up"),
    );
    client.contribute(
        &pot_id,
        &contributor_b,
        &100_0000000,
        &String::from_str(&env, "Support"),
    );

    // Unique contributor count stays 2 even after creator contributed twice
    let pot = client.get_pot(&pot_id);
    assert_eq!(pot.contributor_count, 2);
    assert_eq!(pot.total_contributed, 175_0000000);

    // Non-creator cannot cancel an active pot before deadline
    assert_eq!(
        client.try_cancel(&pot_id, &contributor_b),
        Err(Ok(Error::Unauthorized))
    );

    // Creator cancels pot
    let cancelled = client.cancel(&pot_id, &creator);
    assert_eq!(cancelled.status, PotStatus::Cancelled);

    // Both contributors reclaim their full balances
    let refunded_creator = client.refund(&pot_id, &creator);
    assert_eq!(refunded_creator, 75_0000000);
    assert_eq!(token.balance(&creator), 200_0000000);

    let refunded_b = client.refund(&pot_id, &contributor_b);
    assert_eq!(refunded_b, 100_0000000);
    assert_eq!(token.balance(&contributor_b), 200_0000000);

    // Double refund is rejected
    assert_eq!(
        client.try_refund(&pot_id, &creator),
        Err(Ok(Error::NothingToRefund))
    );
}

#[test]
fn test_expired_unfunded_pot_auto_refunds() {
    let (env, client, token_addr, token, token_admin) = setup_test();
    env.ledger().set_timestamp(1_000);

    let creator = Address::generate(&env);
    let member = Address::generate(&env);
    let school = Address::generate(&env);

    token_admin.mint(&member, &100_0000000);

    let pot_id = client.create_pot(
        &creator,
        &school,
        &token_addr,
        &String::from_str(&env, "Term 1 School Fees"),
        &String::from_str(&env, "School Fees"),
        &250_0000000,
        &2_000,
    );

    client.contribute(
        &pot_id,
        &member,
        &60_0000000,
        &String::from_str(&env, "First installment"),
    );

    // Advance ledger past deadline
    env.ledger().set_timestamp(2_500);

    // Further contributions are rejected
    assert_eq!(
        client.try_contribute(&pot_id, &member, &10_0000000, &String::from_str(&env, "")),
        Err(Ok(Error::DeadlinePassed))
    );

    // Contributor can directly claim refund without waiting on creator
    let refunded = client.refund(&pot_id, &member);
    assert_eq!(refunded, 60_0000000);
    assert_eq!(token.balance(&member), 100_0000000);
    assert_eq!(client.get_pot(&pot_id).status, PotStatus::Cancelled);
}

#[test]
fn test_list_pots_and_validation() {
    let (env, client, token_addr, _, _) = setup_test();
    let creator = Address::generate(&env);
    let recipient = Address::generate(&env);

    assert_eq!(
        client.try_create_pot(
            &creator,
            &recipient,
            &token_addr,
            &String::from_str(&env, ""),
            &String::from_str(&env, "Rent"),
            &100_0000000,
            &0,
        ),
        Err(Ok(Error::InvalidTitle))
    );

    assert_eq!(
        client.try_create_pot(
            &creator,
            &recipient,
            &token_addr,
            &String::from_str(&env, "Valid"),
            &String::from_str(&env, "Rent"),
            &0,
            &0,
        ),
        Err(Ok(Error::InvalidAmount))
    );

    client.create_pot(
        &creator,
        &recipient,
        &token_addr,
        &String::from_str(&env, "Pot One"),
        &String::from_str(&env, "Rent"),
        &100_0000000,
        &0,
    );
    client.create_pot(
        &creator,
        &recipient,
        &token_addr,
        &String::from_str(&env, "Pot Two"),
        &String::from_str(&env, "Household"),
        &200_0000000,
        &0,
    );

    let pots = client.list_pots(&1, &10);
    assert_eq!(pots.len(), 2);
    assert_eq!(pots.get(0).unwrap().id, 1);
    assert_eq!(pots.get(1).unwrap().id, 2);
}
