export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { SKILLS_CATALOG, toPublicSkill, type PublicSkill } from "@/lib/skills-catalog";

const MARKETAUX_KEY = getEnv('MARKETAUX_API_KEY');

function scoreFromHeadlines(headlines: string[]) {
  const scores: Record<string, number> = Object.fromEntries(
    SKILLS_CATALOG.map((skill) => [skill.id, 0])
  );

  for (const text of headlines) {
    const normalized = text.toLowerCase();

    if (
      /(inflation|fed|rates|cpi|ppi|yield|bond|macro|economy|gdp)/.test(
        normalized
      )
    ) {
      scores["macro-watch"] += 3;
    }
    if (
      /(earnings|guidance|revenue|eps|quarter|results)/.test(normalized)
    ) {
      scores["earnings-read"] += 3;
    }
    if (
      /(rally|selloff|breakout|support|resistance|momentum|trend|surge|plunge)/.test(
        normalized
      )
    ) {
      scores["buy-sell"] += 2;
    }
    if (
      /(versus|vs\.|compare|outperform|underperform|leader|laggard)/.test(
        normalized
      )
    ) {
      scores["stock-better"] += 2;
    }
    if (
      /(headline|report|announces|deal|acquisition|merger|guidance)/.test(
        normalized
      )
    ) {
      scores["headline-trade"] += 2;
    }
    if (
      /(sentiment|reddit|social|retail|forum|mentions)/.test(normalized)
    ) {
      scores["investor-saying"] += 2;
    }
    if (
      /(moat|valuation|cash flow|balance sheet|margin|profitability|quality)/.test(
        normalized
      )
    ) {
      scores["great-company"] += 2;
    }
    if (
      /(portfolio|holdings|diversif|allocation|rebalance|overweight|underweight)/.test(
        normalized
      )
    ) {
      scores["portfolio-checkup"] += 2;
    }
    if (
      /(dividend|yield|payout|income|distribution)/.test(normalized)
    ) {
      scores["dividend-hunter"] += 2;
    }
    if (
      /(risk|volatility|drawdown|hedge|downside|crash|correction|bear)/.test(
        normalized
      )
    ) {
      scores["risk-radar"] += 2;
    }
    if (
      /(ipo|listing|debut|public offering|spac|direct listing)/.test(
        normalized
      )
    ) {
      scores["ipo-scanner"] += 3;
    }
    if (
      /(sector|rotation|cyclical|defensive|energy|tech sector|healthcare sector)/.test(
        normalized
      )
    ) {
      scores["sector-rotation"] += 2;
    }
    if (
      /(options|calls|puts|strike|implied volatility|premium|expiration|straddle|spread)/.test(
        normalized
      )
    ) {
      scores["options-101"] += 2;
    }
    if (
      /(crypto|bitcoin|btc|ethereum|eth|altcoin|defi|blockchain|token)/.test(
        normalized
      )
    ) {
      scores["crypto-pulse"] += 3;
    }
    if (
      /(tax|harvest|capital gains|capital loss|wash sale|tax-loss)/.test(
        normalized
      )
    ) {
      scores["tax-harvest"] += 2;
    }
  }

  return scores;
}

function pickPopularIds(scores: Record<string, number>) {
  return SKILLS_CATALOG.map((skill, index) => ({
    id: skill.id,
    score: scores[skill.id] ?? 0,
    index,
  }))
    .sort((a, b) =>
      b.score !== a.score ? b.score - a.score : a.index - b.index
    )
    .slice(0, 3)
    .map((item) => item.id);
}

function dayBasedPopularIds() {
  const offset = new Date().getUTCDay() % SKILLS_CATALOG.length;
  return [0, 1, 2].map(
    (step) => SKILLS_CATALOG[(offset + step) % SKILLS_CATALOG.length].id
  );
}

function withPopularFlags(popularIds: string[]): PublicSkill[] {
  const set = new Set(popularIds);
  return SKILLS_CATALOG.map((skill) => ({
    ...toPublicSkill(skill),
    popular: set.has(skill.id),
  }));
}

async function fetchHeadlines() {
  if (!MARKETAUX_KEY) return [];

  const params = new URLSearchParams({
    symbols: "SPY,NVDA,MSFT,AAPL,TSLA,BTC,ETH",
    filter_entities: "true",
    language: "en",
    limit: "20",
    api_token: MARKETAUX_KEY,
  });

  const url = `https://api.marketaux.com/v1/news/all?${params.toString()}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) return [];

  const data = await response.json();
  const rows = Array.isArray(data?.data) ? data.data : [];
  return rows
    .map((row: any) =>
      [row?.title, row?.description, row?.snippet]
        .filter(Boolean)
        .join(" ")
    )
    .filter((value: string) => value.length > 0);
}

export async function GET() {
  try {
    const headlines = await fetchHeadlines();
    if (headlines.length === 0) {
      return NextResponse.json(withPopularFlags(dayBasedPopularIds()));
    }

    const scores = scoreFromHeadlines(headlines);
    const popularIds = pickPopularIds(scores);
    return NextResponse.json(withPopularFlags(popularIds));
  } catch (error) {
    console.error("[/api/skills] Failed to load dynamic popular skills:", error);
    return NextResponse.json(withPopularFlags(dayBasedPopularIds()));
  }
}
