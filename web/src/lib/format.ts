export const USDC_DECIMALS = 7;
export const STROOPS_PER_USDC = 10_000_000n;

/**
 * Converts a decimal USDC string (e.g. "125.50") to 7-decimal stroops BigInt.
 */
export function usdcToStroops(input: string): bigint {
  const cleaned = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,7})?$/.test(cleaned)) {
    throw new Error("Enter a valid USDC amount with up to 7 decimal places.");
  }
  const [wholePart, fracPart = ""] = cleaned.split(".");
  const paddedFrac = fracPart.padEnd(USDC_DECIMALS, "0").slice(0, USDC_DECIMALS);
  return BigInt(wholePart) * STROOPS_PER_USDC + BigInt(paddedFrac);
}

/**
 * Formats 7-decimal stroops (string | bigint | number) into human-readable USDC.
 */
export function formatUsdc(stroops: string | bigint | number, maxDecimals = 2): string {
  const val = typeof stroops === "bigint" ? stroops : BigInt(stroops || 0);
  const negative = val < 0n;
  const abs = negative ? -val : val;
  const whole = abs / STROOPS_PER_USDC;
  const frac = (abs % STROOPS_PER_USDC).toString().padStart(USDC_DECIMALS, "0");
  const num = Number(`${whole}.${frac}`);
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: Math.max(2, maxDecimals),
  }).format(num);
  return `${negative ? "-" : ""}${formatted}`;
}

export function truncateAddress(addr: string, start = 5, end = 4): string {
  if (!addr || addr.length <= start + end + 3) return addr;
  return `${addr.slice(0, start)}…${addr.slice(-end)}`;
}

export function calcProgressPercent(contributed: string | bigint, target: string | bigint): number {
  const c = typeof contributed === "bigint" ? contributed : BigInt(contributed || 0);
  const t = typeof target === "bigint" ? target : BigInt(target || 0);
  if (t <= 0n) return 0;
  const pct = Number((c * 10000n) / t) / 100;
  return Math.min(100, Math.max(0, Math.round(pct * 10) / 10));
}

export function formatRelativeTime(unixSeconds: number): string {
  if (!unixSeconds) return "—";
  const diffSec = Math.floor(Date.now() / 1000) - unixSeconds;
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateTime(unixSeconds: number): string {
  if (!unixSeconds) return "No deadline";
  return new Date(unixSeconds * 1000).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatShortDate(unixSeconds: number): string {
  if (!unixSeconds) return "";
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

export function daysUntil(unixSeconds: number): number | null {
  if (!unixSeconds) return null;
  const diff = unixSeconds - Math.floor(Date.now() / 1000);
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86400);
}

/** Static Testnet estimate: 1 USDC ≈ 129 KES (matches handoff 730 USDC ≈ KES 94,170). */
export const TESTNET_KES_RATE = 129;

export function formatKesEstimate(stroops: string | bigint | number): string {
  const val = typeof stroops === "bigint" ? stroops : BigInt(stroops || 0);
  const usdc = Number(val) / 10_000_000;
  const kes = Math.round(usdc * TESTNET_KES_RATE);
  return `KES ${new Intl.NumberFormat("en-US").format(kes)}`;
}

export const POT_CATEGORIES = [
  "Rent",
  "Medical",
  "School Fees",
  "Emergency",
  "Household",
] as const;

export type PotCategory = (typeof POT_CATEGORIES)[number];
