import { NextResponse } from "next/server";

export const revalidate = 21600;
export const dynamic = "force-dynamic";

interface CongressTrade {
  politician: string;
  party: string;
  chamber: "House" | "Senate";
  ticker: string;
  action: "BUY" | "SELL" | "EXCHANGE";
  amount: string;
  date: string;
}

function normalizeAction(transactionType: string): "BUY" | "SELL" | "EXCHANGE" {
  const lower = (transactionType || "").toLowerCase();
  if (lower.includes("purchase") || lower.includes("buy")) return "BUY";
  if (lower.includes("sale") || lower.includes("sell")) return "SELL";
  return "EXCHANGE";
}

function normalizeParty(party: string): string {
  if (!party) return "Unknown";
  const upper = party.trim().toUpperCase();
  if (upper === "DEMOCRAT" || upper === "DEMOCRATIC" || upper === "D") return "D";
  if (upper === "REPUBLICAN" || upper === "R") return "R";
  if (upper === "INDEPENDENT" || upper === "I") return "I";
  return party.trim().charAt(0).toUpperCase();
}

// In-memory cache for congress trades (TTL: 12 hours)
let congressCache: { data: CongressTrade[]; timestamp: number } | null = null;
const CACHE_TTL = 12 * 60 * 60 * 1000;

const UNAVAILABLE_MESSAGE =
  "Congressional trading disclosures are temporarily unavailable from upstream sources.";

function buildSuccessResponse(
  trades: CongressTrade[],
  opts: { isStale: boolean; cachedAt: number; servedAt?: number }
) {
  const servedAtMs = opts.servedAt ?? Date.now();
  return NextResponse.json({
    trades,
    isStale: opts.isStale,
    servedAt: new Date(servedAtMs).toISOString(),
    cachedAt: new Date(opts.cachedAt).toISOString(),
  });
}

function buildUnavailableOrStaleResponse() {
  const now = Date.now();
  if (congressCache) {
    return buildSuccessResponse(congressCache.data, {
      isStale: true,
      cachedAt: congressCache.timestamp,
      servedAt: now,
    });
  }
  return NextResponse.json(
    {
      error: UNAVAILABLE_MESSAGE,
      trades: [] as CongressTrade[],
      servedAt: new Date(now).toISOString(),
    },
    { status: 503 }
  );
}

async function parseFeedTransactions(
  res: PromiseSettledResult<Response>,
  chamber: "House" | "Senate"
): Promise<{ ok: boolean; trades: CongressTrade[] }> {
  const personKey = chamber === "House" ? "representative" : "senator";
  if (res.status === "rejected") {
    console.error(`[GET /api/signals/congress] ${chamber} feed fetch failed:`, res.reason);
    return { ok: false, trades: [] };
  }
  if (!res.value.ok) {
    console.error(`[GET /api/signals/congress] ${chamber} feed returned HTTP ${res.value.status}`);
    return { ok: false, trades: [] };
  }

  try {
    const text = await res.value.text();
    if (!text.trimStart().startsWith("[")) {
      console.error(`[GET /api/signals/congress] ${chamber} feed returned non-array payload`);
      return { ok: false, trades: [] };
    }
    const rawTxs = JSON.parse(text);
    if (!Array.isArray(rawTxs)) {
      console.error(`[GET /api/signals/congress] ${chamber} feed parsed payload is not an array`);
      return { ok: false, trades: [] };
    }

    const trades: CongressTrade[] = [];
    for (const tx of rawTxs) {
      const person = tx?.[personKey];
      if (!person || typeof tx.ticker !== "string") continue;
      const cleanedTicker = tx.ticker.replace(/\s+/g, "");
      if (!cleanedTicker || cleanedTicker === "--" || cleanedTicker === "N/A") continue;

      trades.push({
        politician: String(person) || "Unknown",
        party: normalizeParty(tx.party || ""),
        chamber,
        ticker: cleanedTicker,
        action: normalizeAction(tx.transaction_type || tx.type || ""),
        amount: tx.amount || "N/A",
        date: tx.transaction_date || "",
      });
    }
    return { ok: true, trades };
  } catch (err) {
    console.error(`[GET /api/signals/congress] Error parsing ${chamber} data:`, err);
    return { ok: false, trades: [] };
  }
}

export async function GET() {
  if (congressCache && Date.now() - congressCache.timestamp < CACHE_TTL) {
    return buildSuccessResponse(congressCache.data, {
      isStale: false,
      cachedAt: congressCache.timestamp,
    });
  }

  try {
    // Fetch House and Senate data with strict timeouts
    const [houseRes, senateRes] = await Promise.allSettled([
      fetch(
        "https://house-stock-watcher-data.s3-us-west-2.amazonaws.com/data/all_transactions.json",
        { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(3000) }
      ),
      fetch(
        "https://senate-stock-watcher-data.s3-us-west-2.amazonaws.com/data/all_transactions.json",
        { cache: "no-store", headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(3000) }
      ),
    ]);

    const [houseFeed, senateFeed] = await Promise.all([
      parseFeedTransactions(houseRes, "House"),
      parseFeedTransactions(senateRes, "Senate"),
    ]);
    const results = [...houseFeed.trades, ...senateFeed.trades];

    if (results.length === 0) {
      if (!houseFeed.ok || !senateFeed.ok) {
        return buildUnavailableOrStaleResponse();
      }
      const now = Date.now();
      return buildSuccessResponse([], { isStale: false, cachedAt: now, servedAt: now });
    }

    // Sort by date (most recent first)
    results.sort((a, b) => {
      const timeB = new Date(b.date).getTime();
      const timeA = new Date(a.date).getTime();
      return (Number.isFinite(timeB) ? timeB : 0) - (Number.isFinite(timeA) ? timeA : 0);
    });

    const top30 = results.slice(0, 30);
    const now = Date.now();
    congressCache = { data: top30, timestamp: now };

    return buildSuccessResponse(top30, { isStale: false, cachedAt: now, servedAt: now });
  } catch (error) {
    console.error("[GET /api/signals/congress] Congress trading API error:", error);
    return buildUnavailableOrStaleResponse();
  }
}
