# BomaPay — Architecture & Future African Fiat Payout Rails

**Project:** BomaPay (Stellar Instaward Sprint — Kenya Chapter)  
**Team:** Alice Njuguna & Onyinye Peace  
**Network (MVP):** Stellar Testnet (Soroban Smart Contracts + SEP-41 Testnet USDC)  

---

## 1. Problem & Architectural Summary

African families spread across multiple countries routinely coordinate shared expenses—rent, medical bills, school fees, emergencies, and household upkeep—across fragmented messaging threads, separate remittance transfers, and screenshots.

BomaPay replaces ad-hoc coordination with a **programmable shared payment layer on Stellar**:

1. **Soroban Escrow Layer (`contracts/bomapay-pot`)**
   - Holds pooled USDC contributions inside an immutable Soroban smart contract rather than a single person's bank or mobile money wallet.
   - Tracks every contributor's exact on-chain balance, contribution history, and optional notes.
   - Enforces deterministic settlement rules:
     - **Release**: Transfers 100% of pooled USDC to the designated recipient only when `total_contributed >= target_amount` and authorized by the creator or recipient.
     - **Cancel & Refund**: Allows the creator to cancel an active pot (or auto-unlocks refunds if an optional deadline expires unfunded) so every contributor can atomically reclaim their exact USDC contribution via `refund()`.
2. **USDC / SEP-41 Token Layer (`contracts/test-usdc` + Circle SAC Compatibility)**
   - The `bomapay-pot` contract interacts strictly via Soroban's standard `soroban_sdk::token::Client` interface (SEP-41).
   - For the Testnet MVP, BomaPay deploys a SEP-41 Testnet USDC token with a 1-click faucet so reviewers can test end-to-end flows immediately without trustline friction.
   - Because the pot contract accepts any `token: Address` at pot creation, switching to Circle's official Stellar Asset Contract (SAC) for USDC on Testnet or Mainnet is designed to require **no smart-contract changes**. The unit tests run against a Stellar Asset Contract; a Testnet run with Circle's USDC has not been done yet. The app would also need trustline handling and a token setting change.
3. **Mobile-First PWA & Backend Indexer (`web/`)**
   - **Frontend (Next.js App Router PWA)**: Mobile-first responsive shell installable as a PWA, supporting both **Freighter Wallet** and a built-in **managed Testnet wallet** (an Ed25519 keypair generated, encrypted and held by the server, funded via Stellar Friendbot) so reviewers on desktop or mobile can sign real Stellar Testnet transactions immediately.
   - **Backend Metadata & Reconciliation Layer (`/api/pots`, `/api/transactions`, `/api/faucet`)**:
     - Reads canonical pot state, contributor lists, and contribution history directly from Soroban RPC (`simulateTransaction` on view methods).
     - Persists rich off-chain metadata (recipient label, description, submitted transaction hashes, ledger numbers) and looks up submitted hashes on Stellar Testnet RPC (`getTransaction`), with Horizon as fallback, and links each one to Stellar Expert.

---

## 2. System Flow Diagram

```
┌────────────────────────────┐         ┌──────────────────────────────────────┐
│  Diaspora / Local Family   │         │         BomaPay Mobile PWA           │
│  (Freighter or Testnet Key)│────────▶│  Create Pot • Share Link • Contribute│
└────────────────────────────┘         └──────────────────┬───────────────────┘
                                                          │
                       ┌──────────────────────────────────┴──────────────────────────────────┐
                       ▼                                                                     ▼
     ┌───────────────────────────────────┐                              ┌───────────────────────────────────┐
     │     Soroban RPC (Testnet)         │                              │   BomaPay API & Tx Reconciler     │
     │  • bomapay-pot contract           │◀───── state & tx verify ────▶│  • /api/pots (on-chain + metadata)│
     │  • test-usdc / USDC SAC           │                              │  • /api/transactions (tx indexer) │
     │  • Events: pot_new, contrib,      │                              │  • /api/faucet (Testnet USDC)     │
     │    release, cancel, refund        │                              └───────────────────────────────────┘
     └───────────────────────────────────┘
```

---

## 3. Future Connection to African Fiat Payout Rails (Post-MVP Roadmap)

Per the Instaward Scope of Work, real-value fiat settlement, Mobile Money/bank payouts, FX, and KYC/KYB are intentionally excluded from this 30-day MVP. The contract and API architecture are deliberately structured to integrate African local-currency payout rails cleanly in Phase 2 without rewriting core pot logic:

### 3.1 SEP-24 / SEP-31 Anchor Integration (Stellar Ecosystem Standard)
- **On-Ramp (Contributors in Diaspora or Local Currencies):** Contributors who do not hold USDC can fund their Stellar account or send directly via Stellar Anchors supporting **SEP-24** (interactive deposit/withdraw) or **SEP-6** (programmatic rails), converting GBP, EUR, USD, KES, or NGN into Stellar USDC.
- **Off-Ramp (Recipient Settlement in Local Currency):** Instead of holding USDC, the pot's `recipient` address can point to a **BomaPay Settlement Escrow / Anchor Router** or the recipient's wallet paired with an integrated Stellar Anchor (e.g., licensed Kenyan/Nigerian/Pan-African anchors supporting M-Pesa, Airtel Money, Pesalink, or NIP bank transfers via **SEP-31** cross-border payments or **SEP-24** withdrawal).

### 3.2 Payout Flow When a Pot Reaches Target (Phase 2)
1. **Quote Lock (SEP-38):** Before triggering `release()`, the recipient or creator requests a firm USDC → KES / NGN / UGX / GHS quote from an integrated Stellar Anchor using SEP-38 (`GET /price` & `POST /quote`).
2. **KYC/KYB Compliance Gate (SEP-12):** Recipient mobile money number or biller paybill (e.g., landlord bank account, hospital M-Pesa Paybill, school fee account) is verified via SEP-12 customer registration with the licensed anchor partner.
3. **Atomic On-Chain Release:** `bomapay-pot::release()` transfers pooled Mainnet USDC from the Soroban contract to the anchor's designated settlement account (with the SEP-31 transaction memo/ID attached via a settlement wrapper contract).
4. **Local Fiat Disbursement & Receipt:** The anchor confirms the Stellar ledger settlement and disburses local currency immediately to M-Pesa / Mobile Money / local bank account. BomaPay indexes both the Stellar transaction hash and the fiat payout reference (e.g., M-Pesa receipt code) on the shared pot page so every contributing family member receives verifiable proof of payment.

### 3.3 Why This Architecture De-Risks Phase 2
- **Asset-Agnostic Smart Contract:** `bomapay-pot` already accepts any SEP-41/SAC token address, enabling immediate migration to Mainnet Circle USDC (`GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN` SAC).
- **Deterministic Reconciliation:** Every pot action already produces indexed transaction hashes and structured Soroban events (`pot_new`, `contrib`, `release`, `cancel`, `refund`), providing the exact audit ledger needed by compliance partners and anchors.
- **No Single Holder During Pooling:** Pooled funds remain locked in the Soroban contract until either the target is reached (settled to recipient) or cancelled/expired (refunded to contributors). Built-in managed wallets are custodial: before production, users would need self-custody or a regulated custodian.
