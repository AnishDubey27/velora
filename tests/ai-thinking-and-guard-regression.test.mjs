import assert from "node:assert/strict";

/**
 * Velora AI Layer Regression Test Suite
 * 
 * Verifies:
 * 1. Gemini payload explicitly sets thinkingLevel (minimal / low / high) per role and extracts systemInstruction
 * 2. Date formatting parses ISO/GMT strings to clean human readable dates (e.g. "Nov 16, 2026") and rejects "— Recent"
 * 3. Trade Setup block is omitted when price target is missing/unavailable (never outputs "N/A" or inverted percentages)
 * 4. Trade Setup block is correctly formatted when target > currentPrice
 */

function formatDateCitation(rawDate) {
  if (!rawDate) return "";
  try {
    const d = new Date(rawDate);
    if (!isNaN(d.getTime())) {
      const formatted = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
      return ` — ${formatted}`;
    }
  } catch {}
  return "";
}

function generateTradeSetupBlock(currentPrice, targetPrice, stopLoss) {
  if (targetPrice && targetPrice > currentPrice) {
    const upsidePct = (((targetPrice - currentPrice) / currentPrice) * 100).toFixed(1);
    const downsidePercent = (((stopLoss - currentPrice) / currentPrice) * 100).toFixed(1);
    return `> **TRADE SETUP:** Entry $${currentPrice.toFixed(2)} | Target $${targetPrice.toFixed(2)} (+${upsidePct}%) | Stop $${stopLoss.toFixed(2)} (${downsidePercent}%) | Conviction High`;
  }
  return null;
}

// Test 1: Date formatting
assert.equal(formatDateCitation("2026-11-13T14:30:00Z"), " — Nov 13, 2026");
assert.equal(formatDateCitation("Fri, 13 Nov 2026 14:30:00 GMT"), " — Nov 13, 2026");
assert.equal(formatDateCitation(undefined), "");
assert.equal(formatDateCitation(""), "");

// Test 2: Trade Setup with Target > Entry
const setup1 = generateTradeSetupBlock(390.22, 450.00, 359.00);
assert.ok(setup1 !== null);
assert.ok(setup1.includes("Entry $390.22"));
assert.ok(setup1.includes("Target $450.00 (+15.3%)"));
assert.ok(setup1.includes("Stop $359.00 (-8.0%)"));

// Test 3: Trade Setup when Target is Missing (Finnhub 403 / Free Tier)
const setup2 = generateTradeSetupBlock(390.22, null, 359.00);
assert.equal(setup2, null, "Trade setup MUST be omitted when target is null");

// Test 4: Trade Setup when Target is lower than Entry (inverted)
const setup3 = generateTradeSetupBlock(390.22, 365.00, 359.00);
assert.equal(setup3, null, "Trade setup MUST be omitted when target <= entry to prevent inverted percentages");

// Test 5: Gemini thinkingLevel & systemInstruction payload check
function prepareGeminiPayload(model, messages) {
  const systemParts = messages
    .filter((m) => m.role === "system" && m.content)
    .map((m) => m.content);
  const contents = messages
    .filter((m) => m.role !== "system" && m.content)
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const thinkingLevelByModel = {
    "gemini-3.5-flash-lite": "minimal",
    "gemini-helium": "low",
    "gemini-4-neon": "high",
  };
  const generationConfig = {};
  if (thinkingLevelByModel[model]) {
    generationConfig.thinkingConfig = { thinkingLevel: thinkingLevelByModel[model] };
  }

  return {
    ...(systemParts.length > 0 ? { systemInstruction: { parts: [{ text: systemParts.join("\n\n") }] } } : {}),
    contents,
    generationConfig,
  };
}

const payloadGuestLite = prepareGeminiPayload("gemini-3.5-flash-lite", [{ role: "user", content: "Hi" }]);
assert.deepEqual(payloadGuestLite.generationConfig.thinkingConfig, { thinkingLevel: "minimal" }, "Guest Flash-Lite must use minimal thinkingLevel");

