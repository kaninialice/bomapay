# BomaPay — Shared Family Contribution Pots on Stellar

**Instaward Sprint Deliverable** • **Kenya Ambassador Chapter**  
**Builders:** Alice Njuguna & Onyinye Peace (`kaninialice763@gmail.com`)  
**Chapter Lead:** David Ogoegbunem  

BomaPay is a mobile-first Progressive Web Application (PWA) and Soroban smart contract protocol that enables distributed African families to pool **USDC** toward shared obligations—rent, medical bills, school fees, emergencies, and household support—with full on-chain transparency and deterministic release or refund rules on **Stellar Testnet**.

---

## Deployed Stellar Testnet Contracts

| Component | Contract ID | Explorer |
| :--- | :--- | :--- |
| **BomaPay Contribution Pot (`bomapay-pot`)** | `CDNZLR3V62ULLLNWWPUGZAFDWEZHQJ7W3B2RKEIJUJZDT47F6M6ZRBHL` | [View on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CDNZLR3V62ULLLNWWPUGZAFDWEZHQJ7W3B2RKEIJUJZDT47F6M6ZRBHL) |
| **Testnet USDC SEP-41 Token (`test-usdc`)** | `CATKECNFQ4CA3WVRVPCLVT2YGDS2DVAGSPRQ4WTD57LLPCBN2XUX5YPC` | [View on Stellar Expert](https://stellar.expert/explorer/testnet/contract/CATKECNFQ4CA3WVRVPCLVT2YGDS2DVAGSPRQ4WTD57LLPCBN2XUX5YPC) |

> **Asset Agnostic by Design:** `bomapay-pot` interacts strictly through Soroban's standard SEP-41 `token::Client` interface, making it natively compatible with Circle's official Stellar Asset Contract (SAC) for USDC on both Testnet and Mainnet without any contract changes.

---

## SOW Deliverables Checklist

- **Deliverable 1 — Soroban Smart Contract (`contracts/bomapay-pot`):**
  - Supports `create_pot`, `contribute`, `release`, `cancel`, `refund`, and full read-only views (`get_pot`, `list_pots`, `get_contributors`, `get_history`, `get_contribution`).
  - Enforces target-gated release, creator/recipient authorization, creator cancellation, expired-deadline automatic refund unlock, and checks-effects-interactions protection against double refunds.
  - Covered by Rust unit tests (`cargo test`) and deployed live to Stellar Testnet.
- **Deliverable 2 — Mobile-First Responsive Web App / PWA (`web/`):**
  - Designed as an authentic mobile app prototype (full-bleed edge-to-edge on phones, centered `430px` phone frame on desktop, 5-tab mobile bottom bar with floating `+` action button, native `<dialog>` bottom sheets).
  - Real email/password **Register, Login & Session Auth** backed by SQLite (`libsql`: a local file in development, Turso when hosted), with automatic Stellar Testnet wallet provisioning (Friendbot XLM + 500 Testnet USDC) and optional **Freighter Wallet** linking from Profile.
  - **My Boma (Family Circles):** create/join family circles via invite codes (`BOMA-KENYA1`), add/invite family members with country & relationship tags, pick family members directly as pot recipients, and see real member names on every contribution.
  - Full user flows: register/sign in, manage family members, create contribution pots, share pot links, contribute USDC with family notes, track funding progress, release funds when funded, or cancel & claim refunds.
- **Deliverable 3 — USDC Flows, Transaction Indexing & Architecture Note:**
  - Server-side API routes (`/api/pots`, `/api/pots/[id]`, `/api/transactions`, `/api/faucet`, `/api/health`) combine on-chain Soroban RPC state with recorded transaction hashes, looked up on RPC and Horizon.
  - Verifiable Stellar Testnet transaction hashes documented in [docs/TESTNET_EVIDENCE.md](docs/TESTNET_EVIDENCE.md).
  - Architecture and Phase 2 African fiat payout rails (SEP-24 / SEP-31 / SEP-38 / SEP-12 → M-Pesa & local bank settlement) documented in [docs/ARCHITECTURE_AND_FIAT_RAILS.md](docs/ARCHITECTURE_AND_FIAT_RAILS.md).

---

## Repository Structure

```text
Bomapay/
├── contracts/
│   ├── bomapay-pot/                 # Soroban family contribution pot smart contract + tests
│   └── test-usdc/                   # SEP-41 Testnet USDC contract with open testnet faucet + tests
├── scripts/
│   ├── deploy-testnet.sh            # Builds optimized WASM & deploys both contracts to Testnet
│   └── verify-testnet-flows.mjs     # Runs live Testnet create/contribute/release/cancel/refund proofs
├── web/                             # Mobile-first Next.js App Router PWA + Backend Indexer API
│   ├── public/manifest.json         # PWA manifest
│   ├── data/seed-evidence.json      # Indexed verified Testnet transactions & pot metadata
│   └── src/
│       ├── app/                     # Pages (/, /create, /pot/[id], /activity) & /api/* routes
│       ├── components/              # AppShell, WalletProvider, ContributeSheet, PotCard
│       └── lib/                     # Stellar RPC/Soroban helpers, formatting, persistence store
└── docs/
    ├── ARCHITECTURE_AND_FIAT_RAILS.md
    ├── TESTNET_EVIDENCE.md
    └── DEMO_SCRIPT.md
```

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 20+ & `pnpm`
- Rust (`wasm32v1-none` target) & `stellar` CLI (only required if rebuilding/redeploying contracts)

### 1. Run Smart Contract Tests & Build WASM
```bash
cd contracts
cargo test
stellar contract build --optimize
```

### 2. Run the Mobile-First Web App (Connected to Live Testnet Contracts)
```bash
cd web
cp .env.example .env.local
pnpm install
pnpm dev
```
Open [http://localhost:3000](http://localhost:3000) (try Chrome DevTools mobile device view or open on your phone on the same Wi-Fi to experience the mobile app layout).

### 3. Deploy
Live: https://bomapay-ashen.vercel.app (Vercel, with a Turso database).
1. Connect a Turso database to the Vercel project. The app needs `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`; without them, Vercel gives it only temporary storage and accounts and wallet keys are lost.
2. Set `BOMAPAY_AUTH_SECRET` to a long random value once, before the first sign-up. Without it, wallet keys are encrypted with a default visible in this source. Changing it later makes stored keys unreadable.
3. From `web/`, run `vercel deploy --prod`.

---

## Evidence & Documentation Links

- [Testnet Deployment & Transaction Evidence](docs/TESTNET_EVIDENCE.md)
- [Architecture & Future African Fiat Payout Rails](docs/ARCHITECTURE_AND_FIAT_RAILS.md)
- [Demo Recording Walkthrough Script](docs/DEMO_SCRIPT.md)
