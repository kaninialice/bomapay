"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import freighter from "@stellar/freighter-api";
import { STELLAR_CONFIG } from "@/lib/config";
import {
  buildFaucetArgs,
  fetchUsdcBalance,
  prepareContractTx,
  submitSignedTx,
} from "@/lib/stellar";
import { STROOPS_PER_USDC } from "@/lib/format";

export interface AppUser {
  id: string;
  fullName: string;
  email: string;
  country: string;
  phone: string;
  avatarColor: string;
  stellarPublicKey: string;
  walletMode: "managed_testnet" | "freighter";
  hasManagedWallet: boolean;
  createdAt: string;
}

export interface FamilyMemberItem {
  id: string;
  familyId: string;
  userId: string | null;
  displayName: string;
  email: string;
  relationship: string;
  country: string;
  stellarAddress: string | null;
  status: "active" | "invited";
  role: "admin" | "member";
  avatarColor: string;
}

export interface FamilyCircle {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  createdAt: string;
  members: FamilyMemberItem[];
}

interface WalletContextValue {
  user: AppUser | null;
  families: FamilyCircle[];
  authLoading: boolean;
  address: string | null;
  usdcBalance: string;
  isLoadingBalance: boolean;
  isClaimingFaucet: boolean;
  showFiat: boolean;
  setShowFiat: (v: boolean) => void;
  refreshSession: () => Promise<void>;
  refreshBalance: () => Promise<void>;
  logout: () => Promise<void>;
  linkFreighter: () => Promise<void>;
  activateManagedWallet: () => Promise<void>;
  switchToManagedWallet: () => Promise<void>;
  claimTestnetUsdc: (amountUsdc?: number) => Promise<{ hash?: string; newBalance?: string }>;
  signTransactionXdr: (xdr: string) => Promise<string>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function getInitials(name: string): string {
  const cleaned = name.replace(/\([^)]*\)/g, "").replace(/[^a-zA-Z0-9\s]/g, " ");
  const parts = cleaned.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "BP";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const [families, setFamilies] = useState<FamilyCircle[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [usdcBalance, setUsdcBalance] = useState("0");
  const [isLoadingBalance, setIsLoadingBalance] = useState(false);
  const [isClaimingFaucet, setIsClaimingFaucet] = useState(false);
  const [showFiat, setShowFiatState] = useState(true);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("bomapay_show_fiat");
      if (saved === "false") setShowFiatState(false);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const setShowFiat = useCallback((v: boolean) => {
    setShowFiatState(v);
    try {
      window.localStorage.setItem("bomapay_show_fiat", String(v));
    } catch {
      // Ignore
    }
  }, []);

  const address = user?.stellarPublicKey || null;

  const refreshBalanceFor = useCallback(async (addr: string | null) => {
    if (!addr || !STELLAR_CONFIG.usdcContractId) {
      setUsdcBalance("0");
      return;
    }
    setIsLoadingBalance(true);
    try {
      const bal = await fetchUsdcBalance(addr);
      setUsdcBalance(bal);
    } catch {
      // Retain last balance on transient RPC error
    } finally {
      setIsLoadingBalance(false);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) {
        setUser(null);
        setFamilies([]);
        setUsdcBalance("0");
        return;
      }
      const data = (await res.json()) as {
        user: AppUser | null;
        families: FamilyCircle[];
      };
      setUser(data.user || null);
      setFamilies(data.families || []);
      if (data.user?.stellarPublicKey) {
        void refreshBalanceFor(data.user.stellarPublicKey);
      } else {
        setUsdcBalance("0");
      }
    } finally {
      setAuthLoading(false);
    }
  }, [refreshBalanceFor]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const refreshBalance = useCallback(async () => {
    await refreshBalanceFor(address);
  }, [address, refreshBalanceFor]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setFamilies([]);
    setUsdcBalance("0");
  }, []);

