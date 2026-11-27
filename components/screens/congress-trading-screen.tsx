"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Landmark,
  TrendingUp,
  TrendingDown,
  ArrowRightLeft,
  AlertCircle,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface CongressTrade {
  politician: string;
  party: string;
  chamber: "House" | "Senate";
  ticker: string;
  action: "BUY" | "SELL" | "EXCHANGE";
  amount: string;
  date: string;
}

interface CongressApiResponse {
  trades?: CongressTrade[];
  isStale?: boolean;
  servedAt?: string;
  cachedAt?: string;
  error?: string;
}

const chamberTabs = ["All", "House", "Senate"] as const;
type ChamberFilter = (typeof chamberTabs)[number];

function formatDate(dateStr: string) {
  if (!dateStr) return "N/A";
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return dateStr;
  }
}

function formatTimestamp(iso: string | null | undefined) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function getPartyColor(party: string) {
  switch (party.toUpperCase()) {
    case "D":
      return { bg: "bg-blue-500/15", text: "text-blue-400", label: "DEM" };
    case "R":
      return { bg: "bg-red-500/15", text: "text-red-400", label: "REP" };
    case "I":
      return { bg: "bg-yellow-500/15", text: "text-yellow-400", label: "IND" };
    default:
      return { bg: "bg-white/10", text: "text-white/70", label: party };
  }
}

function getActionIcon(action: string) {
  switch (action) {
    case "BUY":
      return <TrendingUp size={14} />;
    case "SELL":
      return <TrendingDown size={14} />;
    default:
      return <ArrowRightLeft size={14} />;
  }
}

function getActionStyle(action: string) {
  switch (action) {
    case "BUY":
      return "bg-emerald-400/15 text-emerald-400";
    case "SELL":
      return "bg-red-400/15 text-red-400";
    default:
      return "bg-amber-400/15 text-amber-400";
  }
}

function SkeletonCard() {
  return (
    <div className="glassy rounded-2xl p-5 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-white/10" />
          <div>
            <div className="h-5 w-32 rounded bg-white/10 mb-1.5" />
            <div className="flex gap-2">
              <div className="h-4 w-12 rounded-md bg-white/10" />
              <div className="h-4 w-14 rounded-md bg-white/10" />
            </div>
          </div>
        </div>
        <div className="h-7 w-16 rounded-lg bg-white/10" />
      </div>
      <div className="flex gap-4 mt-3">
        <div className="h-4 w-16 rounded bg-white/10" />
        <div className="h-4 w-32 rounded bg-white/10" />
        <div className="h-4 w-24 rounded bg-white/10" />
      </div>
    </div>
  );
}

