"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MessageCircle, X } from "lucide-react";
import { useWallet } from "./WalletProvider";
import { STELLAR_CONFIG } from "@/lib/config";
import {
  buildContributeArgs,
  prepareContractTx,
  submitSignedTx,
} from "@/lib/stellar";
import { formatUsdc, usdcToStroops } from "@/lib/format";

interface ContributeSheetProps {
  open: boolean;
  onClose: () => void;
  potId: number;
  potTitle: string;
  remainingStroops: bigint;
  onSuccess: (txHash: string, amountStroops: string) => void;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"];

export function ContributeSheet({
  open,
  onClose,
  potId,
  potTitle,
  remainingStroops,
  onSuccess,
}: ContributeSheetProps) {
  const router = useRouter();
  const {
    user,
    address,
    usdcBalance,
    signTransactionXdr,
    refreshBalance,
    claimTestnetUsdc,
    isClaimingFaucet,
  } = useWallet();

  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [amount, setAmount] = useState("50");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [stepText, setStepText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remNum = Number(remainingStroops) / 10_000_000;
  const restStr =
    remNum > 0
      ? Number.isInteger(remNum)
        ? String(remNum)
        : remNum.toFixed(2).replace(/0$/, "")
      : "";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setError(null);
      setStepText(null);
      setAmount(remNum > 0 && remNum < 50 ? restStr : "50");
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, remNum, restStr]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  const pressKey = (k: string) => {
    if (submitting) return;
    setError(null);
    setAmount((prev) => {
      let a = prev;
      if (k === "⌫") {
        a = a.slice(0, -1);
      } else if (k === ".") {
        if (!a.includes(".")) a = (a || "0") + ".";
      } else {
        if (a.includes(".") && a.split(".")[1].length >= 2) return prev;
        if (a.replace(".", "").length >= 6) return prev;
        a = a === "0" ? k : a + k;
      }
      return a;
    });
  };

  const amtNum = parseFloat(amount || "0") || 0;
  const balNum = Number(BigInt(usdcBalance || "0")) / 10_000_000;
  const overBal = Boolean(address) && amtNum > balNum;
  const overRem = remNum > 0 && amtNum > remNum;
  const canSend = amtNum > 0 && !overBal && !submitting;

  const fmtDisplay = (n: number) =>
    n.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const amountShown = amount
    ? amount.includes(".")
      ? amount
      : fmtDisplay(amtNum)
    : "0";

  const hintText = overBal
    ? `More than your ${formatUsdc(usdcBalance)} USDC balance`
    : overRem
    ? `Above the ${formatUsdc(remainingStroops)} USDC still needed`
    : remNum > 0
    ? `${formatUsdc(remainingStroops)} USDC to go · balance ${formatUsdc(usdcBalance)}`
    : `Balance ${formatUsdc(usdcBalance)} USDC`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user || !address) {
      onClose();
      router.push(`/login?next=/pot/${potId}`);
      return;
    }

    if (!canSend) return;

    let stroops: bigint;
    try {
      stroops = usdcToStroops(amount || "0");
      if (stroops <= 0n) throw new Error("Enter an amount greater than zero.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid USDC amount.");
      return;
    }

