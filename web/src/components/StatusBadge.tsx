import React from "react";
import type { PotStatusLabel } from "@/lib/stellar";

export function StatusBadge({
  status,
  isTargetReached,
  isExpired,
}: {
  status: PotStatusLabel;
  isTargetReached?: boolean;
  isExpired?: boolean;
}) {
  if (status === "Released") {
    return (
      <span className="flex-none inline-flex items-center h-[24px] px-[9px] rounded-[12px] bg-[#E6EEF6] text-[#2C5A82] font-display font-semibold text-[11px] leading-[24px]">
        Released
      </span>
    );
  }
  if (status === "Cancelled" || (isExpired && !isTargetReached)) {
    return (
      <span className="flex-none inline-flex items-center h-[24px] px-[9px] rounded-[12px] bg-[#FBF0DA] text-[#8A5A0B] font-display font-semibold text-[11px] leading-[24px]">
        {status === "Cancelled" ? "Cancelled" : "Expired"}
      </span>
    );
  }
  if (isTargetReached) {
    return (
      <span className="flex-none inline-flex items-center h-[24px] px-[9px] rounded-[12px] bg-[#E4F1E9] text-[#0F5132] font-display font-semibold text-[11px] leading-[24px]">
        Funded
      </span>
    );
  }
  return (
    <span className="flex-none inline-flex items-center h-[24px] px-[9px] rounded-[12px] bg-[#E4F1E9] text-[#0F5132] font-display font-semibold text-[11px] leading-[24px]">
      Active
    </span>
  );
}
