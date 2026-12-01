#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, symbol_short, Address, Env, String,
};

const INSTANCE_BUMP_THRESHOLD: u32 = 17_280;
const INSTANCE_BUMP_AMOUNT: u32 = 518_400;
const PERSISTENT_BUMP_THRESHOLD: u32 = 17_280;
const PERSISTENT_BUMP_AMOUNT: u32 = 518_400;
/// Cap per open testnet faucet claim: 10,000 USDC (7 decimals).
const MAX_FAUCET_AMOUNT: i128 = 10_000_0000000;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum TokenError {
    AlreadyInitialized = 1,
    NotInitialized = 2,
    InvalidAmount = 3,
    InsufficientBalance = 4,
    InsufficientAllowance = 5,
    FaucetLimitExceeded = 6,
    Overflow = 7,
}

#[contracttype]
#[derive(Clone)]
struct AllowanceValue {
    amount: i128,
    expiration_ledger: u32,
}

#[contracttype]
#[derive(Clone)]
enum DataKey {
    Admin,
    Decimals,
    Name,
    Symbol,
    Balance(Address),
    Allowance(Address, Address),
}

fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_BUMP_THRESHOLD, INSTANCE_BUMP_AMOUNT);
}

fn read_balance(env: &Env, addr: &Address) -> i128 {
    let key = DataKey::Balance(addr.clone());
    env.storage().persistent().get(&key).unwrap_or(0)
}

fn write_balance(env: &Env, addr: &Address, amount: i128) {
    let key = DataKey::Balance(addr.clone());
    env.storage().persistent().set(&key, &amount);
    env.storage()
        .persistent()
        .extend_ttl(&key, PERSISTENT_BUMP_THRESHOLD, PERSISTENT_BUMP_AMOUNT);
}

fn spend_balance(env: &Env, addr: &Address, amount: i128) -> Result<(), TokenError> {
    let bal = read_balance(env, addr);
    if bal < amount {
        return Err(TokenError::InsufficientBalance);
    }
    write_balance(env, addr, bal - amount);
    Ok(())
}

fn receive_balance(env: &Env, addr: &Address, amount: i128) -> Result<(), TokenError> {
    let bal = read_balance(env, addr);
    let next = bal.checked_add(amount).ok_or(TokenError::Overflow)?;
    write_balance(env, addr, next);
    Ok(())
}

#[contract]
pub struct TestUsdcContract;

#[contractimpl]
impl TestUsdcContract {
    pub fn initialize(
        env: Env,
        admin: Address,
        decimal: u32,
        name: String,
        symbol: String,
    ) -> Result<(), TokenError> {
        if env.storage().instance().has(&DataKey::Admin) {
            return Err(TokenError::AlreadyInitialized);
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
        env.storage().instance().set(&DataKey::Decimals, &decimal);
        env.storage().instance().set(&DataKey::Name, &name);
        env.storage().instance().set(&DataKey::Symbol, &symbol);
        bump_instance(&env);
        Ok(())
    }

    /// Admin-authorized mint (used by BomaPay's Testnet faucet API).
    pub fn mint(env: Env, to: Address, amount: i128) -> Result<(), TokenError> {
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }
        let admin: Address = env
            .storage()
            .instance()
            .get(&DataKey::Admin)
            .ok_or(TokenError::NotInitialized)?;
        admin.require_auth();
        bump_instance(&env);
        receive_balance(&env, &to, amount)?;
        #[allow(deprecated)]
        env.events().publish((symbol_short!("mint"), to), amount);
        Ok(())
    }

    /// Open Stellar Testnet faucet so reviewers can self-mint Testnet USDC directly.
    pub fn faucet(env: Env, to: Address, amount: i128) -> Result<(), TokenError> {
        to.require_auth();
        if amount <= 0 {
            return Err(TokenError::InvalidAmount);
        }
        if amount > MAX_FAUCET_AMOUNT {
            return Err(TokenError::FaucetLimitExceeded);
        }
        bump_instance(&env);
        receive_balance(&env, &to, amount)?;
        #[allow(deprecated)]
        env.events().publish((symbol_short!("faucet"), to), amount);
        Ok(())
    }

