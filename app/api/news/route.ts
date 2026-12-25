export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import { tavilySearch, isTavilyConfigured } from "@/lib/tavily";

const MARKETAUX_KEY = getEnv('MARKETAUX_API_KEY');
const FINNHUB_KEY = getEnv('FINNHUB_API_KEY');
const BRAVE_KEY = getEnv('BRAVE_SEARCH_API_KEY');

function isProbablyEnglish(text: string) {
  if (!text) return true;

  // Fast reject for common non-Latin scripts (CJK, Hangul, Hiragana/Katakana, Cyrillic, Arabic, etc.)
  const nonLatinScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Arabic}]/u;
  if (nonLatinScript.test(text)) return false;

  // Ratio check: if most letters are Latin, treat it as English-ish.
  const letters = text.match(/\p{Letter}/gu) ?? [];
  if (letters.length === 0) return true;
  const latinLetters = text.match(/\p{Script=Latin}/gu) ?? [];
  return latinLetters.length / letters.length >= 0.8;
}

const FINANCE_TITLE =
  /\b(stock|stocks|shares|share price|earnings|revenue|profit|profits|investor|investors|trading|nasdaq|dow jones|s&p|nifty|sensex|federal reserve|inflation|interest rate|gdp|ipo|dividend|buyback|merger|acquisition|quarterly|wall street|rally|selloff|equity|equities|beats|misses|estimates|guidance|upgrade|downgrade|price target|analyst|bond|bonds|yield|oil prices|gold prices|market cap|futures|options)\b/i;

