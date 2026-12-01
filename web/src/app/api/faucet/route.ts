import { NextRequest, NextResponse } from "next/server";
import { Keypair, StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";
import {
  buildFaucetArgs,
  fetchUsdcBalance,
  prepareContractTx,
  submitSignedTx,
} from "@/lib/stellar";
import { recordTransaction } from "@/lib/store";
import { STROOPS_PER_USDC } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      address?: string;
      amountUsdc?: number;
    };

    const address = body.address?.trim() || "";
    if (!StrKey.isValidEd25519PublicKey(address)) {
      return NextResponse.json(
        { error: "Provide a valid Stellar public key (G...)." },
        { status: 400 }
      );
    }

    const amountUsdc = Math.min(Math.max(Number(body.amountUsdc) || 500, 10), 2000);
    const amountStroops = BigInt(Math.round(amountUsdc * 100)) * (STROOPS_PER_USDC / 100n);

    // 1. Ensure the Testnet account exists and has XLM for gas via Friendbot.
    let friendbotFunded = false;
    try {
      const checkRes = await fetch(
        `${STELLAR_CONFIG.horizonUrl}/accounts/${address}`,
        { cache: "no-store" }
      );
      if (checkRes.status === 404) {
        const fbRes = await fetch(
          `${STELLAR_CONFIG.friendbotUrl}?addr=${encodeURIComponent(address)}`,
          { cache: "no-store" }
        );
        friendbotFunded = fbRes.ok;
      }
    } catch {
      // Non-fatal; account may already exist
    }

    // 2. If server admin secret is available, mint Testnet USDC directly (0 wallet clicks!).
    const adminSecret = process.env.BOMAPAY_FAUCET_SECRET_KEY?.trim();
    if (adminSecret && STELLAR_CONFIG.usdcContractId) {
      const adminKeypair = Keypair.fromSecret(adminSecret);
      const preparedXdr = await prepareContractTx({
        sourceAddress: adminKeypair.publicKey(),
        contractId: STELLAR_CONFIG.usdcContractId,
        method: "mint",
        args: buildFaucetArgs(address, amountStroops),
      });

      const tx = TransactionBuilder.fromXDR(
        preparedXdr,
        STELLAR_CONFIG.networkPassphrase
      );
      tx.sign(adminKeypair);

      const submitted = await submitSignedTx(tx.toXDR());
      const newBalance = await fetchUsdcBalance(address);

      recordTransaction({
        hash: submitted.hash,
        action: "faucet",
        actor: address,
        amountStroops: amountStroops.toString(),
        note: `Testnet USDC faucet (${amountUsdc} USDC)`,
        status: "confirmed",
        ledger: submitted.ledger,
        timestamp: new Date().toISOString(),
      });

      return NextResponse.json({
        mode: "server_mint",
        friendbotFunded,
        txHash: submitted.hash,
        ledger: submitted.ledger,
        amountStroops: amountStroops.toString(),
        newBalance,
      });
    }

    // Fallback when running without a server faucet secret:
    // Let the connected wallet invoke the open on-chain `faucet(to, amount)` entrypoint.
    return NextResponse.json({
      mode: "client_faucet",
      friendbotFunded,
      amountStroops: amountStroops.toString(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Testnet USDC faucet failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
