export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

const FINNHUB_KEY = getEnv("FINNHUB_API_KEY");

function isIndianExchangeSymbol(symbol: string) {
  return /\.(NS|BO)$/i.test(symbol);
}

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function positiveFinite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function extractTimeseriesValue(
  timeseriesResult: any[],
  type: string,
  expectedCurrency?: string | null,
  positiveOnly: boolean = false
): number | null {
  const series = timeseriesResult.find((item) => item?.meta?.type?.[0] === type);
  if (!series) return null;
  const entries: any[] = Array.isArray(series[type]) ? series[type] : [];
  const metaCurrency = typeof series?.meta?.currencyCode === "string" ? series.meta.currencyCode : null;

  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (!entry) continue;
    const raw = entry?.reportedValue?.raw ?? entry?.dataValue;
    const parsed = positiveOnly ? positiveFinite(raw) : finiteNumber(raw);
    if (parsed === null) continue;
    const entryCurrency = typeof entry?.currencyCode === "string" ? entry.currencyCode : metaCurrency;
    if (expectedCurrency && entryCurrency && entryCurrency !== expectedCurrency) {
      return null;
    }
    return parsed;
  }
  return null;
}

async function fetchYahooQuoteTimeseries(symbol: string): Promise<any[]> {
  const now = Math.floor(Date.now() / 1000);
  const start = now - 86400 * 500;
  const types = "trailingMarketCap%2CtrailingPeRatio%2CtrailingDilutedEPS%2CtrailingBasicEPS";
  const url = `https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${encodeURIComponent(symbol)}?type=${types}&period1=${start}&period2=${now}`;
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.timeseries?.result) ? json.timeseries.result : [];
  } catch (err) {
    console.error(`[stock/quote] Yahoo timeseries fetch failed for ${symbol}:`, err);
    return [];
  }
}

