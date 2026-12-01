import { NextResponse } from "next/server";
import { STELLAR_CONFIG } from "@/lib/config";
import { fetchPotCount, getRpcServer } from "@/lib/stellar";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const server = getRpcServer();
    const health = await server.getHealth();
    const potCount = STELLAR_CONFIG.potContractId ? await fetchPotCount() : 0;

    return NextResponse.json({
      status: "ok",
      network: STELLAR_CONFIG.network,
      rpcStatus: health.status,
      latestLedger: health.latestLedger,
      potContractId: STELLAR_CONFIG.potContractId,
      usdcContractId: STELLAR_CONFIG.usdcContractId,
      onChainPotCount: potCount,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Health check failed";
    return NextResponse.json({ status: "error", error: message }, { status: 500 });
  }
}
