export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import {
  buildGeminiRequestBody,
  extractGeminiTextFromResponse,
  getGeminiFallbackChain,
  getGeminiGenerateUrl,
} from "@/lib/gemini";
import { getEnv } from "@/lib/env";
import { tavilySearch, isTavilyConfigured } from "@/lib/tavily";

export const revalidate = 300; // Cache for 5 minutes

export async function GET(request: Request) {
  // Opt into dynamic rendering to prevent build-time static generation with missing keys
  const _url = request.url;
  const marketauxKey = getEnv('MARKETAUX_API_KEY');
  const geminiKey = getEnv('GEMINI_API_KEY');

  if (!geminiKey) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not configured for market snapshot synthesis." },
      { status: 500 }
    );
  }

  if (!isTavilyConfigured() && !marketauxKey) {
    return NextResponse.json(
      { error: "Market news provider keys (Tavily or MarketAux) are not configured." },
      { status: 500 }
    );
  }

  try {
    let context = "";
    let tavilyAnswer = "";

    // 1. Try Tavily first for richer context
    if (isTavilyConfigured()) {
      try {
        const tavilyData = await tavilySearch({
          query: "stock market today S&P 500 NASDAQ summary major moves",
          topic: "finance",
          maxResults: 5,
          includeAnswer: true,
          timeRange: "day",
        });

        if (tavilyData.results.length > 0) {
          context = tavilyData.results.map((r) => `- ${r.title}: ${r.content}`).join("\n");
          tavilyAnswer = tavilyData.answer || "";
        }
      } catch (tavilyErr) {
        console.error("[/api/dashboard/snapshot] Tavily snapshot search failed, falling back to MarketAux:", tavilyErr);
      }
    }

    // 2. Fallback to MarketAux if Tavily didn't produce results
    if (!context) {
      if (!marketauxKey) {
        throw new Error("Tavily returned no results and MARKETAUX_API_KEY is not configured");
      }

      const newsParams = new URLSearchParams({
        symbols: "NVDA,MSFT,AAPL,TSLA,SPY",
        filter_entities: "true",
        api_token: marketauxKey,
        limit: "5",
        language: "en",
        countries: "us"
      });

      const newsRes = await fetch(`https://api.marketaux.com/v1/news/all?${newsParams.toString()}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });

      if (!newsRes.ok) {
        throw new Error(`MarketAux API failed: HTTP ${newsRes.status}`);
      }

      const newsData = await newsRes.json();
      const articles = Array.isArray(newsData?.data) ? newsData.data : [];

      if (articles.length === 0) {
        console.warn("[/api/dashboard/snapshot] No news articles returned from Tavily or MarketAux");
        return NextResponse.json(
          { error: "Market news is currently unavailable to generate a snapshot." },
          { status: 503 }
        );
      }

      context = articles.map((a: any) => `- ${a.title}: ${a.description}`).join("\n");
    }

    // 3. Synthesize with Google Gemini using centralized allowlisted fallback chain
    const prompt = `You are a professional financial analyst. Based on the following recent news headlines, synthesize a market snapshot. Return ONLY a valid JSON object with exactly two keys: "title" (a punchy, 5-7 word headline summarizing the overall sentiment) and "summary" (a 2-sentence paragraph summarizing the key takeaways). Do not use markdown formatting like \`\`\`json.\n\n${tavilyAnswer ? `AI Summary: ${tavilyAnswer}\n\n` : ""}News:\n${context}`;

    const modelsToTry = getGeminiFallbackChain(undefined);
    let responseText = "";
    let lastModelError: unknown = null;

    for (const attemptModel of modelsToTry) {
      try {
        const requestBody = buildGeminiRequestBody({
          model: attemptModel,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2,
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
        });

        const aiRes = await fetch(getGeminiGenerateUrl(attemptModel), {
          method: "POST",
          headers: {
            "x-goog-api-key": geminiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(10000),
        });

        if (!aiRes.ok) {
          const errMsg = `Gemini model ${attemptModel} failed: HTTP ${aiRes.status}`;
          console.warn(`[/api/dashboard/snapshot] ${errMsg}`);
          lastModelError = new Error(errMsg);
          continue;
        }

        const aiData = await aiRes.json();
        const candidateText = extractGeminiTextFromResponse(aiData);
        if (typeof candidateText === "string" && candidateText.trim().length > 0) {
          responseText = candidateText;
          break;
        }

        console.warn(`[/api/dashboard/snapshot] Gemini model ${attemptModel} returned empty content`);
        lastModelError = new Error(`Gemini model ${attemptModel} returned empty content`);
      } catch (modelErr) {
        console.error(`[/api/dashboard/snapshot] Model ${attemptModel} attempt failed:`, modelErr);
        lastModelError = modelErr;
      }
    }

    if (!responseText) {
      throw lastModelError instanceof Error
        ? lastModelError
        : new Error("All Gemini fallback models failed");
    }
    
    // Clean up potential markdown formatting
    const cleanedText = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const jsonMatch = cleanedText.match(/\{[\s\S]*\}/);
    const jsonPayload = jsonMatch ? jsonMatch[0] : cleanedText;

    let parsed: { title?: unknown; summary?: unknown };
    try {
      parsed = JSON.parse(jsonPayload);
    } catch (parseErr) {
      console.error("[/api/dashboard/snapshot] Failed to parse AI snapshot JSON:", parseErr, {
        preview: cleanedText.slice(0, 200),
      });
      return NextResponse.json(
        { error: "Failed to synthesize structured market snapshot." },
        { status: 503 }
      );
    }

    const title = typeof parsed?.title === "string" ? parsed.title.trim() : "";
    const summary = typeof parsed?.summary === "string" ? parsed.summary.trim() : "";

    if (!title || !summary) {
      console.error("[/api/dashboard/snapshot] AI snapshot missing required title or summary", {
        hasTitle: Boolean(title),
        hasSummary: Boolean(summary),
      });
      return NextResponse.json(
        { error: "Market snapshot synthesis returned incomplete data." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      title,
      summary,
      updatedAt: new Date().toISOString()
    });

  } catch (error) {
    console.error("[/api/dashboard/snapshot] Failed to generate market snapshot:", error);
    return NextResponse.json(
      { error: "Market snapshot is temporarily unavailable." },
      { status: 503 }
    );
  }
}
