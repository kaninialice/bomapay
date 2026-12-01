# BomaPay: Instaward Evidence Packet

**Team:** Alice Njuguna and Onyinye Peace (kaninialice763@gmail.com)
**Ambassador Chapter:** Kenya. **Chapter Lead:** David Ogoegbunem
**Suggested sprint start (SOW):** 01/11/2026. **Actual start and end:** [TO CONFIRM WITH CHAPTER LEAD]
**Network:** Stellar Testnet. All on-chain evidence below is dated 1 December 2026 (UTC).

## Evidence at a glance (SOW section 6.1)

| Deliverable | Evidence the SOW asks for | Status | Where |
| :--- | :--- | :--- | :--- |
| 1 | GitHub repo | Ready | [kaninialice/bomapay](https://github.com/kaninialice/bomapay) |
| 1 | Deployed contract ID | Ready | [`CDNZLR3V…ZRBHL`](https://stellar.expert/explorer/testnet/contract/CDNZLR3V62ULLLNWWPUGZAFDWEZHQJ7W3B2RKEIJUJZDT47F6M6ZRBHL) |
| 1 | Transactions: create, contribute, release, cancel, refund | Ready | Table below |
| 2 | Live application link | Live; sign-up not yet tested on the hosted app | [bomapay-ashen.vercel.app](https://bomapay-ashen.vercel.app) |
| 2 | Freighter wallet connection | **Missing** | [TO ADD: screenshot or clip, and one transaction hash signed with Freighter] |
| 2 | Screenshots | Ready | [23 images](screenshots/) |
| 2 | Demo video | Ready (file) | [bomapay-demo.mp4](evidence/bomapay-demo.mp4), 60 s, vertical 9:16 (1080×1920), silent live app recording. [TO ADD: hosted URL] |
| 3 | Transaction hashes for contribution and settlement | Ready | Table below |
| 3 | Implementation note | Ready | [ARCHITECTURE_AND_FIAT_RAILS.md](ARCHITECTURE_AND_FIAT_RAILS.md) |
| 3 | Demo | Ready (file) | Same video |

## How to check this in five minutes

1. Watch the demo video. It is a live screen recording of the running app in a full-height single-phone 9:16 frame (top chapter headlines, bottom role/ledger pills). It shows Amina's live Testnet wallet and 3-member family circle, creating a 100 USDC Rent goal on Soroban, Amina contributing 60 USDC (0% to 60%), Brian in London contributing 40 USDC (60% to 100%), Amina releasing the 100 USDC, Grace's wallet balance jumping from 500 to 600 USDC, a Medical goal cancellation and 20 USDC refund, and the live on-chain Ledger. Soroban RPC confirmation waits are briskly sped up (~1.5 s each) so the flow stays easy to watch.
2. Open any link in the table below. Stellar Expert is an independent explorer, not run by this team.
3. For the source-to-chain check, open [contract-checks.txt](evidence/contract-checks.txt). The contract built from this source has the same SHA-256 as the one deployed on Testnet.

## Transactions shown in the demo video

| Step | Pot | Amount | Ledger | Transaction |
| :--- | :--- | :--- | :--- | :--- |
| Create request | 8 | target 100 | 6021792 | [f2ddad05…](https://stellar.expert/explorer/testnet/tx/f2ddad05c30c22581b43c2199e091dbc81f548c86819349d9490d53c03166bcd) |
| Contribution, person 1 | 8 | 60 | 6021800 | [6af6ace8…](https://stellar.expert/explorer/testnet/tx/6af6ace83fc4d96fdb09b6f7fd6ea52e1392ac9459d24ad1bc9c2228abd5a9ad) |
| Contribution, person 2 | 8 | 40 | 6021806 | [cb9afab9…](https://stellar.expert/explorer/testnet/tx/cb9afab951fa6090f7e44eb436bcf58c24878e903c476698157ea593e8c557c8) |
| Release to recipient | 8 | 100 | 6021811 | [085768d5…](https://stellar.expert/explorer/testnet/tx/085768d56e51b72456089be9aeb70c7acaa12adc77ae168df6567a1306229a0a) |
| Create request | 9 | target 50 | 6021815 | [9ab0933f…](https://stellar.expert/explorer/testnet/tx/9ab0933ff0a27b36dfd43823b174de92213c5aca56ff0aa30db8fb3d19384935) |
| Contribution | 9 | 20 | 6021827 | [48133b6e…](https://stellar.expert/explorer/testnet/tx/48133b6e5c3806eea5398fc425970d143033fa42fc0457a2c1273facedfae99c) |
| Cancel | 9 | | 6021830 | [7ad133f3…](https://stellar.expert/explorer/testnet/tx/7ad133f3debafeea619e0d47570f1450c44e5fc1e772b378b89a3f752f858021) |
| Refund | 9 | 20 | 6021832 | [01fa11f0…](https://stellar.expert/explorer/testnet/tx/01fa11f0b20d9f39b508f4ecdf653d547af88df04afbbc7e515e85022e779197) |

Nineteen earlier transactions (deployment, plus a scripted run covering pots 1 to 3) are in [TESTNET_EVIDENCE.md](TESTNET_EVIDENCE.md). All of them, with decoded arguments and raw XDR, are archived in [transactions.json](evidence/transactions.json), because a Testnet reset would erase them from the explorer.

## Deliverable 1: Soroban contract

- Pot contract: `CDNZLR3V62ULLLNWWPUGZAFDWEZHQJ7W3B2RKEIJUJZDT47F6M6ZRBHL`
- Source: `contracts/bomapay-pot/src/lib.rs`. Functions: `create_pot`, `contribute`, `release`, `cancel`, `refund`, and read-only views.
- Tests: 5 of 5 pass (4 for the pot contract, 1 for the test token).
- Rules the tests cover: release only at target; a stranger cannot release; only the creator can cancel before the deadline; no double refund; automatic refund right after a missed deadline.

## Deliverable 2: web application

Next.js app in `web/`. The production build and typecheck pass. Screenshots by SOW requirement:

| Requirement | Screenshots |
| :--- | :--- |
| Create a contribution request | 06, 12 |
| Connect a Stellar wallet | **Partial.** 10 shows the wallet created at sign-up. [TO ADD: a Freighter connection and signature] |
| Contribute USDC | 05, 13, 14 |
| View progress | 04, 13, 14 |
| View contributor activity | 15, 18 |
| Release when complete | 16, 17, 19 |
| Cancel and refund | 20, 21 |
| Responsive layout | 03 (phone), 23 (desktop) |

To try it: create a new account. Sign-up creates a Testnet wallet with 500 test USDC. To see a release, use two accounts and join the second with the family invite code.

## Deliverable 3: asset flows and implementation note

USDC contribution and settlement flows are in the table above. The architecture note covers the contract, the app, and the planned connection to African payout rails (SEP-24, SEP-31, SEP-38, SEP-12).

## What this evidence does and does not show

- **Test USDC is a token deployed by this project** (`CATKECNFQ4CA3WVRVPCLVT2YGDS2DVAGSPRQ4WTD57LLPCBN2XUX5YPC`), not Circle's Testnet USDC. The pot contract accepts any SEP-41 token and its unit tests run against a Stellar Asset Contract, but no flow has yet been run on Testnet with Circle's USDC.
- **Contributors are test accounts.** The "Alice" and "Onyinye" accounts in pots 1 to 3 are keypairs generated by a script. The three users in the video are demo accounts. None of these are real family users.
- **Pot 3 cannot be released or refunded.** The script did not keep the keys for its creator, contributor, or recipient, so 150 test USDC stays in the contract. Pot 4 is an aborted first recording and was fully refunded.
- **Built-in wallets are server-held.** The server stores each key encrypted and signs for the user. Freighter linking is implemented but has not been tested for this packet with the extension installed. Screenshots 03 to 09 show a seeded account; its "Freighter" label in 09 is seed data, not a connected wallet.
- **The KES figure is a fixed estimate** (129 KES per USDC), not a live rate.
- **Hosted app.** Public pages and the Ledger were checked on the live link. Sign-up, contributing and refunds were tested on a local copy, not yet on the hosted one. The hosted Ledger lists the 14 recorded transactions from pots 1 to 3. Pots 4 to 6 (including the video's) show their on-chain state there, but their transaction receipts are in the table above and on Stellar Expert.
- The contract has not been audited.
