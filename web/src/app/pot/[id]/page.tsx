"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CircleX,
  ExternalLink,
  Loader2,
  RotateCcw,
  Send,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { getInitials, useWallet } from "@/components/WalletProvider";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ContributeSheet } from "@/components/ContributeSheet";
import { FloatingToast } from "@/components/FloatingToast";
import type { EnrichedPot } from "@/components/PotCard";
import type { OnChainContributionRecord } from "@/lib/stellar";
import {
  buildPotActionArgs,
  prepareContractTx,
  submitSignedTx,
} from "@/lib/stellar";
import type { IndexedTransaction } from "@/lib/store";
import {
  accountExplorerUrl,
  STELLAR_CONFIG,
  txExplorerUrl,
} from "@/lib/config";
import {
  calcProgressPercent,
  daysUntil,
  formatRelativeTime,
  formatUsdc,
  truncateAddress,
} from "@/lib/format";

interface ResolvedHistoryItem extends OnChainContributionRecord {
  contributorName?: string;
  contributorCountry?: string;
  contributorAvatarColor?: string;
}

interface PotDetailPayload {
  pot: EnrichedPot;
  history: ResolvedHistoryItem[];
  contributors: {
    address: string;
    name?: string;
    country?: string;
    refundableBalance: string;
    totalContributed: string;
  }[];
  viewerRefundableBalance: string;
  transactions: IndexedTransaction[];
}

const ACTION_LABELS: Record<string, string> = {
  create_pot: "Goal created",
  contribute: "Contribution",
  release: "Released",
  cancel: "Cancelled",
  refund: "Refund",
  faucet: "Test funds",
};

