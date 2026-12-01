import { NextRequest, NextResponse } from "next/server";
import { STELLAR_CONFIG } from "@/lib/config";
import { fetchOnChainPots, verifyTxOnChain } from "@/lib/stellar";
import {
  buildAddressDirectory,
  getAllPotMetadata,
  listIndexedTransactions,
  recordTransaction,
  upsertPotMetadata,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const pots = await fetchOnChainPots(1, 50);
    const metaMap = getAllPotMetadata();
    const txs = listIndexedTransactions();
    const dir = buildAddressDirectory();

    const enriched = pots.map((pot) => {
      const meta = metaMap[String(pot.id)];
      const potTxs = txs.filter((t) => t.potId === pot.id);
      return {
        ...pot,
        familyId: meta?.familyId || null,
        familyName: meta?.familyName || null,
        description: meta?.description || "",
        recipientLabel: meta?.recipientLabel || dir[pot.recipient]?.name || "",
        creatorLabel: meta?.creatorLabel || dir[pot.creator]?.name || "",
        createdTxHash:
          meta?.createdTxHash ||
          potTxs.find((t) => t.action === "create_pot")?.hash ||
          "",
        indexedTxCount: potTxs.length,
      };
    });

    return NextResponse.json({
      network: STELLAR_CONFIG.network,
      potContractId: STELLAR_CONFIG.potContractId,
      usdcContractId: STELLAR_CONFIG.usdcContractId,
      pots: enriched,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to load pots from Stellar Testnet.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      potId?: number;
      familyId?: string | null;
      title?: string;
      description?: string;
      recipientLabel?: string;
      creatorLabel?: string;
      txHash?: string;
      actor?: string;
      targetStroops?: string;
    };

    const potId = Number(body.potId);
    if (!Number.isInteger(potId) || potId <= 0) {
      return NextResponse.json(
        { error: "Valid potId is required." },
        { status: 400 }
      );
    }

    const metadata = upsertPotMetadata(potId, {
      familyId: body.familyId || null,
      description: body.description?.trim().slice(0, 300),
      recipientLabel: body.recipientLabel?.trim().slice(0, 80),
      creatorLabel: body.creatorLabel?.trim().slice(0, 80),
      createdTxHash: body.txHash?.trim(),
    });

    let indexedTx = null;
    if (body.txHash && body.actor) {
      const verification = await verifyTxOnChain(body.txHash.trim());
      indexedTx = recordTransaction({
        hash: body.txHash.trim(),
        potId,
        potTitle: body.title?.trim(),
        action: "create_pot",
        actor: body.actor.trim(),
        amountStroops: body.targetStroops,
        status: verification.status === "failed" ? "failed" : "confirmed",
        ledger: verification.ledger,
        timestamp: verification.createdAt || new Date().toISOString(),
      });
    }

    return NextResponse.json(
      { metadata, transaction: indexedTx },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save pot metadata.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
