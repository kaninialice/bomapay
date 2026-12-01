"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CircleX,
  Coins,
  ExternalLink,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import type { IndexedTransaction, TxActionType } from "@/lib/store";
import {
  contractExplorerUrl,
  STELLAR_CONFIG,
  txExplorerUrl,
} from "@/lib/config";
import { formatUsdc, truncateAddress } from "@/lib/format";

interface HealthPayload {
  status: string;
  latestLedger?: number;
  onChainPotCount?: number;
}

type ActionFilter = "All" | "Contributions" | "Releases" | "Refunds" | "Goals";

const FILTERS: ActionFilter[] = [
  "All",
  "Contributions",
  "Releases",
  "Refunds",
  "Goals",
];

function getTxPresentation(tx: IndexedTransaction) {
  const amt = tx.amountStroops ? formatUsdc(tx.amountStroops) : "";
  switch (tx.action as TxActionType) {
    case "contribute":
      return {
        label: "Contribution",
        Icon: ArrowDownLeft,
        bg: "#E4F1E9",
        fg: "#0F5132",
        amount: amt ? `+${amt}` : "+",
        amtColor: "#0F5132",
        group: "Contributions" as const,
      };
    case "release":
      return {
        label: "Released",
        Icon: ArrowUpRight,
        bg: "#E6EEF6",
        fg: "#2C5A82",
        amount: amt ? `−${amt}` : "−",
        amtColor: "#2C5A82",
        group: "Releases" as const,
      };
    case "refund":
      return {
        label: "Refund",
        Icon: RotateCcw,
        bg: "#FBF0DA",
        fg: "#8A5A0B",
        amount: amt ? `↺ ${amt}` : "↺",
        amtColor: "#8A5A0B",
        group: "Refunds" as const,
      };
    case "cancel":
      return {
        label: "Cancelled",
        Icon: CircleX,
        bg: "#F3EFE8",
        fg: "#57534E",
        amount: "—",
        amtColor: "#57534E",
        group: "Goals" as const,
      };
    case "create_pot":
      return {
        label: "Goal created",
        Icon: Plus,
        bg: "#F3EFE8",
        fg: "#141714",
        amount: amt ? `Target ${amt}` : "Created",
        amtColor: "#6F6A62",
        group: "Goals" as const,
      };
    case "faucet":
    default:
      return {
        label: "Test funds",
        Icon: Coins,
        bg: "#F3EFE8",
        fg: "#141714",
        amount: amt ? `+${amt}` : "+",
        amtColor: "#141714",
        group: "Faucet" as const,
      };
  }
}

function formatDayHeading(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "RECENT";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const shortDate = d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return sameDay ? `Today · ${shortDate}` : shortDate;
}

