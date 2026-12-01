"use client";

import React, { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AtSign,
  ChevronDown,
  Loader2,
  Users,
  X,
} from "lucide-react";
import { StrKey } from "@stellar/stellar-sdk";
import { getInitials, useWallet } from "@/components/WalletProvider";
import { CategoryIcon } from "@/components/CategoryIcon";
import { STELLAR_CONFIG } from "@/lib/config";
import {
  buildCreatePotArgs,
  prepareContractTx,
  submitSignedTx,
} from "@/lib/stellar";
import { POT_CATEGORIES, usdcToStroops, type PotCategory } from "@/lib/format";

const TARGET_PRESETS = ["100", "250", "300", "500"];
const DEADLINE_OPTIONS = [
  { label: "7 days", value: "7" },
  { label: "14 days", value: "14" },
  { label: "30 days", value: "30" },
  { label: "None", value: "0" },
];

export default function CreatePotPage() {
  const router = useRouter();
  const { user, families, authLoading, address, signTransactionXdr } =
    useWallet();

  const titleId = useId();
  const targetId = useId();
  const customAddrId = useId();
  const customLabelId = useId();

  const [selectedFamilyId, setSelectedFamilyId] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PotCategory>("Rent");
  const [targetUsdc, setTargetUsdc] = useState("300");
  const [recipientMode, setRecipientMode] = useState<"member" | "custom">(
    "member"
  );
  const [recipient, setRecipient] = useState("");
  const [recipientLabel, setRecipientLabel] = useState("");
  const [deadlineDays, setDeadlineDays] = useState("14");

  const [submitting, setSubmitting] = useState(false);
  const [statusStep, setStatusStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (families.length > 0 && !selectedFamilyId) {
      setSelectedFamilyId(families[0].id);
    }
  }, [families, selectedFamilyId]);

  const activeFamily =
    families.find((f) => f.id === selectedFamilyId) || families[0];

  const selectableMembers = (activeFamily?.members || []).filter((m) =>
    Boolean(m.stellarAddress)
  );

  useEffect(() => {
    if (recipientMode === "member" && !recipient && selectableMembers.length > 0) {
      const preferred =
        selectableMembers.find((m) => m.userId !== user?.id) ||
        selectableMembers[0];
      if (preferred?.stellarAddress) {
        setRecipient(preferred.stellarAddress);
        setRecipientLabel(preferred.displayName);
      }
    }
  }, [recipientMode, recipient, selectableMembers, user?.id]);

  if (authLoading) {
    return (
      <div className="px-[20px] pt-[18px] space-y-4 animate-pulse">
        <div className="h-[44px] w-40 rounded-full bg-[#E9E3D8]" />
        <div className="h-[56px] rounded-[18px] bg-white border border-[#E9E3D8]" />
        <div className="h-[160px] rounded-[24px] bg-white border border-[#E9E3D8]" />
      </div>
    );
  }

  if (!user || !address) {
    return (
      <div className="px-[24px] pt-[24px] min-h-[100dvh] flex flex-col justify-center">
        <div className="rounded-[26px] bg-white border border-[#E9E3D8] p-[24px] text-center space-y-4">
          <h1 className="font-display font-semibold text-[22px] text-[#141714]">
            Sign in to start a goal
          </h1>
          <p className="text-[14px] text-[#6F6A62]">
            Create a free BomaPay account to launch shared family goals on Stellar.
          </p>
          <div className="flex flex-col gap-[10px]">
            <Link
              href="/register"
              className="h-[54px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] text-white font-display font-semibold text-[15px] flex items-center justify-center boma-primary-shadow"
            >
              Create free account
            </Link>
            <Link
              href="/login?next=/create"
              className="h-[50px] rounded-[16px] bg-[#F3EFE8] text-[#141714] font-display font-medium text-[15px] flex items-center justify-center"
            >
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const targetNum = parseFloat(targetUsdc.replace(/,/g, "") || "0") || 0;
  const formattedTarget = targetNum.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle || trimmedTitle.length > 80) {
      setError("Enter what this goal is for (1–80 characters).");
      return;
    }

    const trimmedRecipient = recipient.trim();
    if (!StrKey.isValidEd25519PublicKey(trimmedRecipient)) {
      setError("Pick a family recipient or enter a valid Stellar G… address.");
      return;
    }

    let targetStroops: bigint;
    try {
      targetStroops = usdcToStroops(targetUsdc);
      if (targetStroops <= 0n) throw new Error("Target must be greater than 0.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid target USDC amount.");
      return;
    }

    const daysNum = Number(deadlineDays);
    const deadlineUnix =
      daysNum > 0
        ? Math.floor(Date.now() / 1000) + Math.round(daysNum * 86400)
        : 0;

    setSubmitting(true);
    try {
      setStatusStep("Preparing goal…");
      const prepared = await prepareContractTx({
        sourceAddress: address,
        contractId: STELLAR_CONFIG.potContractId,
        method: "create_pot",
        args: buildCreatePotArgs({
          creator: address,
          recipient: trimmedRecipient,
          token: STELLAR_CONFIG.usdcContractId,
          title: trimmedTitle,
          category,
          targetStroops,
          deadlineUnix,
        }),
      });

      setStatusStep(
        user.walletMode === "freighter"
          ? "Approve in Freighter…"
          : "Signing…"
      );
      const signed = await signTransactionXdr(prepared);

      setStatusStep("Confirming on Stellar…");
      const submitted = await submitSignedTx(signed);

      const newPotId = Number(submitted.returnValue || 0);
      if (newPotId > 0) {
        await fetch("/api/pots", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            potId: newPotId,
            familyId: activeFamily?.id || null,
            title: trimmedTitle,
            recipientLabel: recipientLabel.trim(),
            creatorLabel: user.fullName,
            txHash: submitted.hash,
            actor: address,
            targetStroops: targetStroops.toString(),
          }),
        }).catch(() => {});
        router.push(`/pot/${newPotId}?created=${submitted.hash}`);
      } else {
        router.push("/");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create goal.");
    } finally {
      setSubmitting(false);
      setStatusStep(null);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="px-[20px] pt-[18px] pb-[130px]">
      {/* Header */}
      <div className="flex items-center gap-[14px]">
        <Link
          href="/"
          aria-label="Close new goal"
          className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] flex items-center justify-center text-[#141714] transition-colors"
        >
          <X className="w-[20px] h-[20px]" aria-hidden="true" />
        </Link>
        <h1 className="font-display font-semibold text-[18px] text-[#141714]">
          New goal
        </h1>
      </div>

      {/* Family Circle Selector */}
      {families.length > 0 && (
        <div className="boma-field mt-[20px] h-[56px] rounded-[18px] bg-white border border-[#E9E3D8] flex items-center gap-[12px] px-[16px] relative">
          <Users
            className="w-[18px] h-[18px] text-[#0F5132] shrink-0"
            aria-hidden="true"
          />
          <select
            aria-label="Family circle"
            value={selectedFamilyId}
            onChange={(e) => setSelectedFamilyId(e.target.value)}
            className="appearance-none border-0 outline-none bg-transparent flex-1 font-display font-medium text-[14px] text-[#141714] pr-6 min-w-0"
          >
            {families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} · {f.members.length}{" "}
                {f.members.length === 1 ? "member" : "members"}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-[16px] h-[16px] text-[#8A847B] pointer-events-none absolute right-[16px]"
            aria-hidden="true"
          />
        </div>
      )}

      {/* What is it for? */}
      <label
        htmlFor={titleId}
        className="block font-display font-medium text-[13px] text-[#3F3B35] mt-[22px] mb-[8px]"
      >
        What is it for?
      </label>
      <div className="boma-field h-[56px] rounded-[18px] bg-white border border-[#E9E3D8] flex items-center px-[16px]">
        <input
          id={titleId}
          name="title"
          type="text"
          required
          maxLength={80}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Nairobi Family Rent — January"
          className="border-0 outline-none bg-transparent w-full text-[16px] text-[#141714] placeholder:text-[#8A847B]"
        />
      </div>

      {/* Category 92x88 Tiles */}
      <div className="font-display font-medium text-[13px] text-[#3F3B35] mt-[22px] mb-[8px]">
        Category
      </div>
      <div
        role="radiogroup"
        aria-label="Goal category"
        className="flex gap-[8px] overflow-x-auto no-scrollbar -mx-[20px] px-[20px] pb-[2px]"
      >
        {POT_CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setCategory(cat)}
              className={`flex-none w-[92px] h-[88px] rounded-[20px] p-[12px] flex flex-col items-start justify-between border transition-all duration-150 active:scale-[0.97] ${
                active
                  ? "bg-[#0F5132] text-white border-[#0F5132]"
                  : "bg-white text-[#3F3B35] border-[#E9E3D8] hover:border-[#B9CFC2]"
              }`}
            >
              <CategoryIcon category={cat} className="w-[22px] h-[22px]" />
              <span className="font-display font-medium text-[12px] leading-tight text-left">
                {cat}
              </span>
            </button>
          );
        })}
      </div>

      {/* Target Amount Card */}
      <div className="mt-[22px] rounded-[24px] bg-white border border-[#E9E3D8] p-[20px] text-center">
        <label
          htmlFor={targetId}
          className="block font-display font-medium text-[13px] text-[#6F6A62]"
        >
          Target amount
        </label>
        <div className="flex items-baseline justify-center gap-[6px] mt-[6px] mb-[14px]">
          <input
            id={targetId}
            name="targetUsdc"
            type="text"
            inputMode="decimal"
            required
            value={targetUsdc}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9.]/g, "");
              setTargetUsdc(cleaned);
              if (error) setError(null);
            }}
            aria-label="Target USDC amount"
            className="w-[155px] text-center border-0 outline-none bg-transparent font-display font-medium text-[44px]! leading-none tracking-[-1.6px] text-[#141714]"
          />
          <span className="font-display font-medium text-[14px] text-[#8A847B]">
            USDC
          </span>
        </div>

        <div className="flex gap-[8px] justify-center">
          {TARGET_PRESETS.map((v) => {
            const active = targetUsdc === v;
            return (
              <button
                key={v}
                type="button"
                onClick={() => setTargetUsdc(v)}
                className={`h-[36px] px-[14px] rounded-[12px] flex items-center font-display font-medium text-[13px] transition-colors duration-150 ${
                  active
                    ? "bg-[#141714] text-white"
                    : "bg-[#F3EFE8] text-[#3F3B35] hover:bg-[#E9E3D8]"
                }`}
              >
                {v}
              </button>
            );
          })}
        </div>
      </div>

      {/* Recipient Picker */}
      <div className="font-display font-medium text-[13px] text-[#3F3B35] mt-[22px] mb-[10px]">
        Who receives the funds?
      </div>
      <div className="flex gap-[14px] overflow-x-auto no-scrollbar -mx-[20px] px-[20px] py-[4px]">
        {selectableMembers.map((m) => {
          const selected =
            recipientMode === "member" && recipient === m.stellarAddress;
          const firstName = m.displayName.split(/\s+/)[0];
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setRecipientMode("member");
                if (m.stellarAddress) {
                  setRecipient(m.stellarAddress);
                  setRecipientLabel(m.displayName);
                }
              }}
              className="flex-none flex flex-col items-center gap-[6px] w-[66px]"
            >
              <div
                className={`w-[56px] h-[56px] rounded-full flex items-center justify-center font-display font-semibold text-[15px] text-white transition-shadow ${
                  selected ? "boma-recipient-ring" : ""
                }`}
                style={{ backgroundColor: m.avatarColor }}
              >
                {getInitials(m.displayName)}
              </div>
              <span className="font-display font-medium text-[12px] text-[#141714] truncate w-full text-center">
                {firstName}
              </span>
              <span className="text-[11px] text-[#8A847B] -mt-[5px] truncate w-full text-center">
                {m.userId === user.id ? "You" : m.relationship}
              </span>
            </button>
          );
        })}

        {/* Custom Address Option */}
        <button
          type="button"
          onClick={() => {
            setRecipientMode("custom");
            setRecipient("");
            setRecipientLabel("");
          }}
          className="flex-none flex flex-col items-center gap-[6px] w-[66px]"
        >
          <div
            className={`w-[56px] h-[56px] rounded-full border-[1.5px] border-dashed flex items-center justify-center transition-all ${
              recipientMode === "custom"
                ? "border-[#0F5132] bg-[#E4F1E9] text-[#0F5132] boma-recipient-ring"
                : "border-[#B9B0A2] text-[#57534E]"
            }`}
          >
            <AtSign className="w-[20px] h-[20px]" aria-hidden="true" />
          </div>
          <span className="font-display font-medium text-[12px] text-[#141714]">
            Address
          </span>
        </button>
      </div>

      {/* Custom Address Inputs */}
      {recipientMode === "custom" && (
        <div className="mt-[14px] space-y-[10px]">
          <div className="boma-field h-[52px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center px-[14px]">
            <input
              id={customLabelId}
              type="text"
              maxLength={80}
              value={recipientLabel}
              onChange={(e) => setRecipientLabel(e.target.value)}
              placeholder="Recipient name (e.g. Kisumu Academy Bursar)"
              className="border-0 outline-none bg-transparent w-full text-[15px] text-[#141714] placeholder:text-[#8A847B]"
            />
          </div>
          <div className="boma-field h-[52px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center px-[14px]">
            <input
              id={customAddrId}
              type="text"
              required
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="Stellar public key (G…)"
              className="border-0 outline-none bg-transparent w-full font-code text-[13px] text-[#141714] placeholder:font-body placeholder:text-[#8A847B]"
            />
          </div>
        </div>
      )}

      {/* Deadline Segmented Control */}
      <div className="font-display font-medium text-[13px] text-[#3F3B35] mt-[24px] mb-[8px]">
        Deadline
      </div>
      <div
        role="radiogroup"
        aria-label="Funding deadline"
        className="grid grid-cols-4 gap-[4px] p-[4px] rounded-[16px] bg-[#EDE8DE]"
      >
        {DEADLINE_OPTIONS.map((d) => {
          const active = deadlineDays === d.value;
          return (
            <button
              key={d.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setDeadlineDays(d.value)}
              className={`h-[40px] rounded-[12px] flex items-center justify-center font-display font-medium text-[13px] transition-all duration-150 ${
                active
                  ? "bg-white text-[#141714] boma-segment-shadow"
                  : "bg-transparent text-[#57534E]"
              }`}
            >
              {d.label}
            </button>
          );
        })}
      </div>

      <p className="mt-[16px] text-[13px] leading-[1.5] text-[#6F6A62]">
        If the target isn&apos;t met by the deadline, everyone can claim a full refund.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-[14px] rounded-[16px] bg-[#FBEDEA] text-[#A23B2A] px-4 py-3 text-[13px]"
        >
          {error}
        </div>
      )}

      {/* Sticky Bottom CTA */}
      <div
        className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 px-[20px] pt-[24px] pb-[calc(24px+env(safe-area-inset-bottom,0px))]"
        style={{
          background: "linear-gradient(rgba(246,243,237,0), #F6F3ED 30%)",
        }}
      >
        <button
          type="submit"
          disabled={submitting}
          className="w-full h-[58px] rounded-[20px] bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.98] disabled:opacity-60 text-white flex items-center justify-center gap-[10px] font-display font-semibold text-[16px] boma-primary-shadow transition-all duration-150"
        >
          {submitting && (
            <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
          )}
          {statusStep || `Create goal · ${formattedTarget} USDC`}
        </button>
      </div>
    </form>
  );
}
