// components/screens/portfolio-screen.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Cell, Pie, PieChart as RechartsPieChart, ResponsiveContainer } from "recharts";
import {
  AlertCircle,
  AlertTriangle,
  Bot,
  Check,
  Clock,
  Edit2,
  LogIn,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from "lucide-react";
import { OrbLoader } from "@/components/ui/orb-loader";
import { BuiPortfolioAnalytics } from "@/components/ui/bui-portfolio-analytics";
import { BuiRecordsTable, HoldingRow } from "@/components/ui/bui-records-table";
import { cn, formatCurrency } from "@/lib/utils";
import { createClient } from "@/utils/supabase/client";
import { isGuestUser } from "@/lib/guest";
import { DEMO_PORTFOLIO_HOLDINGS } from "@/lib/demo-portfolio";
import { signOutAndRedirectToLogin } from "@/components/app-shell";
import { useRouter } from "next/navigation";
import { useSWRConfig } from "swr";

// Expanded local index to prevent rate-limiting on keystrokes
const TICKER_INDEX = [
  { symbol: "NVDA", name: "Nvidia Corp" }, { symbol: "AAPL", name: "Apple Inc" },
  { symbol: "MSFT", name: "Microsoft" }, { symbol: "TSLA", name: "Tesla Inc" },
  { symbol: "AMZN", name: "Amazon" }, { symbol: "META", name: "Meta Platforms" },
  { symbol: "GOOGL", name: "Alphabet Inc" }, { symbol: "AMD", name: "Advanced Micro Devices" },
  { symbol: "COIN", name: "Coinbase" }, { symbol: "PLTR", name: "Palantir" },
  { symbol: "CRWD", name: "CrowdStrike" }, { symbol: "SMCI", name: "Super Micro Computer" }
];

type HoldingRecord = {
  id?: string;
  symbol: string;
  name: string;
  shares: number;
  purchasePrice: number;
};

type QuoteEntry = {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  source?: "finnhub" | "yahoo" | "unavailable";
};

type AnalyzedHolding = HoldingRecord & {
  costBasis: number;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  value: number | null;
  dayChange: number | null;
  totalReturn: number | null;
  totalReturnPercent: number | null;
  isQuoteAvailable: boolean;
  isPendingQuote: boolean;
  quoteSource: string;
};

function clampNumber(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function formatQuoteTimestamp(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return value;
  }
}

function PortfolioLoadingSkeleton() {
  return (
    <section className="pb-5 pt-2" data-testid="portfolio-loading-skeleton">
      <div className="mb-4 px-2 animate-pulse">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2.5">
            <p className="text-xs font-black uppercase tracking-widest text-white/60">PORTFOLIO</p>
            <div className="h-10 w-44 rounded-xl bg-white/10" />
            <div className="flex flex-wrap gap-2">
              <div className="h-6 w-28 rounded-full bg-white/10" />
              <div className="h-6 w-32 rounded-full bg-white/10" />
            </div>
            <div className="h-4 w-48 rounded bg-white/[0.07]" />
          </div>
          <div className="flex flex-none items-center gap-2">
            <div className="hidden h-9 w-40 rounded-full bg-white/10 sm:block" />
            <div className="h-9 w-9 rounded-full bg-white/10" />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {["Holdings", "Risk", "Largest"].map((label) => (
            <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 space-y-2">
              <div className="h-4 w-4 rounded bg-white/10" />
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">{label}</p>
              <div className="h-6 w-14 rounded bg-white/10" />
            </div>
          ))}
        </div>
      </div>

      <div className="px-1 animate-pulse">
        <div className="mb-3 flex items-center justify-between px-1">
          <div className="h-4 w-36 rounded bg-white/10" />
          <div className="h-8 w-44 rounded-xl bg-white/[0.06]" />
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="h-7 w-48 rounded-xl bg-white/[0.06]" />
            <div className="h-7 w-40 rounded-xl bg-white/[0.06]" />
          </div>
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-4 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="h-4 w-12 rounded bg-white/10" />
                <div className="h-3.5 w-24 rounded bg-white/[0.07]" />
              </div>
              <div className="flex items-center gap-4">
                <div className="h-4 w-16 rounded bg-white/10" />
                <div className="h-4 w-16 rounded bg-white/[0.07]" />
                <div className="h-4 w-24 rounded bg-white/10" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 px-1 animate-pulse">
        <div className="h-44 rounded-2xl border border-white/10 bg-[#091122]/90" />
      </div>
    </section>
  );
}

export function PortfolioScreen({
  onViewStock,
  onAnalyzePortfolio,
  onGuestSignUp,
}: {
  onViewStock?: (symbol: string) => void;
  onAnalyzePortfolio?: () => void;
  onGuestSignUp?: () => void;
}) {
  const [holdings, setHoldings] = useState<HoldingRecord[]>([]);
  const [holdingsError, setHoldingsError] = useState<string | null>(null);
  const [quotes, setQuotes] = useState<Record<string, QuoteEntry>>({});
  const [quotesPartial, setQuotesPartial] = useState(false);
  const [quotesFetchedAt, setQuotesFetchedAt] = useState<string | null>(null);
  const [quotesError, setQuotesError] = useState<string | null>(null);
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [fetchedForSymbolsKey, setFetchedForSymbolsKey] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const [sp500ChangePercent, setSp500ChangePercent] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [isGuest, setIsGuest] = useState(false);

  // Edit Mode & Autocomplete State
  const [isEditing, setIsEditing] = useState(false);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [newSymbol, setNewSymbol] = useState("");
  const [newShares, setNewShares] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [searchResults, setSearchResults] = useState<typeof TICKER_INDEX>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const quoteRequestIdRef = useRef(0);
  const supabase = useMemo(() => createClient(), []);
  const { mutate, cache } = useSWRConfig();
  const router = useRouter();

  const handleGuestSignUp = useCallback(() => {
    if (onGuestSignUp) {
      onGuestSignUp();
      return;
    }
    void signOutAndRedirectToLogin(supabase, { mutate, cache }, "/login?mode=signup");
  }, [onGuestSignUp, supabase, mutate, cache]);

  // 1. Fetch Session & Holdings from Supabase (or sample demo portfolio for guests)
  const loadPortfolio = useCallback(async () => {
    setLoading(true);
    setHoldingsError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        setUser(null);
        setIsGuest(false);
        setHoldings([]);
        setLoading(false);
        return;
      }

      setUser(session.user);
      const guestSession = isGuestUser(session.user);
      setIsGuest(guestSession);

      if (guestSession) {
        setIsEditing(false);
        setHoldings(
          DEMO_PORTFOLIO_HOLDINGS.map((h) => ({
            id: h.id,
            symbol: h.symbol,
            name: h.name,
            shares: h.shares,
            purchasePrice: h.purchasePrice,
          }))
        );
        setLoading(false);
        return;
      }

      const { data, error } = await supabase
        .from("holdings")
        .select("*")
        .order("created_at", { ascending: true });

      if (error) {
        console.error("Failed to fetch portfolio holdings:", error);
        setHoldingsError("Unable to load your saved holdings right now.");
        setLoading(false);
        return;
      }

      if (data) {
        const mapped = data.map((row) => ({
          id: row.id,
          symbol: String(row.symbol || "").trim().toUpperCase(),
          name: row.name,
          shares: Number(row.shares),
          purchasePrice: Number(row.purchase_price),
        }));
        setHoldings(mapped);
      } else {
        setHoldings([]);
      }
    } catch (err) {
      console.error("Unexpected error loading portfolio holdings:", err);
      setHoldingsError("Unable to load your saved holdings right now.");
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadPortfolio();
  }, [loadPortfolio]);

  const symbolsKey = useMemo(
    () =>
      Array.from(
        new Set(holdings.map((h) => h.symbol.trim().toUpperCase()).filter(Boolean))
      )
        .sort()
        .join(","),
    [holdings]
  );

  // 2. Fetch Live Quotes whenever holdings symbols change or user triggers refresh
  useEffect(() => {
    if (!symbolsKey) {
      quoteRequestIdRef.current += 1;
      setQuotes({});
      setQuotesPartial(false);
      setQuotesFetchedAt(null);
      setQuotesError(null);
      setQuotesLoading(false);
      setFetchedForSymbolsKey(null);
      return;
    }

    const reqId = ++quoteRequestIdRef.current;
    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 10_000);

    setQuotesLoading(true);
    setQuotesError(null);

    fetch(`/api/portfolio?symbols=${encodeURIComponent(symbolsKey)}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (quoteRequestIdRef.current !== reqId) return;

        if (!res.ok || (data?.error && !data?.quotes)) {
          const errMessage =
            typeof data?.error === "string" && data.error.trim().length > 0
              ? data.error
              : "Live quote providers are temporarily unavailable.";
          console.error("Portfolio quotes API failed:", res.status, errMessage);
          setQuotes({});
          setQuotesPartial(false);
          setQuotesFetchedAt(null);
          setQuotesError(errMessage);
          return;
        }

        const nextQuotes: Record<string, QuoteEntry> =
          data?.quotes && typeof data.quotes === "object" ? data.quotes : {};
        setQuotes(nextQuotes);
        setQuotesPartial(Boolean(data?.partial));
        setQuotesFetchedAt(typeof data?.fetchedAt === "string" ? data.fetchedAt : null);
        setQuotesError(null);
      })
      .catch((err) => {
        if (quoteRequestIdRef.current !== reqId) return;
        if (err?.name === "AbortError" && !timedOut) return;

        console.error("Failed to fetch portfolio quotes:", err);
        setQuotes({});
        setQuotesPartial(false);
        setQuotesFetchedAt(null);
        setQuotesError(
          timedOut
            ? "Request timed out while fetching live portfolio quotes."
            : "Live quote providers are temporarily unavailable."
        );
      })
      .finally(() => {
        clearTimeout(timeoutId);
        if (quoteRequestIdRef.current !== reqId) return;
        setQuotesLoading(false);
        setFetchedForSymbolsKey(symbolsKey);
      });

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [symbolsKey, refreshCounter]);

  const handleRefreshQuotes = useCallback(() => {
    if (!symbolsKey || quotesLoading) return;
    setRefreshCounter((prev) => prev + 1);
  }, [symbolsKey, quotesLoading]);

  useEffect(() => {
    fetch("/api/dashboard/indicators")
      .then((res) => res.json())
      .then((data) => {
        const change = data?.sp500?.changePercent;
        if (typeof change === "number" && Number.isFinite(change)) {
          setSp500ChangePercent(change);
        }
      })
      .catch(() => undefined);
  }, []);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Dynamic Ticker Auto-complete logic from live search API
  const handleSymbolChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.toUpperCase();
    setNewSymbol(val);
    if (val.length > 0) {
      fetch(`/api/search?q=${encodeURIComponent(val)}`)
        .then((res) => res.json())
        .then((data) => {
          const list = data?.results || [];
          setSearchResults(
            list.slice(0, 6).map((item: any) => ({
              symbol: item.symbol || item.displaySymbol,
              name: item.description || item.symbol,
            }))
          );
        })
        .catch(() => undefined);
      setShowDropdown(true);
    } else {
      setShowDropdown(false);
    }
  };

  const selectTicker = (ticker: typeof TICKER_INDEX[0]) => {
    setNewSymbol(ticker.symbol);
    setShowDropdown(false);
  };

  const portfolioStats = useMemo(() => {
    let totalValue = 0;
    let dayChangeValue = 0;
    let totalPricedCost = 0;
    let totalUnpricedCost = 0;

    const allHoldings: AnalyzedHolding[] = holdings.map((h) => {
      const sym = h.symbol.trim().toUpperCase();
      const quote = quotes[sym] ?? quotes[h.symbol];
      const rawPrice = quote ? Number(quote.price) : NaN;
      const hasValidQuote = Boolean(
        quote &&
          quote.source !== "unavailable" &&
          Number.isFinite(rawPrice) &&
          rawPrice > 0
      );

      const safePurchasePrice =
        Number.isFinite(h.purchasePrice) && h.purchasePrice > 0 ? h.purchasePrice : 0;
      const costBasis = h.shares * safePurchasePrice;

      if (!hasValidQuote) {
        totalUnpricedCost += costBasis;
        return {
          ...h,
          costBasis,
          price: null,
          change: null,
          changePercent: null,
          value: null,
          dayChange: null,
          totalReturn: null,
          totalReturnPercent: null,
          isQuoteAvailable: false,
          isPendingQuote: quotesLoading && !quotesError,
          quoteSource: quote?.source ?? "unavailable",
        };
      }

      const livePrice = rawPrice;
      const change = Number.isFinite(Number(quote.change)) ? Number(quote.change) : 0;
      const changePercent = Number.isFinite(Number(quote.changePercent))
        ? Number(quote.changePercent)
        : 0;
      const value = h.shares * livePrice;
      const dayChange = h.shares * change;
      const totalReturn = value - costBasis;
      const totalReturnPercent = costBasis > 0 ? (totalReturn / costBasis) * 100 : 0;

      totalValue += value;
      dayChangeValue += dayChange;
      totalPricedCost += costBasis;

      return {
        ...h,
        costBasis,
        price: livePrice,
        change,
        changePercent,
        value,
        dayChange,
        totalReturn,
        totalReturnPercent,
        isQuoteAvailable: true,
        isPendingQuote: false,
        quoteSource: quote.source ?? "live",
      };
    });

    const pricedHoldings = allHoldings
      .filter(
        (h): h is AnalyzedHolding & {
          price: number;
          change: number;
          changePercent: number;
          value: number;
          dayChange: number;
          totalReturn: number;
          totalReturnPercent: number;
        } => h.isQuoteAvailable && h.value !== null && h.price !== null
      )
      .sort((a, b) => b.value - a.value);

    const unavailableHoldings = allHoldings.filter((h) => !h.isQuoteAvailable);
    const totalRecordedCost = totalPricedCost + totalUnpricedCost;

    const hasPricedHoldings = pricedHoldings.length > 0;
    const prevTotalValue = totalValue - dayChangeValue;
    const dayChangePercent =
      hasPricedHoldings && prevTotalValue > 0 ? (dayChangeValue / prevTotalValue) * 100 : null;
    const allTimeReturn = hasPricedHoldings ? totalValue - totalPricedCost : null;
    const allTimePercent =
      hasPricedHoldings && totalPricedCost > 0 && allTimeReturn !== null
        ? (allTimeReturn / totalPricedCost) * 100
        : null;

    return {
      totalValue,
      totalPricedCost,
      totalUnpricedCost,
      totalRecordedCost,
      dayChangePercent,
      allTimeReturn,
      allTimePercent,
      pricedHoldings,
      unavailableHoldings,
      allHoldings,
    };
  }, [holdings, quotes, quotesLoading, quotesError]);

  const tableHoldings: HoldingRow[] = useMemo(() => {
    return portfolioStats.pricedHoldings.map((h) => ({
      id: h.id,
      symbol: h.symbol,
      name: h.name,
      shares: h.shares,
      purchasePrice: h.purchasePrice,
      currentPrice: h.price,
      value: h.value,
      totalCost: h.costBasis,
      totalReturn: h.totalReturn,
      totalReturnPercent: h.totalReturnPercent,
    }));
  }, [portfolioStats.pricedHoldings]);

  const pulseMetrics = useMemo(() => {
    const priced = portfolioStats.pricedHoldings;
    const totalValue = portfolioStats.totalValue;
    if (priced.length === 0 || totalValue <= 0) {
      return null;
    }

    const maxWeight = Math.max(...priced.map((holding) => (holding.value / totalValue) * 100), 0);

    const dailyMove = priced.reduce((acc, holding) => {
      const weight = holding.value / totalValue;
      return acc + Math.abs(holding.changePercent || 0) * weight;
    }, 0);

    const annualizedVolatility = dailyMove * Math.sqrt(252);
    const dayPct = portfolioStats.dayChangePercent ?? 0;
    const allTimePct = portfolioStats.allTimePercent ?? 0;
    const annualizedReturn = dayPct * 252;
    const sharpeRatio = annualizedVolatility > 0 ? annualizedReturn / annualizedVolatility : 0;

    const betaEstimate =
      typeof sp500ChangePercent === "number" &&
      Number.isFinite(sp500ChangePercent) &&
      Math.abs(sp500ChangePercent) > 0.01
        ? dayPct / sp500ChangePercent
        : null;

    const concentrationRisk = maxWeight * 0.55;
    const volatilityRisk = clampNumber(annualizedVolatility, 0, 80) * 0.45;
    const betaRisk = betaEstimate === null ? 0 : Math.max(0, Math.abs(betaEstimate) - 1) * 10;
    const drawdownPenalty = allTimePct < 0 ? Math.min(Math.abs(allTimePct), 20) : 0;

    const riskScore = Math.round(
      clampNumber(concentrationRisk + volatilityRisk + betaRisk + drawdownPenalty, 5, 95)
    );

    return {
      riskScore,
      rows: [
        {
          label: "Volatility",
          value: `${annualizedVolatility.toFixed(2)}%`,
          percent: clampNumber((annualizedVolatility / 60) * 100, 0, 100),
        },
        {
          label: "Sharpe Ratio",
          value: Number.isFinite(sharpeRatio) ? sharpeRatio.toFixed(2) : "0.00",
          percent: clampNumber(((sharpeRatio + 1) / 4) * 100, 0, 100),
        },
        {
          label: "Beta",
          value: betaEstimate === null ? "N/A" : betaEstimate.toFixed(2),
          percent: betaEstimate === null ? 0 : clampNumber((Math.abs(betaEstimate) / 2) * 100, 0, 100),
        },
      ],
    };
  }, [portfolioStats, sp500ChangePercent]);

  const institutionalRiskMetrics = useMemo(() => {
    const total = portfolioStats.totalValue;
    const priced = portfolioStats.pricedHoldings;
    if (total <= 0 || priced.length === 0 || !pulseMetrics) return null;

    const colors = ["#00CED1", "#3B82F6", "#8B5CF6", "#10B981", "#F59E0B", "#EF4444", "#EC4899"];
    const topHoldings = priced.slice(0, 5);
    const otherHoldings = priced.slice(5);
    const otherValue = otherHoldings.reduce((sum, h) => sum + h.value, 0);

    const sectorAllocation = topHoldings.map((h, i) => ({
      sector: h.symbol,
      percentage: Math.round((h.value / total) * 100),
      color: colors[i % colors.length],
    }));

    if (otherValue > 0) {
      sectorAllocation.push({
        sector: "Other",
        percentage: Math.max(1, Math.round((otherValue / total) * 100)),
        color: "#6B7280",
      });
    }

    const sharpeStr = pulseMetrics.rows.find((r) => r.label === "Sharpe Ratio")?.value;
    const sharpeRatio = sharpeStr && sharpeStr !== "N/A" ? parseFloat(sharpeStr) : 1.2;
    const volStr = pulseMetrics.rows.find((r) => r.label === "Volatility")?.value;
    const vol = volStr ? parseFloat(volStr) / 100 : 0.18;
    const betaStr = pulseMetrics.rows.find((r) => r.label === "Beta")?.value;
    const betaVsSP500 = betaStr && betaStr !== "N/A" ? parseFloat(betaStr) : 1.0;
    const dayPct = portfolioStats.dayChangePercent ?? 0;
    const allTimePct = portfolioStats.allTimePercent ?? 0;

    const monteCarloProjections = [
      {
        year: "Year 1",
        pessimistic: Math.round(total * Math.max(0.3, 1 - vol * 0.9)),
        expected: Math.round(total * 1.09),
        optimistic: Math.round(total * (1 + vol * 1.2 + 0.05)),
      },
      {
        year: "Year 2",
        pessimistic: Math.round(total * Math.max(0.15, Math.pow(1 - vol * 0.9, 2))),
        expected: Math.round(total * Math.pow(1.09, 2)),
        optimistic: Math.round(total * Math.pow(1 + vol * 1.2 + 0.05, 2)),
      },
      {
        year: "Year 3",
        pessimistic: Math.round(total * Math.max(0.1, Math.pow(1 - vol * 0.9, 3))),
        expected: Math.round(total * Math.pow(1.09, 3)),
        optimistic: Math.round(total * Math.pow(1 + vol * 1.2 + 0.05, 3)),
      },
    ];

    return {
      totalValue: total,
      dailyReturnPercent: dayPct,
      sharpeRatio: Number.isFinite(sharpeRatio) ? Number(sharpeRatio.toFixed(2)) : 1.0,
      valueAtRisk95: Number((1.65 * (vol / Math.sqrt(252)) * 100).toFixed(2)),
      maxHistoricalDrawdown: Math.abs(Number(allTimePct.toFixed(1))),
      betaVsSP500: Number.isFinite(betaVsSP500) ? Number(betaVsSP500.toFixed(2)) : 1.0,
      sectorAllocation,
      monteCarloProjections,
    };
  }, [portfolioStats, pulseMetrics]);

  // 3. Database Mutations
  const addHolding = async () => {
    if (isGuest || !newSymbol || !newShares || !newPrice || !user) return;

    const symbol = newSymbol.trim().toUpperCase();
    const sharesNum = parseFloat(newShares);
    const priceNum = parseFloat(newPrice);
    if (!symbol || !Number.isFinite(sharesNum) || sharesNum <= 0 || !Number.isFinite(priceNum) || priceNum < 0) {
      return;
    }

    const existingIndex = holdings.findIndex((h) => h.symbol.trim().toUpperCase() === symbol);

    if (existingIndex >= 0) {
      // Average down/up logic
      const existing = holdings[existingIndex];
      const newSharesTotal = existing.shares + sharesNum;
      const newAvgPrice =
        (existing.shares * existing.purchasePrice + sharesNum * priceNum) / newSharesTotal;

      const { data, error } = await supabase
        .from("holdings")
        .update({ shares: newSharesTotal, purchase_price: newAvgPrice })
        .eq("id", existing.id)
        .select()
        .single();

      if (error) {
        console.error("Failed to update holding:", symbol, error);
        return;
      }

      if (data) {
        const updated = [...holdings];
        updated[existingIndex] = {
          ...existing,
          shares: Number(data.shares),
          purchasePrice: Number(data.purchase_price),
        };
        setHoldings(updated);
      }
    } else {
      // Insert new
      const name = TICKER_INDEX.find((t) => t.symbol === symbol)?.name || symbol;
      const payload = {
        user_id: user.id,
        symbol,
        name,
        shares: sharesNum,
        purchase_price: priceNum,
      };

      const { data, error } = await supabase
        .from("holdings")
        .insert([payload])
        .select()
        .single();

      if (error) {
        console.error("Failed to insert holding:", symbol, error);
        return;
      }

      if (data) {
        setHoldings([
          ...holdings,
          {
            id: data.id,
            symbol: String(data.symbol || symbol).trim().toUpperCase(),
            name: data.name,
            shares: Number(data.shares),
            purchasePrice: Number(data.purchase_price),
          },
        ]);
      }
    }

    setNewSymbol("");
    setNewShares("");
    setNewPrice("");
  };

  const removeHolding = async (symbol: string, id?: string) => {
    if (isGuest || !id) return;
    const { error } = await supabase.from("holdings").delete().eq("id", id);
    if (error) {
      console.error("Failed to remove holding:", symbol, error);
      return;
    }
    setHoldings((prev) => prev.filter((h) => h.id !== id));
  };

  const colors = ["#00D4FF", "#3DF0A4", "#F6C45F", "#FF4D5E", "#A78BFA", "#F4F7FB"];
  const topHolding = portfolioStats.pricedHoldings[0];
  const topHoldingWeight =
    topHolding && portfolioStats.totalValue > 0
      ? (topHolding.value / portfolioStats.totalValue) * 100
      : 0;

  const hasPricedHoldings = portfolioStats.pricedHoldings.length > 0;
  const hasUnavailableHoldings = portfolioStats.unavailableHoldings.length > 0;
  const isPartialQuotes = quotesPartial || (hasPricedHoldings && hasUnavailableHoldings);
  const formattedFetchedAt = formatQuoteTimestamp(quotesFetchedAt);

  // Never flash purchasePrice = market or +0.00% before the first quotes response arrives
  const showQuotesSkeleton =
    holdings.length > 0 &&
    !isEditing &&
    (fetchedForSymbolsKey === null || (quotesLoading && !hasPricedHoldings));

  if (loading) {
    return (
      <section className="grid min-h-[calc(100dvh-164px)] place-items-center">
        <OrbLoader />
      </section>
    );
  }

  // Unauthenticated State
  if (!user) {
    return (
      <section className="flex min-h-[calc(100dvh-164px)] flex-col items-center justify-center p-6 text-center">
        <Bot size={48} className="mb-4 text-vel-teal/50" />
        <h2 className="mb-2 text-xl font-semibold text-white">Encrypted Vault</h2>
        <p className="mb-6 text-sm text-white/60">
          Initialize your session to track live holdings and AI metrics.
        </p>
        <button
          onClick={() => router.push("/login?next=portfolio")}
          className="flex items-center gap-2 rounded-full bg-vel-teal px-6 py-2.5 text-sm font-semibold text-vel-bg transition-opacity hover:opacity-90"
        >
          <LogIn size={16} /> Authenticate
        </button>
      </section>
    );
  }

  if (holdingsError) {
    return (
      <section className="flex min-h-[calc(100dvh-164px)] flex-col items-center justify-center p-6 text-center">
        <AlertCircle size={40} className="mb-3 text-rose-400" />
        <h2 className="mb-1.5 text-lg font-semibold text-white">Unable to Load Portfolio</h2>
        <p className="mb-5 max-w-sm text-sm text-white/60">{holdingsError}</p>
        <button
          type="button"
          onClick={loadPortfolio}
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition hover:bg-white/20"
        >
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    );
  }

  if (showQuotesSkeleton) {
    return <PortfolioLoadingSkeleton />;
  }

  const unavailableSymbolsLabel = portfolioStats.unavailableHoldings
    .map((h) => h.symbol)
    .join(", ");

  return (
    <section className="pb-5 pt-2">
      <div className="mb-4 px-2">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-black uppercase tracking-widest text-white/60">PORTFOLIO</p>
              {isGuest && (
                <span
                  data-testid="demo-portfolio-badge"
                  className="inline-flex items-center rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-200"
                >
                  Demo portfolio
                </span>
              )}
            </div>
            {isGuest && (
              <p className="mt-1 text-[11px] text-white/55">
                Sample holdings with live market quotes · Read-only guest preview
              </p>
            )}

            {holdings.length === 0 ? (
              <>
                <h1 className="mt-1 text-4xl font-semibold tracking-tighter text-white">
                  {formatCurrency(0)}
                </h1>
                <p className="mt-2 text-xs text-white/50">
                  No holdings tracked yet. Tap edit to add your first position.
                </p>
              </>
            ) : hasPricedHoldings ? (
              <>
                <h1 className="mt-1 text-4xl font-semibold tracking-tighter text-white">
                  {formatCurrency(portfolioStats.totalValue)}
                </h1>
                <div className="mt-2 flex flex-wrap gap-2">
                  {portfolioStats.dayChangePercent !== null && (
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold",
                        portfolioStats.dayChangePercent >= 0
                          ? "bg-green-400/10 text-green-300"
                          : "bg-red-400/10 text-red-300"
                      )}
                    >
                      {portfolioStats.dayChangePercent >= 0 ? "+" : ""}
                      {portfolioStats.dayChangePercent.toFixed(2)}% Today
                    </span>
                  )}
                  {portfolioStats.allTimePercent !== null ? (
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold",
                        portfolioStats.allTimePercent >= 0
                          ? "bg-vel-teal/10 text-vel-teal"
                          : "bg-red-400/10 text-red-300"
                      )}
                    >
                      {portfolioStats.allTimePercent >= 0 ? "+" : ""}
                      {portfolioStats.allTimePercent.toFixed(2)}% All-Time
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/60">
                      All-Time Return Unavailable
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <h1
                  className="mt-1 text-3xl font-semibold tracking-tight text-amber-200"
                  data-testid="portfolio-price-unavailable-total"
                >
                  Price unavailable
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
                    Recorded Cost Basis: {formatCurrency(portfolioStats.totalRecordedCost)} — at cost — live price unavailable
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-white/60">
                    Gain/loss unavailable
                  </span>
                </div>
              </>
            )}

            {/* Quote Freshness (fetchedAt) and Partial Status */}
            {holdings.length > 0 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-white/55">
                {formattedFetchedAt && (
                  <span
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-white/70"
                    title={quotesFetchedAt || undefined}
                    data-testid="portfolio-fetched-at"
                  >
                    <Clock size={11} className="shrink-0 text-vel-teal" />
                    Quotes updated {formattedFetchedAt}
                  </span>
                )}

                {isPartialQuotes && (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-semibold text-amber-300"
                    data-testid="portfolio-partial-badge"
                  >
                    <AlertTriangle size={11} />
                    Partial quotes
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleRefreshQuotes}
                  disabled={quotesLoading}
                  className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-white/75 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                  aria-label="Refresh live quotes"
                >
                  <RefreshCw size={11} className={cn(quotesLoading && "animate-spin")} />
                  {quotesLoading ? "Updating..." : "Refresh"}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:flex-none">
            {!isEditing && (
              <button
                onClick={onAnalyzePortfolio}
                className="group hidden items-center gap-2 rounded-full border border-vel-teal/25 bg-vel-teal px-4 py-2 text-xs font-bold text-[#041018] shadow-glow transition-all hover:-translate-y-0.5 hover:bg-white sm:flex"
              >
                <Sparkles size={15} />
                Analyze using Velora
              </button>
            )}
            {isGuest ? (
              <button
                type="button"
                onClick={handleGuestSignUp}
                data-testid="portfolio-guest-signup-cta"
                className="inline-flex items-center gap-1.5 rounded-full border border-vel-teal/35 bg-vel-teal/10 px-3.5 py-1.5 text-xs font-semibold text-vel-teal transition hover:bg-vel-teal/20"
              >
                <LogIn size={13} />
                Sign up to save your own portfolio
              </button>
            ) : (
              <button
                onClick={() => setIsEditing(!isEditing)}
                className="rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20"
                aria-label={isEditing ? "Finish editing portfolio" : "Edit portfolio"}
              >
                {isEditing ? <Check size={18} className="text-green-400" /> : <Edit2 size={18} />}
              </button>
            )}
          </div>
        </div>

        {/* Prominent Banner for Partial Quotes / Excluded Holdings */}
        {holdings.length > 0 && isPartialQuotes && !quotesError && (
          <div
            className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200"
            data-testid="portfolio-partial-banner"
          >
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-400" />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Partial quotes: live market totals reflect {portfolioStats.pricedHoldings.length} of{" "}
                {holdings.length} holdings
              </p>
              {hasUnavailableHoldings && (
                <p className="text-amber-200/80">
                  Excludes {portfolioStats.unavailableHoldings.length} holding(s) ({unavailableSymbolsLabel}) with
                  price unavailable (recorded cost basis {formatCurrency(portfolioStats.totalUnpricedCost)} — at cost — live price unavailable).
                </p>
              )}
            </div>
          </div>
        )}

        {/* Prominent Error Banner when /api/portfolio fails (e.g., 503) */}
        {holdings.length > 0 && quotesError && (
          <div
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            data-testid="portfolio-quotes-error"
          >
            <div className="flex items-start gap-2">
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-rose-400" />
              <div>
                <p className="font-semibold">{quotesError}</p>
                <p className="text-rose-200/75">
                  Market value and return totals are withheld until live quotes recover.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRefreshQuotes}
              disabled={quotesLoading}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/20"
            >
              <RefreshCw size={12} className={cn(quotesLoading && "animate-spin")} />
              Retry
            </button>
          </div>
        )}

        {!isEditing && (
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <WalletCards size={15} className="mb-2 text-vel-teal" />
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">Holdings</p>
              <p className="mt-1 text-lg font-semibold text-white">{holdings.length}</p>
              {hasUnavailableHoldings && (
                <p className="mt-0.5 text-[10px] text-amber-300/80">
                  {portfolioStats.pricedHoldings.length} priced · {portfolioStats.unavailableHoldings.length} unavailable
                </p>
              )}
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <ShieldCheck size={15} className="mb-2 text-vel-green" />
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">Risk</p>
              <p className="mt-1 text-lg font-semibold text-white">
                {pulseMetrics ? `${pulseMetrics.riskScore}/100` : "N/A"}
              </p>
              {pulseMetrics && hasUnavailableHoldings && (
                <p className="mt-0.5 text-[10px] text-amber-300/80">Priced only</p>
              )}
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
              <TrendingUp size={15} className="mb-2 text-vel-amber" />
              <p className="text-[10px] font-semibold uppercase tracking-wider text-white/40">Largest</p>
              <p className="mt-1 truncate text-lg font-semibold text-white">
                {topHolding ? `${topHoldingWeight.toFixed(0)}%` : holdings.length === 0 ? "0%" : "N/A"}
              </p>
              {topHolding && hasUnavailableHoldings && (
                <p className="mt-0.5 text-[10px] text-amber-300/80">Of priced value</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Portfolio Holdings & Allocation Breakdown */}
      <div className="px-1">
        {!isEditing && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-300">
              Holdings Breakdown
            </span>
            {holdings.length > 0 && (
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.05] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  className={cn(
                    "cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition",
                    viewMode === "table"
                      ? "bg-vel-teal text-[#041018] shadow-sm"
                      : "text-white/60 hover:text-white"
                  )}
                >
                  Records Table
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("cards")}
                  className={cn(
                    "cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold transition",
                    viewMode === "cards"
                      ? "bg-vel-teal text-[#041018] shadow-sm"
                      : "text-white/60 hover:text-white"
                  )}
                >
                  Grid Cards
                </button>
              </div>
            )}
          </div>
        )}

        {holdings.length === 0 && !isEditing ? (
          <div className="rounded-2xl border border-white/10 bg-[#070B14]/90 p-8 text-center">
            <WalletCards size={28} className="mx-auto mb-3 text-vel-teal/70" />
            <h3 className="text-sm font-semibold text-white">No holdings tracked yet</h3>
            <p className="mx-auto mt-1 max-w-xs text-xs text-white/55">
              Add your stock positions to track live market valuation, returns, and portfolio risk.
            </p>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-vel-teal px-4 py-2 text-xs font-semibold text-[#041018] transition hover:opacity-90"
            >
              <Plus size={14} /> Add Holdings
            </button>
          </div>
        ) : viewMode === "table" && !isEditing ? (
          <div className="space-y-3">
            {tableHoldings.length > 0 && (
              <BuiRecordsTable
                holdings={tableHoldings}
                totalPortfolioValue={portfolioStats.totalValue}
                onSelectStock={onViewStock}
              />
            )}

            {hasUnavailableHoldings && (
              <div
                className="overflow-hidden rounded-2xl border border-amber-500/25 bg-[#070B14]/90 shadow-2xl backdrop-blur-xl"
                data-testid="unavailable-holdings-section"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 bg-amber-500/[0.06] px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                    <AlertTriangle size={14} className="text-amber-400" />
                    <span>
                      Holdings with Unavailable Live Prices ({portfolioStats.unavailableHoldings.length})
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-amber-200/80">
                    Excluded from live market-value &amp; gain totals · Cost basis{" "}
                    {formatCurrency(portfolioStats.totalUnpricedCost)}
                  </span>
                </div>

                {/* Mobile Stacked Unavailable Holdings */}
                <div
                  className="block md:hidden divide-y divide-white/5"
                  data-testid="mobile-unavailable-holdings-cards"
                >
                  {portfolioStats.unavailableHoldings.map((holding) => (
                    <div
                      key={holding.id || holding.symbol}
                      onClick={() => onViewStock?.(holding.symbol)}
                      className="cursor-pointer px-3.5 py-3 transition-colors hover:bg-white/[0.03]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-sm font-bold text-white">
                              {holding.symbol}
                            </span>
                            <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                              {holding.isPendingQuote ? "loading quote" : "price unavailable"}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-white/50">
                            {holding.name}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-xs font-medium text-amber-200">
                            {holding.isPendingQuote ? "Loading quote..." : "Price unavailable"}
                          </div>
                          <div className="text-[10px] text-white/45">
                            Excluded from totals
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-2 text-[11px]">
                        <div>
                          <span className="text-[10px] uppercase tracking-wider text-white/40">
                            Cost Basis:{" "}
                          </span>
                          <span className="font-mono text-white/80">
                            {formatCurrency(holding.costBasis)}
                          </span>
                        </div>
                        <span className="text-[10px] text-amber-300/75">
                          at cost · live price unavailable
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block overflow-x-auto app-scroll">
                  <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.02] text-[10.5px] font-semibold uppercase tracking-wider text-white/50">
                        <th className="px-3.5 py-2.5">Symbol / Asset</th>
                        <th className="px-3.5 py-2.5 text-right">Market Value</th>
                        <th className="px-3.5 py-2.5 text-right">Total Cost</th>
                        <th className="px-3.5 py-2.5 text-right">Total Return</th>
                        <th className="px-3.5 py-2.5 text-right">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {portfolioStats.unavailableHoldings.map((holding) => (
                        <tr
                          key={holding.id || holding.symbol}
                          onClick={() => onViewStock?.(holding.symbol)}
                          className="group cursor-pointer transition-colors hover:bg-white/[0.03]"
                        >
                          <td className="px-3.5 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-white transition group-hover:text-teal-300">
                                {holding.symbol}
                              </span>
                              <span className="max-w-[140px] truncate text-[11px] text-white/50">
                                {holding.name}
                              </span>
                              <span className="ml-auto shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                                {holding.isPendingQuote ? "loading quote" : "price unavailable"}
                              </span>
                            </div>
                          </td>
                          <td className="px-3.5 py-3 text-right">
                            <span className="block font-medium text-amber-200">
                              {holding.isPendingQuote ? "Loading quote..." : "price unavailable"}
                            </span>
                            <span className="text-[10px] text-white/45">
                              Excluded from live totals
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono text-white/80">
                            <span className="block">{formatCurrency(holding.costBasis)}</span>
                            <span className="text-[10px] font-sans text-amber-300/75">
                              at cost — live price unavailable
                            </span>
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono text-white/45">
                            Unavailable
                          </td>
                          <td className="px-3.5 py-3 text-right font-mono text-white/45">—</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="glassy relative overflow-hidden rounded-3xl p-5 shadow-card">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-vel-teal/60 to-transparent" />
            {!isEditing && hasPricedHoldings && pulseMetrics && (
              <div className="relative mb-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <RechartsPieChart>
                    <Pie
                      data={portfolioStats.pricedHoldings}
                      dataKey="value"
                      innerRadius={78}
                      outerRadius={110}
                      paddingAngle={3}
                      cornerRadius={8}
                      stroke="none"
                    >
                      {portfolioStats.pricedHoldings.map((_, i) => (
                        <Cell key={i} fill={colors[i % colors.length]} />
                      ))}
                    </Pie>
                  </RechartsPieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <p className="text-xs uppercase tracking-widest text-white/50">AI Risk Score</p>
                  <p className="text-4xl font-semibold text-white">{pulseMetrics.riskScore}</p>
                  {hasUnavailableHoldings && (
                    <p className="mt-0.5 text-[10px] text-amber-300/80">Priced holdings only</p>
                  )}
                </div>
              </div>
            )}

            <div className={cn("grid gap-3", isEditing ? "grid-cols-1" : "mt-4 grid-cols-1 sm:grid-cols-2")}>
              <AnimatePresence>
                {(isEditing ? portfolioStats.allHoldings : portfolioStats.pricedHoldings).map(
                  (holding, i) => (
                    <motion.div
                      key={holding.id || holding.symbol}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className={cn(
                        "flex items-center justify-between rounded-2xl bg-white/5 p-4 transition",
                        !isEditing && "cursor-pointer hover:bg-white/10 active:scale-[0.98]"
                      )}
                      onClick={() => !isEditing && onViewStock?.(holding.symbol)}
                    >
                      <div className="pointer-events-none flex-1">
                        <div className="flex items-center gap-2">
                          {!isEditing && (
                            <div
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ background: colors[i % colors.length] }}
                            />
                          )}
                          <span className="font-semibold text-white">{holding.symbol}</span>
                          {!isEditing && holding.totalReturnPercent !== null && (
                            <span
                              className={cn(
                                "flex items-center gap-0.5 rounded-sm px-1.5 py-0.5 text-[10px]",
                                holding.totalReturnPercent >= 0
                                  ? "bg-green-400/20 text-green-400"
                                  : "bg-red-400/20 text-red-400"
                              )}
                            >
                              {holding.totalReturnPercent >= 0 ? (
                                <TrendingUp size={10} />
                              ) : (
                                <TrendingDown size={10} />
                              )}
                              {Math.abs(holding.totalReturnPercent).toFixed(1)}%
                            </span>
                          )}
                          {isEditing && !holding.isQuoteAvailable && (
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                              price unavailable
                            </span>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="mt-2 text-sm text-white/60">
                            {holding.shares} shrs @ ${holding.purchasePrice?.toFixed(2)}
                          </div>
                        ) : (
                          <>
                            <p className="mt-1 text-xs text-white/60">
                              {holding.shares} shrs • Avg ${holding.purchasePrice?.toFixed(2)}
                            </p>
                            <p className="mt-2 text-lg font-semibold text-white">
                              {holding.value !== null
                                ? formatCurrency(holding.value)
                                : "price unavailable"}
                            </p>
                          </>
                        )}
                      </div>
                      {isEditing && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeHolding(holding.symbol, holding.id);
                          }}
                          aria-label={`Remove ${holding.symbol}`}
                          className="p-2 text-red-400/70 hover:text-red-400"
                        >
                          <Trash2 size={18} />
                        </button>
                      )}
                    </motion.div>
                  )
                )}

                {!isEditing &&
                  portfolioStats.unavailableHoldings.map((holding) => (
                    <motion.div
                      key={`unavailable-${holding.id || holding.symbol}`}
                      layout
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.9 }}
                      className="flex cursor-pointer items-center justify-between rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-4 transition hover:bg-amber-500/[0.1] active:scale-[0.98]"
                      onClick={() => onViewStock?.(holding.symbol)}
                    >
                      <div className="pointer-events-none flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-white">{holding.symbol}</span>
                          <span className="rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                            {holding.isPendingQuote ? "loading quote" : "price unavailable"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-white/60">
                          {holding.shares} shrs • Avg ${holding.purchasePrice?.toFixed(2)}
                        </p>
                        <p className="mt-2 text-sm font-semibold text-amber-200">
                          {holding.isPendingQuote ? "Loading live quote..." : "price unavailable"}
                        </p>
                        <p className="mt-0.5 text-[10px] text-white/55">
                          Cost: {formatCurrency(holding.costBasis)} · at cost — live price unavailable
                        </p>
                      </div>
                    </motion.div>
                  ))}
              </AnimatePresence>

              {isEditing && (
                <div className="relative rounded-2xl border border-dashed border-white/20 p-4" ref={searchRef}>
                  <div className="flex items-center gap-2">
                    <div className="relative w-24">
                      <input
                        placeholder="TICKER"
                        value={newSymbol}
                        onChange={handleSymbolChange}
                        className="w-full border-b border-white/20 bg-transparent px-1 py-1 text-sm uppercase text-white placeholder:text-white/30 focus:border-vel-teal focus:outline-none"
                      />
                      <AnimatePresence>
                        {showDropdown && searchResults.length > 0 && (
                          <motion.ul
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 5 }}
                            className="absolute left-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-xl border border-white/10 bg-vel-panel2 shadow-card"
                          >
                            {searchResults.slice(0, 5).map((res) => (
                              <li
                                key={res.symbol}
                                onClick={() => selectTicker(res)}
                                className="group flex cursor-pointer justify-between px-3 py-2 text-sm transition-colors hover:bg-white/10"
                              >
                                <span className="font-semibold text-white">{res.symbol}</span>
                                <span className="ml-2 truncate text-xs text-white/50 group-hover:text-white/70">
                                  {res.name}
                                </span>
                              </li>
                            ))}
                          </motion.ul>
                        )}
                      </AnimatePresence>
                    </div>
                    <input
                      type="number"
                      placeholder="Shares"
                      value={newShares}
                      onChange={(e) => setNewShares(e.target.value)}
                      className="w-20 border-b border-white/20 bg-transparent px-1 py-1 text-sm text-white placeholder:text-white/30 focus:border-vel-teal focus:outline-none"
                    />
                    <input
                      type="number"
                      placeholder="Avg $"
                      value={newPrice}
                      onChange={(e) => setNewPrice(e.target.value)}
                      className="w-20 border-b border-white/20 bg-transparent px-1 py-1 text-sm text-white placeholder:text-white/30 focus:border-vel-teal focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addHolding}
                      className="ml-auto rounded-lg bg-vel-teal/20 p-1.5 text-vel-teal transition-colors hover:bg-vel-teal/30"
                      aria-label="Add holding"
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Institutional Risk Analytics & Monte Carlo Simulation Deep Dive */}
      <div className="mt-6 px-1">
        {holdings.length > 0 && !hasPricedHoldings ? (
          <div className="rounded-2xl border border-white/10 bg-[#091122]/90 p-5 text-center shadow-2xl backdrop-blur-xl">
            <h3 className="text-sm font-bold text-white">Portfolio Institutional Analytics</h3>
            <p className="mx-auto mt-1.5 max-w-sm text-xs leading-relaxed text-white/55">
              Analytics are paused while live prices are unavailable. Retry quotes above once market providers recover.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <BuiPortfolioAnalytics metrics={institutionalRiskMetrics} />
            {hasPricedHoldings && hasUnavailableHoldings && (
              <p className="px-2 text-[11px] text-amber-300/80">
                Institutional analytics above cover only the {portfolioStats.pricedHoldings.length} holding(s)
                with live quotes; {portfolioStats.unavailableHoldings.length} holding(s) with unavailable prices are excluded.
              </p>
            )}
          </div>
        )}
      </div>

      {!isEditing && (
        <div className="mt-4 px-1 sm:hidden">
          <button
            onClick={onAnalyzePortfolio}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-vel-teal px-4 py-3 text-sm font-bold text-[#041018] shadow-glow transition active:scale-[0.98]"
          >
            <Sparkles size={17} />
            Analyze using Velora
          </button>
        </div>
      )}
    </section>
  );
}