// Calendar/schedule pages, market-research press releases and general-news
// junk that keyword matching alone lets through.
const JUNK_TITLE =
  /(holidays? (list|2025|2026)|opening,? closing time|what'?s (open|closed)|market (outlook|forecast|size|report) 20\d\d|printable .*calendar|federal holiday)/i;
const JUNK_DOMAINS =
  /(^|\.)(espn\.com|globenewswire\.com|prnewswire\.com|businesswire\.com|accesswire\.com|einnews\.com)$/i;

function isFinanceRelevant(title: unknown, _summary: unknown, url?: unknown): boolean {
  if (typeof title !== "string" || !FINANCE_TITLE.test(title)) return false;
  if (JUNK_TITLE.test(title)) return false;
  if (typeof url === "string") {
    try {
      if (JUNK_DOMAINS.test(new URL(url).hostname)) return false;
    } catch {}
  }
  return true;
}

function stripHtml(html: unknown): string {
  if (!html || typeof html !== "string") return "";
  return html
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function formatTime(publishedAt: unknown): string | null {
  if (!publishedAt) return null;
  let date: Date;

  if (typeof publishedAt === "number") {
    const ms = publishedAt < 1e11 ? publishedAt * 1000 : publishedAt;
    date = new Date(ms);
  } else if (typeof publishedAt === "string") {
    date = new Date(publishedAt);
  } else {
    return null;
  }

  if (Number.isNaN(date.getTime())) return null;

  try {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);

    if (diffMins >= 0 && diffMins < 60) {
      return `${Math.max(1, diffMins)}m ago`;
    }
    if (diffHours >= 0 && diffHours < 24) {
      return `${diffHours}h ago`;
    }

    const timeStr = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
    const monthDayStr = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return `${monthDayStr}, ${timeStr}`;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const country = searchParams.get("country") || "US";

  try {
    if (country === "Crypto") {
      if (!FINNHUB_KEY) {
        return NextResponse.json(
          [{ title: "Finnhub API key not configured.", summary: "Set FINNHUB_API_KEY in .env.local." }],
          { status: 500 }
        );
      }

      const url = `https://finnhub.io/api/v1/news?category=crypto&token=${FINNHUB_KEY}`;
      const res = await fetch(url, { cache: "no-store" });
      const data = await res.json();

      const articles = Array.isArray(data) ? data : [];

      const englishOnly = articles.filter((item: any) => {
        const text = [item?.headline, item?.summary].filter(Boolean).join(" ");
        return isProbablyEnglish(text);
      });

      if (englishOnly.length > 0) {
        const normalized = englishOnly
          .filter((item: any) => !!item?.headline)
          .map((item: any) => ({
            title: stripHtml(item.headline),
            summary: stripHtml(item.summary),
            description: stripHtml(item.summary),
            time: formatTime(item.datetime * 1000) || null,
            url: item.url || null,
            source: item.source || null,
            domain: item.source || null,
            symbol: item.related || null,
            image_url: item.image || null,
          }));
        return NextResponse.json(normalized);
      }

      return NextResponse.json([
        {
          title: "No English articles available right now.",
          summary: "Try again in a few minutes.",
        },
      ]);
    }

    // Prioritize Tavily for news search
    if (isTavilyConfigured()) {
      try {
        const query = country === "India" 
          ? "India stock market business news today" 
          : country === "Crypto"
            ? "cryptocurrency crypto market news today"
            : "US stock market business financial news today";
        
        const tavilyData = await tavilySearch({
          query,
          topic: "news",
          maxResults: 10,
          timeRange: "day",
        });

        const relevant = tavilyData.results.filter((item) =>
          isFinanceRelevant(item.title, item.content, item.url)
        );
        if (relevant.length >= 3) {
          const normalized = relevant.map((item) => ({
            title: stripHtml(item.title),
            summary: stripHtml(item.content || ""),
            description: stripHtml(item.content || ""),
            time: item.published_date ? formatTime(item.published_date) : null,
            url: item.url || null,
            source: null,
            domain: item.url ? new URL(item.url).hostname.replace("www.", "") : null,
            image_url: null,
          }));
          return NextResponse.json(normalized);
        }
      } catch (tavilyErr) {
        console.error("Tavily news search failed, falling back...", tavilyErr);
      }
    }

    // Prioritize Brave News Search for US and India to deliver 5+ articles
    if (BRAVE_KEY) {
      try {
        const query = country === "India" ? "India stock market business news" : "US stock market business news";
        const url = `https://api.search.brave.com/res/v1/news/search?q=${encodeURIComponent(query)}&count=10&freshness=pw`;
        
        const res = await fetch(url, {
          headers: {
            "X-Subscription-Token": BRAVE_KEY,
            "Accept": "application/json",
          },
          cache: "no-store",
        });
        
        if (res.ok) {
          const data = await res.json();
          const results = (Array.isArray(data?.results) ? data.results : []).filter(
            (item: any) => isFinanceRelevant(item?.title, item?.description, item?.url)
          );

          if (results.length >= 3) {
            const normalized = results.map((item: any) => ({
              title: stripHtml(item.title),
              summary: stripHtml(item.description || ""),
              description: stripHtml(item.description || ""),
              time: formatTime(item.page_age) || item.age || null,
              url: item.url || null,
              source: item.profile?.name || null,
              domain: item.profile?.name || null,
              image_url: item.thumbnail?.src || null,
            }));
            return NextResponse.json(normalized);
          }
        }
      } catch (braveErr) {
        console.error("Brave News Search failed, falling back...", braveErr);
      }
    }

    // Default to Marketaux for other categories
    let symbols = "NVDA,MSFT,AAPL,TSLA";
    let topics = "";
    let countries = "us";

    if (country === "India") {
      symbols = "RELIANCE.NS,HDFCBANK.NS,INFY,TCS";
      topics = "india";
      countries = "in";
    }

    if (!MARKETAUX_KEY) {
      return NextResponse.json(
        [{ title: "News service not configured.", summary: "Market news is temporarily unavailable." }],
        { status: 500 }
      );
    }

    const params = new URLSearchParams({
      symbols,
      topics,
      filter_entities: "true",
      api_token: MARKETAUX_KEY,
      limit: "15",
      language: "en",
      ...(countries ? { countries } : {}),
    });

    const url = `https://api.marketaux.com/v1/news/all?${params.toString()}`;

    const res = await fetch(url, { cache: "no-store" });
    const data = await res.json();

    const articles = Array.isArray(data?.data) ? data.data : [];

    const englishOnly = articles.filter((item: any) => {
      const language = typeof item?.language === "string" ? item.language.toLowerCase() : null;
      if (language && language !== "en") return false;

      const text = [
        item?.title,
        item?.description,
        item?.snippet,
        item?.summary,
      ]
        .filter(Boolean)
        .join(" ");

      return isProbablyEnglish(text);
    });

    // If filtering is too aggressive, fall back to a smaller but safe list.
    if (englishOnly.length > 0) {
      const normalized = englishOnly
        .filter((item: any) => !!item?.title)
        .map((item: any) => {
          const symbolFromEntities =
            Array.isArray(item?.entities) &&
            item.entities.find((e: any) => typeof e?.symbol === "string" && e.symbol.length > 0)?.symbol;

          return {
            title: stripHtml(item.title),
            summary: stripHtml(item.description || item.snippet || item.summary || ""),
            description: stripHtml(item.description || item.snippet || ""),
            keywords: typeof item.keywords === "string" ? item.keywords : "",
            time: formatTime(item.published_at) || item.time || null,
            url: item.url || item.link || null,
            source: item.source?.name || item.source || item.publisher || null,
            domain: item.domain || null,
            symbol: item.symbol || symbolFromEntities || null,
            impact: item.impact || null,
            image_url: item.image_url || null,
          };
        });

      return NextResponse.json(normalized);
    }

    return NextResponse.json([]);
  } catch (error) {
    console.error("News API error:", error);
    return NextResponse.json([], { status: 200 });
  }
}
