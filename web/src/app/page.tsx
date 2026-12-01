"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ChevronRight,
  Coins,
  GraduationCap,
  Plus,
  UserPlus,
} from "lucide-react";
import { PotCard, type EnrichedPot } from "@/components/PotCard";
import { getInitials, useWallet } from "@/components/WalletProvider";
import { FloatingToast } from "@/components/FloatingToast";
import {
  formatKesEstimate,
  formatUsdc,
  POT_CATEGORIES,
} from "@/lib/format";

function WelcomeScreen() {
  return (
    <div className="min-h-[100dvh] bg-[#0E3B2A] text-white relative overflow-hidden flex flex-col px-[28px] pt-[24px] pb-[44px]">
      {/* Apricot hero glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-[120px] top-[120px] w-[360px] h-[360px] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(244,162,97,.28), rgba(244,162,97,0) 70%)",
        }}
      />

      <div className="relative flex-1 flex flex-col">
        {/* Logo Row */}
        <div className="flex items-center gap-[10px]">
          <img
            src="/icons/boma-mark.svg"
            alt=""
            width={36}
            height={36}
            className="w-[36px] h-[36px] rounded-[11px]"
          />
          <span className="font-display font-semibold text-[18px] tracking-[-0.3px]">
            BomaPay
          </span>
        </div>

        {/* Decorative stacked goal cards */}
        <div
          aria-hidden="true"
          className="relative h-[300px] mt-[34px] select-none"
        >
          <div className="absolute left-[18px] right-[18px] top-0 h-[120px] rounded-[24px] bg-white/[.07] border border-white/10 -rotate-4" />

          <div className="absolute left-[8px] right-[8px] top-[30px] rounded-[24px] bg-white/10 border border-white/[.14] px-[18px] py-[16px] rotate-[2.5deg]">
            <div className="flex justify-between text-[12px] text-white/70">
              <span>Rent · December</span>
              <span className="font-display font-semibold text-[11px] text-[#9FD3B5]">
                Released
              </span>
            </div>
            <div className="font-display font-semibold text-[22px] mt-[6px]">
              300.00{" "}
              <span className="text-[12px] font-medium opacity-60">USDC</span>
            </div>
          </div>

          <div className="absolute left-0 right-0 top-[118px] rounded-[26px] bg-[#F6F3ED] text-[#141714] p-[20px] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.5)]">
            <div className="flex items-center gap-[12px]">
              <div className="w-[44px] h-[44px] rounded-[14px] bg-[#E4F1E9] text-[#0F5132] flex items-center justify-center shrink-0">
                <GraduationCap className="w-[22px] h-[22px]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-display font-semibold text-[15px] leading-snug">
                  Term 1 School Fees
                </div>
                <div className="text-[12px] text-[#6F6A62]">
                  Kenya · Nigeria · UK
                </div>
              </div>
              <div className="font-display font-semibold text-[13px] text-[#0F5132]">
                37.5%
              </div>
            </div>

            <div className="h-[6px] rounded-[3px] bg-[#E9E3D8] mt-[16px] mb-[12px] overflow-hidden">
              <div className="w-[37.5%] h-full bg-[#0F5132] rounded-[3px]" />
            </div>

            <div className="flex items-center justify-between">
              <div className="flex">
                <div className="w-[28px] h-[28px] rounded-full bg-[#2F6B4F] text-white border-2 border-[#F6F3ED] font-display font-semibold text-[10px] flex items-center justify-center">
                  AN
                </div>
                <div className="w-[28px] h-[28px] rounded-full bg-[#C2703D] text-white border-2 border-[#F6F3ED] -ml-[8px] font-display font-semibold text-[10px] flex items-center justify-center">
                  OP
                </div>
                <div className="w-[28px] h-[28px] rounded-full bg-[#6B5B95] text-white border-2 border-[#F6F3ED] -ml-[8px] font-display font-semibold text-[10px] flex items-center justify-center">
                  GN
                </div>
              </div>
              <div className="text-[12px] text-[#6F6A62]">
                <strong className="font-display font-semibold text-[13px] text-[#141714]">
                  150.00
                </strong>{" "}
                / 400.00 USDC
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copy & CTAs */}
        <div className="mt-auto pt-6">
          <h1 className="font-display font-semibold text-[38px] leading-[1.08] tracking-[-1.2px]">
            Pool family bills, together.
          </h1>
          <p className="mt-[14px] mb-[28px] text-[16px] leading-[1.5] text-white/75">
            One transparent goal for rent, school fees or medical care. Family anywhere chips in with USDC, settled on Stellar.
          </p>
          <div className="flex flex-col gap-[10px]">
            <Link
              href="/register"
              className="h-[56px] rounded-[18px] bg-[#F2A05E] hover:bg-[#EC914B] active:scale-[0.98] text-[#141714] flex items-center justify-center font-display font-semibold text-[16px] transition-all duration-150"
            >
              Create free account
            </Link>
            <Link
              href="/login"
              className="h-[56px] rounded-[18px] border border-white/25 hover:bg-white/[.08] active:scale-[0.98] text-white flex items-center justify-center font-display font-medium text-[15px] transition-all duration-150"
            >
              I already have an account
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const {
    user,
    families,
    authLoading,
    usdcBalance,
    showFiat,
    claimTestnetUsdc,
    isClaimingFaucet,
  } = useWallet();

  const [pots, setPots] = useState<EnrichedPot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [toast, setToast] = useState<{ message: string; txHash?: string } | null>(
    null
  );

  const loadPots = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pots", { cache: "no-store" });
      const data = (await res.json()) as { pots?: EnrichedPot[]; error?: string };
      if (!res.ok) throw new Error(data.error || "Could not load family goals.");
      setPots(data.pots || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reach Stellar Testnet."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadPots();
    }
  }, [user, loadPots]);

  const primaryFamily = families[0];
  const uniqueCountries = useMemo(() => {
    if (!primaryFamily) return 0;
    return new Set(
      primaryFamily.members.map((m) => m.country).filter(Boolean)
    ).size;
  }, [primaryFamily]);

  const filteredPots = useMemo(() => {
    if (selectedCategory === "All") return pots;
    return pots.filter(
      (p) => p.category.toLowerCase() === selectedCategory.toLowerCase()
    );
  }, [pots, selectedCategory]);

  if (authLoading) {
    return (
      <div className="px-[20px] pt-[20px] pb-[120px] space-y-4 animate-pulse">
        <div className="flex items-center gap-3">
          <div className="w-[44px] h-[44px] rounded-full bg-[#E9E3D8]" />
          <div className="space-y-1.5">
            <div className="h-3 w-16 rounded bg-[#E9E3D8]" />
            <div className="h-4 w-32 rounded bg-[#E9E3D8]" />
          </div>
        </div>
        <div className="h-[220px] rounded-[28px] bg-[#E9E3D8]" />
        <div className="h-[68px] rounded-[22px] bg-white border border-[#E9E3D8]" />
        <div className="h-[150px] rounded-[24px] bg-white border border-[#E9E3D8]" />
      </div>
    );
  }

  if (!user) {
    return <WelcomeScreen />;
  }

  const formattedBal = formatUsdc(usdcBalance);
  const [balWhole, balDec = "00"] = formattedBal.split(".");

  const handleAddFunds = async () => {
    setToast(null);
    try {
      const res = await claimTestnetUsdc(500);
      setToast({
        message: "500.00 test USDC added to your wallet",
        txHash: res.hash,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not mint test USDC."
      );
    }
  };

  return (
    <div className="px-[20px] pt-[18px] pb-[120px]">
      {/* Header Row */}
      <header className="flex items-center gap-[12px]">
        <Link
          href="/profile"
          className="w-[44px] h-[44px] rounded-full text-white font-display font-semibold text-[15px] flex items-center justify-center shrink-0"
          style={{ backgroundColor: user.avatarColor }}
        >
          {getInitials(user.fullName)}
        </Link>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] text-[#6F6A62] leading-tight">Jambo,</div>
          <div className="font-display font-semibold text-[17px] tracking-[-0.2px] text-[#141714] truncate">
            {user.fullName}
          </div>
        </div>
        <Link
          href="/activity"
          aria-label="Recent ledger notifications"
          className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] flex items-center justify-center relative shrink-0 transition-colors"
        >
          <Bell className="w-[20px] h-[20px] text-[#141714]" aria-hidden="true" />
          <span
            aria-hidden="true"
            className="absolute top-[10px] right-[11px] w-[8px] h-[8px] rounded-full bg-[#E0703A] border-2 border-white"
          />
        </Link>
      </header>

      {/* Balance Hero */}
      <section className="mt-[20px] rounded-[28px] bg-[#0E3B2A] text-white px-[20px] pt-[22px] pb-[20px] relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-[70px] -top-[90px] w-[240px] h-[240px] rounded-full boma-hero-glow"
        />
        <div className="relative">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] text-white/[.72]">Wallet balance</span>
            <span className="inline-flex items-center gap-[6px] h-[24px] px-[10px] rounded-[12px] bg-white/10 font-display font-medium text-[11px] text-[#CFE7D8]">
              <span
                className="w-[6px] h-[6px] rounded-full bg-[#7FD1A2]"
                aria-hidden="true"
              />
              Testnet
            </span>
          </div>

          <div className="flex items-baseline gap-[8px] mt-[10px]">
            <span className="font-display font-medium text-[44px] leading-none tracking-[-1.8px]">
              {balWhole}
              <span className="opacity-55">.{balDec}</span>
            </span>
            <span className="font-display font-medium text-[14px] text-white/60">
              USDC
            </span>
          </div>

          {showFiat && (
            <div className="text-[13px] text-white/60 mt-[6px]">
              ≈ {formatKesEstimate(usdcBalance)}
            </div>
          )}

          <div className="grid grid-cols-3 gap-[8px] mt-[22px]">
            <button
              type="button"
              disabled={isClaimingFaucet}
              onClick={handleAddFunds}
              className="h-[64px] rounded-[18px] bg-[#F2A05E] hover:bg-[#EC914B] active:scale-[0.98] disabled:opacity-60 text-[#141714] flex flex-col items-center justify-center gap-[5px] font-display font-semibold text-[12px] transition-all duration-150"
            >
              <Coins className="w-[18px] h-[18px]" aria-hidden="true" />
              {isClaimingFaucet ? "Adding…" : "Add funds"}
            </button>

            <Link
              href="/create"
              className="h-[64px] rounded-[18px] bg-white/10 hover:bg-white/[.16] active:scale-[0.98] text-white flex flex-col items-center justify-center gap-[5px] font-display font-medium text-[12px] transition-all duration-150"
            >
              <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
              New goal
            </Link>

            <Link
              href="/family"
              className="h-[64px] rounded-[18px] bg-white/10 hover:bg-white/[.16] active:scale-[0.98] text-white flex flex-col items-center justify-center gap-[5px] font-display font-medium text-[12px] transition-all duration-150"
            >
              <UserPlus className="w-[18px] h-[18px]" aria-hidden="true" />
              Invite
            </Link>
          </div>
        </div>
      </section>

      {/* Family Strip Card */}
      {primaryFamily && (
        <Link
          href="/family"
          className="mt-[14px] rounded-[22px] bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] active:scale-[0.98] px-[16px] py-[14px] flex items-center gap-[14px] transition-all duration-150"
        >
          <div className="flex shrink-0">
            {primaryFamily.members.slice(0, 4).map((member, idx) => (
              <div
                key={member.id}
                className={`w-[34px] h-[34px] rounded-full text-white border-2 border-white font-display font-semibold text-[11px] flex items-center justify-center ${
                  idx > 0 ? "-ml-[10px]" : ""
                }`}
                style={{ backgroundColor: member.avatarColor }}
              >
                {getInitials(member.displayName)}
              </div>
            ))}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-[14px] text-[#141714] truncate">
              {primaryFamily.name}
            </div>
            <div className="text-[12px] text-[#6F6A62]">
              {primaryFamily.members.length}{" "}
              {primaryFamily.members.length === 1 ? "member" : "members"} ·{" "}
              {uniqueCountries}{" "}
              {uniqueCountries === 1 ? "country" : "countries"}
            </div>
          </div>
          <ChevronRight
            className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
            aria-hidden="true"
          />
        </Link>
      )}

      {/* Family Goals Header */}
      <div className="flex items-baseline justify-between mt-[28px] mb-[12px]">
        <h2 className="font-display font-semibold text-[20px] tracking-[-0.4px] text-[#141714]">
          Family goals
        </h2>
        <button
          type="button"
          onClick={() => setSelectedCategory("All")}
          className="font-display font-medium text-[13px] text-[#0F5132] hover:text-[#146C43]"
        >
          See all
        </button>
      </div>

      {/* Horizontal Filter Chips */}
      <div className="flex gap-[8px] overflow-x-auto no-scrollbar -mx-[20px] px-[20px] pb-[4px]">
        {["All", ...POT_CATEGORIES].map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              aria-pressed={active}
              className={`flex-none h-[38px] px-[16px] rounded-[19px] flex items-center font-display font-medium text-[13px] border transition-colors duration-150 ${
                active
                  ? "bg-[#141714] text-white border-[#141714]"
                  : "bg-white text-[#57534E] border-[#E9E3D8] hover:border-[#B9CFC2]"
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-[14px] rounded-[18px] bg-[#FBEDEA] text-[#A23B2A] px-4 py-3 text-[13px]"
        >
          {error}
        </div>
      )}

      {/* Goal Cards */}
      <div className="flex flex-col gap-[12px] mt-[14px]">
        {loading ? (
          [1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-[24px] bg-white border border-[#E9E3D8] p-[18px] space-y-4 animate-pulse"
            >
              <div className="flex items-center gap-3">
                <div className="w-[44px] h-[44px] rounded-[14px] bg-[#F3EFE8]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-3/4 rounded bg-[#F3EFE8]" />
                  <div className="h-3 w-1/2 rounded bg-[#F3EFE8]" />
                </div>
              </div>
              <div className="h-5 w-1/2 rounded bg-[#F3EFE8]" />
              <div className="h-[6px] w-full rounded bg-[#F3EFE8]" />
            </div>
          ))
        ) : filteredPots.length === 0 ? (
          <div className="rounded-[24px] border-[1.5px] border-dashed border-[#CFC7B9] py-[32px] px-[20px] text-center">
            <div className="font-display font-semibold text-[15px] text-[#141714]">
              No {selectedCategory === "All" ? "family" : selectedCategory} goals yet
            </div>
            <p className="mt-[6px] mb-[16px] text-[13px] text-[#6F6A62]">
              Start one and invite your family to chip in.
            </p>
            <Link
              href="/create"
              className="inline-flex h-[44px] px-[18px] rounded-[14px] bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.98] text-white items-center gap-[8px] font-display font-semibold text-[13px] transition-all duration-150"
            >
              <Plus className="w-[16px] h-[16px]" aria-hidden="true" />
              Start a goal
            </Link>
          </div>
        ) : (
          filteredPots.map((pot) => <PotCard key={pot.id} pot={pot} />)
        )}
      </div>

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
