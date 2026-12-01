"use client";

import React, { useEffect } from "react";
import { ExternalLink } from "lucide-react";
import { txExplorerUrl } from "@/lib/config";

export function FloatingToast({
  message,
  txHash,
  onDismiss,
}: {
  message: string;
  txHash?: string;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 4000);
    return () => clearTimeout(t);
  }, [message, txHash, onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[106px] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-40px)] max-w-[390px] rounded-[16px] bg-[#E4F1E9] text-[#0F5132] px-4 py-3 shadow-lg flex items-center justify-between gap-2 text-[13px] font-display font-medium"
    >
      <span className="leading-snug">{message}</span>
      {txHash && (
        <a
          href={txExplorerUrl(txHash)}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 inline-flex items-center gap-1 font-semibold underline underline-offset-2 text-[12px]"
        >
          Verify
          <ExternalLink className="w-3 h-3" aria-hidden="true" />
        </a>
      )}
    </div>
  );
}
