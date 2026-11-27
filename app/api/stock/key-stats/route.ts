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

function computeAvgVolume(chartResult: any, trailingTradingDays: number = 63): number | null {
  const rawVolumes: unknown[] = chartResult?.indicators?.quote?.[0]?.volume || [];
  const validVolumes = rawVolumes.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0);
  if (validVolumes.length === 0) return null;
  const slice = validVolumes.slice(-trailingTradingDays);
  const sum = slice.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / slice.length);
}

async function fetchYahooKeyStatsTimeseries(symbol: string): Promise<any[]> {
  const now = Math.floor(Date.now() / 1000);
  const start = now - 86400 * 500;
  const types = [
    "trailingMarketCap",
    "trailingPeRatio",
    "trailingDilutedEPS",
    "trailingBasicEPS",
    "trailingTotalRevenue",
    "annualTotalRevenue",
    "trailingNetIncome",
    "annualNetIncome",
    "trailingDividendYield",
  ].join("%2C");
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
    console.error(`[stock/key-stats] Yahoo timeseries fetch failed for ${symbol}:`, err);
    return [];
  }
}

async function getYahooKeyStats(symbol: string) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1y`;
  const [res, timeseriesResult] = await Promise.all([
    fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": "Mozilla/5.0" },
    }),
    fetchYahooKeyStatsTimeseries(symbol),
  ]);

  if (!res.ok) throw new Error(`Yahoo chart request failed: ${res.status}`);

  const data = await res.json();
  const result = data?.chart?.result?.[0];
  const meta = result?.meta || {};
  const tradingCurrency = typeof meta.currency === "string" && meta.currency ? meta.currency : null;
  const weekLow = positiveFinite(meta.fiftyTwoWeekLow);
  const weekHigh = positiveFinite(meta.fiftyTwoWeekHigh);

  const revenue =
    extractTimeseriesValue(timeseriesResult, "trailingTotalRevenue", tradingCurrency, true) ??
    extractTimeseriesValue(timeseriesResult, "annualTotalRevenue", tradingCurrency, true);
  const netIncome =
    extractTimeseriesValue(timeseriesResult, "trailingNetIncome", tradingCurrency) ??
    extractTimeseriesValue(timeseriesResult, "annualNetIncome", tradingCurrency);

  const rawYahooDividendYield = extractTimeseriesValue(timeseriesResult, "trailingDividendYield", null, true);

  return [{
    avgVolume: positiveFinite(meta.averageDailyVolume3Month) ?? computeAvgVolume(result),
    marketCap:
      extractTimeseriesValue(timeseriesResult, "trailingMarketCap", tradingCurrency, true) ??
      positiveFinite(meta.marketCap),
    peRatio: extractTimeseriesValue(timeseriesResult, "trailingPeRatio", null, true),
    weekRange52: weekLow !== null && weekHigh !== null ? `${weekLow.toFixed(2)} - ${weekHigh.toFixed(2)}` : null,
    eps:
      extractTimeseriesValue(timeseriesResult, "trailingDilutedEPS", tradingCurrency) ??
      extractTimeseriesValue(timeseriesResult, "trailingBasicEPS", tradingCurrency),
    revenue,
    netIncome,
    beta: null,
    // Yahoo trailingDividendYield is a decimal ratio (e.g. 0.0052 = 0.52%); normalize to percent units matching Finnhub.
    dividendYield: rawYahooDividendYield !== null ? rawYahooDividendYield * 100 : null,
    profitMargin: revenue !== null && revenue > 0 && netIncome !== null ? netIncome / revenue : null,
  }];
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol");
  if (!symbol) return NextResponse.json({ error: "Query parameter 'symbol' is required." }, { status: 400 });

  if (isIndianExchangeSymbol(symbol)) {
    try {
      return NextResponse.json(await getYahooKeyStats(symbol));
    } catch (yahooError) {
      console.error(`[stock/key-stats] Yahoo primary fetch failed for ${symbol}:`, yahooError);
      // Fall through to Finnhub when Yahoo is temporarily unavailable.
    }
  }

  if (!FINNHUB_KEY) return NextResponse.json({ error: "FINNHUB_API_KEY not configured." }, { status: 500 });

  try {
    const [profileRes, metricRes] = await Promise.all([
      fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_KEY}`, { next: { revalidate: 300 } }),
      fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(symbol)}&metric=all&token=${FINNHUB_KEY}`, { next: { revalidate: 300 } })
    ]);

    if (!profileRes.ok && !metricRes.ok) {
      throw new Error(`Finnhub key stats failed (${profileRes.status}/${metricRes.status})`);
    }

    const profile = profileRes.ok ? await profileRes.json() : null;
    const metricData = metricRes.ok ? await metricRes.json() : null;
    const metric = metricData?.metric || {};

    const rawShares = positiveFinite(profile?.shareOutstanding);
    const sharesOutstanding = rawShares !== null ? rawShares * 1_000_000 : null;
    const rawMarketCap = positiveFinite(profile?.marketCapitalization);
    const eps = finiteNumber(metric["epsTTM"]);
    const revPerShare = finiteNumber(metric["revenuePerShareTTM"]);
    const rawAvgVolume = positiveFinite(metric["3MonthAverageTradingVolume"]);
    const weekLow = positiveFinite(metric["52WeekLow"]);
    const weekHigh = positiveFinite(metric["52WeekHigh"]);
    const netProfitMargin = finiteNumber(metric["netProfitMarginTTM"]);

    const stats = {
      avgVolume: rawAvgVolume !== null ? rawAvgVolume * 1_000_000 : null,
      marketCap: rawMarketCap !== null ? rawMarketCap * 1_000_000 : null,
      peRatio: positiveFinite(metric["peTTM"]) ?? positiveFinite(metric["peExclExtraTTM"]),
      weekRange52: weekLow !== null && weekHigh !== null ? `${weekLow.toFixed(2)} - ${weekHigh.toFixed(2)}` : null,
      eps,
      revenue: sharesOutstanding !== null && revPerShare !== null ? revPerShare * sharesOutstanding : null,
      netIncome: sharesOutstanding !== null && eps !== null ? eps * sharesOutstanding : null,
      beta: finiteNumber(metric["beta"]),
      dividendYield: positiveFinite(metric["dividendYieldIndicatedAnnual"]),
      profitMargin: netProfitMargin !== null ? netProfitMargin / 100 : null,
    };

    return NextResponse.json([stats]);
  } catch (error) {
    console.error(`[stock/key-stats] Finnhub key stats failed for ${symbol}:`, error);
    try {
      return NextResponse.json(await getYahooKeyStats(symbol));
    } catch (yahooFallbackError) {
      console.error(`[stock/key-stats] Yahoo fallback key stats failed for ${symbol}:`, yahooFallbackError);
      return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to fetch key stats." }, { status: 502 });
    }
  }
}
