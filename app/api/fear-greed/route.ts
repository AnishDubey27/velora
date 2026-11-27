export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";

type FearGreedReading = {
  value: number;
  classification: string;
  source: string;
  timestamp?: string;
  updatedAt: string;
  isFallbackSource?: boolean;
};

let lastKnownFearGreed: FearGreedReading | null = null;

function classifyFearGreedScore(score: number): string {
  if (score <= 24) return "Extreme Fear";
  if (score <= 44) return "Fear";
  if (score <= 55) return "Neutral";
  if (score <= 74) return "Greed";
  return "Extreme Greed";
}

function formatRating(rawRating: unknown, score: number): string {
  if (typeof rawRating === "string" && rawRating.trim().length > 0) {
    return rawRating
      .trim()
      .split(/\s+/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(" ");
  }
  return classifyFearGreedScore(score);
}

export async function GET() {
  // Primary: CNN Fear & Greed (US Stock Market)
  try {
    const res = await fetch("https://production.dataviz.cnn.io/index/fearandgreed/graphdata", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
        "Accept": "application/json, text/plain, */*",
        "Referer": "https://www.cnn.com/markets/fear-and-greed",
      },
    });

    if (!res.ok) {
      console.error(`[/api/fear-greed] CNN Fear & Greed returned HTTP ${res.status}`);
    } else {
      const data = await res.json();
      const rawScore = data?.fear_and_greed?.score;
      const parsedScore =
        typeof rawScore === "number"
          ? rawScore
          : typeof rawScore === "string" && rawScore.trim() !== ""
            ? Number(rawScore)
            : NaN;

      if (Number.isFinite(parsedScore)) {
        const value = Math.max(0, Math.min(100, Math.round(parsedScore)));
        const responseData: FearGreedReading = {
          value,
          classification: formatRating(data?.fear_and_greed?.rating, value),
          source: "CNN Business (US Stocks)",
          timestamp: typeof data?.fear_and_greed?.timestamp === "string" ? data.fear_and_greed.timestamp : undefined,
          updatedAt: new Date().toISOString(),
          isFallbackSource: false,
        };
        lastKnownFearGreed = responseData;
        return NextResponse.json(responseData);
      }

      console.error("[/api/fear-greed] CNN Fear & Greed payload missing valid numeric score", {
        hasScore: rawScore !== undefined && rawScore !== null,
      });
    }
  } catch (error) {
    console.error("[/api/fear-greed] CNN Fear & Greed fetch failed:", error);
  }

  // Secondary: Alternative.me Crypto Fear & Greed fallback (explicitly labeled by source)
  try {
    const res = await fetch("https://api.alternative.me/fng/?limit=1", {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      console.error(`[/api/fear-greed] Alternative.me Crypto fallback returned HTTP ${res.status}`);
    } else {
      const data = await res.json();
      const entry = data?.data?.[0];
      const rawVal = entry?.value;
      const parsedVal =
        typeof rawVal === "number"
          ? rawVal
          : typeof rawVal === "string" && rawVal.trim() !== ""
            ? Number.parseInt(rawVal, 10)
            : NaN;

      if (Number.isFinite(parsedVal)) {
        const value = Math.max(0, Math.min(100, parsedVal));
        const responseData: FearGreedReading = {
          value,
          classification: formatRating(entry?.value_classification, value),
          source: "Alternative.me (Crypto)",
          updatedAt: new Date().toISOString(),
          isFallbackSource: true,
        };
        lastKnownFearGreed = responseData;
        return NextResponse.json(responseData);
      }

      console.error("[/api/fear-greed] Alternative.me Crypto payload missing valid numeric score");
    }
  } catch (err) {
    console.error("[/api/fear-greed] Alternative.me Crypto fallback fetch failed:", err);
  }

  // If upstream is temporarily unavailable, serve last known reading ONLY with explicit stale markers
  if (lastKnownFearGreed) {
    return NextResponse.json({
      ...lastKnownFearGreed,
      source: `Cached (${lastKnownFearGreed.source})`,
      isCached: true,
      isStale: true,
      servedAt: new Date().toISOString(),
    });
  }

  return NextResponse.json(
    { error: "Fear & Greed Index is temporarily unavailable." },
    { status: 503 }
  );
}