import React from "react";
import Link from "next/link";
import type { OnChainPot } from "@/lib/stellar";
import {
  calcProgressPercent,
  formatShortDate,
  formatUsdc,
  truncateAddress,
} from "@/lib/format";
import { StatusBadge } from "./StatusBadge";
import { CategoryIcon } from "./CategoryIcon";

export interface EnrichedPot extends OnChainPot {
  familyId?: string | null;
  familyName?: string | null;
  description?: string;
  recipientLabel?: string;
  creatorLabel?: string;
  createdTxHash?: string;
  indexedTxCount?: number;
}

export function PotCard({ pot }: { pot: EnrichedPot }) {
  const pct = calcProgressPercent(pot.totalContributed, pot.targetAmount);
  const targetBig = BigInt(pot.targetAmount || "0");
  const contribBig = BigInt(pot.totalContributed || "0");
  const remainingBig = targetBig > contribBig ? targetBig - contribBig : 0n;
  const isTargetReached = contribBig >= targetBig;
  const isExpired =
    pot.deadline > 0 && Math.floor(Date.now() / 1000) > pot.deadline;

  const isReleased = pot.status === "Released";
  const isCancelled = pot.status === "Cancelled" || (isExpired && !isTargetReached);

  const tileBg = isReleased
    ? "bg-[#E6EEF6] text-[#2C5A82]"
    : isCancelled
    ? "bg-[#FBF0DA] text-[#8A5A0B]"
    : "bg-[#E4F1E9] text-[#0F5132]";

  const pctColor = isReleased
    ? "text-[#2C5A82]"
    : isCancelled
    ? "text-[#8A5A0B]"
    : "text-[#0F5132]";

  const barColor = isReleased
    ? "bg-[#2C5A82]"
    : isCancelled
    ? "bg-[#D59A3A]"
    : "bg-[#0F5132]";

  const endDate = pot.deadline > 0 ? formatShortDate(pot.deadline) : "";
  const rightMeta = isReleased
    ? "Paid to recipient"
    : pot.status === "Cancelled"
    ? "All refunds claimed"
    : isTargetReached
    ? "Ready to release"
    : endDate
    ? `${formatUsdc(remainingBig)} to go · ends ${endDate}`
    : `${formatUsdc(remainingBig)} to go`;

  return (
    <Link
      href={`/pot/${pot.id}`}
      className="block rounded-[24px] bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] active:scale-[0.98] p-[18px] transition-all duration-150"
    >
      <div className="flex items-start gap-[12px]">
        <div
          className={`w-[44px] h-[44px] rounded-[14px] flex items-center justify-center flex-none ${tileBg}`}
        >
          <CategoryIcon category={pot.category} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="font-display font-semibold text-[15px] leading-[1.3] text-[#141714]">
            {pot.title}
          </div>
          <div className="text-[12px] text-[#6F6A62] mt-[2px] truncate">
            To {pot.recipientLabel || truncateAddress(pot.recipient)}
          </div>
        </div>
        <StatusBadge
          status={pot.status}
          isTargetReached={isTargetReached}
          isExpired={isExpired}
        />
      </div>

      <div className="flex items-baseline justify-between mt-[16px]">
        <div>
          <span className="font-display font-semibold text-[22px] tracking-[-0.5px] text-[#141714]">
            {formatUsdc(pot.totalContributed)}
          </span>
          <span className="text-[13px] text-[#6F6A62]">
            {" "}
            / {formatUsdc(pot.targetAmount)} USDC
          </span>
        </div>
        <span className={`font-display font-semibold text-[13px] ${pctColor}`}>
          {pct.toFixed(pct % 1 === 0 ? 0 : 1)}%
        </span>
      </div>

      <div
        className="h-[6px] rounded-[3px] bg-[#EFEAE1] mt-[10px] overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${pot.title} funding progress`}
      >
        <div
          className={`h-full rounded-[3px] transition-all duration-600 ease-out ${barColor}`}
          style={{
            width: `${Math.max(pct, pot.totalContributed !== "0" ? 3 : 0)}%`,
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-2 mt-[12px] text-[12px] text-[#6F6A62]">
        <span>
          {pot.contributorCount}{" "}
          {pot.contributorCount === 1 ? "contributor" : "contributors"}
        </span>
        <span className="truncate text-right">{rightMeta}</span>
      </div>
    </Link>
  );
}
