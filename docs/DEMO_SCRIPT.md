# BomaPay — 3-Minute Sprint Demo Recording Script

Use this script when recording the demo video for the Instaward submission (Deliverables 1, 2, and 3). Tip: Record in a mobile-sized browser viewport (390×844) or split-screen mobile + Stellar Expert so the Ambassador Chapter Lead sees the mobile UX and live on-chain proof side by side.

---

### Scene 1 — Introduction & Overview (0:00–0:30)
- Open **BomaPay** on the Home screen (`/`).
- Briefly state the problem: distributed African families coordinate rent, medical bills, and school fees across WhatsApp chats and separate remittances with no shared visibility.
- Point out the live **Total Pooled USDC**, **Active Pots**, and **Settled Pots** pulled directly from the Soroban contract on **Stellar Testnet**.
- Point out the three pre-verified pots on Testnet:
  1. *Nairobi Family Rent — December* (**Released**)
  2. *Emergency Dental Clinic Visit* (**Cancelled • Refundable**)
  3. *Term 1 School Fees — Kisumu* (**Active**)

### Scene 2 — Register / Sign In & Add a Family Member (0:30–1:15)
- Tap **Get Started** (`/register`) and create a real account (do not use the seeded Alice/Onyinye logins: they have no signing key).
- Show how registering automatically provisions a live Stellar Testnet wallet funded with **500 Testnet USDC** (and show **Link Freighter Wallet** in the **Profile** tab).
- Open the **Family** tab (**My Boma**, `/family`): show the family circle (`Njuguna & Peace Family`), copyable invite code (`BOMA-KENYA1`), and tap **Add Family Member** to add a diaspora relative and generate a shareable invite link.

### Scene 3 — Create a New Family Contribution Pot (1:15–1:50)
- Tap the center **`+` New Pot** button (`/create`).
- Pick your Family Circle, enter Title (`Mama Hospital Bill — Eldoret`), select Category (`Medical`), set Target (`100` USDC), and **pick a family member directly as the recipient** in 1 tap.
- Tap **Create 100 USDC Pot** and wait for Soroban Testnet confirmation.
- You are routed directly to `/pot/<id>` with the **Verify on Stellar Expert** proof!

### Scene 4 — Multi-Contributor USDC Funding & Release (1:35–2:30)
- Tap **Contribute USDC to This Pot**, enter `60` USDC with note `"From Nairobi"`, and confirm.
- Show progress update live to **60% (60.00 / 100.00 USDC)** and the new contributor activity row.
- *(Optional for multi-member proof)* Tap the Wallet pill → **Switch to New Family Member Wallet** to simulate a diaspora sibling, then contribute the remaining `40` USDC (`"From London — balance"`).
- Show the badge flip to **Funded • Ready to Release**.
- Switch back to creator/recipient wallet (or if recipient is current wallet) and tap **Release 100.00 USDC to Recipient**.
- Click **Verify on Stellar Expert** to prove the real USDC transfer settled on Stellar Testnet.

### Scene 5 — On-Chain Ledger & Cancellation/Refund Proof (2:30–3:00)
- Open the **Ledger** tab (`/activity`).
- Show both deployed Contract IDs (`bomapay-pot` and `test-usdc`), the live Stellar Testnet ledger number, and the reconciled list of transactions—including the verified **Cancel & Refund** transactions on Pot #2.
- Click **Reconcile with Stellar RPC** and conclude by mentioning Phase 2 (SEP-24/SEP-31 anchors for M-Pesa & bank payouts).
