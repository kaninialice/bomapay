"use client";

import React, { Suspense, useId, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Wallet,
} from "lucide-react";
import freighter from "@stellar/freighter-api";
import { useWallet } from "@/components/WalletProvider";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const { refreshSession } = useWallet();

  const emailId = useId();
  const passwordId = useId();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [freighterBusy, setFreighterBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Invalid email or password.");
      }
      await refreshSession();
      router.push(nextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueFreighter = async () => {
    setError(null);
    setInfoMsg(null);
    setFreighterBusy(true);
    try {
      const conn = await freighter.isConnected();
      if (!conn.isConnected) {
        setInfoMsg(
          "Freighter wasn't detected in this browser. Sign in with email or create an account to get a built-in Stellar Testnet wallet."
        );
        return;
      }
      const access = await freighter.requestAccess();
      if (access.error || !access.address) {
        throw new Error(access.error?.message || "Freighter connection was cancelled.");
      }
      setInfoMsg(
        "Freighter connected! Sign in with your email (or create an account) and link Freighter from Profile."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Freighter connection failed.");
    } finally {
      setFreighterBusy(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col px-[24px] pt-[16px] pb-[36px]">
      {/* Back Circle */}
      <Link
        href="/"
        aria-label="Back to welcome"
        className="w-[44px] h-[44px] rounded-full bg-white border border-[#E9E3D8] hover:border-[#B9CFC2] flex items-center justify-center text-[#141714] transition-colors"
      >
        <ArrowLeft className="w-[20px] h-[20px]" aria-hidden="true" />
      </Link>

      {/* Logo Tile */}
      <img
        src="/icons/boma-mark.svg"
        alt=""
        width={56}
        height={56}
        className="w-[56px] h-[56px] rounded-[17px] mt-[32px] mb-[22px]"
      />

      <h1 className="font-display font-semibold text-[30px] leading-[1.15] tracking-[-0.8px] text-[#141714]">
        Welcome back
      </h1>
      <p className="mt-[8px] mb-[32px] text-[16px] text-[#6F6A62]">
        Sign in to see your family goals.
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-[14px]">
        {/* Email */}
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
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder="kaninialice763@gmail.com"
              className="border-0 outline-none bg-transparent flex-1 text-[16px] text-[#141714] placeholder:text-[#8A847B] min-w-0"
            />
          </div>
        </div>

        {/* Password */}
        <div className="flex flex-col gap-[7px]">
          <div className="flex items-center justify-between">
            <label
              htmlFor={passwordId}
              className="font-display font-medium text-[13px] text-[#3F3B35]"
            >
              Password
            </label>
            <button
              type="button"
              onClick={() =>
                setInfoMsg(
                  "Demo credentials: alice@bomapay.app or onyinye@bomapay.app with Password123!"
                )
              }
              className="font-display font-medium text-[13px] text-[#0F5132] hover:text-[#146C43]"
            >
              Forgot?
            </button>
          </div>
          <div className="boma-field h-[56px] rounded-[16px] bg-white border border-[#E1DACE] flex items-center gap-[12px] px-[16px]">
            <Lock
              className="w-[18px] h-[18px] text-[#8A847B] shrink-0"
              aria-hidden="true"
            />
            <input
              id={passwordId}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Enter password"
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

        {error && (
          <p role="alert" className="text-[13px] text-[#A23B2A] px-1">
            {error}
          </p>
        )}

        {infoMsg && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-[16px] bg-[#E4F1E9] text-[#0F5132] px-3.5 py-2.5 text-[13px]"
          >
            {infoMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="h-[56px] rounded-[18px] bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.98] disabled:opacity-60 text-white flex items-center justify-center gap-2 font-display font-semibold text-[16px] mt-[12px] boma-primary-shadow transition-all duration-150"
        >
          {submitting && (
            <Loader2 className="w-[18px] h-[18px] animate-spin" aria-hidden="true" />
          )}
          {submitting ? "Signing in…" : "Sign in"}
        </button>
      </form>

      {/* Divider */}
      <div className="flex items-center gap-[12px] my-[22px] text-[13px] text-[#8A847B]">
        <div className="flex-1 h-px bg-[#E1DACE]" />
        <span>or</span>
        <div className="flex-1 h-px bg-[#E1DACE]" />
      </div>

      {/* Continue with Freighter */}
      <button
        type="button"
        disabled={freighterBusy}
        onClick={handleContinueFreighter}
        className="h-[56px] rounded-[18px] bg-white border border-[#E1DACE] hover:border-[#B9CFC2] active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-[10px] font-display font-medium text-[15px] text-[#141714] transition-all duration-150"
      >
        <Wallet className="w-[18px] h-[18px]" aria-hidden="true" />
        {freighterBusy ? "Checking Freighter…" : "Continue with Freighter"}
      </button>

      {/* Quick Demo Fill */}
      <div className="mt-[18px] flex items-center justify-center gap-2 flex-wrap">
        <span className="text-[12px] text-[#8A847B]">Demo:</span>
        <button
          type="button"
          onClick={() => {
            setEmail("alice@bomapay.app");
            setPassword("Password123!");
            setError(null);
          }}
          className="h-[30px] px-3 rounded-full bg-[#F3EFE8] hover:bg-[#E9E3D8] font-display font-medium text-[12px] text-[#3F3B35]"
        >
          Alice (Kenya)
        </button>
        <button
          type="button"
          onClick={() => {
            setEmail("onyinye@bomapay.app");
            setPassword("Password123!");
            setError(null);
          }}
          className="h-[30px] px-3 rounded-full bg-[#F3EFE8] hover:bg-[#E9E3D8] font-display font-medium text-[12px] text-[#3F3B35]"
        >
          Onyinye (Nigeria)
        </button>
      </div>

      <p className="mt-auto pt-[24px] text-center text-[14px] text-[#6F6A62]">
        New to BomaPay?{" "}
        <Link
          href="/register"
          className="font-display font-semibold text-[#0F5132] hover:text-[#146C43]"
        >
          Create account
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 text-center text-[14px] text-[#6F6A62]">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