export function CongressTradingScreen({ onBack }: { onBack: () => void }) {
  const [trades, setTrades] = useState<CongressTrade[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStale, setIsStale] = useState(false);
  const [servedAt, setServedAt] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [chamberFilter, setChamberFilter] = useState<ChamberFilter>("All");
  const requestIdRef = useRef(0);

  const fetchTrades = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/signals/congress", { cache: "no-store" });
      const data: CongressApiResponse | CongressTrade[] | null = await res
        .json()
        .catch(() => null);

      if (requestIdRef.current !== reqId) return;

      if (!res.ok) {
        const message =
          data && !Array.isArray(data) && typeof data.error === "string" && data.error
            ? data.error
            : `Congressional trading disclosures are temporarily unavailable (HTTP ${res.status}).`;
        setTrades([]);
        setIsStale(false);
        setServedAt(
          data && !Array.isArray(data) && typeof data.servedAt === "string"
            ? data.servedAt
            : null
        );
        setCachedAt(null);
        setError(message);
        return;
      }

      if (Array.isArray(data)) {
        setTrades(data);
        setIsStale(false);
        setServedAt(null);
        setCachedAt(null);
      } else {
        setTrades(Array.isArray(data?.trades) ? data.trades : []);
        setIsStale(Boolean(data?.isStale));
        setServedAt(typeof data?.servedAt === "string" ? data.servedAt : null);
        setCachedAt(typeof data?.cachedAt === "string" ? data.cachedAt : null);
      }
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      console.error("Failed to fetch congressional trading disclosures:", err);
      setTrades([]);
      setIsStale(false);
      setServedAt(null);
      setCachedAt(null);
      setError("Unable to reach congressional trading disclosures right now. Please try again.");
    } finally {
      if (requestIdRef.current === reqId) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    // Scroll to top when this screen mounts
    const scrollContainer = document.querySelector('.app-scroll');
    if (scrollContainer) scrollContainer.scrollTop = 0;

    fetchTrades();
  }, [fetchTrades]);

  const filteredTrades =
    chamberFilter === "All"
      ? trades
      : trades.filter((t) => t.chamber === chamberFilter);

  const staleTimestamp = formatTimestamp(cachedAt ?? servedAt);
  const servedTimestamp = formatTimestamp(servedAt);

  return (
    <section className="min-h-screen bg-[#070A11] pb-24 pt-2">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6 px-1">
        <button
          onClick={onBack}
          className="p-2 rounded-xl hover:bg-white/10 transition-colors"
        >
          <ArrowLeft size={22} className="text-white" />
        </button>
        <h1 className="text-xl font-black uppercase tracking-[0.1em] text-white">
          Congress Trading
        </h1>
      </div>

      {/* Chamber Filter Tabs */}
      <div className="no-scrollbar -mx-3 mb-5 flex gap-2 overflow-x-auto px-3">
        {chamberTabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setChamberFilter(tab)}
            className={cn(
              "whitespace-nowrap rounded-2xl px-6 py-2.5 text-sm font-semibold transition",
              chamberFilter === tab
                ? "bg-vel-teal/20 text-white"
                : "bg-white/5 text-white/70 hover:bg-white/10"
            )}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Section Heading */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-5 px-1"
      >
        <h2 className="text-base font-semibold text-white/80">
          🏛️ Recent Congressional Trades
        </h2>
        <p className="text-xs text-white/40 mt-1">
          Financial disclosures from US House & Senate members
        </p>
      </motion.div>

      {/* Stale Cache Notice */}
      {!loading && !error && isStale && (
        <div
          data-testid="congress-stale-badge"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle size={14} className="shrink-0 text-amber-400" />
            <span>
              <span className="font-semibold text-amber-300">Data may be stale</span>
              {staleTimestamp && (
                <span className="text-amber-200/80">
                  {" · Last updated "}
                  {staleTimestamp}
                  {cachedAt && servedTimestamp && cachedAt !== servedAt
                    ? ` (served ${servedTimestamp})`
                    : ""}
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={fetchTrades}
            className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/20 transition cursor-pointer"
          >
            <RotateCcw size={11} />
            Refresh
          </button>
        </div>
      )}

      {/* Trade Cards */}
      <div className="space-y-3">
        {loading ? (
          <>
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </>
        ) : error ? (
          <div
            data-testid="congress-error-state"
            className="glassy rounded-2xl p-8 flex flex-col items-center justify-center text-center space-y-3"
          >
            <div className="h-11 w-11 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-400">
              <AlertCircle size={22} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                Congressional Trading Unavailable
              </p>
              <p className="text-xs text-white/55 max-w-sm mx-auto">{error}</p>
            </div>
            <button
              type="button"
              onClick={fetchTrades}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.12] transition cursor-pointer"
            >
              <RotateCcw size={13} />
              Retry
            </button>
          </div>
        ) : filteredTrades.length === 0 ? (
          <div className="py-16 text-center text-white/50">
            No {chamberFilter === "All" ? "" : `${chamberFilter} `}congressional trades found
          </div>
        ) : (
          filteredTrades.map((trade, index) => {
            const partyStyle = getPartyColor(trade.party);

            return (
              <motion.div
                key={`${trade.politician}-${trade.ticker}-${trade.date}-${index}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04, duration: 0.35 }}
                className="glassy rounded-2xl p-5"
              >
                {/* Top Row: Politician + Party + Action */}
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    {/* Avatar */}
                    <div className="h-11 w-11 rounded-xl bg-white/10 flex items-center justify-center">
                      <Landmark size={18} className="text-white/60" />
                    </div>
                    <div>
                      <p className="text-[15px] font-bold text-white leading-tight max-w-[200px] truncate">
                        {trade.politician}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1">
                        {/* Party Badge */}
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-md text-[10px] font-bold uppercase",
                            partyStyle.bg,
                            partyStyle.text
                          )}
                        >
                          {partyStyle.label}
                        </span>
                        {/* Chamber Badge */}
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-white/10 text-white/60">
                          {trade.chamber}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Action Badge */}
                  <span
                    className={cn(
                      "flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-bold uppercase tracking-wider",
                      getActionStyle(trade.action)
                    )}
                  >
                    {getActionIcon(trade.action)}
                    {trade.action}
                  </span>
                </div>

                {/* Details Row */}
                <div className="flex items-center gap-3 text-xs text-white/60 flex-wrap">
                  {/* Ticker */}
                  <a 
                    href={`https://finance.yahoo.com/quote/${trade.ticker}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-bold text-white tracking-wide hover:text-[#00D4FF] hover:underline cursor-pointer"
                  >
                    {trade.ticker}
                  </a>

                  <span className="text-white/20">•</span>

                  {/* Amount */}
                  <span className="text-white/50">{trade.amount}</span>

                  {/* Date */}
                  <span className="ml-auto text-white/40">
                    {formatDate(trade.date)}
                  </span>
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </section>
  );
}