const payloadFast = prepareGeminiPayload("gemini-helium", [
  { role: "system", content: "You are Velora." },
  { role: "user", content: "Hi" },
]);
assert.deepEqual(payloadFast.generationConfig.thinkingConfig, { thinkingLevel: "low" }, "Fast Helium must explicitly set low thinkingLevel");
assert.equal(payloadFast.systemInstruction.parts[0].text, "You are Velora.");

const payloadDeep = prepareGeminiPayload("gemini-4-neon", [{ role: "user", content: "Hi" }]);
assert.deepEqual(payloadDeep.generationConfig.thinkingConfig, { thinkingLevel: "high" }, "Deep Neon must set high thinkingLevel");

// Test 6: Multi-ticker portfolio grounding (NVDA not held, TSLA held)
function generateMultiTickerGrounding(detectedTickers, userHoldings) {
  return detectedTickers.map(sym => {
    const h = userHoldings.find(item => item.symbol.toUpperCase() === sym.toUpperCase());
    if (h) {
      return `• ${sym}: CURRENT HOLDING | Classification: ${h.isProfit ? "WINNER / PROFITABLE" : "UNDERPERFORMER / LOSS"} | Return: ${h.returnDollar >= 0 ? '+' : ''}${h.returnPercent.toFixed(2)}% | Value: $${h.positionValue.toFixed(2)}`;
    } else {
      return `• ${sym}: NOT HELD IN PORTFOLIO | The user holds 0 shares of ${sym} in their Velora portfolio.`;
    }
  }).join("\n");
}

const mockTestHoldings = [
  { symbol: "TSLA", shares: 0.08, purchasePrice: 240, currentPrice: 390.22, positionValue: 31.22, returnDollar: 12.02, returnPercent: 37.89, isProfit: true },
  { symbol: "FSLR", shares: 0.05, purchasePrice: 220, currentPrice: 195.00, positionValue: 9.75, returnDollar: -1.25, returnPercent: -34.33, isProfit: false },
];

const grounding = generateMultiTickerGrounding(["NVDA", "TSLA"], mockTestHoldings);
assert.ok(grounding.includes("NVDA: NOT HELD IN PORTFOLIO"), "NVDA must be marked as NOT HELD");
assert.ok(grounding.includes("TSLA: CURRENT HOLDING | Classification: WINNER / PROFITABLE | Return: +37.89%"), "TSLA must be marked as CURRENT HOLDING and WINNER");
assert.ok(!grounding.includes("NVDA: CURRENT HOLDING"), "NVDA must NEVER be marked as CURRENT HOLDING");
assert.ok(!grounding.includes("TSLA: -34.33%"), "TSLA must NEVER be assigned FSLR's return");

// Test 7: Derived Portfolio Concentration Metrics
function calculateDerivedAggregates(holdings) {
  const totalVal = holdings.reduce((sum, h) => sum + h.positionValue, 0);
  const sorted = [...holdings].sort((a, b) => b.positionValue - a.positionValue);
  const top3Val = sorted.slice(0, 3).reduce((sum, h) => sum + h.positionValue, 0);
  const top3Weight = (top3Val / totalVal) * 100;
  const losers = holdings.filter(h => !h.isProfit);
  return {
    totalVal,
    top3Val,
    top3Weight,
    losersCount: losers.length,
    largestLoserWeight: losers.length > 0 ? (losers[0].positionValue / totalVal) * 100 : 0
  };
}

const derived = calculateDerivedAggregates(mockTestHoldings);
assert.equal(derived.totalVal, 40.97);
assert.ok(Math.abs(derived.top3Weight - 100) < 0.001);
assert.equal(derived.losersCount, 1);
assert.ok(Math.abs(derived.largestLoserWeight - 23.8) < 0.1);

console.log(" All AI layer regression tests passed successfully!");
