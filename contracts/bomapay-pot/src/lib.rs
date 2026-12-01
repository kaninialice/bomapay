#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, token, Address, Env, String,
    Vec,
};

const INSTANCE_BUMP_THRESHOLD: u32 = 17_280; // ~1 day
const INSTANCE_BUMP_AMOUNT: u32 = 518_400; // ~30 days
const PERSISTENT_BUMP_THRESHOLD: u32 = 17_280;
const PERSISTENT_BUMP_AMOUNT: u32 = 518_400;
const MAX_TITLE_LEN: u32 = 80;
const MAX_CATEGORY_LEN: u32 = 32;
const MAX_NOTE_LEN: u32 = 120;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    PotNotFound = 1,
    InvalidAmount = 2,
    InvalidTitle = 3,
    InvalidDeadline = 4,
    PotNotActive = 5,
    TargetNotReached = 6,
    DeadlinePassed = 7,
    Unauthorized = 8,
    PotNotRefundable = 9,
    NothingToRefund = 10,
    Overflow = 11,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum PotStatus {
    Active = 0,
    Released = 1,
    Cancelled = 2,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Pot {
    pub id: u64,
    pub creator: Address,
    pub recipient: Address,
    pub token: Address,
    pub title: String,
    pub category: String,
    pub target_amount: i128,
    pub total_contributed: i128,
    pub deadline: u64,
    pub status: PotStatus,
    pub created_at: u64,
    pub released_at: u64,
    pub contributor_count: u32,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ContributionRecord {
    pub contributor: Address,
    pub amount: i128,
    pub timestamp: u64,
    pub note: String,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    PotCounter,
    Pot(u64),
    Contribution(u64, Address),
    Contributors(u64),
    History(u64),
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
}

fn load_pot(env: &Env, pot_id: u64) -> Result<Pot, Error> {
    let key = DataKey::Pot(pot_id);
    let pot: Pot = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(Error::PotNotFound)?;
    bump_persistent(env, &key);
    Ok(pot)
}

fn save_pot(env: &Env, pot: &Pot) {
    let key = DataKey::Pot(pot.id);
    env.storage().persistent().set(&key, pot);
    bump_persistent(env, &key);
}

#[contract]
pub struct BomaPayPotContract;

#[contractimpl]
impl BomaPayPotContract {
    /// Creates a new family contribution pot.
    /// `deadline` is a Unix timestamp in seconds (0 means no deadline).
    pub fn create_pot(
        env: Env,
        creator: Address,
        recipient: Address,
        token: Address,
        title: String,
        category: String,
        target_amount: i128,
        deadline: u64,
    ) -> Result<u64, Error> {
        creator.require_auth();

        if target_amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if title.is_empty() || title.len() > MAX_TITLE_LEN {
            return Err(Error::InvalidTitle);
        }
        if category.len() > MAX_CATEGORY_LEN {
            return Err(Error::InvalidTitle);
        }

        let now = env.ledger().timestamp();
        if deadline != 0 && deadline <= now {
            return Err(Error::InvalidDeadline);
        }

        let next_id: u64 = env
            .storage()
            .instance()
            .get(&DataKey::PotCounter)
            .unwrap_or(0u64)
            .checked_add(1)
            .ok_or(Error::Overflow)?;

        env.storage().instance().set(&DataKey::PotCounter, &next_id);
        bump_instance(&env);

        let pot = Pot {
            id: next_id,
            creator: creator.clone(),
            recipient: recipient.clone(),
            token,
            title,
            category,
            target_amount,
            total_contributed: 0,
            deadline,
            status: PotStatus::Active,
            created_at: now,
            released_at: 0,
            contributor_count: 0,
        };

        save_pot(&env, &pot);

        let contributors_key = DataKey::Contributors(next_id);
        let empty_contributors: Vec<Address> = Vec::new(&env);
        env.storage()
            .persistent()
            .set(&contributors_key, &empty_contributors);
        bump_persistent(&env, &contributors_key);

        let history_key = DataKey::History(next_id);
        let empty_history: Vec<ContributionRecord> = Vec::new(&env);
        env.storage().persistent().set(&history_key, &empty_history);
        bump_persistent(&env, &history_key);

        #[allow(deprecated)]
        env.events().publish(
            (symbol_short!("pot_new"), next_id),
            (creator, recipient, target_amount, deadline),
        );

        Ok(next_id)
    }

    /// Contributes USDC (or configured SEP-41/SAC token) into an active pot.
    pub fn contribute(
        env: Env,
        pot_id: u64,
        contributor: Address,
        amount: i128,
        note: String,
    ) -> Result<Pot, Error> {
        contributor.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if note.len() > MAX_NOTE_LEN {
            return Err(Error::InvalidTitle);
        }

        let mut pot = load_pot(&env, pot_id)?;
        if pot.status != PotStatus::Active {
            return Err(Error::PotNotActive);
        }

        let now = env.ledger().timestamp();
        if pot.deadline != 0 && now > pot.deadline {
            return Err(Error::DeadlinePassed);
        }

        // Pull tokens from contributor into escrow held by this contract.
        let token_client = token::Client::new(&env, &pot.token);
        token_client.transfer(&contributor, &env.current_contract_address(), &amount);

        // Update contributor balance.
        let contrib_key = DataKey::Contribution(pot_id, contributor.clone());
        let prev_amount: i128 = env.storage().persistent().get(&contrib_key).unwrap_or(0);
        let new_contrib_amount = prev_amount.checked_add(amount).ok_or(Error::Overflow)?;
        env.storage()
            .persistent()
            .set(&contrib_key, &new_contrib_amount);
        bump_persistent(&env, &contrib_key);

        if prev_amount == 0 {
            let contributors_key = DataKey::Contributors(pot_id);
            let mut contributors: Vec<Address> = env
                .storage()
                .persistent()
                .get(&contributors_key)
                .unwrap_or_else(|| Vec::new(&env));
            contributors.push_back(contributor.clone());
            env.storage()
                .persistent()
                .set(&contributors_key, &contributors);
            bump_persistent(&env, &contributors_key);
            pot.contributor_count = pot
                .contributor_count
                .checked_add(1)
                .ok_or(Error::Overflow)?;
        }

        // Append audit trail record.
        let history_key = DataKey::History(pot_id);
        let mut history: Vec<ContributionRecord> = env
            .storage()
            .persistent()
            .get(&history_key)
            .unwrap_or_else(|| Vec::new(&env));
        history.push_back(ContributionRecord {
            contributor: contributor.clone(),
            amount,
            timestamp: now,
            note,
        });
        env.storage().persistent().set(&history_key, &history);
        bump_persistent(&env, &history_key);

        pot.total_contributed = pot
            .total_contributed
            .checked_add(amount)
            .ok_or(Error::Overflow)?;
        save_pot(&env, &pot);
        bump_instance(&env);

        #[allow(deprecated)]
        env.events().publish(
            (symbol_short!("contrib"), pot_id),
            (contributor, amount, pot.total_contributed),
        );

        Ok(pot)
    }

    /// Releases pooled funds to the designated recipient once the target is met.
    /// Callable by the pot creator or designated recipient.
    pub fn release(env: Env, pot_id: u64, caller: Address) -> Result<Pot, Error> {
        caller.require_auth();

        let mut pot = load_pot(&env, pot_id)?;
        if pot.status != PotStatus::Active {
            return Err(Error::PotNotActive);
        }
        if caller != pot.creator && caller != pot.recipient {
            return Err(Error::Unauthorized);
        }
        if pot.total_contributed < pot.target_amount {
            return Err(Error::TargetNotReached);
        }

        let payout = pot.total_contributed;
        pot.status = PotStatus::Released;
        pot.released_at = env.ledger().timestamp();
        save_pot(&env, &pot);
        bump_instance(&env);

        let token_client = token::Client::new(&env, &pot.token);
        token_client.transfer(&env.current_contract_address(), &pot.recipient, &payout);

        #[allow(deprecated)]
        env.events().publish(
            (symbol_short!("release"), pot_id),
            (caller, pot.recipient.clone(), payout),
        );

        Ok(pot)
    }

    /// Cancels an active pot so contributors can claim refunds.
    /// The creator can cancel any active pot; if an unfunded deadline passes,
    /// any contributor may also cancel to unlock refunds.
    pub fn cancel(env: Env, pot_id: u64, caller: Address) -> Result<Pot, Error> {
        caller.require_auth();

        let mut pot = load_pot(&env, pot_id)?;
        if pot.status != PotStatus::Active {
            return Err(Error::PotNotActive);
        }

        let now = env.ledger().timestamp();
        let expired_unfunded =
            pot.deadline != 0 && now > pot.deadline && pot.total_contributed < pot.target_amount;

        if caller != pot.creator && !expired_unfunded {
            return Err(Error::Unauthorized);
        }

        pot.status = PotStatus::Cancelled;
        save_pot(&env, &pot);
        bump_instance(&env);

        #[allow(deprecated)]
        env.events()
            .publish((symbol_short!("cancel"), pot_id), (caller, now));

        Ok(pot)
    }

    /// Refunds a contributor's balance from a cancelled or expired-unfunded pot.
    pub fn refund(env: Env, pot_id: u64, contributor: Address) -> Result<i128, Error> {
        contributor.require_auth();

        let mut pot = load_pot(&env, pot_id)?;
        let now = env.ledger().timestamp();
        let expired_unfunded = pot.status == PotStatus::Active
            && pot.deadline != 0
            && now > pot.deadline
            && pot.total_contributed < pot.target_amount;

        if pot.status != PotStatus::Cancelled && !expired_unfunded {
            return Err(Error::PotNotRefundable);
        }

        if expired_unfunded {
            pot.status = PotStatus::Cancelled;
            save_pot(&env, &pot);
        }

        let contrib_key = DataKey::Contribution(pot_id, contributor.clone());
        let refundable: i128 = env.storage().persistent().get(&contrib_key).unwrap_or(0);
        if refundable <= 0 {
            return Err(Error::NothingToRefund);
        }

        // Effects before interactions.
        env.storage().persistent().set(&contrib_key, &0i128);
        bump_persistent(&env, &contrib_key);
        bump_instance(&env);

        let token_client = token::Client::new(&env, &pot.token);
        token_client.transfer(&env.current_contract_address(), &contributor, &refundable);

        #[allow(deprecated)]
        env.events()
            .publish((symbol_short!("refund"), pot_id), (contributor, refundable));

        Ok(refundable)
    }

    /// Returns a single pot by ID.
    pub fn get_pot(env: Env, pot_id: u64) -> Result<Pot, Error> {
        load_pot(&env, pot_id)
    }

    /// Returns total number of pots created.
    pub fn get_pot_count(env: Env) -> u64 {
        env.storage()
            .instance()
            .get(&DataKey::PotCounter)
            .unwrap_or(0u64)
    }

    /// Lists up to `limit` pots starting from `start_id` (1-indexed).
    pub fn list_pots(env: Env, start_id: u64, limit: u32) -> Vec<Pot> {
        let total = Self::get_pot_count(env.clone());
        let mut results: Vec<Pot> = Vec::new(&env);
        if total == 0 || limit == 0 {
            return results;
        }
        let mut current = if start_id == 0 { 1 } else { start_id };
        let capped_limit = if limit > 50 { 50 } else { limit };
        let mut count = 0u32;
        while current <= total && count < capped_limit {
            if let Some(pot) = env.storage().persistent().get(&DataKey::Pot(current)) {
                results.push_back(pot);
                count += 1;
            }
            current += 1;
        }
        results
    }

    /// Returns the currently refundable/contributed balance for a contributor in a pot.
    pub fn get_contribution(env: Env, pot_id: u64, contributor: Address) -> i128 {
        let key = DataKey::Contribution(pot_id, contributor);
        env.storage().persistent().get(&key).unwrap_or(0)
    }

    /// Returns all unique contributor addresses for a pot.
    pub fn get_contributors(env: Env, pot_id: u64) -> Vec<Address> {
        let key = DataKey::Contributors(pot_id);
        env.storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| Vec::new(&env))
    }

    /// Returns the ordered contribution history for a pot.
    pub fn get_history(env: Env, pot_id: u64) -> Vec<ContributionRecord> {
        let key = DataKey::History(pot_id);
        env.storage()
            .persistent()
            .get(&key)
            .unwrap_or_else(|| Vec::new(&env))
    }
}

#[cfg(test)]
mod test;