    // --- SEP-41 Standard Token Interface ---

    pub fn allowance(env: Env, from: Address, spender: Address) -> i128 {
        let key = DataKey::Allowance(from, spender);
        match env.storage().temporary().get::<_, AllowanceValue>(&key) {
            Some(val) if val.expiration_ledger >= env.ledger().sequence() => val.amount,
            _ => 0,
        }
    }

    pub fn approve(
        env: Env,
        from: Address,
        spender: Address,
        amount: i128,
        expiration_ledger: u32,
    ) -> Result<(), TokenError> {
        from.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        let key = DataKey::Allowance(from.clone(), spender.clone());
        let val = AllowanceValue {
            amount,
            expiration_ledger,
        };
        env.storage().temporary().set(&key, &val);
        let current_seq = env.ledger().sequence();
        if amount > 0 && expiration_ledger >= current_seq {
            let live_for = expiration_ledger - current_seq;
            env.storage().temporary().extend_ttl(&key, live_for, live_for);
        }
        bump_instance(&env);
        #[allow(deprecated)]
        env.events().publish(
            (symbol_short!("approve"), from, spender),
            (amount, expiration_ledger),
        );
        Ok(())
    }

    pub fn balance(env: Env, id: Address) -> i128 {
        read_balance(&env, &id)
    }

    pub fn transfer(env: Env, from: Address, to: Address, amount: i128) -> Result<(), TokenError> {
        from.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        bump_instance(&env);
        spend_balance(&env, &from, amount)?;
        receive_balance(&env, &to, amount)?;
        #[allow(deprecated)]
        env.events()
            .publish((symbol_short!("transfer"), from, to), amount);
        Ok(())
    }

    pub fn transfer_from(
        env: Env,
        spender: Address,
        from: Address,
        to: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        spender.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        let current_allowance = Self::allowance(env.clone(), from.clone(), spender.clone());
        if current_allowance < amount {
            return Err(TokenError::InsufficientAllowance);
        }
        let key = DataKey::Allowance(from.clone(), spender.clone());
        if let Some(mut val) = env.storage().temporary().get::<_, AllowanceValue>(&key) {
            val.amount -= amount;
            env.storage().temporary().set(&key, &val);
        }
        bump_instance(&env);
        spend_balance(&env, &from, amount)?;
        receive_balance(&env, &to, amount)?;
        #[allow(deprecated)]
        env.events()
            .publish((symbol_short!("transfer"), from, to), amount);
        Ok(())
    }

    pub fn burn(env: Env, from: Address, amount: i128) -> Result<(), TokenError> {
        from.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        bump_instance(&env);
        spend_balance(&env, &from, amount)?;
        #[allow(deprecated)]
        env.events().publish((symbol_short!("burn"), from), amount);
        Ok(())
    }

    pub fn burn_from(
        env: Env,
        spender: Address,
        from: Address,
        amount: i128,
    ) -> Result<(), TokenError> {
        spender.require_auth();
        if amount < 0 {
            return Err(TokenError::InvalidAmount);
        }
        let current_allowance = Self::allowance(env.clone(), from.clone(), spender.clone());
        if current_allowance < amount {
            return Err(TokenError::InsufficientAllowance);
        }
        let key = DataKey::Allowance(from.clone(), spender.clone());
        if let Some(mut val) = env.storage().temporary().get::<_, AllowanceValue>(&key) {
            val.amount -= amount;
            env.storage().temporary().set(&key, &val);
        }
        bump_instance(&env);
        spend_balance(&env, &from, amount)?;
        #[allow(deprecated)]
        env.events().publish((symbol_short!("burn"), from), amount);
        Ok(())
    }

    pub fn decimals(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::Decimals)
            .unwrap_or(7)
    }

    pub fn name(env: Env) -> String {
        env.storage()
            .instance()
            .get(&DataKey::Name)
            .unwrap_or_else(|| String::from_str(&env, "BomaPay Testnet USDC"))
    }

    pub fn symbol(env: Env) -> String {
        env.storage()
            .instance()
            .get(&DataKey::Symbol)
            .unwrap_or_else(|| String::from_str(&env, "USDC"))
    }
}

#[cfg(test)]
mod test;