    setSubmitting(true);
    try {
      setStepText("Preparing…");
      const prepared = await prepareContractTx({
        sourceAddress: address,
        contractId: STELLAR_CONFIG.potContractId,
        method: "contribute",
        args: buildContributeArgs({
          potId,
          contributor: address,
          amountStroops: stroops,
          note: note.trim().slice(0, 120),
        }),
      });

      setStepText(
        user.walletMode === "freighter"
          ? "Approve in Freighter…"
          : "Signing…"
      );
      const signedXdr = await signTransactionXdr(prepared);

      setStepText("Confirming on Stellar…");
      const result = await submitSignedTx(signedXdr);

      await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hash: result.hash,
          potId,
          potTitle,
          action: "contribute",
          actor: address,
          amountStroops: stroops.toString(),
          note: note.trim(),
        }),
      }).catch(() => {});

      await refreshBalance();
      setNote("");
      onSuccess(result.hash, stroops.toString());
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Contribution failed on Stellar Testnet."
      );
    } finally {
      setSubmitting(false);
      setStepText(null);
    }
  };

  const presets: { value: string; label: string }[] = [
    { value: "25", label: "25" },
    { value: "50", label: "50" },
    { value: "100", label: "100" },
    { value: restStr || "250", label: "Rest" },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      {...({ closedby: "any" } as Record<string, string>)}
    >
      <div className="rounded-t-[34px] bg-white px-[22px] pt-[10px] pb-[calc(26px+env(safe-area-inset-bottom,0px))] flex flex-col">
        {/* Handle */}
        <div
          aria-hidden="true"
          className="w-[40px] h-[5px] rounded-[3px] bg-[#E1DACE] mx-auto mb-[14px]"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1
              id={titleId}
              className="font-display font-semibold text-[18px] text-[#141714]"
            >
              Contribute
            </h1>
            <p className="text-[13px] text-[#6F6A62] truncate">to {potTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contribute sheet"
            className="w-[36px] h-[36px] rounded-full bg-[#F3EFE8] hover:bg-[#E9E3D8] flex items-center justify-center text-[#141714] shrink-0 transition-colors"
          >
            <X className="w-[16px] h-[16px]" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col">
          {/* Amount Display */}
          <div className="text-center mt-[20px] mb-[4px]">
            <span className="font-display font-medium text-[54px] leading-none tracking-[-2px] text-[#141714]">
              {amountShown}
            </span>
            <span className="font-display font-medium text-[16px] text-[#8A847B]">
              {" "}
              USDC
            </span>
          </div>

          <div
            className={`text-center text-[13px] ${
              overBal || overRem ? "text-[#A23B2A]" : "text-[#6F6A62]"
            }`}
          >
            {hintText}
            {overBal && (
              <button
                type="button"
                disabled={isClaimingFaucet}
                onClick={async () => {
                  try {
                    await claimTestnetUsdc(500);
                  } catch {
                    // handled below
                  }
                }}
                className="ml-1.5 font-display font-semibold text-[#0F5132] underline"
              >
                {isClaimingFaucet ? "Adding…" : "+500 test USDC"}
              </button>
            )}
          </div>

          {/* 4-Column Presets */}
          <div className="grid grid-cols-4 gap-[8px] mt-[18px]">
            {presets.map((p) => {
              const active = amount === p.value;
              return (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => setAmount(p.value)}
                  className={`h-[40px] rounded-[14px] flex items-center justify-center font-display font-medium text-[13px] transition-colors duration-150 ${
                    active
                      ? "bg-[#0F5132] text-white"
                      : "bg-[#F3EFE8] text-[#3F3B35] hover:bg-[#E9E3D8]"
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Note Input */}
          <div className="boma-field mt-[12px] h-[48px] rounded-[16px] bg-[#F6F3ED] border border-transparent flex items-center gap-[10px] px-[14px]">
            <MessageCircle
              className="w-[16px] h-[16px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <input
              type="text"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Add a note for the family"
              className="border-0 outline-none bg-transparent flex-1 text-[15px] text-[#141714] placeholder:text-[#8A847B] min-w-0"
            />
          </div>

          {/* Custom 3x4 Keypad */}
          <div
            role="group"
            aria-label="Amount keypad"
            className="grid grid-cols-3 gap-[4px] mt-[10px]"
          >
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => pressKey(k)}
                aria-label={k === "⌫" ? "Backspace" : k === "." ? "Decimal point" : k}
                className="h-[52px] rounded-[14px] flex items-center justify-center font-display font-medium text-[22px] text-[#141714] hover:bg-[#F3EFE8] active:bg-[#E9E3D8] active:scale-[0.96] transition-all duration-150"
              >
                {k}
              </button>
            ))}
          </div>

          {error && (
            <p
              role="alert"
              className="mt-[8px] rounded-[14px] bg-[#FBEDEA] text-[#A23B2A] px-3 py-2 text-[12px] text-center"
            >
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={!canSend}
            style={{ opacity: canSend ? 1 : 0.4 }}
            className="mt-[12px] h-[58px] rounded-[20px] bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.98] text-white flex items-center justify-center gap-[10px] font-display font-semibold text-[16px] boma-primary-shadow transition-all duration-150"
          >
            {submitting && (
              <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
            )}
            {stepText || `Send ${amountShown} USDC`}
          </button>
        </form>
      </div>
    </dialog>
  );
}
