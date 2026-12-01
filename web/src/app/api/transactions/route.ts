import { NextRequest, NextResponse } from "next/server";
import { verifyTxOnChain } from "@/lib/stellar";
import {
  listIndexedTransactions,
  recordTransaction,
  type TxActionType,
} from "@/lib/store";

export const dynamic = "force-dynamic";

const ALLOWED_ACTIONS = new Set<TxActionType>([
  "create_pot",
  "contribute",
  "release",
  "cancel",
  "refund",
  "faucet",
]);

export async function GET(req: NextRequest) {
  try {
    const potIdParam = req.nextUrl.searchParams.get("potId");
    const potId = potIdParam ? Number(potIdParam) : undefined;
    const reconcile = req.nextUrl.searchParams.get("reconcile") === "true";

    let txs = listIndexedTransactions(
      typeof potId === "number" && Number.isInteger(potId) ? potId : undefined
    );

    if (reconcile) {
      const updated = await Promise.all(
        txs.slice(0, 15).map(async (tx) => {
          if (tx.status === "confirmed" && tx.ledger) return tx;
          const check = await verifyTxOnChain(tx.hash);
          if (check.verified) {
            return recordTransaction({
              ...tx,
              status: "confirmed",
              ledger: check.ledger ?? tx.ledger,
            });
          }
          return tx;
        })
      );
      txs = [...updated, ...txs.slice(15)];
    }

    return NextResponse.json({ transactions: txs });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load transaction history.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      hash?: string;
      potId?: number;
      potTitle?: string;
      action?: TxActionType;
      actor?: string;
      amountStroops?: string;
      note?: string;
    };

    const hash = body.hash?.trim();
    const actor = body.actor?.trim();
    const action = body.action;

    if (!hash || hash.length < 32 || !actor || !action || !ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        { error: "Valid hash, actor, and action are required." },
        { status: 400 }
      );
    }

    const verification = await verifyTxOnChain(hash);

    const saved = recordTransaction({
      hash,
      potId: typeof body.potId === "number" ? body.potId : undefined,
      potTitle: body.potTitle?.trim(),
      action,
      actor,
      amountStroops: body.amountStroops,
      note: body.note?.trim().slice(0, 140),
      status: verification.status === "failed" ? "failed" : "confirmed",
      ledger: verification.ledger,
      timestamp: verification.createdAt || new Date().toISOString(),
    });

    return NextResponse.json({ transaction: saved, verification }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to index transaction.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
