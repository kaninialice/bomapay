"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  ChevronRight,
  Coins,
  Copy,
  ExternalLink,
  HelpCircle,
  Loader2,
  Lock,
  LogOut,
  User,
  Wallet,
  X,
} from "lucide-react";
import { getInitials, useWallet } from "@/components/WalletProvider";
import { FloatingToast } from "@/components/FloatingToast";
import { COUNTRIES } from "@/lib/constants";
import { accountExplorerUrl } from "@/lib/config";
import { formatUsdc, truncateAddress } from "@/lib/format";

type SettingsSheetMode = "personal" | "notifications" | "security" | "help" | null;

export default function ProfilePage() {
  const router = useRouter();
  const {
    user,
    authLoading,
    usdcBalance,
    isClaimingFaucet,
    showFiat,
    setShowFiat,
    refreshSession,
    logout,
    linkFreighter,
    activateManagedWallet,
    switchToManagedWallet,
    claimTestnetUsdc,
  } = useWallet();

  const sheetRef = useRef<HTMLDialogElement>(null);
  const sheetTitleId = useId();
  const [sheetMode, setSheetMode] = useState<SettingsSheetMode>(null);

  const [fullName, setFullName] = useState("");
  const [country, setCountry] = useState("Kenya");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [walletBusy, setWalletBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<{ message: string; txHash?: string } | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setCountry(user.country);
      setPhone(user.phone || "");
    }
  }, [user]);

  const openSheet = (mode: SettingsSheetMode) => {
    setError(null);
    setSheetMode(mode);
    sheetRef.current?.showModal();
  };

  const closeSheet = () => {
    sheetRef.current?.close();
    setSheetMode(null);
  };

  if (authLoading) {
    return (
      <div className="px-[20px] pt-[18px] pb-[120px] space-y-4 animate-pulse">
        <div className="w-[80px] h-[80px] rounded-full bg-[#E9E3D8] mx-auto" />
        <div className="h-[160px] rounded-[26px] bg-[#E9E3D8]" />
        <div className="h-[220px] rounded-[22px] bg-white border border-[#E9E3D8]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="px-[20px] pt-[36px] pb-[120px]">
        <div className="rounded-[26px] bg-white border border-[#E9E3D8] p-[24px] text-center space-y-4">
          <h1 className="font-display font-semibold text-[22px] text-[#141714]">
            Sign in to your account
          </h1>
          <p className="text-[14px] text-[#6F6A62]">
            Manage your profile, Stellar Testnet wallet and family settings.
          </p>
          <div className="flex flex-col gap-[10px]">
            <Link
              href="/login?next=/profile"
              className="h-[54px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] text-white font-display font-semibold text-[15px] flex items-center justify-center boma-primary-shadow"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="h-[50px] rounded-[16px] bg-[#F3EFE8] text-[#141714] font-display font-medium text-[15px] flex items-center justify-center"
            >
              Create account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, country, phone }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Could not update profile.");
      await refreshSession();
      closeSheet();
      setToast({ message: "Personal details saved" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopyAddress = async () => {
    await navigator.clipboard.writeText(user.stellarPublicKey);
    setCopied(true);
    setToast({ message: "Stellar address copied" });
    setTimeout(() => setCopied(false), 1800);
  };

  const handleWalletToggle = async () => {
    setError(null);
    setWalletBusy(true);
    try {
      if (user.walletMode === "managed_testnet") {
        await linkFreighter();
        setToast({ message: "Freighter wallet linked" });
      } else if (user.hasManagedWallet) {
        await switchToManagedWallet();
        setToast({ message: "Switched to BomaPay wallet" });
      } else {
        await activateManagedWallet();
        setToast({ message: "BomaPay wallet activated with 500 test USDC" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch wallet.");
    } finally {
      setWalletBusy(false);
    }
  };

  const handleFaucet = async () => {
    setError(null);
    try {
      const res = await claimTestnetUsdc(500);
      setToast({
        message: "500.00 test USDC minted to your wallet",
        txHash: res.hash,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Faucet request failed.");
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const isFreighter = user.walletMode === "freighter";

  return (
    <div className="px-[20px] pt-[18px] pb-[120px]">
      {/* Centred Avatar & Identity */}
      <div className="flex flex-col items-center text-center mt-[8px]">
        <div
          className="w-[80px] h-[80px] rounded-full text-white font-display font-semibold text-[26px] flex items-center justify-center boma-profile-ring"
          style={{ backgroundColor: user.avatarColor }}
        >
          {getInitials(user.fullName)}
        </div>
        <h1 className="font-display font-semibold text-[22px] tracking-[-0.4px] text-[#141714] mt-[14px]">
          {user.fullName}
        </h1>
        <div className="text-[14px] text-[#6F6A62]">
          {user.email} · {user.country}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-[16px] rounded-[16px] bg-[#FBEDEA] text-[#A23B2A] px-4 py-3 text-[13px]"
        >
          {error}
        </div>
      )}

      {/* Acacia Wallet Card */}
      <section className="mt-[22px] rounded-[26px] bg-[#0E3B2A] text-white p-[20px] relative overflow-hidden">
        <img
          src="/icons/boma-glyph-light.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-[30px] -bottom-[50px] w-[170px] h-[170px] opacity-14"
        />
        <div className="flex items-center justify-between gap-2 relative">
          <div className="flex items-center gap-[8px]">
            <img
              src="/icons/boma-glyph-light.svg"
              alt=""
              width={22}
              height={22}
              className="w-[22px] h-[22px]"
            />
            <span className="font-display font-medium text-[13px]">
              BomaPay wallet
            </span>
          </div>
          <span className="font-display font-medium text-[11px] text-[#9FD3B5]">
            {isFreighter ? "Freighter · Testnet" : "Managed · Testnet"}
          </span>
        </div>

        <div className="font-display font-medium text-[34px] tracking-[-1.2px] mt-[22px] relative leading-none">
          {formatUsdc(usdcBalance)}{" "}
          <span className="text-[13px] text-white/60">USDC</span>
        </div>

        <button
          type="button"
          onClick={handleCopyAddress}
          aria-label="Copy Stellar address"
          className="mt-[8px] relative inline-flex items-center gap-[8px] text-white/70 hover:text-white transition-colors"
        >
          <span className="font-code text-[12px]">
            {truncateAddress(user.stellarPublicKey, 6, 5)}
          </span>
          {copied ? (
            <Check className="w-[14px] h-[14px] text-[#9FD3B5]" aria-hidden="true" />
          ) : (
            <Copy className="w-[14px] h-[14px]" aria-hidden="true" />
          )}
        </button>
      </section>

      {/* Two Action Buttons */}
      <div className="grid grid-cols-2 gap-[10px] mt-[12px]">
        <button
          type="button"
          disabled={isClaimingFaucet}
          onClick={handleFaucet}
          className="h-[52px] rounded-[16px] bg-[#F2A05E] hover:bg-[#EC914B] active:scale-[0.98] disabled:opacity-60 text-[#141714] flex items-center justify-center gap-[8px] font-display font-semibold text-[13px] transition-all"
        >
          <Coins className="w-[16px] h-[16px] shrink-0" aria-hidden="true" />
          {isClaimingFaucet ? "Minting…" : "Get 500 test USDC"}
        </button>

        <button
          type="button"
          disabled={walletBusy}
          onClick={handleWalletToggle}
          className="h-[52px] rounded-[16px] bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] active:scale-[0.98] disabled:opacity-60 text-[#141714] flex items-center justify-center gap-[8px] font-display font-medium text-[13px] transition-all"
        >
          {walletBusy ? (
            <Loader2 className="w-[16px] h-[16px] animate-spin" aria-hidden="true" />
          ) : (
            <Wallet className="w-[16px] h-[16px] shrink-0" aria-hidden="true" />
          )}
          {isFreighter ? "Use BomaPay wallet" : "Link Freighter"}
        </button>
      </div>

      {/* Settings List */}
      <div className="mt-[22px] rounded-[22px] bg-white border border-[#E9E3D8] divide-y divide-[#EFEAE1] overflow-hidden">
        <button
          type="button"
          onClick={() => openSheet("personal")}
          className="w-full flex items-center gap-[14px] p-[16px] hover:bg-[#FAF8F5] transition-colors text-left"
        >
          <User className="w-[20px] h-[20px] text-[#3F3B35] shrink-0" aria-hidden="true" />
          <span className="flex-1 font-display font-medium text-[14px] text-[#141714]">
            Personal details
          </span>
          <ChevronRight className="w-[16px] h-[16px] text-[#B0A899]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => openSheet("notifications")}
          className="w-full flex items-center gap-[14px] p-[16px] hover:bg-[#FAF8F5] transition-colors text-left"
        >
          <Bell className="w-[20px] h-[20px] text-[#3F3B35] shrink-0" aria-hidden="true" />
          <span className="flex-1 font-display font-medium text-[14px] text-[#141714]">
            Notifications
          </span>
          <ChevronRight className="w-[16px] h-[16px] text-[#B0A899]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => openSheet("security")}
          className="w-full flex items-center gap-[14px] p-[16px] hover:bg-[#FAF8F5] transition-colors text-left"
        >
          <Lock className="w-[20px] h-[20px] text-[#3F3B35] shrink-0" aria-hidden="true" />
          <span className="flex-1 font-display font-medium text-[14px] text-[#141714]">
            Security
          </span>
          <ChevronRight className="w-[16px] h-[16px] text-[#B0A899]" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => openSheet("help")}
          className="w-full flex items-center gap-[14px] p-[16px] hover:bg-[#FAF8F5] transition-colors text-left"
        >
          <HelpCircle className="w-[20px] h-[20px] text-[#3F3B35] shrink-0" aria-hidden="true" />
          <span className="flex-1 font-display font-medium text-[14px] text-[#141714]">
            Help
          </span>
          <ChevronRight className="w-[16px] h-[16px] text-[#B0A899]" aria-hidden="true" />
        </button>
      </div>

      {/* Sign Out */}
      <button
        type="button"
        onClick={handleLogout}
        className="mt-[12px] w-full h-[52px] rounded-[16px] bg-white border border-[#E9E3D8] hover:border-[#EBCFC7] hover:bg-[#FBEDEA]/50 active:scale-[0.98] flex items-center justify-center gap-[8px] font-display font-medium text-[14px] text-[#A23B2A] transition-all"
      >
        <LogOut className="w-[17px] h-[17px]" aria-hidden="true" />
        Sign out
      </button>

      {/* Settings Bottom Sheet */}
      <dialog
        ref={sheetRef}
        aria-labelledby={sheetTitleId}
        onClose={() => setSheetMode(null)}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className="rounded-t-[34px] bg-white px-[22px] pt-[10px] pb-[calc(28px+env(safe-area-inset-bottom,0px))]">
          <div
            aria-hidden="true"
            className="w-[40px] h-[5px] rounded-[3px] bg-[#E1DACE] mx-auto mb-[14px]"
          />
          <div className="flex items-center justify-between mb-[16px]">
            <h1
              id={sheetTitleId}
              className="font-display font-semibold text-[18px] text-[#141714]"
            >
              {sheetMode === "personal"
                ? "Personal details"
                : sheetMode === "notifications"
                ? "Notifications & display"
                : sheetMode === "security"
                ? "Security & wallet"
                : "Help"}
            </h1>
            <button
              type="button"
              onClick={closeSheet}
              aria-label="Close sheet"
              className="w-[36px] h-[36px] rounded-full bg-[#F3EFE8] flex items-center justify-center text-[#141714]"
            >
              <X className="w-[16px] h-[16px]" aria-hidden="true" />
            </button>
          </div>

          {sheetMode === "personal" && (
            <form onSubmit={handleSaveProfile} className="space-y-[12px]">
              <div className="flex flex-col gap-[6px]">
                <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                  Full name
                </label>
                <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[14px] flex items-center">
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="border-0 outline-none bg-transparent w-full text-[15px]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-[10px]">
                <div className="flex flex-col gap-[6px]">
                  <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                    Country
                  </label>
                  <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[12px] flex items-center">
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="border-0 outline-none bg-transparent w-full text-[14px]"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex flex-col gap-[6px]">
                  <label className="font-display font-medium text-[13px] text-[#3F3B35]">
                    Phone
                  </label>
                  <div className="boma-field h-[52px] rounded-[16px] bg-[#F6F3ED] border border-[#E1DACE] px-[12px] flex items-center">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+254 7…"
                      className="border-0 outline-none bg-transparent w-full text-[14px]"
                    />
                  </div>
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="mt-[6px] w-full h-[54px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] disabled:opacity-60 text-white font-display font-semibold text-[15px] boma-primary-shadow"
              >
                {saving ? "Saving…" : "Save changes"}
              </button>
            </form>
          )}

          {sheetMode === "notifications" && (
            <div className="space-y-4">
              <label className="flex items-center justify-between gap-3 rounded-[18px] bg-[#F6F3ED] p-[16px] cursor-pointer">
                <div>
                  <div className="font-display font-semibold text-[14px] text-[#141714]">
                    Show KES estimate
                  </div>
                  <div className="text-[12px] text-[#6F6A62]">
                    Display approximate KES value under your USDC balance on Home.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={showFiat}
                  onChange={(e) => setShowFiat(e.target.checked)}
                  className="w-5 h-5 accent-[#0F5132] shrink-0"
                />
              </label>
              <p className="text-[13px] text-[#6F6A62]">
                Contribution and settlement updates appear automatically on your Home and Ledger screens.
              </p>
            </div>
          )}

          {sheetMode === "security" && (
            <div className="space-y-3 text-[14px] text-[#57534E]">
              <p>
                Your BomaPay managed Testnet key is encrypted at rest on the server and only signs transactions authorized by your active session.
              </p>
              <a
                href={accountExplorerUrl(user.stellarPublicKey)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-display font-semibold text-[13px] text-[#0F5132] hover:underline"
              >
                Inspect your Stellar Testnet account
                <ExternalLink className="w-[14px] h-[14px]" aria-hidden="true" />
              </a>
            </div>
          )}

          {sheetMode === "help" && (
            <div className="space-y-3 text-[14px] text-[#57534E]">
              <p>
                Every BomaPay goal holds pooled USDC inside a Soroban smart contract on Stellar Testnet.
              </p>
              <p>
                Once contributions reach the target, the organizer or recipient can release funds. If a goal is cancelled or misses its deadline, every contributor can claim a full refund.
              </p>
            </div>
          )}
        </div>
      </dialog>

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
