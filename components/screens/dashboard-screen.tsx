"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import useSWR from "swr";
import { SectionTitle } from "@/components/ui/section-title";
import { BuiMarketHeatmap } from "@/components/ui/bui-market-heatmap";
import { BuiAnimatedTicker } from "@/components/ui/bui-animated-ticker";
import { BuiInsightCards, type PortfolioLoadStatus } from "@/components/ui/bui-insight-cards";
import { createClient } from "@/utils/supabase/client";
import { isGuestUser } from "@/lib/guest";
import { getDemoHoldingRows } from "@/lib/demo-portfolio";
import { cn } from "@/lib/utils";
import type { NavKey } from "@/lib/types";

type NewsItem = {
  title?: string;
  summary?: string;
  description?: string;
  keywords?: string;
  time?: string | null;
  url?: string | null;
  link?: string | null;
  source_url?: string | null;
  symbol?: string | null;
};

type IndicatorsResponse = {
  asOf?: string;
  sp500?: { symbol?: string; price?: number | null; changePercent?: number | null };
  bitcoin?: { symbol?: string; price?: number | null; changePercent?: number | null };
  error?: string;
};

type SignalsResponse = {
  symbol?: string;
  quote?: { price?: number | null; changePercent?: number | null };
  priceTarget?: { mean?: number | null; upsidePercent?: number | null; lastUpdated?: string | null };
  recommendations?: {
    period?: string | null;
    strongBuy?: number | null;
    buy?: number | null;
    hold?: number | null;
    sell?: number | null;
    strongSell?: number | null;
  };
  error?: string;
};

type EventsResponse = {
  economic?: Array<{ time: string | null; event: string | null; impact: string | null; country: string | null }>;
  earnings?: Array<{ date: string | null; symbol: string | null; hour: string | null }>;
  error?: string;
};

// Signal preview types
type RedditPreview = {
  symbol: string;
  rankChange: string;
  mentions: string;
};

type InsiderPreview = {
  symbol: string;
  action: string;
  price: string;
  person: string;
};

type CongressTradeApiItem = {
  politician: string;
  party: string;
  chamber: "House" | "Senate";
  ticker: string;
  action: "BUY" | "SELL" | "EXCHANGE";
  amount: string;
  date: string;
};

type CongressApiResponse = {
  trades?: CongressTradeApiItem[];
  isStale?: boolean;
  servedAt?: string;
  cachedAt?: string;
  error?: string;
};

type CongressPreview = {
  symbol: string;
  action: "BUY" | "SELL" | "EXCHANGE" | "—";
  amount: string;
  person: string;
  isStale?: boolean;
  staleTimestamp?: string | null;
  isEmpty?: boolean;
};

type SuperInvestorConvictionPlay = {
  rank: number;
  ticker: string | null;
  cusip: string;
  company: string;
  investorCount: number;
  investors: string[];
  action: string;
  quarter?: string | null;
};

type SuperInvestorNotableTrade = {
  investor: string;
  person?: string;
  cik?: string;
  ticker: string | null;
  cusip?: string;
  company: string;
  action: string;
  quarter?: string | null;
  details?: string;
  value?: string;
};

type SuperInvestorsApiResponse = {
  investors?: Array<{
    name: string;
    person: string;
    cik: string;
    description: string;
    latestFilingDate: string | null;
    reportDate: string | null;
    quarter: string | null;
    has13FFiling?: boolean;
  }>;
  convictionPlays?: {
    new?: SuperInvestorConvictionPlay[];
    added?: SuperInvestorConvictionPlay[];
    reduced?: SuperInvestorConvictionPlay[];
    exited?: SuperInvestorConvictionPlay[];
  };
  notableTrades?: SuperInvestorNotableTrade[];
  reportQuarter?: string | null;
  reportDate?: string | null;
  priorReportDate?: string | null;
  filersCompared?: number;
  source?: string;
  fetchedAt?: string;
  servedAt?: string;
  error?: string;
};

type SuperInvestorPreview = {
  symbol: string;
  action: string;
  firm: string;
  quarter?: string | null;
  isEmpty?: boolean;
};

function formatNumber(value: number | null | undefined, options?: Intl.NumberFormatOptions) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "\u2014";
  return new Intl.NumberFormat("en-US", options).format(value);
}

function formatPercent(value: number | null | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const sign = value > 0 ? "+" : value < 0 ? "" : "";
  return `${sign}${value.toFixed(2)}%`;
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return value;
  }
}