export default function PotDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const potId = Number(params.id);

  const { user, address, signTransactionXdr, refreshBalance } = useWallet();

  const [data, setData] = useState<PotDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [ringPct, setRingPct] = useState(0);
  const [toast, setToast] = useState<{ message: string; txHash?: string } | null>(
    () => {
      const createdHash = searchParams.get("created");
      return createdHash
        ? {
            message: "Goal created on Stellar Testnet",
            txHash: createdHash,
          }
        : null;
    }
  );

  const fetchDetail = useCallback(async () => {
    if (!Number.isInteger(potId) || potId <= 0) {
      setError("Invalid goal ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const qs = address ? `?wallet=${encodeURIComponent(address)}` : "";
      const res = await fetch(`/api/pots/${potId}${qs}`, { cache: "no-store" });
      const payload = (await res.json()) as PotDetailPayload & {
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error || "Goal not found.");
      setData(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load goal.");
    } finally {
      setLoading(false);
    }
  }, [potId, address]);

  useEffect(() => {
    void fetchDetail();
  }, [fetchDetail]);

  const pct = data
    ? calcProgressPercent(data.pot.totalContributed, data.pot.targetAmount)
    : 0;

  // Animate progress ring fill (600ms ease-out)
  useEffect(() => {
    if (!data) return;
    const start = performance.now();
    const from = ringPct;
    const to = pct;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 600);
      const eased = 1 - Math.pow(1 - t, 3);
      setRingPct(from + (to - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pct, Boolean(data)]);

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share && data?.pot) {
      try {
        await navigator.share({
          title: `BomaPay: ${data.pot.title}`,
          text: `Contribute USDC toward "${data.pot.title}" on BomaPay.`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(url);
    setToast({ message: "Goal link copied to clipboard" });
  };

  const executePotAction = async (
    action: "release" | "cancel" | "refund",
    amountStroops?: string
  ) => {
    if (!user || !address) {
      router.push(`/login?next=/pot/${potId}`);
      return;
    }
    if (!data?.pot) return;

    setError(null);
    setActionBusy(action);
    try {
      const prepared = await prepareContractTx({
        sourceAddress: address,
        contractId: STELLAR_CONFIG.potContractId,
        method: action,
        args: buildPotActionArgs(data.pot.id, address),
      });
      const signed = await signTransactionXdr(prepared);
      const submitted = await submitSignedTx(signed);

      await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hash: submitted.hash,
          potId: data.pot.id,
          potTitle: data.pot.title,
          action,
          actor: address,
          amountStroops,
        }),
      }).catch(() => {});

      await refreshBalance();
      await fetchDetail();

      const labelMap = {
        release: "Funds released to recipient",
        cancel: "Goal cancelled — refunds unlocked",
        refund: "Refund returned to your wallet",
      };
      setToast({ message: labelMap[action], txHash: submitted.hash });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Failed to ${action} goal.`
      );
    } finally {
      setActionBusy(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="px-[20px] pt-[18px] pb-[120px] space-y-5 animate-pulse">
        <div className="flex justify-between">
          <div className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8]" />
          <div className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8]" />
        </div>
        <div className="h-8 w-3/4 rounded bg-[#E9E3D8]" />
        <div className="w-[208px] h-[208px] rounded-full bg-[#E9E3D8] mx-auto" />
        <div className="h-[72px] rounded-[20px] bg-white border border-[#E9E3D8]" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="px-[20px] pt-[18px] space-y-4">
        <Link
          href="/"
          aria-label="Back to home"
          className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] flex items-center justify-center text-[#141714]"
        >
          <ArrowLeft className="w-[20px] h-[20px]" aria-hidden="true" />
        </Link>
        <div className="rounded-[20px] bg-[#FBEDEA] text-[#A23B2A] p-4 text-[14px]">
          {error}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { pot, history, contributors, viewerRefundableBalance, transactions } =
    data;
  const targetBig = BigInt(pot.targetAmount);
  const contributedBig = BigInt(pot.totalContributed);
  const remainingBig =
    targetBig > contributedBig ? targetBig - contributedBig : 0n;
  const isTargetReached = contributedBig >= targetBig;
  const isExpired =
    pot.deadline > 0 && Math.floor(Date.now() / 1000) > pot.deadline;
  const isCreator = Boolean(address && address === pot.creator);
  const isRecipient = Boolean(address && address === pot.recipient);
  const canContribute = pot.status === "Active" && !isExpired;
  const canRelease =
    pot.status === "Active" && isTargetReached && (isCreator || isRecipient);
  const canCancel =
    pot.status === "Active" && (isCreator || (isExpired && !isTargetReached));
  const viewerRefundBig = BigInt(viewerRefundableBalance || "0");
  const canRefund =
    viewerRefundBig > 0n &&
    (pot.status === "Cancelled" ||
      (pot.status === "Active" && isExpired && !isTargetReached));

  const ringColor =
    pot.status === "Released"
      ? "#2C5A82"
      : pot.status === "Cancelled"
      ? "#D59A3A"
      : "#0F5132";

  const pctTextColor =
    pot.status === "Released"
      ? "text-[#2C5A82]"
      : pot.status === "Cancelled"
      ? "text-[#8A5A0B]"
      : "text-[#0F5132]";

  const dLeft = daysUntil(pot.deadline);
  const thirdStatValue =
    pot.status === "Released"
      ? "Paid"
      : pot.status === "Cancelled"
      ? "Closed"
      : dLeft === null
      ? "Flexible"
      : `${dLeft} ${dLeft === 1 ? "day" : "days"}`;
  const thirdStatLabel =
    pot.status === "Released"
      ? "status"
      : pot.status === "Cancelled"
      ? "refunds open"
      : dLeft === null
      ? "deadline"
      : "left";

  const showStickyCta =
    pot.status !== "Released" && (canRelease || canRefund || canContribute);

  return (
    <div
      className={`px-[20px] pt-[18px] ${
        showStickyCta ? "pb-[130px]" : "pb-[40px]"
      }`}
    >
      {/* Header Row */}
      <div className="flex items-center justify-between">
        <Link
          href="/"
          aria-label="Back to home"
          className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] flex items-center justify-center text-[#141714] transition-colors"
        >
          <ArrowLeft className="w-[20px] h-[20px]" aria-hidden="true" />
        </Link>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share goal"
          className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] flex items-center justify-center text-[#141714] transition-colors"
        >
          <Share2 className="w-[19px] h-[19px]" aria-hidden="true" />
        </button>
      </div>

      {/* Category & Family Tags */}
      <div className="flex flex-wrap gap-[8px] mt-[20px] font-display font-medium text-[12px]">
        <span className="h-[26px] px-[10px] rounded-[13px] bg-[#E4F1E9] text-[#0F5132] leading-[26px]">
          {pot.category || "Family"}
        </span>
        {pot.familyName && (
          <span className="h-[26px] px-[10px] rounded-[13px] bg-white border border-[#E9E3D8] text-[#57534E] leading-[24px]">
            {pot.familyName}
          </span>
        )}
      </div>

      {/* Title & Description */}
      <h1 className="mt-[12px] mb-[8px] font-display font-semibold text-[26px] leading-[1.2] tracking-[-0.6px] text-[#141714]">
        {pot.title}
      </h1>
      {pot.description && (
        <p className="text-[14px] leading-[1.55] text-[#57534E]">
          {pot.description}
        </p>
      )}

      {error && (
        <div
          role="alert"
          className="mt-[16px] rounded-[16px] bg-[#FBEDEA] text-[#A23B2A] px-4 py-3 text-[13px]"
        >
          {error}
        </div>
      )}

      {/* Animated 208px Progress Ring */}
      <div
        className="mt-[26px] mx-auto w-[208px] h-[208px] rounded-full flex items-center justify-center"
        style={{
          background: `conic-gradient(${ringColor} 0 ${ringPct}%, #E6E0D5 0)`,
        }}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${pot.title} funding progress`}
      >
        <div className="w-[180px] h-[180px] rounded-full bg-[#F6F3ED] flex flex-col items-center justify-center text-center px-3">
          <span className={`font-display font-semibold text-[13px] ${pctTextColor}`}>
            {pct.toFixed(pct % 1 === 0 ? 0 : 1)}%
          </span>
          <span className="font-display font-medium text-[36px] leading-[1.1] tracking-[-1.4px] text-[#141714]">
            {formatUsdc(pot.totalContributed)}
          </span>
          <span className="text-[13px] text-[#6F6A62]">
            of {formatUsdc(pot.targetAmount)} USDC
          </span>
        </div>
      </div>

      {/* 3-Column Stats Strip */}
      <div className="grid grid-cols-3 mt-[26px] rounded-[20px] bg-white border border-[#E9E3D8]">
        <div className="py-[14px] px-[8px] text-center">
          <div className="font-display font-semibold text-[16px] text-[#141714]">
            {formatUsdc(remainingBig)}
          </div>
          <div className="text-[12px] text-[#6F6A62]">to go</div>
        </div>
        <div className="py-[14px] px-[8px] text-center border-x border-[#EFEAE1]">
          <div className="font-display font-semibold text-[16px] text-[#141714]">
            {pot.contributorCount}
          </div>
          <div className="text-[12px] text-[#6F6A62]">
            {pot.contributorCount === 1 ? "contributor" : "contributors"}
          </div>
        </div>
        <div className="py-[14px] px-[8px] text-center">
          <div className="font-display font-semibold text-[16px] text-[#141714]">
            {thirdStatValue}
          </div>
          <div className="text-[12px] text-[#6F6A62]">{thirdStatLabel}</div>
        </div>
      </div>

      {/* Recipient Card */}
      <a
        href={accountExplorerUrl(pot.recipient)}
        target="_blank"
        rel="noreferrer"
        className="mt-[12px] rounded-[20px] bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] px-[16px] py-[14px] flex items-center gap-[12px] transition-colors"
      >
        <div className="w-[40px] h-[40px] rounded-[12px] bg-[#F3EFE8] text-[#57534E] flex items-center justify-center shrink-0">
          <CategoryIcon category={pot.category} className="w-[20px] h-[20px]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[12px] text-[#6F6A62]">Paid out to</div>
          <div className="font-display font-semibold text-[14px] text-[#141714] truncate">
            {pot.recipientLabel || truncateAddress(pot.recipient)}
          </div>
        </div>
        <span className="font-code font-medium text-[11px] text-[#0F5132] shrink-0">
          {truncateAddress(pot.recipient, 4, 4)}
        </span>
      </a>

      {/* Contributions */}
      <h2 className="mt-[28px] mb-[12px] font-display font-semibold text-[17px] tracking-[-0.3px] text-[#141714]">
        Contributions
      </h2>

      {history.length === 0 ? (
        <div className="rounded-[20px] bg-white border border-[#E9E3D8] p-[16px] text-[13px] text-[#6F6A62]">
          No contributions yet. Share this goal so family members can chip in.
        </div>
      ) : (
        <div className="rounded-[20px] bg-white border border-[#E9E3D8] divide-y divide-[#EFEAE1]">
          {history.map((item, idx) => {
            const name =
              item.contributorName || truncateAddress(item.contributor, 5, 4);
            return (
              <div
                key={`${item.contributor}-${item.timestamp}-${idx}`}
                className="p-[16px] flex gap-[12px]"
              >
                <div
                  className="w-[38px] h-[38px] rounded-full text-white font-display font-semibold text-[12px] flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: item.contributorAvatarColor || "#2F6B4F",
                  }}
                >
                  {getInitials(name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-semibold text-[14px] text-[#141714] truncate">
                      {name}
                    </span>
                    <span className="font-display font-semibold text-[14px] text-[#0F5132] shrink-0">
                      +{formatUsdc(item.amount)}
                    </span>
                  </div>
                  {item.note && (
                    <div className="text-[14px] text-[#3F3B35] mt-[4px]">
                      &ldquo;{item.note}&rdquo;
                    </div>
                  )}
                  <div className="text-[12px] text-[#8A847B] mt-[4px]">
                    {[item.contributorCountry, formatRelativeTime(item.timestamp)]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Refund Status (when cancelled) */}
      {pot.status === "Cancelled" && contributors.length > 0 && (
        <div className="mt-[12px] rounded-[20px] bg-white border border-[#E9E3D8] p-[16px] space-y-2">
          <div className="font-display font-medium text-[11px] uppercase tracking-[1.2px] text-[#6F6A62]">
            Refund status
          </div>
          {contributors.map((c) => {
            const claimed = BigInt(c.refundableBalance) === 0n;
            return (
              <div
                key={c.address}
                className="flex items-center justify-between text-[13px]"
              >
                <span className="font-display font-medium text-[#141714]">
                  {c.name || truncateAddress(c.address, 5, 4)}
                </span>
                <span
                  className={
                    claimed
                      ? "font-display font-medium text-[#0F5132]"
                      : "font-display font-medium text-[#8A5A0B]"
                  }
                >
                  {claimed
                    ? `Refunded ${formatUsdc(c.totalContributed)}`
                    : `${formatUsdc(c.refundableBalance)} claimable`}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* On-chain Receipts */}
      {transactions.length > 0 && (
        <>
          <h2 className="mt-[28px] mb-[12px] font-display font-semibold text-[17px] tracking-[-0.3px] text-[#141714]">
            On-chain receipts
          </h2>
          <div className="rounded-[20px] bg-white border border-[#E9E3D8] divide-y divide-[#EFEAE1]">
            {transactions.map((tx) => (
              <div
                key={tx.hash}
                className="px-[16px] py-[14px] flex items-center gap-[12px]"
              >
                <div className="flex-1 min-w-0">
                  <div className="font-display font-semibold text-[13px] text-[#141714]">
                    {ACTION_LABELS[tx.action] || tx.action}
                    {tx.amountStroops
                      ? ` · ${formatUsdc(tx.amountStroops)} USDC`
                      : ""}
                  </div>
                  <div className="font-code text-[11px] text-[#8A847B] truncate">
                    {tx.hash.slice(0, 12)}…{tx.hash.slice(-4)}
                  </div>
                </div>
                <a
                  href={txExplorerUrl(tx.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-[4px] font-display font-medium text-[12px] text-[#0F5132] hover:text-[#146C43] shrink-0"
                >
                  Proof
                  <ExternalLink className="w-[13px] h-[13px]" aria-hidden="true" />
                </a>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Organizer Cancel Action */}
      {canCancel && (
        <button
          type="button"
          disabled={actionBusy !== null}
          onClick={() => void executePotAction("cancel")}
          className="mt-[16px] w-full h-[48px] rounded-[16px] border border-[#EBCFC7] hover:bg-[#FBEDEA] active:scale-[0.98] disabled:opacity-60 text-[#A23B2A] flex items-center justify-center gap-[8px] font-display font-medium text-[13px] transition-all duration-150"
        >
          {actionBusy === "cancel" ? (
            <Loader2 className="w-[16px] h-[16px] animate-spin" aria-hidden="true" />
          ) : (
            <CircleX className="w-[16px] h-[16px]" aria-hidden="true" />
          )}
          {actionBusy === "cancel"
            ? "Cancelling goal…"
            : "Cancel goal & unlock refunds"}
        </button>
      )}

      {/* Sticky Bottom CTA */}
      {showStickyCta && (
        <div
          className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 px-[20px] pt-[24px] pb-[calc(24px+env(safe-area-inset-bottom,0px))]"
          style={{
            background: "linear-gradient(rgba(246,243,237,0), #F6F3ED 30%)",
          }}
        >
          {canRelease ? (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() =>
                void executePotAction("release", pot.totalContributed)
              }
              className="w-full h-[58px] rounded-[20px] bg-[#C4673A] hover:bg-[#B0582D] active:scale-[0.98] disabled:opacity-60 text-white flex items-center justify-center gap-[10px] font-display font-semibold text-[16px] shadow-[0_16px_30px_-12px_rgba(196,103,58,0.55)] transition-all duration-150"
            >
              {actionBusy === "release" ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
              {actionBusy === "release"
                ? "Releasing funds…"
                : `Release ${formatUsdc(pot.totalContributed)} USDC`}
            </button>
          ) : canRefund ? (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() =>
                void executePotAction("refund", viewerRefundableBalance)
              }
              className="w-full h-[58px] rounded-[20px] bg-[#8A5A0B] hover:bg-[#724A08] active:scale-[0.98] disabled:opacity-60 text-white flex items-center justify-center gap-[10px] font-display font-semibold text-[16px] transition-all duration-150"
            >
              {actionBusy === "refund" ? (
                <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
              ) : (
                <RotateCcw className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
              {actionBusy === "refund"
                ? "Claiming refund…"
                : `Claim ${formatUsdc(viewerRefundableBalance)} USDC refund`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!user) router.push(`/login?next=/pot/${potId}`);
                else setSheetOpen(true);
              }}
              className="w-full h-[58px] rounded-[20px] bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.98] text-white flex items-center justify-center gap-[10px] font-display font-semibold text-[16px] boma-primary-shadow transition-all duration-150"
            >
              <Send className="w-[18px] h-[18px]" aria-hidden="true" />
              Contribute USDC
            </button>
          )}
        </div>
      )}

      <ContributeSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        potId={pot.id}
        potTitle={pot.title}
        remainingStroops={remainingBig}
        onSuccess={(txHash, amountStroops) => {
          setToast({
            message: `Sent ${formatUsdc(amountStroops)} USDC to ${pot.title}`,
            txHash,
          });
          void fetchDetail();
        }}
      />

      {toast && (
        <FloatingToast
          message={toast.message}
          txHash={toast.txHash}
          onDismiss={() => setToast(null)}
        />
      )}
    </div>
  );
}