  const linkFreighter = useCallback(async () => {
    const conn = await freighter.isConnected();
    if (!conn.isConnected) {
      throw new Error(
        "Freighter browser extension was not detected. Install Freighter or keep using your built-in BomaPay Testnet Wallet."
      );
    }
    const access = await freighter.requestAccess();
    if (access.error || !access.address) {
      throw new Error(access.error?.message || "Freighter connection was cancelled.");
    }
    const network = await freighter.getNetwork();
    if (network.network && network.network.toUpperCase() !== "TESTNET") {
      throw new Error(
        `Freighter is on ${network.network}. Please switch Freighter to Stellar TESTNET.`
      );
    }

    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        walletMode: "freighter",
        freighterPublicKey: access.address,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Could not link Freighter wallet.");
    }
    await refreshSession();
  }, [refreshSession]);

  const activateManagedWallet = useCallback(async () => {
    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provisionManagedWallet: true }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Could not activate built-in Testnet wallet.");
    }
    await refreshSession();
  }, [refreshSession]);

  const switchToManagedWallet = useCallback(async () => {
    const res = await fetch("/api/auth/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletMode: "managed_testnet" }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Could not switch wallet mode.");
    }
    await refreshSession();
  }, [refreshSession]);

  const signTransactionXdr = useCallback(
    async (xdr: string): Promise<string> => {
      if (!user) {
        throw new Error("Please sign in to your BomaPay account first.");
      }
      if (user.walletMode === "managed_testnet") {
        const res = await fetch("/api/auth/sign", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ xdr }),
        });
        const data = (await res.json()) as {
          signedTxXdr?: string;
          error?: string;
        };
        if (!res.ok || !data.signedTxXdr) {
          throw new Error(
            data.error || "Failed to sign transaction with your BomaPay wallet."
          );
        }
        return data.signedTxXdr;
      }

      const signed = await freighter.signTransaction(xdr, {
        networkPassphrase: STELLAR_CONFIG.networkPassphrase,
        address: user.stellarPublicKey,
      });
      if (signed.error || !signed.signedTxXdr) {
        throw new Error(
          signed.error?.message || "Transaction signing was cancelled in Freighter."
        );
      }
      return signed.signedTxXdr;
    },
    [user]
  );

  const claimTestnetUsdc = useCallback(
    async (amountUsdc = 500) => {
      if (!address) {
        throw new Error("Sign in first to receive Testnet USDC.");
      }
      setIsClaimingFaucet(true);
      try {
        const res = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address, amountUsdc }),
        });
        const data = (await res.json()) as {
          mode?: string;
          txHash?: string;
          newBalance?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Testnet USDC faucet failed.");
        }

        if (data.mode === "server_mint") {
          if (data.newBalance) setUsdcBalance(data.newBalance);
          else await refreshBalanceFor(address);
          return { hash: data.txHash, newBalance: data.newBalance };
        }

        // Open on-chain faucet fallback
        const amountStroops = BigInt(amountUsdc) * STROOPS_PER_USDC;
        const prepared = await prepareContractTx({
          sourceAddress: address,
          contractId: STELLAR_CONFIG.usdcContractId,
          method: "faucet",
          args: buildFaucetArgs(address, amountStroops),
        });
        const signed = await signTransactionXdr(prepared);
        const submitted = await submitSignedTx(signed);
        await fetch("/api/transactions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hash: submitted.hash,
            action: "faucet",
            actor: address,
            amountStroops: amountStroops.toString(),
            note: `Claimed ${amountUsdc} Testnet USDC`,
          }),
        }).catch(() => {});
        await refreshBalanceFor(address);
        return { hash: submitted.hash };
      } finally {
        setIsClaimingFaucet(false);
      }
    },
    [address, refreshBalanceFor, signTransactionXdr]
  );

  const value = useMemo<WalletContextValue>(
    () => ({
      user,
      families,
      authLoading,
      address,
      usdcBalance,
      isLoadingBalance,
      isClaimingFaucet,
      showFiat,
      setShowFiat,
      refreshSession,
      refreshBalance,
      logout,
      linkFreighter,
      activateManagedWallet,
      switchToManagedWallet,
      claimTestnetUsdc,
      signTransactionXdr,
    }),
    [
      user,
      families,
      authLoading,
      address,
      usdcBalance,
      isLoadingBalance,
      isClaimingFaucet,
      showFiat,
      setShowFiat,
      refreshSession,
      refreshBalance,
      logout,
      linkFreighter,
      activateManagedWallet,
      switchToManagedWallet,
      claimTestnetUsdc,
      signTransactionXdr,
    ]
  );

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  return useContext(WalletContext)!;
}
