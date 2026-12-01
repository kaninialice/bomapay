"use client";

import React, { Suspense, useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Lock,
  Mail,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { useWallet } from "@/components/WalletProvider";
import { COUNTRIES } from "@/lib/constants";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialInvite = searchParams.get("invite") || "";
  const initialEmail = searchParams.get("email") || "";
  const { refreshSession } = useWallet();

  const nameId = useId();
  const emailId = useId();
  const countryId = useId();
  const passwordId = useId();
  const familyId = useId();
  const inviteId = useId();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const [country, setCountry] = useState("Kenya");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [familyName, setFamilyName] = useState("");
  const [inviteCode, setInviteCode] = useState(initialInvite);
  const [invitedFamilyName, setInvitedFamilyName] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!inviteCode.trim()) {
      setInvitedFamilyName(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/families/join?code=${encodeURIComponent(inviteCode.trim())}`
        );
        if (res.ok) {
          const d = (await res.json()) as { family?: { name: string } | null };
          setInvitedFamilyName(d.family?.name || null);
        }
      } catch {
        setInvitedFamilyName(null);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [inviteCode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          country,
          password,
          familyName: inviteCode.trim() ? undefined : familyName,
          inviteCode: inviteCode.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Could not create account.");
      }
      await refreshSession();
      router.push("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Registration failed. Please retry."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col px-[24px] pt-[16px] pb-[36px]">
      <Link
        href="/"
        aria-label="Back to welcome"
        className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] flex items-center justify-center text-[#141714] transition-colors"
      >
        <ArrowLeft className="w-[20px] h-[20px]" aria-hidden="true" />
      </Link>

      <img
        src="/icons/boma-mark.svg"
        alt=""
        width={56}
        height={56}
        className="w-[56px] h-[56px] rounded-[17px] mt-[24px] mb-[18px]"
      />

      <h1 className="font-display font-semibold text-[28px] leading-[1.15] tracking-[-0.8px] text-[#141714]">
        Create account
      </h1>
      <p className="mt-[6px] mb-[24px] text-[15px] text-[#6F6A62]">
        Start your family circle with a funded Stellar Testnet wallet (500 USDC).
      </p>

      {invitedFamilyName && (
        <div className="mb-[16px] rounded-[16px] bg-[#E4F1E9] px-[14px] py-[12px] text-[13px] text-[#0F5132] flex items-center gap-[10px]">
          <Users className="w-[18px] h-[18px] shrink-0" aria-hidden="true" />
          <span>
            Joining <strong className="font-display font-semibold">{invitedFamilyName}</strong> once registered.
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-col gap-[14px]">
        <div className="flex flex-col gap-[7px]">
          <label
            htmlFor={nameId}
            className="font-display font-medium text-[13px] text-[#3F3B35]"
          >
            Full name
          </label>
          <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
            <User
              className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <input
              id={nameId}
              name="fullName"
              type="text"
              autoComplete="name"
              required
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Brian Kamau"
              className="border-0 outline-none bg-transparent flex-1 text-[16px] text-[#141714] placeholder:text-[#8A847B] min-w-0"
            />
          </div>
        </div>

        <div className="flex flex-col gap-[7px]">
          <label
            htmlFor={emailId}
            className="font-display font-medium text-[13px] text-[#3F3B35]"
          >
            Email
          </label>
          <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
            <Mail
              className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <input
              id={emailId}
              name="email"
              type="email"
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="brian@example.com"
              className="border-0 outline-none bg-transparent flex-1 text-[16px] text-[#141714] placeholder:text-[#8A847B] min-w-0"
            />
          </div>
        </div>

        <div className="flex flex-col gap-[7px]">
          <label
            htmlFor={countryId}
            className="font-display font-medium text-[13px] text-[#3F3B35]"
          >
            Country
          </label>
          <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
            <Globe
              className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <select
              id={countryId}
              name="country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="border-0 outline-none bg-transparent flex-1 text-[16px] text-[#141714] min-w-0"
            >
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-[7px]">
          <label
            htmlFor={passwordId}
            className="font-display font-medium text-[13px] text-[#3F3B35]"
          >
            Password
          </label>
          <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
            <Lock
              className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <input
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="border-0 outline-none bg-transparent flex-1 text-[16px] text-[#141714] placeholder:text-[#8A847B] min-w-0"
            />
            <button
              type="button"
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((v) => !v)}
              className="w-8 h-8 flex items-center justify-center text-[#8A847B] hover:text-[#141714] shrink-0"
            >
              {showPassword ? (
                <EyeOff className="w-[18px] h-[18px]" aria-hidden="true" />
              ) : (
                <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-[7px]">
          <label
            htmlFor={inviteId}
            className="font-display font-medium text-[13px] text-[#3F3B35]"
          >
            Family invite code{" "}
            <span className="font-body font-normal text-[#8A847B]">(optional)</span>
          </label>
          <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
            <Ticket
              className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <input
              id={inviteId}
              name="inviteCode"
              type="text"
              autoCorrect="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g. BOMA-KENYA1"
              className="border-0 outline-none bg-transparent flex-1 font-code text-[15px] text-[#141714] placeholder:font-body placeholder:text-[#8A847B] min-w-0"
            />
          </div>
        </div>

        {!inviteCode.trim() && (
          <div className="flex flex-col gap-[7px]">
            <label
              htmlFor={familyId}
              className="font-display font-medium text-[13px] text-[#3F3B35]"
            >
              Family circle name{" "}
              <span className="font-body font-normal text-[#8A847B]">(optional)</span>
            </label>
            <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
              <Users
                className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
                aria-hidden="true"
              />
              <input
                id={familyId}
                name="familyName"
                type="text"
                maxLength={60}
                value={familyName}
                onChange={(e) => setFamilyName(e.target.value)}
                placeholder="e.g. Kamau Family"
                className="border-0 outline-none bg-transparent flex-1 text-[16px] text-[#141714] placeholder:text-[#8A847B] min-w-0"
              />
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-[13px] text-[#A23B2A] px-1">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="h-[56px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.98] disabled:opacity-60 text-white flex items-center justify-center gap-2 font-display font-semibold text-[16px] mt-[10px] boma-primary-shadow transition-all duration-150"
        >
          {submitting && (
            <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
          )}
          {submitting ? "Creating account & wallet…" : "Create free account"}
        </button>
      </form>

      <p className="mt-auto pt-[24px] text-center text-[14px] text-[#6F6A62]">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-display font-semibold text-[#0F5132] hover:text-[#146C43]"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-[14px] text-[#6F6A62]">
          Loading…
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
