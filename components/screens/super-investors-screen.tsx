"use client";

import { useEffect, useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import useSWR from "swr";
import { ArrowLeft, Search, Info, ChevronRight, Flame, Clock, Filter, AlertTriangle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

/* ─────────────────── Types ─────────────────── */

type InvestorSummary = {
  name: string;
  person: string;
  cik: string;
  description: string;
  latestFilingDate: string | null;
  reportDate: string | null;
  quarter: string | null;
  has13FFiling: boolean;
};

type ConvictionAction = "New Position" | "Added" | "Reduced" | "Exited";

type ConvictionPlay = {
  rank: number;
  ticker: string | null;
  cusip: string;
  company: string;
  investorCount: number;
  investors: string[];
  action: ConvictionAction;
  quarter: string;
};

type NotableTrade = {
  investor: string;
  person: string;
  cik: string;
  ticker: string | null;
  cusip: string;
  company: string;
  action: ConvictionAction;
  sharesChange: number;
  currentShares: number;
  previousShares: number;
  reportedValue: number;
  previousValue: number;
  reportDate: string;
  filingDate: string;
  quarter: string;
  details: string;
  value: string;
};

type ApiResponse = {
  investors: InvestorSummary[];
  convictionPlays: {
    new: ConvictionPlay[];
    added: ConvictionPlay[];
    reduced: ConvictionPlay[];
    exited: ConvictionPlay[];
  };
  notableTrades: NotableTrade[];
  reportQuarter: string | null;
  reportDate: string | null;
  priorReportDate: string | null;
  filersCompared: number;
  source: string;
  fetchedAt?: string;
  error?: string;
};

/* ─────────────────── Constants ─────────────────── */

const CONVICTION_TABS = ["New", "Added", "Reduced", "Exited"] as const;
type ConvictionTab = (typeof CONVICTION_TABS)[number];

const TRADE_FILTERS = ["All", "New Position", "Added", "Reduced", "Exited"] as const;
type TradeFilter = (typeof TRADE_FILTERS)[number];

const RANK_ICONS = ["🥇", "🥈", "🥉"];

/* ─────────────────── Stagger Animations ─────────────────── */

const container = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const item = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const fetcher = async (url: string): Promise<ApiResponse> => {
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as Partial<ApiResponse>;
  if (!res.ok) {
    throw new Error(json.error || `Failed to load 13F filings (HTTP ${res.status})`);
  }
  return json as ApiResponse;
};

export function SuperInvestorsScreen({
  onBack,
  onViewProfile,
}: {
  onBack: () => void;
  onViewProfile: (cik: string) => void;
}) {
  const { data, error, isValidating, mutate } = useSWR<ApiResponse>(
    "/api/signals/super-investors",
    fetcher,
    { revalidateOnFocus: false }
  );
  const loading = !data && !error;

  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<ConvictionTab>("New");
  const [tradeFilter, setTradeFilter] = useState<TradeFilter>("All");
  const [showAllTrades, setShowAllTrades] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  useEffect(() => {
    const scrollContainer = document.querySelector(".app-scroll");
    if (scrollContainer) scrollContainer.scrollTop = 0;
  }, []);

  const filteredInvestors = useMemo(() => {
    if (!data?.investors) return [];
    if (!searchQuery.trim()) return data.investors;
    const q = searchQuery.toLowerCase();
    return data.investors.filter(
      (inv) => inv.name.toLowerCase().includes(q) || inv.person.toLowerCase().includes(q)
    );
  }, [data?.investors, searchQuery]);

  const convictionPlays = data?.convictionPlays;
  const activeConvictionPlays = useMemo(() => {
    if (!convictionPlays) return [];
    const key = activeTab.toLowerCase() as keyof ApiResponse["convictionPlays"];
    return convictionPlays[key] || [];
  }, [convictionPlays, activeTab]);

  const filteredNotableTrades = useMemo(() => {
    const trades = data?.notableTrades ?? [];
    if (tradeFilter === "All") return trades;
    return trades.filter((t) => t.action === tradeFilter);
  }, [data?.notableTrades, tradeFilter]);

  const visibleNotableTrades = useMemo(() => {
    return showAllTrades ? filteredNotableTrades : filteredNotableTrades.slice(0, 6);
  }, [filteredNotableTrades, showAllTrades]);

  const handleInvestorClick = (name: string) => {
    const investor = data?.investors.find(
      (inv) =>
        inv.person.toLowerCase().includes(name.toLowerCase()) ||
        name.toLowerCase().includes(inv.person.toLowerCase()) ||
        inv.name.toLowerCase().includes(name.toLowerCase()) ||
        name.toLowerCase().includes(inv.name.toLowerCase())
    );
    if (investor?.cik) {
      onViewProfile(investor.cik);
    }
  };

  const cycleTradeFilter = () => {
    const idx = TRADE_FILTERS.indexOf(tradeFilter);
    setTradeFilter(TRADE_FILTERS[(idx + 1) % TRADE_FILTERS.length]);
    setShowAllTrades(false);
  };

  if (loading) {
    return (
      <section className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            <div className="w-12 h-12 rounded-full border-2 border-white/10 border-t-[#00D4FF] animate-spin" />
            <div
              className="absolute inset-0 w-12 h-12 rounded-full border-2 border-transparent border-b-emerald-400/40 animate-spin"
              style={{ animationDirection: "reverse", animationDuration: "1.5s" }}
            />
          </div>
          <p className="text-white/40 text-sm tracking-wide">Loading SEC EDGAR 13F filings...</p>
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="pb-8 pt-1 space-y-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors"
          >
            <ArrowLeft size={20} className="text-white" />
          </button>
          <h1 className="text-lg font-black uppercase tracking-[0.1em] text-white">
            Super Investors
          </h1>
        </div>

        <div className="glassy rounded-2xl p-6 text-center space-y-4">
          <AlertTriangle size={28} className="text-amber-400 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-sm font-bold text-white">
              SEC 13F Filings Unavailable
            </h2>
            <p className="text-xs text-white/50">
              {error?.message || "Unable to fetch super investor holdings from SEC EDGAR right now."}
            </p>
          </div>
          <button
            onClick={() => mutate()}
            disabled={isValidating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00D4FF]/15 text-[#00D4FF] hover:bg-[#00D4FF]/25 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={isValidating ? "animate-spin" : ""} />
            {isValidating ? "Retrying..." : "Retry"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <motion.section
      variants={container}
      initial="hidden"
      animate="show"
      className="pb-8 pt-1 space-y-5"
    >
      {/* ─── Header ─── */}
      <motion.div variants={item} className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 rounded-xl hover:bg-white/10 transition-colors"
          >
            <ArrowLeft size={20} className="text-white" />
          </button>
          <h1 className="text-lg font-black uppercase tracking-[0.1em] text-white">
            Super Investors
          </h1>
        </div>
        <button
          onClick={() => setShowInfo(!showInfo)}
          className="p-2 rounded-xl hover:bg-white/10 transition-colors"
        >
          <Info size={18} className="text-white/60" />
        </button>
      </motion.div>

      {/* Info Tooltip */}
      <AnimatePresence>
        {showInfo && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="glassy rounded-2xl p-4 text-sm text-white/60 leading-relaxed">
              Track quarterly US equity holdings and quarter-over-quarter position changes directly from official SEC Form 13F-HR filings on SEC EDGAR.
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ─── Search Bar ─── */}
      <motion.div variants={item} className="relative z-50">
        <div className="relative">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30" />
          <input
            type="text"
            placeholder="Search super investors..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-2xl pl-11 pr-4 py-3.5 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-[#00D4FF]/40 transition-colors"
          />
        </div>

        {/* Search Auto-Suggest Dropdown */}
        <AnimatePresence>
          {searchQuery.trim().length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.95 }}
              className="absolute top-full left-0 right-0 mt-2 bg-[#0d121f]/95 backdrop-blur-xl border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden z-50"
            >
              {filteredInvestors.length > 0 ? (
                <div className="max-h-[300px] overflow-y-auto no-scrollbar py-2">
                  {filteredInvestors.map((inv) => (
                    <button
                      key={inv.cik}
                      onClick={() => {
                        setSearchQuery("");
                        onViewProfile(inv.cik);
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-white/[0.05] transition-colors flex items-center justify-between group"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white group-hover:text-[#00D4FF] transition-colors">
                          {inv.person}
                        </p>
                        <p className="text-[11px] text-white/40">{inv.name}</p>
                      </div>
                      <ChevronRight size={14} className="text-white/20 group-hover:text-[#00D4FF]/60" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-4 text-center text-sm text-white/40">
                  No investors found.
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ─── Popular Investors (Horizontal Scroll) ─── */}
      <motion.div variants={item}>
        <h2 className="text-[11px] font-black uppercase tracking-[0.1em] text-white/60 mb-3 px-1">
          Popular Investors
        </h2>
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-1 px-1">
          {filteredInvestors.map((investor, i) => (
            <motion.button
              key={investor.cik}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => onViewProfile(investor.cik)}
              className="flex-shrink-0 w-[200px] glassy rounded-2xl p-4 text-left hover:border-[#00D4FF]/30 transition-all group"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#00D4FF]/20 to-emerald-400/20 flex items-center justify-center text-[15px] font-bold text-white/90 ring-1 ring-white/10">
                  {investor.person
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{investor.person}</p>
                  <p className="text-[11px] text-white/40 truncate">{investor.name}</p>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium text-white/30 uppercase tracking-wider">
                  {investor.quarter ?? "No 13F"}
                </span>
                <ChevronRight
                  size={14}
                  className="text-white/20 group-hover:text-[#00D4FF]/60 transition-colors"
                />
              </div>
            </motion.button>
          ))}
        </div>
      </motion.div>

      {/* ─── Top Conviction Plays (SEC 13F Quarter-over-Quarter) ─── */}
      <motion.div variants={item} className="glassy rounded-2xl p-5">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-2">
            <Flame size={16} className="text-yellow-500" />
            <h2 className="text-[11px] font-black uppercase tracking-[0.1em] text-white/80">
              Top 13F Conviction Plays
            </h2>
          </div>
          {data.reportQuarter && (
            <span className="text-[10px] font-medium text-white/40 bg-white/5 px-2.5 py-1 rounded-full">
              {data.reportQuarter}
            </span>
          )}
        </div>
        {data.filersCompared > 0 && data.priorReportDate && data.reportDate && (
          <p className="text-[10px] text-white/35 mb-4">
            Across {data.filersCompared} SEC 13F-HR filers ({data.priorReportDate} → {data.reportDate})
          </p>
        )}

        {/* Tabs */}
        <div className="flex gap-1.5 mb-5 bg-white/[0.03] rounded-xl p-1">
          {CONVICTION_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "flex-1 text-[11px] font-bold uppercase tracking-wider py-2 rounded-lg transition-all duration-200",
                activeTab === tab
                  ? "bg-white/10 text-white shadow-sm"
                  : "text-white/40 hover:text-white/60"
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Plays */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="space-y-3"
          >
            {activeConvictionPlays.length === 0 ? (
              <div className="p-4 text-center text-xs text-white/40">
                No {activeTab.toLowerCase()} positions reported for {data.reportQuarter ?? "this period"}.
              </div>
            ) : (
              activeConvictionPlays.map((play, i) => (
                <div
                  key={`${play.cusip}-${i}`}
                  className="flex gap-3 items-start p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] transition-colors"
                >
                  <span className="text-xl mt-0.5 flex-shrink-0">
                    {RANK_ICONS[i] || `#${i + 1}`}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-base font-bold text-white truncate">
                        {play.ticker || play.company}
                      </span>
                      <span className="text-xs text-white/40 truncate">
                        {play.ticker ? play.company : `CUSIP ${play.cusip}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/50 mb-1.5">
                      {play.investorCount} investor{play.investorCount !== 1 ? "s" : ""}{" "}
                      {activeTab === "New"
                        ? "opened new positions"
                        : activeTab === "Added"
                          ? "increased positions"
                          : activeTab === "Reduced"
                            ? "reduced positions"
                            : "fully exited"}
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {play.investors.slice(0, 4).map((name) => {
                        const isClickable = !!data?.investors.find(
                          (inv) => inv.person.includes(name) || name.includes(inv.person)
                        );
                        return (
                          <button
                            key={name}
                            onClick={() => handleInvestorClick(name)}
                            className={cn(
                              "text-[9px] px-2 py-0.5 rounded-full font-medium transition-colors",
                              isClickable
                                ? "bg-[#00D4FF]/10 text-[#00D4FF] hover:bg-[#00D4FF]/20"
                                : "bg-white/[0.06] text-white/50 cursor-default"
                            )}
                          >
                            {name}
                          </button>
                        );
                      })}
                      {play.investors.length > 4 && (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-white/[0.06] text-white/40">
                          +{play.investors.length - 4}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </motion.div>
        </AnimatePresence>
      </motion.div>

      {/* ─── Latest Notable 13F Moves ─── */}
      {data?.notableTrades && data.notableTrades.length > 0 && (
        <motion.div variants={item} className="p-1 mt-6 mb-2">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-white/80" />
              <h2 className="text-[13px] font-medium text-white/90">
                Latest 13F Position Changes
              </h2>
            </div>
            <button
              onClick={cycleTradeFilter}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] transition-colors"
            >
              <span className="text-[11px] font-semibold text-white">{tradeFilter}</span>
              <Filter size={12} className="text-white/60" />
            </button>
          </div>
          <div className="space-y-3">
            {visibleNotableTrades.map((trade, i) => (
              <button
                key={`${trade.cik}-${trade.cusip}-${i}`}
                onClick={() => onViewProfile(trade.cik)}
                className="w-full text-left p-4 rounded-xl transition-colors border border-white/[0.04] bg-white/[0.02] hover:bg-white/[0.05] hover:border-white/[0.1] cursor-pointer"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <p className="text-[13px] font-medium text-white hover:text-[#00D4FF]">
                      {trade.investor}
                    </p>
                    <p className="text-[10px] text-white/35">
                      {trade.person} • Filed {trade.filingDate}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border",
                      trade.action === "New Position"
                        ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                        : trade.action === "Added"
                          ? "bg-[#00D4FF]/10 text-[#00D4FF] border-[#00D4FF]/20"
                          : trade.action === "Exited"
                            ? "bg-red-500/10 text-red-400 border-red-500/20"
                            : "bg-yellow-500/10 text-yellow-400 border-yellow-500/20"
                    )}
                  >
                    {trade.action}
                  </span>
                </div>
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-5 h-5 rounded bg-white/10 flex items-center justify-center text-[10px] font-bold text-white/80">
                    {(trade.ticker || trade.company).slice(0, 1)}
                  </div>
                  <span className="text-[13px] font-bold text-white/90">
                    {trade.ticker || trade.company}
                  </span>
                  {trade.ticker && (
                    <span className="text-[11px] text-white/40 truncate">{trade.company}</span>
                  )}
                </div>
                <div className="flex items-end justify-between mt-2 gap-2">
                  <p className="text-[11px] text-white/45">{trade.details}</p>
                  <p className="text-[13px] font-bold text-white flex-shrink-0">{trade.value}</p>
                </div>
              </button>
            ))}
          </div>
          {filteredNotableTrades.length > 6 && (
            <button
              onClick={() => setShowAllTrades((prev) => !prev)}
              className="w-full mt-4 py-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.05] transition-colors text-[13px] font-semibold text-white/80"
            >
              {showAllTrades ? "Show Less" : `See More (${filteredNotableTrades.length - 6} more)`}
            </button>
          )}
        </motion.div>
      )}
    </motion.section>
  );
}
