import { NextRequest, NextResponse } from "next/server";
import { getSessionUserRow, signManagedTransaction } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const user = await getSessionUserRow();
    if (!user) {
      return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
    }
    if (user.wallet_mode !== "managed_testnet") {
      return NextResponse.json(
        { error: "Account is set to Freighter signing mode." },
        { status: 400 }
      );
    }

    const body = (await req.json()) as { xdr?: string };
    if (!body.xdr) {
      return NextResponse.json({ error: "Transaction XDR is required." }, { status: 400 });
    }

    const signedTxXdr = signManagedTransaction(user, body.xdr);
    return NextResponse.json({ signedTxXdr });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sign Stellar transaction.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
