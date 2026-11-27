export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

const FINNHUB_KEY = getEnv("FINNHUB_API_KEY");

function isIndianExchangeSymbol(symbol: string) {
  return /\.(NS|BO)$/i.test(symbol);
}

function positiveFinite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function extractLatestTimeseriesRaw(
  timeseriesResult: any[],
  type: string,
  expectedCurrency?: string | null
): number | null {
  const series = timeseriesResult.find((item) => item?.meta?.type?.[0] === type);
  if (!series) return null;
  const entries: any[] = Array.isArray(series[type]) ? series[type] : [];
  const metaCurrency = typeof series?.meta?.currencyCode === "string" ? series.meta.currencyCode : null;

  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = entries[i];
    if (!entry) continue;
    const raw = positiveFinite(entry?.reportedValue?.raw ?? entry?.dataValue);
    if (raw === null) continue;
    const entryCurrency = typeof entry?.currencyCode === "string" ? entry.currencyCode : metaCurrency;
    if (expectedCurrency && entryCurrency && entryCurrency !== expectedCurrency) {
      return null;
    }
    return raw;
  }
  return null;
}

async function fetchYahooProfileTimeseries(symbol: string): Promise<any[]> {
  const now = Math.floor(Date.now() / 1000);
  const start = now - 86400 * 500;
  const types = "trailingMarketCap%2CquarterlyOrdinarySharesNumber%2CannualOrdinarySharesNumber";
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
    console.error(`[stock/profile] Yahoo timeseries fetch failed for ${symbol}:`, err);
    return [];
  }
}

async function getYahooProfile(symbol: string) {
  const chartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
  const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&quotesCount=1&newsCount=0`;

  const [chartRes, searchRes, timeseriesResult] = await Promise.all([
    fetch(chartUrl, { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" } }),
    fetch(searchUrl, { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" } }),
    fetchYahooProfileTimeseries(symbol),
  ]);

  if (!chartRes.ok) throw new Error(`Yahoo chart request failed: ${chartRes.status}`);

  const chartData = await chartRes.json();
  const searchData = searchRes.ok ? await searchRes.json() : null;
  const meta = chartData?.chart?.result?.[0]?.meta || {};
  const searchQuote = Array.isArray(searchData?.quotes) ? searchData.quotes[0] : null;
  const companyName = meta.longName || meta.shortName || searchQuote?.longname || searchQuote?.shortname || symbol.toUpperCase();
  const exchange = meta.fullExchangeName || searchQuote?.exchDisp || meta.exchangeName || "";
  const currency = meta.currency || "USD";

  // Yahoo values are already in raw currency dollars and raw share counts (not millions).
  const marketCapitalization =
    extractLatestTimeseriesRaw(timeseriesResult, "trailingMarketCap", currency) ??
    positiveFinite(meta.marketCap);
  const shareOutstanding =
    extractLatestTimeseriesRaw(timeseriesResult, "quarterlyOrdinarySharesNumber") ??
    extractLatestTimeseriesRaw(timeseriesResult, "annualOrdinarySharesNumber");

  return {
    symbol: symbol.toUpperCase(),
    companyName,
    description: searchQuote?.sector || searchQuote?.industry || exchange || "",
    sector: searchQuote?.sector || "",
    industry: searchQuote?.industry || "",
    ceo: "",
    website: "",
    image: "",
    exchange,
    currency,
    country: isIndianExchangeSymbol(symbol) ? "IN" : "",
    ipoDate: "",
    fullTimeEmployees: "",
    marketCapitalization,
    shareOutstanding,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol");
  if (!symbol) return NextResponse.json({ error: "Query parameter 'symbol' is required." }, { status: 400 });

  if (isIndianExchangeSymbol(symbol)) {
    try {
      return NextResponse.json(await getYahooProfile(symbol));
    } catch (yahooError) {
      console.error(`[stock/profile] Yahoo primary profile failed for ${symbol}:`, yahooError);
      // Fall through to Finnhub when Yahoo is temporarily unavailable.
    }
  }

  if (!FINNHUB_KEY) return NextResponse.json({ error: "FINNHUB_API_KEY not configured." }, { status: 500 });

  try {
    const url = `https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${FINNHUB_KEY}`;
    const res = await fetch(url, { next: { revalidate: 300 } });

    if (!res.ok) throw new Error("Finnhub profile request failed");
    
    const data = await res.json();
    if (!data || Object.keys(data).length === 0) {
      return NextResponse.json(null);
    }
    
    let description = data.finnhubIndustry || "";
    
    // Attempt to fetch a better description from Wikipedia
    if (data.name) {
      try {
        const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(data.name)}&utf8=&format=json`;
        const searchRes = await fetch(searchUrl, { next: { revalidate: 86400 } });
        const searchData = await searchRes.json();
        
        if (searchData?.query?.search?.[0]?.title) {
          const title = searchData.query.search[0].title;
          const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
          const summaryRes = await fetch(summaryUrl, { next: { revalidate: 86400 } });
          const summaryData = await summaryRes.json();
          
          if (summaryData?.extract) {
            description = summaryData.extract;
          }
        }
      } catch (e) {
        console.error(`[stock/profile] Failed to fetch Wikipedia description for ${symbol}:`, e);
      }
    }
    
    const rawMarketCap = positiveFinite(data.marketCapitalization);
    const rawShares = positiveFinite(data.shareOutstanding);

    const profile = {
      symbol: data.ticker,
      companyName: data.name,
      description: description,
      sector: data.finnhubIndustry || "",
      industry: data.finnhubIndustry || "",
      ceo: "",
      website: data.weburl || "",
      image: data.logo || "",
      exchange: data.exchange || "",
      currency: data.currency || "",
      country: data.country || "",
      ipoDate: data.ipo || "",
      fullTimeEmployees: "",
      // Finnhub profile2 reports marketCapitalization and shareOutstanding in millions; normalize to raw units for formatLargeNumber.
      marketCapitalization: rawMarketCap !== null ? rawMarketCap * 1_000_000 : null,
      shareOutstanding: rawShares !== null ? rawShares * 1_000_000 : null,
    };

    return NextResponse.json(profile);
  } catch (error) {
    console.error(`[stock/profile] Finnhub profile failed for ${symbol}:`, error);
    try {
      return NextResponse.json(await getYahooProfile(symbol));
    } catch (yahooFallbackError) {
      console.error(`[stock/profile] Yahoo fallback profile failed for ${symbol}:`, yahooFallbackError);
      return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to fetch profile." }, { status: 502 });
    }
  }
}
