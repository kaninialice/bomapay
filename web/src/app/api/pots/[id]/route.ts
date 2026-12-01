import { NextRequest, NextResponse } from "next/server";
import {
  fetchContributorBalance,
  fetchOnChainPot,
  fetchPotContributors,
  fetchPotHistory,
} from "@/lib/stellar";
import {
  buildAddressDirectory,
  getPotMetadata,
  listIndexedTransactions,
} from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const potId = Number(id);
    if (!Number.isInteger(potId) || potId <= 0) {
      return NextResponse.json({ error: "Invalid pot ID." }, { status: 400 });
    }

    const wallet = req.nextUrl.searchParams.get("wallet")?.trim() || "";

    const [pot, history, contributors] = await Promise.all([
      fetchOnChainPot(potId),
      fetchPotHistory(potId),
      fetchPotContributors(potId),
    ]);

    const contributorBalances: Record<string, string> = {};
    await Promise.all(
      contributors.map(async (addr) => {
        contributorBalances[addr] = await fetchContributorBalance(potId, addr);
      })
    );

    const viewerRefundableBalance =
      wallet && wallet.startsWith("G")
        ? contributorBalances[wallet] ??
          (await fetchContributorBalance(potId, wallet))
        : "0";

    const metadata = getPotMetadata(potId);
    const transactions = listIndexedTransactions(potId);
    const dir = buildAddressDirectory();

    return NextResponse.json({
      pot: {
        ...pot,
        familyId: metadata?.familyId || null,
        familyName: metadata?.familyName || null,
        description: metadata?.description || "",
        recipientLabel:
          metadata?.recipientLabel || dir[pot.recipient]?.name || "",
        creatorLabel: metadata?.creatorLabel || dir[pot.creator]?.name || "",
        createdTxHash:
          metadata?.createdTxHash ||
          transactions.find((t) => t.action === "create_pot")?.hash ||
          "",
      },
      history: history.map((item) => ({
        ...item,
        contributorName: dir[item.contributor]?.name || "",
        contributorCountry: dir[item.contributor]?.country || "",
        contributorAvatarColor: dir[item.contributor]?.avatarColor || "#0F5132",
      })),
      contributors: contributors.map((address) => ({
        address,
        name: dir[address]?.name || "",
        country: dir[address]?.country || "",
        refundableBalance: contributorBalances[address] || "0",
        totalContributed: history
          .filter((h) => h.contributor === address)
          .reduce((acc, item) => acc + BigInt(item.amount), 0n)
          .toString(),
      })),
      viewerRefundableBalance,
      transactions,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Could not load pot from Stellar Testnet.";
    const status = message.includes("Error(Contract, #1)") ? 404 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