export default function ActivityPage() {
  const [txs, setTxs] = useState<IndexedTransaction[]>([]);
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [actionFilter, setActionFilter] = useState<ActionFilter>("All");

  const loadLedger = useCallback(async (reconcile = false) => {
    if (reconcile) setReconciling(true);
    else setLoading(true);
    try {
      const txPromise = fetch(
        `/api/transactions${reconcile ? "?reconcile=true" : ""}`,
        { cache: "no-store" }
      ).then(async (txRes) => {
        if (txRes.ok) {
          const d = (await txRes.json()) as { transactions: IndexedTransaction[] };
          setTxs(d.transactions || []);
        }
        setLoading(false);
      });

      const healthPromise = fetch("/api/health", { cache: "no-store" })
        .then(async (healthRes) => {
          if (healthRes.ok) {
            setHealth((await healthRes.json()) as HealthPayload);
          }
        })
        .catch(() => {});

      await Promise.all([txPromise, healthPromise]);
    } finally {
      setLoading(false);
      setReconciling(false);
    }
  }, []);

  useEffect(() => {
    void loadLedger(false);
  }, [loadLedger]);

  const totalContributedStroops = useMemo(() => {
    return txs
      .filter((t) => t.action === "contribute" && t.amountStroops)
      .reduce((acc, t) => acc + BigInt(t.amountStroops || "0"), 0n);
  }, [txs]);

  const filteredTxs = useMemo(() => {
    if (actionFilter === "All") return txs;
    return txs.filter((t) => getTxPresentation(t).group === actionFilter);
  }, [txs, actionFilter]);

  const groupedTxs = useMemo(() => {
    const groups: { heading: string; items: IndexedTransaction[] }[] = [];
    for (const tx of filteredTxs) {
      const heading = formatDayHeading(tx.timestamp);
      const last = groups[groups.length - 1];
      if (last && last.heading === heading) {
        last.items.push(tx);
      } else {
        groups.push({ heading, items: [tx] });
      }
    }
    return groups;
  }, [filteredTxs]);

  return (
    <div className="px-[20px] pt-[18px] pb-[120px]">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-display font-semibold text-[28px] tracking-[-0.8px] text-[#141714]">
            Ledger
          </h1>
          <div className="text-[13px] text-[#6F6A62]">
            Stellar Testnet
            {health?.latestLedger
              ? ` · ledger #${health.latestLedger.toLocaleString("en-US")}`
              : ""}
          </div>
        </div>
        <button
          type="button"
          disabled={reconciling}
          onClick={() => void loadLedger(true)}
          aria-label="Reconcile with Stellar Testnet"
          className="w-[44px] h-[44px] rounded-full bg-[#0F5132] hover:bg-[#146C43] active:scale-[0.96] disabled:opacity-60 text-white flex items-center justify-center shrink-0 transition-all"
        >
          <RefreshCw
            className={`w-[18px] h-[18px] ${reconciling ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {/* Stat Tiles */}
      <div className="grid grid-cols-2 gap-[10px] mt-[18px]">
        <div className="rounded-[20px] bg-white border border-[#E9E3D8] px-[16px] py-[14px]">
          <div className="font-display font-semibold text-[22px] text-[#141714]">
            {txs.length}
          </div>
          <div className="text-[12px] text-[#6F6A62]">verified transactions</div>
        </div>
        <div className="rounded-[20px] bg-white border border-[#E9E3D8] px-[16px] py-[14px]">
          <div className="font-display font-semibold text-[22px] text-[#141714]">
            {formatUsdc(totalContributedStroops)}
          </div>
          <div className="text-[12px] text-[#6F6A62]">USDC contributed</div>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="flex gap-[8px] overflow-x-auto no-scrollbar mt-[18px] -mx-[20px] px-[20px] pb-[2px]">
        {FILTERS.map((f) => {
          const active = actionFilter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setActionFilter(f)}
              aria-pressed={active}
              className={`flex-none h-[36px] px-[14px] rounded-[18px] flex items-center font-display font-medium text-[13px] border transition-colors ${
                active
                  ? "bg-[#141714] text-white border-[#141714]"
                  : "bg-white text-[#57534E] border-[#E9E3D8]"
              }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      {/* Day-Grouped Transactions */}
      {loading ? (
        <div className="mt-[20px] space-y-2.5 animate-pulse">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-[64px] rounded-[20px] bg-white border border-[#E9E3D8]"
            />
          ))}
        </div>
      ) : groupedTxs.length === 0 ? (
        <div className="mt-[20px] rounded-[22px] bg-white border border-[#E9E3D8] p-[20px] text-center text-[13px] text-[#6F6A62]">
          No {actionFilter.toLowerCase()} transactions recorded yet.
        </div>
      ) : (
        groupedTxs.map((group) => (
          <div key={group.heading}>
            <div className="font-display font-medium text-[12px] text-[#8A847B] tracking-[1px] uppercase mt-[20px] mb-[8px]">
              {group.heading}
            </div>
            <div className="rounded-[22px] bg-white border border-[#E9E3D8] overflow-hidden divide-y divide-[#EFEAE1]">
              {group.items.map((tx) => {
                const p = getTxPresentation(tx);
                const Icon = p.Icon;
                const title =
                  tx.potTitle ||
                  (tx.action === "faucet"
                    ? "Testnet USDC faucet"
                    : tx.potId
                    ? `Goal #${tx.potId}`
                    : "BomaPay transaction");
                const actorLabel =
                  tx.actorName || truncateAddress(tx.actor, 5, 4);

                return (
                  <a
                    key={tx.hash}
                    href={txExplorerUrl(tx.hash)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-[12px] px-[16px] py-[13px] hover:bg-[#FAF8F5] transition-colors"
                  >
                    <div
                      className="w-[40px] h-[40px] rounded-[13px] flex-none flex items-center justify-center"
                      style={{ backgroundColor: p.bg, color: p.fg }}
                    >
                      <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-display font-semibold text-[13px] text-[#141714] truncate">
                        {title}
                      </div>
                      <div className="text-[12px] text-[#6F6A62] truncate">
                        {p.label} · {actorLabel}
                      </div>
                    </div>
                    <div className="text-right flex-none">
                      <div
                        className="font-display font-semibold text-[13px]"
                        style={{ color: p.amtColor }}
                      >
                        {p.amount}
                      </div>
                      {tx.ledger && (
                        <div className="font-code text-[10px] text-[#8A847B]">
                          #{tx.ledger}
                        </div>
                      )}
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        ))
      )}

      {/* Contracts Section */}
      <div className="font-display font-medium text-[12px] text-[#8A847B] tracking-[1px] uppercase mt-[24px] mb-[8px]">
        Contracts
      </div>
      <div className="rounded-[22px] bg-white border border-[#E9E3D8] divide-y divide-[#EFEAE1]">
        <a
          href={contractExplorerUrl(STELLAR_CONFIG.potContractId)}
          target="_blank"
          rel="noreferrer"
          className="px-[16px] py-[14px] flex items-center gap-[12px] hover:bg-[#FAF8F5] transition-colors rounded-t-[22px]"
        >
          <ShieldCheck
            className="w-[18px] h-[18px] text-[#0F5132] shrink-0"
            aria-hidden="true"
          />
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-[13px] text-[#141714]">
              Goal contract
            </div>
            <div className="font-code text-[11px] text-[#8A847B]">
              {truncateAddress(STELLAR_CONFIG.potContractId, 8, 5)}
            </div>
          </div>
          <ExternalLink
            className="w-[15px] h-[15px] text-[#0F5132] shrink-0"
            aria-hidden="true"
          />
        </a>

        <a
          href={contractExplorerUrl(STELLAR_CONFIG.usdcContractId)}
          target="_blank"
          rel="noreferrer"
          className="px-[16px] py-[14px] flex items-center gap-[12px] hover:bg-[#FAF8F5] transition-colors rounded-b-[22px]"
        >
          <Coins
            className="w-[18px] h-[18px] text-[#0F5132] shrink-0"
            aria-hidden="true"
          />
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-[13px] text-[#141714]">
              Testnet USDC · SEP-41
            </div>
            <div className="font-code text-[11px] text-[#8A847B]">
              {truncateAddress(STELLAR_CONFIG.usdcContractId, 8, 5)}
            </div>
          </div>
          <ExternalLink
            className="w-[15px] h-[15px] text-[#0F5132] shrink-0"
            aria-hidden="true"
          />
        </a>
      </div>
    </div>
  );
}