async function getYahooQuote(symbol: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
  const [res, timeseriesResult] = await Promise.all([
    fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0" },
    }),
    fetchYahooQuoteTimeseries(symbol),
  ]);

  if (!res.ok) throw new Error(`Yahoo chart request failed: ${res.status}`);

  const data = await res.json();
  const result = data?.chart?.result?.[0];
  if (!result) throw new Error("No chart result");

  const meta = result.meta || {};
  const quote = result.indicators?.quote?.[0] || {};
  const timestamps: number[] = result.timestamp || [];
  const closes: (number | null)[] = quote.close || [];
  const opens: (number | null)[] = quote.open || [];
  const highs: (number | null)[] = quote.high || [];
  const lows: (number | null)[] = quote.low || [];
  const volumes: (number | null)[] = quote.volume || [];

  const validCloseIndices: number[] = [];
  for (let i = 0; i < closes.length; i++) {
    if (closes[i] != null) validCloseIndices.push(i);
  }
  const latestIndex = validCloseIndices.length > 0 ? validCloseIndices[validCloseIndices.length - 1] : -1;

  const price =
    positiveFinite(meta.regularMarketPrice) ??
    (latestIndex >= 0 ? positiveFinite(closes[latestIndex]) : null);
  if (price === null) throw new Error(`Yahoo quote missing valid price for ${symbol}`);

  const priorCloseIdx = validCloseIndices.length >= 2 ? validCloseIndices[validCloseIndices.length - 2] : -1;
  const previousClose =
    positiveFinite(meta.previousClose) ??
    (priorCloseIdx >= 0 ? positiveFinite(closes[priorCloseIdx]) : null) ??
    positiveFinite(meta.chartPreviousClose);
  const change = previousClose !== null ? price - previousClose : 0;
  const changesPercentage = previousClose !== null && previousClose > 0 ? (change / previousClose) * 100 : 0;
  const tradingCurrency = typeof meta.currency === "string" && meta.currency ? meta.currency : "USD";

  return {
    symbol: symbol.toUpperCase(),
    name: meta.longName || meta.shortName || symbol.toUpperCase(),
    price,
    change,
    changesPercentage,
    dayLow: positiveFinite(meta.regularMarketDayLow) ?? (latestIndex >= 0 ? positiveFinite(lows[latestIndex]) : null),
    dayHigh: positiveFinite(meta.regularMarketDayHigh) ?? (latestIndex >= 0 ? positiveFinite(highs[latestIndex]) : null),
    yearLow: positiveFinite(meta.fiftyTwoWeekLow),
    yearHigh: positiveFinite(meta.fiftyTwoWeekHigh),
    volume: positiveFinite(meta.regularMarketVolume) ?? (latestIndex >= 0 ? positiveFinite(volumes[latestIndex]) : null),
    avgVolume: positiveFinite(meta.averageDailyVolume3Month),
    marketCap:
      extractTimeseriesValue(timeseriesResult, "trailingMarketCap", tradingCurrency, true) ??
      positiveFinite(meta.marketCap),
    pe: extractTimeseriesValue(timeseriesResult, "trailingPeRatio", null, true),
    eps:
      extractTimeseriesValue(timeseriesResult, "trailingDilutedEPS", tradingCurrency) ??
      extractTimeseriesValue(timeseriesResult, "trailingBasicEPS", tradingCurrency),
    open: positiveFinite(meta.regularMarketOpen) ?? (latestIndex >= 0 ? positiveFinite(opens[latestIndex]) : null),
    previousClose,
    timestamp: meta.regularMarketTime || (latestIndex >= 0 ? timestamps[latestIndex] : Math.floor(Date.now() / 1000)),
    currency: tradingCurrency,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol");
  if (!symbol) return NextResponse.json({ error: "Query parameter 'symbol' is required." }, { status: 400 });

  if (isIndianExchangeSymbol(symbol)) {
    try {
      return NextResponse.json(await getYahooQuote(symbol));
    } catch (yahooError) {
      console.error(`[stock/quote] Yahoo primary quote failed for ${symbol}:`, yahooError);
      // Fall through to Finnhub when Yahoo is temporarily unavailable.
    }
  }

  if (!FINNHUB_KEY) return NextResponse.json({ error: "FINNHUB_API_KEY not configured." }, { status: 500 });

  try {
    const [quoteRes, profileRes, metricRes] = await Promise.all([
      fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_KEY}`, { cache: "no-store" }),
      fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_KEY}`, { next: { revalidate: 300 } }),
      fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all&token=${FINNHUB_KEY}`, { next: { revalidate: 300 } })
    ]);

    if (!quoteRes.ok) throw new Error("Finnhub quote request failed");
    
    const quote = await quoteRes.json();
    const price = positiveFinite(quote?.c);
    if (price === null) throw new Error(`Finnhub returned no valid price for ${symbol}`);

    const profile = profileRes.ok ? await profileRes.json() : null;
    const metricData = metricRes.ok ? await metricRes.json() : null;
    const metric = metricData?.metric || {};
    const rawVolume = positiveFinite(metric["10DayAverageTradingVolume"]);
    const rawAvgVolume = positiveFinite(metric["3MonthAverageTradingVolume"]);
    const rawMarketCap = positiveFinite(profile?.marketCapitalization);

    const stockQuote = {
      symbol: symbol.toUpperCase(),
      name: profile?.name || symbol.toUpperCase(),
      price,
      change: finiteNumber(quote?.d) ?? 0,
      changesPercentage: finiteNumber(quote?.dp) ?? 0,
      dayLow: positiveFinite(quote?.l),
      dayHigh: positiveFinite(quote?.h),
      yearLow: positiveFinite(metric["52WeekLow"]),
      yearHigh: positiveFinite(metric["52WeekHigh"]),
      volume: rawVolume !== null ? rawVolume * 1_000_000 : null,
      avgVolume: rawAvgVolume !== null ? rawAvgVolume * 1_000_000 : null,
      marketCap: rawMarketCap !== null ? rawMarketCap * 1_000_000 : null,
      pe: positiveFinite(metric["peTTM"]) ?? positiveFinite(metric["peExclExtraTTM"]),
      eps: finiteNumber(metric["epsTTM"]),
      open: positiveFinite(quote?.o),
      previousClose: positiveFinite(quote?.pc),
      timestamp: positiveFinite(quote?.t) ?? Math.floor(Date.now() / 1000),
      ...(typeof profile?.currency === "string" && profile.currency ? { currency: profile.currency } : {}),
    };

    return NextResponse.json(stockQuote);
  } catch (error) {
    console.error(`[stock/quote] Finnhub quote failed for ${symbol}:`, error);
    try {
      return NextResponse.json(await getYahooQuote(symbol));
    } catch (yahooFallbackError) {
      console.error(`[stock/quote] Yahoo fallback quote failed for ${symbol}:`, yahooFallbackError);
      return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to fetch quote." }, { status: 502 });
    }
  }
}