function titleCase(value: string) {
  return value
    .split(/\s+/g)
    .filter(Boolean)
    .map(part => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

type DashboardScreenProps = {
  onNavigate?: (key: NavKey) => void;
  onViewStock?: (symbol: string) => void;
  onGuestSignUp?: () => void;
};

type FetchError = Error & { status?: number; info?: unknown };

const fetcher = async (url: string): Promise<any> => {
  const res = await fetch(url);
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok) {
    const message =
      body && typeof body === "object" && "error" in body && typeof (body as { error?: unknown }).error === "string"
        ? (body as { error: string }).error
        : `Request failed (${res.status})`;
    const err: FetchError = new Error(message);
    err.status = res.status;
    err.info = body;
    throw err;
  }
  return body;
};

export function DashboardScreen({ onNavigate, onViewStock, onGuestSignUp }: DashboardScreenProps) {
  // Use SWR for standard API calls to enable client-side caching
  const {
    data: fearGreedRaw,
    error: fearGreedError,
    isLoading: fearGreedLoading,
    mutate: mutateFearGreed,
  } = useSWR<{
    value?: number;
    classification?: string;
    source?: string;
    timestamp?: string;
    updatedAt?: string;
    servedAt?: string;
    isCached?: boolean;
    isStale?: boolean;
    isFallbackSource?: boolean;
    error?: string;
  }>("/api/fear-greed", fetcher, { revalidateOnFocus: false });
  const { data: vixRaw } = useSWR("/api/vix", fetcher, { revalidateOnFocus: false });
  const { data: news = [] } = useSWR<NewsItem[]>("/api/news", fetcher, { revalidateOnFocus: false });
  const { data: indicators } = useSWR<IndicatorsResponse>("/api/dashboard/indicators", fetcher, { revalidateOnFocus: false });
  const { data: events, error: eventsError } = useSWR<EventsResponse>("/api/dashboard/events", fetcher, { revalidateOnFocus: false });
  const {
    data: snapshot,
    error: snapshotError,
    isLoading: snapshotLoading,
    mutate: mutateSnapshot,
  } = useSWR<{ title?: string; summary?: string; updatedAt?: string; error?: string }>(
    "/api/dashboard/snapshot",
    fetcher,
    { revalidateOnFocus: false }
  );

  // Pre-process SWR data where necessary
  const fearGreedHasValue =
    !fearGreedError &&
    !fearGreedRaw?.error &&
    typeof fearGreedRaw?.value === "number" &&
    Number.isFinite(fearGreedRaw.value);
  const fearGreed = {
    value: fearGreedHasValue ? fearGreedRaw!.value! : null,
    classification:
      fearGreedHasValue && typeof fearGreedRaw?.classification === "string"
        ? fearGreedRaw.classification
        : null,
    source:
      fearGreedHasValue && typeof fearGreedRaw?.source === "string"
        ? fearGreedRaw.source
        : null,
    isStale: Boolean(fearGreedHasValue && (fearGreedRaw?.isStale || fearGreedRaw?.isCached)),
    isFallbackSource: Boolean(fearGreedHasValue && fearGreedRaw?.isFallbackSource),
    updatedAt: fearGreedRaw?.updatedAt || fearGreedRaw?.timestamp || null,
  };
  const vix = typeof vixRaw?.value === "number" ? vixRaw.value : null;

  // Signal preview states
  const router = useRouter();
  const [redditPreview, setRedditPreview] = useState<RedditPreview | null>(null);
  const [insiderPreview, setInsiderPreview] = useState<InsiderPreview | null>(null);
  const [congressPreview, setCongressPreview] = useState<CongressPreview | null>(null);
  const [superInvestorPreview, setSuperInvestorPreview] = useState<SuperInvestorPreview | null>(null);
  const [loadTimedOut, setLoadTimedOut] = useState(false);
  const [portfolioStats, setPortfolioStats] = useState<any>(null);
  const [portfolioStatus, setPortfolioStatus] = useState<PortfolioLoadStatus>("loading");
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const portfolioRequestIdRef = useRef(0);

  const fetchPortfolioData = useCallback(async () => {
    const reqId = ++portfolioRequestIdRef.current;
    setPortfolioStatus("loading");
    setPortfolioError(null);

    // Hard 10-second safety ceiling: never allow an endless skeleton state
    const hardTimeout = setTimeout(() => {
      if (portfolioRequestIdRef.current === reqId) {
        setPortfolioStatus((prev) => {
          if (prev === "loading") {
            setPortfolioError("Request timed out while loading live portfolio quotes.");
            return "error";
          }
          return prev;
        });
      }
    }, 10_000);

    try {
      const supabase = createClient();

      // 1. Resolve authenticated session (handles mobile wake / cookie hydration)
      let currentUser: { is_anonymous?: boolean | null } | null = null;
      const { data: sessionData } = await supabase.auth.getSession();
      if (sessionData?.session?.user) {
        currentUser = sessionData.session.user;
      } else {
        const { data: userData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
        if (userData?.user) {
          currentUser = userData.user;
        }
      }

      if (portfolioRequestIdRef.current !== reqId) return;

      if (!currentUser) {
        setIsGuest(false);
        setPortfolioStats(null);
        setPortfolioStatus("unauthenticated");
        return;
      }

      const guestSession = isGuestUser(currentUser);
      setIsGuest(guestSession);

      // 2. Fetch holdings (sample demo portfolio for guests; Supabase holdings for signed-in users)
      let holdings: any[] | null = null;
      let holdingsError: any = null;

      if (guestSession) {
        holdings = getDemoHoldingRows();
      } else {
        const res = await supabase
          .from("holdings")
          .select("*")
          .order("created_at", { ascending: true });
        holdings = res.data;
        holdingsError = res.error;

        if (holdingsError) {
          const { data: refreshed } = await supabase.auth.refreshSession().catch(() => ({ data: { session: null } }));
          if (refreshed?.session) {
            const retry = await supabase
              .from("holdings")
              .select("*")
              .order("created_at", { ascending: true });
            holdings = retry.data;
            holdingsError = retry.error;
          }
        }
      }

      if (portfolioRequestIdRef.current !== reqId) return;

      if (holdingsError) {
        console.error("Failed to query dashboard holdings:", holdingsError);
        setPortfolioStats(null);
        setPortfolioError("Could not read portfolio holdings. Tap Retry to try again.");
        setPortfolioStatus("error");
        return;
      }

      if (!holdings || holdings.length === 0) {
        setPortfolioStats(null);
        setPortfolioStatus("empty");
        return;
      }

      // 3. Fetch live quotes with strict 8-second abort timeout
      const symbols = holdings.map((h: any) => h.symbol).join(",");
      const controller = new AbortController();
      const quoteTimeout = setTimeout(() => controller.abort(), 8_000);

      let quotesRes: Response | null = null;
      try {
        quotesRes = await fetch(`/api/portfolio?symbols=${encodeURIComponent(symbols)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
      } finally {
        clearTimeout(quoteTimeout);
      }

      if (portfolioRequestIdRef.current !== reqId) return;

      if (!quotesRes || !quotesRes.ok) {
        setPortfolioStats(null);
        setPortfolioError("Live market quotes are temporarily unavailable. Tap Retry to try again.");
        setPortfolioStatus("error");
        return;
      }

      const quotesData = await quotesRes.json();
      const quotes = quotesData?.quotes || {};

      let totalValue = 0;
      let dayChangeValue = 0;
      let totalCost = 0;
      let pricedHoldingsCount = 0;
      const unavailableSymbols: string[] = [];
      let topWinner: any = null;
      let topLoser: any = null;

      for (const h of holdings) {
        const shares = Number(h.shares) || 0;
        const purchasePrice = Number(h.purchase_price) || 0;
        const sym = String(h.symbol || "").toUpperCase();
        const quote = quotes[sym] || quotes[h.symbol];
        const hasLiveQuote = Boolean(
          quote &&
            quote.source !== "unavailable" &&
            typeof quote.price === "number" &&
            Number.isFinite(quote.price) &&
            quote.price > 0
        );

        if (!hasLiveQuote) {
          if (sym && !unavailableSymbols.includes(sym)) {
            unavailableSymbols.push(sym);
          }
          continue;
        }

        const livePrice = Number(quote.price);
        const value = shares * livePrice;
        const costBasis = shares * purchasePrice;
        const totalReturn = value - costBasis;
        const totalReturnPercent = costBasis > 0 ? (totalReturn / costBasis) * 100 : 0;
        const dayChange = shares * (Number(quote.change) || 0);

        pricedHoldingsCount += 1;
        totalValue += value;
        dayChangeValue += dayChange;
        totalCost += costBasis;

        if (!topWinner || totalReturnPercent > topWinner.returnPercent) {
          topWinner = { symbol: sym, returnPercent: totalReturnPercent, dollarGain: totalReturn };
        }
        if (!topLoser || totalReturnPercent < topLoser.returnPercent) {
          topLoser = { symbol: sym, returnPercent: totalReturnPercent, dollarGain: totalReturn };
        }
      }

      if (pricedHoldingsCount === 0) {
        setPortfolioStats(null);
        setPortfolioError("Live market quotes are unavailable for your holdings right now. Tap Retry to try again.");
        setPortfolioStatus("error");
        return;
      }

      const prevTotalValue = totalValue - dayChangeValue;
      const dayChangePercent = prevTotalValue > 0 ? (dayChangeValue / prevTotalValue) * 100 : 0;
      const allTimeReturn = totalValue - totalCost;
      const allTimePercent = totalCost > 0 ? (allTimeReturn / totalCost) * 100 : 0;

      setPortfolioStats({
        totalValue,
        allTimeReturnDollar: allTimeReturn,
        allTimeReturnPercent: allTimePercent,
        dayChangeDollar: dayChangeValue,
        dayChangePercent,
        topWinner,
        topLoser,
        holdingsCount: holdings.length,
        pricedHoldingsCount,
        partial: Boolean(quotesData?.partial) || unavailableSymbols.length > 0,
        unavailableSymbols,
        fetchedAt: typeof quotesData?.fetchedAt === "string" ? quotesData.fetchedAt : undefined,
        isDemo: guestSession,
      });
      setPortfolioStatus("ready");
    } catch (e: any) {
      if (portfolioRequestIdRef.current !== reqId) return;
      console.error("Failed to fetch dashboard portfolio snapshot:", e);
      setPortfolioStats(null);
      setPortfolioError(
        e?.name === "AbortError"
          ? "Timed out waiting for live portfolio quotes."
          : "Unable to load portfolio snapshot right now."
      );
      setPortfolioStatus("error");
    } finally {
      clearTimeout(hardTimeout);
    }
  }, []);

  useEffect(() => {
    fetchPortfolioData();

    // Re-sync automatically if mobile session hydrates or refreshes after mount
    const supabase = createClient();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED" || event === "SIGNED_OUT") {
        fetchPortfolioData();
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchPortfolioData]);

  useEffect(() => {
    const timer = setTimeout(() => setLoadTimedOut(true), 10000);
    return () => clearTimeout(timer);
  }, []);

  // We keep signal previews in a useEffect with a simple local cache or just fetch directly 
  // since SWR for 4 separate signal fetches might be overkill to type out, but let's just use SWR for them too.
  const { data: redditDataRaw, error: redditError } = useSWR("/api/signals/reddit", fetcher, { revalidateOnFocus: false });
  const { data: insiderDataRaw, error: insiderError } = useSWR("/api/signals/insider", fetcher, { revalidateOnFocus: false });
  const {
    data: congressDataRaw,
    error: congressError,
    isLoading: congressLoading,
    mutate: mutateCongress,
  } = useSWR<CongressApiResponse>("/api/signals/congress", fetcher, { revalidateOnFocus: false });
  const {
    data: superInvestorsDataRaw,
    error: superInvestorsError,
    isLoading: superInvestorsLoading,
    mutate: mutateSuperInvestors,
  } = useSWR<SuperInvestorsApiResponse>("/api/signals/super-investors", fetcher, { revalidateOnFocus: false });

  useEffect(() => {
    // Process Reddit
    if (redditDataRaw?.results?.[0]) {
      const top = redditDataRaw.results[0];
      const rankChange = (top.rank_24h_ago || top.rankChange24h || 0) - (top.rank || 1);
      setRedditPreview({
        symbol: top.ticker || top.symbol || "—",
        rankChange: rankChange > 0 ? `+${rankChange} to #${top.rank}` : `${rankChange} to #${top.rank}`,
        mentions: `${Number(top.mentions || 0).toLocaleString()} mentions`,
      });
    }
  }, [redditDataRaw]);

  useEffect(() => {
    // Process Insider
    const trades = insiderDataRaw?.trades || insiderDataRaw?.data || insiderDataRaw;
    if (Array.isArray(trades) && trades.length > 0 && trades[0]) {
      const t = trades[0];
      const isBuy = (t.change > 0) || t.transactionCode === "P" || t.action === "BUY";
      setInsiderPreview({
        symbol: t.symbol || "—",
        action: isBuy ? "BUY" : "SELL",
        price: t.transactionPrice ? `$${Number(t.transactionPrice).toFixed(2)}` : "—",
        person: `${(t.name || t.insiderName || "Unknown").split(" ").slice(0, 2).join(" ")} • ${t.filingDate ? new Date(t.filingDate).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recent"}`,
      });
    }
  }, [insiderDataRaw]);

  useEffect(() => {
    // Process Congress from C2 response contract ({ trades, isStale, servedAt, cachedAt })
    if (congressError || congressDataRaw?.error) {
      setCongressPreview(null);
      return;
    }

    if (!congressDataRaw) {
      return;
    }

    const trades = Array.isArray(congressDataRaw.trades) ? congressDataRaw.trades : [];
    const isStale = Boolean(congressDataRaw.isStale);
    const staleTimestamp = congressDataRaw.cachedAt || congressDataRaw.servedAt || null;

    if (trades.length > 0 && trades[0]) {
      const t = trades[0];
      const rawAction = (t.action || "").toUpperCase();
      const action: CongressPreview["action"] =
        rawAction === "BUY" ? "BUY" : rawAction === "SELL" ? "SELL" : "EXCHANGE";

      let formattedDate: string | null = null;
      if (t.date) {
        const parsedDate = new Date(t.date);
        if (!Number.isNaN(parsedDate.getTime())) {
          formattedDate = parsedDate.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          });
        }
      }

      setCongressPreview({
        symbol: t.ticker || "—",
        action,
        amount: t.amount || "—",
        person: formattedDate
          ? `${t.politician || "Unknown"} • ${formattedDate}`
          : `${t.politician || "Unknown"} • ${t.chamber || "Congress"}`,
        isStale,
        staleTimestamp,
      });
      return;
    }

    setCongressPreview({
      symbol: "—",
      action: "—",
      amount: "—",
      person: "No recent filings",
      isStale,
      staleTimestamp,
      isEmpty: true,
    });
  }, [congressDataRaw, congressError]);

  useEffect(() => {
    // Process Super Investors from real SEC 13F-HR schema
    if (superInvestorsError || superInvestorsDataRaw?.error) {
      setSuperInvestorPreview(null);
      return;
    }

    if (!superInvestorsDataRaw) {
      return;
    }

    const plays = superInvestorsDataRaw.convictionPlays;
    const topPlay =
      plays?.added?.[0] ||
      plays?.new?.[0] ||
      plays?.reduced?.[0] ||
      plays?.exited?.[0];

    if (topPlay) {
      const actionLabel = topPlay.investorCount
        ? `${topPlay.investorCount} ${topPlay.investorCount === 1 ? "fund" : "funds"} · ${topPlay.action}`
        : topPlay.action;
      setSuperInvestorPreview({
        symbol: topPlay.ticker || topPlay.company || "—",
        action: actionLabel,
        firm:
          Array.isArray(topPlay.investors) && topPlay.investors.length > 0
            ? topPlay.investors.slice(0, 2).join(", ")
            : "SEC Form 13F-HR",
        quarter: topPlay.quarter || superInvestorsDataRaw.reportQuarter || null,
      });
      return;
    }

    const topNotable = superInvestorsDataRaw.notableTrades?.[0];
    if (topNotable) {
      setSuperInvestorPreview({
        symbol: topNotable.ticker || topNotable.company || "—",
        action: topNotable.action,
        firm: topNotable.investor || topNotable.person || "SEC Form 13F-HR",
        quarter: topNotable.quarter || superInvestorsDataRaw.reportQuarter || null,
      });
      return;
    }

    setSuperInvestorPreview({
      symbol: "—",
      action: "No 13F diffs",
      firm: superInvestorsDataRaw.reportQuarter
        ? `No position changes (${superInvestorsDataRaw.reportQuarter})`
        : "No position changes in latest 13F filings",
      quarter: superInvestorsDataRaw.reportQuarter || null,
      isEmpty: true,
    });
  }, [superInvestorsDataRaw, superInvestorsError]);

  useEffect(() => {
    // Scroll to top when dashboard mounts
    const scrollContainer = document.querySelector('.app-scroll');
    if (scrollContainer) scrollContainer.scrollTop = 0;
  }, []);

  const hasValidSnapshot = Boolean(
    !snapshotError && !snapshot?.error && snapshot?.title && snapshot?.summary
  );
  const snapshotStatus: "loading" | "ready" | "error" = hasValidSnapshot
    ? "ready"
    : snapshotError || snapshot?.error || (!snapshotLoading && !hasValidSnapshot) || (loadTimedOut && !hasValidSnapshot)
      ? "error"
      : "loading";
  const snapshotErrorMessage =
    snapshot?.error ||
    (snapshotError instanceof Error ? snapshotError.message : null) ||
    (loadTimedOut && !hasValidSnapshot
      ? "Timed out while generating market snapshot."
      : "Market snapshot is temporarily unavailable.");
  const snapshotTime = hasValidSnapshot && snapshot?.updatedAt ? formatDateTime(snapshot.updatedAt) : null;
  const resolvedSnapshot =
    hasValidSnapshot && snapshot?.title && snapshot?.summary
      ? { title: snapshot.title, summary: snapshot.summary, updatedAt: snapshot.updatedAt }
      : null;

  // Build signal card data from authentic sources
  const congressUnavailable = Boolean(congressError || congressDataRaw?.error);
  const congressErrorMessage =
    congressDataRaw?.error ||
    (congressError instanceof Error ? congressError.message : null) ||
    "Congressional disclosures temporarily unavailable";

  const redditData = redditPreview || {
    symbol: "—",
    rankChange: "—",
    mentions: loadTimedOut ? "Unavailable" : "Loading...",
  };

  const insiderData = insiderPreview || {
    symbol: "—",
    action: "—",
    price: "—",
    person: loadTimedOut ? "Unavailable" : "Loading...",
  };

  const superInvestorUnavailable = Boolean(superInvestorsError || superInvestorsDataRaw?.error);
  const superInvestorErrorMessage =
    superInvestorsDataRaw?.error ||
    (superInvestorsError instanceof Error ? superInvestorsError.message : null) ||
    "SEC 13F filings temporarily unavailable";

  const hasSignals = Boolean(
    redditPreview ||
      insiderPreview ||
      congressPreview ||
      superInvestorPreview ||
      redditError ||
      insiderError ||
      congressError ||
      superInvestorUnavailable ||
      loadTimedOut
  );

  return (
    <section className="space-y-4 pb-6 pt-1">
      {/* Market Snapshot */}
      <div className="glassy rounded-2xl p-5 relative overflow-hidden">
        <div className="absolute top-0 right-0 p-4 opacity-10">
          <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1"><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>
        </div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                snapshotStatus === "ready"
                  ? "bg-emerald-400"
                  : snapshotStatus === "error"
                    ? "bg-rose-400"
                    : "bg-yellow-500"
              )}
            />
            <p className="text-xs font-semibold text-white/60">
              Market Snapshot
              {snapshotStatus === "ready" && snapshotTime && (
                <>
                  {" "}
                  <span className="text-white/30 font-normal mx-1">&bull;</span>{" "}
                  <span className="text-white/40 font-normal">Updated {snapshotTime}</span>
                </>
              )}
              {snapshotStatus === "error" && (
                <>
                  {" "}
                  <span className="text-white/30 font-normal mx-1">&bull;</span>{" "}
                  <span className="text-rose-300 font-normal">Unavailable</span>
                </>
              )}
            </p>
          </div>
          {snapshotStatus === "error" && (
            <button
              type="button"
              onClick={() => mutateSnapshot()}
              className="relative z-10 inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-white hover:bg-white/[0.12] transition cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>

        {snapshotStatus === "loading" ? (
          <div data-testid="market-snapshot-loading" className="space-y-2.5 mt-3 animate-pulse">
            <div className="h-6 w-2/3 rounded bg-white/15" />
            <div className="h-4 w-full rounded bg-white/10" />
            <div className="h-4 w-4/5 rounded bg-white/10" />
          </div>
        ) : snapshotStatus === "error" ? (
          <div data-testid="market-snapshot-error" className="mt-3">
            <h2 className="text-[20px] leading-[1.15] font-bold text-white mb-2">
              Unable to load market snapshot
            </h2>
            <p className="text-[14px] leading-relaxed text-white/65">{snapshotErrorMessage}</p>
          </div>
        ) : (
          <div data-testid="market-snapshot-ready">
            <h2 className="text-[20px] leading-[1.15] font-bold text-white mt-3 mb-2">
              {resolvedSnapshot?.title}
            </h2>
            <p className="text-[14px] leading-relaxed text-white/70">{resolvedSnapshot?.summary}</p>
          </div>
        )}
      </div>

      {/* Beautiful UI Insight Carousel Cards */}
      <BuiInsightCards
        portfolio={portfolioStats}
        portfolioStatus={portfolioStatus}
        portfolioError={portfolioError}
        onRetryPortfolio={fetchPortfolioData}
        onNavigatePortfolio={() => onNavigate?.("portfolio")}
        onSignIn={() => router.push("/login?next=dashboard")}
        isGuest={isGuest}
        onGuestSignUp={onGuestSignUp}
        indicators={indicators}
        fearGreed={fearGreed}
        vix={vix}
        snapshot={resolvedSnapshot}
        snapshotStatus={snapshotStatus}
        snapshotError={snapshotStatus === "error" ? snapshotErrorMessage : null}
        onRetrySnapshot={() => mutateSnapshot()}
        onSelectStock={onViewStock}
      />

      {/* Fear & Greed + Indicators */}
      <div className="glassy rounded-2xl p-5">
        <div className="flex justify-between items-start gap-2 mb-3">
          <div>
            <p className="text-xs font-black uppercase tracking-widest text-white/60">FEAR & GREED INDEX</p>
            {fearGreed.source && (
              <p
                data-testid="fear-greed-source"
                className={cn(
                  "text-[11px] mt-1 font-medium",
                  fearGreed.isStale || fearGreed.isFallbackSource ? "text-amber-300/90" : "text-white/45"
                )}
              >
                Source: {fearGreed.source}
                {fearGreed.isStale && fearGreed.updatedAt
                  ? ` · Cached ${formatDateTime(fearGreed.updatedAt) || ""}`
                  : ""}
              </p>
            )}
          </div>
          {fearGreed.value !== null ? (
            <p
              data-testid="fear-greed-value"
              className={cn(
                "text-[13px] font-bold uppercase tracking-wide text-right",
                fearGreed.value >= 50 ? "text-emerald-400" : "text-red-400"
              )}
            >
              {fearGreed.value} {fearGreed.classification ?? ""}
            </p>
          ) : fearGreedError || fearGreedRaw?.error || (!fearGreedLoading && loadTimedOut) ? (
            <div data-testid="fear-greed-error" className="flex items-center gap-2">
              <span className="text-xs font-semibold text-rose-300">Unavailable</span>
              <button
                type="button"
                onClick={() => mutateFearGreed()}
                className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-white/[0.12] transition cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : (
            <span className="text-xs text-white/50">Loading...</span>
          )}
        </div>

        <div className="relative mb-5">
          <div 
            className="h-2.5 bg-gradient-to-r from-red-500 via-yellow-500 to-emerald-500 rounded-sm overflow-hidden"
            style={{ WebkitMaskImage: "repeating-linear-gradient(to right, black, black 2px, transparent 2px, transparent 4px)", maskImage: "repeating-linear-gradient(to right, black, black 2px, transparent 2px, transparent 4px)" }}
          />
          {fearGreed.value !== null && (
            <div className="absolute inset-x-0 -top-1.5 bottom-0 pointer-events-none">
              <motion.div
                initial={{ left: `${Math.max(0, Math.min(100, fearGreed.value))}%` }}
                animate={{ left: `${Math.max(0, Math.min(100, fearGreed.value))}%` }}
                className="absolute top-0 h-5 w-1 -translate-x-1/2 bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.8)]"
              />
            </div>
          )}
          <div className="flex justify-between text-[11px] text-white/40 font-medium px-0.5 pt-1.5 uppercase tracking-wide">
            <span>Fear</span>
            <span>Greed</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <p className="text-xs text-white/50">VIX</p>
            <p className="font-semibold text-white">{formatNumber(vix, { maximumFractionDigits: 2 })}</p>
          </div>
          <div>
            <p className="text-xs text-white/50">S&amp;P 500</p>
            <p className="font-semibold text-white">{formatNumber(indicators?.sp500?.price, { maximumFractionDigits: 2 })}</p>
            <p
              className={cn(
                "text-xs",
                (indicators?.sp500?.changePercent ?? 0) > 0
                  ? "text-green-400"
                  : (indicators?.sp500?.changePercent ?? 0) < 0
                    ? "text-red-400"
                    : "text-white/40"
              )}
            >
              {formatPercent(indicators?.sp500?.changePercent) ?? "\u2014"}
            </p>
          </div>
          <div>
            <p className="text-xs text-white/50">Bitcoin</p>
            <p className="font-semibold text-white">{formatNumber(indicators?.bitcoin?.price, { maximumFractionDigits: 0 })}</p>
            <p
              className={cn(
                "text-xs",
                (indicators?.bitcoin?.changePercent ?? 0) > 0
                  ? "text-green-400"
                  : (indicators?.bitcoin?.changePercent ?? 0) < 0
                    ? "text-red-400"
                    : "text-white/40"
              )}
            >
              {formatPercent(indicators?.bitcoin?.changePercent) ?? "\u2014"}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Market Heatmap */}
      <BuiMarketHeatmap onSelectStock={onViewStock} />

      {/* Market Summary */}
      <div className="glassy rounded-2xl p-5">
        <SectionTitle>Market Summary</SectionTitle>
        {news.length === 0 ? (
          <div className="mt-3 text-sm text-white/50">Loading summary...</div>
        ) : (
          <ul className="mt-3 space-y-2 text-[13px] text-white/75">
            {news.slice(0, 5).map((item, i) => {
              const href = item.url || item.link || item.source_url || null;
              return (
                <li key={i} className="flex gap-2">
                  <span aria-hidden>{"\u2022"}</span>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer" className="hover:underline">
                      {item.title || item.description}
                    </a>
                  ) : (
                    <span>{item.title || item.description}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Market Trends */}
      <div className="glassy rounded-2xl p-5">
        <SectionTitle>Market Trends & Regime</SectionTitle>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div className="rounded-xl bg-white/5 p-4">
            <div className="flex justify-between items-baseline mb-3">
              <p className="font-semibold text-white">Mid-Term</p>
              <p className="text-xs text-white/40">1-3 mo</p>
            </div>
            <ul className="space-y-2.5">
              <li className="flex items-start gap-2 text-[13px] text-white/80">
                <span className="text-emerald-400 text-[10px] mt-1">▲</span>
                {indicators?.sp500?.changePercent !== undefined && indicators?.sp500?.changePercent !== null
                  ? indicators.sp500.changePercent >= 0
                    ? "Equity Momentum Expansion"
                    : "Equity Volatility Consolidation"
                  : "Large Cap Valuation Dispersion"}
              </li>
              <li className="flex items-start gap-2 text-[13px] text-white/80">
                <span className="text-emerald-400 text-[10px] mt-1">▲</span>
                {vix === null
                  ? "Volatility Regime Unavailable"
                  : vix < 20
                    ? "Low Volatility Risk-On Regime"
                    : "Elevated Hedging Demand"}
              </li>
              <li className="flex items-start gap-2 text-[13px] text-white/80">
                <span className="text-emerald-400 text-[10px] mt-1">▲</span>
                {fearGreed.classification ? `${fearGreed.classification} Regime Positioning` : "Institutional Liquidity Flows"}
              </li>
            </ul>
          </div>
          <div className="rounded-xl bg-white/5 p-4">
            <div className="flex justify-between items-baseline mb-3">
              <p className="font-semibold text-white">Long-Term</p>
              <p className="text-xs text-white/40">6-12 mo</p>
            </div>
            <ul className="space-y-2.5">
              <li className="flex items-start gap-2 text-[13px] text-white/80">
                <span className="text-[#00D4FF] text-[10px] mt-1">◆</span>
                AI Compute Infrastructure Scaling
              </li>
              <li className="flex items-start gap-2 text-[13px] text-white/80">
                <span className="text-[#00D4FF] text-[10px] mt-1">◆</span>
                Central Bank Rate Normalization
              </li>
              <li className="flex items-start gap-2 text-[13px] text-white/80">
                <span className="text-[#00D4FF] text-[10px] mt-1">◆</span>
                Semiconductor Supply Re-Shoring
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Potential Early Signals */}
      <div className="glassy rounded-2xl p-5">
        <SectionTitle>Potential Early Signals</SectionTitle>
        {!hasSignals ? (
          <div className="mt-3 text-sm text-white/50">Loading signals...</div>
        ) : (
          <div className="grid grid-cols-2 gap-3 mt-3">
            {/* Congress */}
            {congressUnavailable ? (
              <div
                data-testid="congress-preview-error"
                className="rounded-xl bg-white/5 border border-rose-500/20 p-4 relative text-left flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => onNavigate?.("congress-trading")}
                  aria-label="Open Congress Trading"
                  className="absolute top-3 right-3 text-white/30 hover:text-white/60 transition-colors cursor-pointer"
                >
                  ↗
                </button>
                <div>
                  <p className="font-semibold text-white">Congress</p>
                  <p className="text-xs text-rose-300/80 mb-2">Disclosures unavailable</p>
                  <p className="text-xs text-white/55 line-clamp-2">{congressErrorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => mutateCongress()}
                  className="mt-3 inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/[0.12] transition cursor-pointer self-start"
                >
                  Retry
                </button>
              </div>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onNavigate?.("congress-trading")}
                className="rounded-xl bg-white/5 p-4 relative text-left transition-colors hover:bg-white/[0.08] cursor-pointer group"
              >
                <div className="absolute top-3 right-3 text-white/20 group-hover:text-white/40 transition-colors">↗</div>
                <div className="flex items-center gap-1.5 flex-wrap pr-4">
                  <p className="font-semibold text-white">Congress</p>
                  {congressPreview?.isStale && (
                    <span
                      data-testid="congress-preview-stale-badge"
                      className="rounded-full bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                    >
                      May be stale
                    </span>
                  )}
                </div>
                <p className="text-xs text-white/40 mb-2">
                  {congressPreview?.isStale && congressPreview.staleTimestamp
                    ? `Updated ${formatDateTime(congressPreview.staleTimestamp) || congressPreview.staleTimestamp}`
                    : "Most recent"}
                </p>
                {congressPreview ? (
                  <>
                    <p className="font-bold text-white mb-1">{congressPreview.symbol}</p>
                    <p className="text-[13px] font-semibold mb-2">
                      <span
                        className={
                          congressPreview.isEmpty
                            ? "text-white/50"
                            : congressPreview.action === "BUY"
                              ? "text-emerald-400"
                              : congressPreview.action === "SELL"
                                ? "text-red-400"
                                : "text-amber-400"
                        }
                      >
                        {congressPreview.action}
                      </span>{" "}
                      <span className="text-white/60">{congressPreview.amount}</span>
                    </p>
                    <p className="text-xs text-white/40 truncate">{congressPreview.person}</p>
                  </>
                ) : (
                  <>
                    <p className="font-bold text-white/40 mb-1">—</p>
                    <p className="text-[13px] font-semibold text-white/40 mb-2">
                      {congressLoading && !loadTimedOut ? "Loading..." : "Unavailable"}
                    </p>
                    <p className="text-xs text-white/40 truncate">
                      {congressLoading && !loadTimedOut ? "Fetching disclosures..." : "Congress data unavailable"}
                    </p>
                  </>
                )}
              </motion.button>
            )}
            {/* Reddit */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate?.("reddit-trending")}
              className="rounded-xl bg-white/5 p-4 relative text-left transition-colors hover:bg-white/[0.08] cursor-pointer group"
            >
              <div className="absolute top-3 right-3 text-white/20 group-hover:text-white/40 transition-colors">↗</div>
              <p className="font-semibold text-white">Reddit</p>
              <p className="text-xs text-white/40 mb-2">Trending</p>
              <p className="font-bold text-white mb-1">{redditData.symbol}</p>
              <p className="text-[13px] font-semibold text-emerald-400 mb-2">
                {redditData.rankChange}
              </p>
              <p className="text-xs text-white/40">{redditData.mentions}</p>
            </motion.button>
            {/* Insider */}
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onNavigate?.("insider-trading")}
              className="rounded-xl bg-white/5 p-4 relative text-left transition-colors hover:bg-white/[0.08] cursor-pointer group"
            >
              <div className="absolute top-3 right-3 text-white/20 group-hover:text-white/40 transition-colors">↗</div>
              <p className="font-semibold text-white">Insider</p>
              <p className="text-xs text-white/40 mb-2">Most recent</p>
              <p className="font-bold text-white mb-1">{insiderData.symbol}</p>
              <p className="text-[13px] font-semibold mb-2">
                <span className={insiderData.action === "BUY" ? "text-emerald-400" : "text-red-400"}>
                  {insiderData.action}
                </span> <span className="text-white/60">{insiderData.price}</span>
              </p>
              <p className="text-xs text-white/40">{insiderData.person}</p>
            </motion.button>
            {/* Super Investors */}
            {superInvestorUnavailable ? (
              <div
                data-testid="super-investors-preview-error"
                className="rounded-xl bg-white/5 border border-rose-500/20 p-4 relative text-left flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => onNavigate?.("super-investors")}
                  aria-label="Open Super Investors"
                  className="absolute top-3 right-3 text-white/30 hover:text-white/60 transition-colors cursor-pointer"
                >
                  ↗
                </button>
                <div>
                  <p className="font-semibold text-white">Super Investors</p>
                  <p className="text-xs text-rose-300/80 mb-2">13F unavailable</p>
                  <p className="text-xs text-white/55 line-clamp-2">{superInvestorErrorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => mutateSuperInvestors()}
                  className="mt-3 inline-flex items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/[0.12] transition cursor-pointer self-start"
                >
                  Retry
                </button>
              </div>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onNavigate?.("super-investors")}
                className="rounded-xl bg-white/5 p-4 relative text-left transition-colors hover:bg-white/[0.08] cursor-pointer group"
              >
                <div className="absolute top-3 right-3 text-white/20 group-hover:text-white/40 transition-colors">↗</div>
                <p className="font-semibold text-white">Super Investors</p>
                <p className="text-xs text-white/40 mb-2">
                  {superInvestorPreview?.quarter ? `13F · ${superInvestorPreview.quarter}` : "SEC 13F-HR"}
                </p>
                {superInvestorPreview ? (
                  <>
                    <p className="font-bold text-white mb-1 truncate">{superInvestorPreview.symbol}</p>
                    <p
                      className={cn(
                        "text-[13px] font-semibold mb-2",
                        superInvestorPreview.isEmpty
                          ? "text-white/50"
                          : /exit|reduc/i.test(superInvestorPreview.action)
                            ? "text-amber-400"
                            : "text-emerald-400"
                      )}
                    >
                      {superInvestorPreview.action}
                    </p>
                    <p className="text-xs text-white/40 truncate">{superInvestorPreview.firm}</p>
                  </>
                ) : (
                  <>
                    <p className="font-bold text-white/40 mb-1">—</p>
                    <p className="text-[13px] font-semibold text-white/40 mb-2">
                      {superInvestorsLoading && !loadTimedOut ? "Loading..." : "Unavailable"}
                    </p>
                    <p className="text-xs text-white/40 truncate">
                      {superInvestorsLoading && !loadTimedOut ? "Fetching 13F filings..." : "SEC 13F data unavailable"}
                    </p>
                  </>
                )}
              </motion.button>
            )}
          </div>
        )}
      </div>

      {/* Upcoming Events */}
      <div className="glassy rounded-2xl p-5">
        <SectionTitle>Upcoming Events</SectionTitle>
        {eventsError ? (
          <div className="mt-4 text-sm text-red-400">
            {eventsError instanceof Error ? eventsError.message : "Failed to load events."}
          </div>
        ) : !events ? (
          <div className="mt-4 text-sm text-white/50">Loading events...</div>
        ) : events.error ? (
          <div className="mt-4 text-sm text-red-400">{events.error}</div>
        ) : (
          <div className="mt-4 space-y-3 text-sm text-white/80">
            {(events?.earnings ?? []).slice(0, 4).map((e, i) => (
              <div key={`earnings-${i}`}>
                {"\u2022"} Earnings: {e.symbol ?? "\u2014"} {e.date ? `\u2014 ${e.date}` : ""} {e.hour ? `(${e.hour})` : ""}
              </div>
            ))}
            {(events?.economic ?? []).slice(0, 4).map((e, i) => (
              <div key={`eco-${i}`}>
                {"\u2022"} {e.event ?? "\u2014"}
                {e.time ? ` \u2014 ${formatDateTime(e.time)}` : ""}
                {e.country ? ` \u00b7 ${e.country}` : ""}
                {e.impact ? ` \u00b7 ${e.impact}` : ""}
              </div>
            ))}
            {(events?.earnings ?? []).length === 0 && (events?.economic ?? []).length === 0 && (
              <div className="text-white/50">No upcoming events found.</div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
