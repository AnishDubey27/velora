import { getEnv } from "./env";

export const GEMINI_API_BASE_URL =
  getEnv("GEMINI_API_BASE_URL")?.trim().replace(/\/+$/, "") ||
  "https://generativelanguage.googleapis.com/v1beta";

/**
 * Single source of truth for pinned Gemini model IDs and audience/role mapping.
 * Swap models here only — API routes and UI selectors derive from these exports.
 */
export const GEMINI_MODELS = {
  guest: "gemini-3.5-flash-lite",
  fast: "gemini-helium",
  deep: "gemini-4-neon",
  fallback: "gemini-3.5-flash-lite",
} as const;

export const GEMINI_ALLOWED_MODELS = [
  GEMINI_MODELS.fast,
  GEMINI_MODELS.deep,
  GEMINI_MODELS.fallback,
] as const;

export type GeminiAllowedModel = (typeof GEMINI_ALLOWED_MODELS)[number];
export type GeminiThinkingLevel = "minimal" | "low" | "high";

export const GEMINI_MODEL_THINKING_LEVELS: Record<GeminiAllowedModel, GeminiThinkingLevel> = {
  [GEMINI_MODELS.fast]: "low",
  [GEMINI_MODELS.deep]: "high",
  [GEMINI_MODELS.fallback]: "minimal",
};

export const GEMINI_MODEL_MAX_TOKENS: Record<GeminiAllowedModel, number> = {
  [GEMINI_MODELS.fast]: 4096,
  [GEMINI_MODELS.deep]: 8192,
  [GEMINI_MODELS.fallback]: 4096,
};

export const GEMINI_MODEL_ROLES: Record<GeminiAllowedModel, "fast" | "deep" | "guest_fallback"> = {
  [GEMINI_MODELS.fast]: "fast",
  [GEMINI_MODELS.deep]: "deep",
  [GEMINI_MODELS.fallback]: "guest_fallback",
};

/** Default Fast model for signed-in users */
export const DEFAULT_MODEL: GeminiAllowedModel = GEMINI_MODELS.fast;

/** Deep analytical model for signed-in users */
export const DEEP_MODEL: GeminiAllowedModel = GEMINI_MODELS.deep;

/** Guest-only model (server-enforced regardless of client payload) */
export const GUEST_MODEL: GeminiAllowedModel = GEMINI_MODELS.guest;

/** Shared fallback model when Fast or Deep errors or rate-limits */
export const FALLBACK_MODEL: GeminiAllowedModel = GEMINI_MODELS.fallback;

export function isAllowedGeminiModel(model: string): model is GeminiAllowedModel {
  return (GEMINI_ALLOWED_MODELS as readonly string[]).includes(model);
}

/**
 * Resolves a requested or env-configured Gemini model to an allowlisted model.
 * Falls back to DEFAULT_MODEL ("gemini-helium") on unknown values instead of throwing.
 */
export function resolveGeminiModel(requested?: unknown): GeminiAllowedModel {
  const rawEnv = getEnv("GEMINI_DEFAULT_MODEL")?.trim();
  let envDefault: GeminiAllowedModel = DEFAULT_MODEL;
  if (rawEnv) {
    if (isAllowedGeminiModel(rawEnv)) {
      envDefault = rawEnv;
    } else {
      console.warn(
        `[lib/gemini] Unknown GEMINI_DEFAULT_MODEL "${rawEnv}". Falling back to ${DEFAULT_MODEL}.`
      );
    }
  }

  const rawRequest = typeof requested === "string" ? requested.trim() : "";
  if (!rawRequest) {
    return envDefault;
  }

  if (isAllowedGeminiModel(rawRequest)) {
    return rawRequest;
  }

  if (rawRequest === "deep") {
    return DEEP_MODEL;
  }
  if (rawRequest === "fast") {
    return DEFAULT_MODEL;
  }

  console.warn(
    `[lib/gemini] Unknown requested Gemini model "${rawRequest}". Falling back to ${envDefault}.`
  );
  return envDefault;
}

/**
 * Builds the ordered fallback chain for signed-in requests:
 * Fast or Deep first, falling back to FALLBACK_MODEL (gemini-3.5-flash-lite).
 */
export function getGeminiFallbackChain(requested?: unknown): GeminiAllowedModel[] {
  const primary = resolveGeminiModel(requested);
  if (primary === FALLBACK_MODEL) {
    return [FALLBACK_MODEL];
  }
  return [primary, FALLBACK_MODEL];
}

export function getGeminiGenerateUrl(model: string): string {
  return `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`;
}

export function getGeminiStreamUrl(model: string): string {
  return `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
}

export type GeminiConversationMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type GeminiContentPart = {
  text: string;
};

type GeminiContentTurn = {
  role: "user" | "model";
  parts: GeminiContentPart[];
};

export type BuildGeminiRequestOptions = {
  model: string;
  messages: GeminiConversationMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
};

/**
 * Converts conversation messages into Gemini's generateContent payload,
 * extracting system messages into systemInstruction, coalescing adjacent same-role turns,
 * and explicitly setting thinkingConfig.thinkingLevel per model role.
 */
export function buildGeminiRequestBody({
  model,
  messages,
  temperature,
  maxOutputTokens,
  responseMimeType,
}: BuildGeminiRequestOptions) {
  const systemTexts: string[] = [];
  const contents: GeminiContentTurn[] = [];

  for (const msg of messages) {
    const text = typeof msg.content === "string" ? msg.content : "";
    if (!text.trim()) continue;

    if (msg.role === "system") {
      systemTexts.push(text);
      continue;
    }

    const geminiRole: "user" | "model" = msg.role === "assistant" ? "model" : "user";
    const lastTurn = contents[contents.length - 1];
    if (lastTurn && lastTurn.role === geminiRole) {
      lastTurn.parts.push({ text });
    } else {
      contents.push({
        role: geminiRole,
        parts: [{ text }],
      });
    }
  }

  // Gemini requires contents to begin with a user turn when history starts with assistant
  while (contents.length > 0 && contents[0].role === "model") {
    contents.shift();
  }

  const generationConfig: Record<string, unknown> = {};
  if (typeof temperature === "number" && Number.isFinite(temperature)) {
    generationConfig.temperature = temperature;
  }
  if (typeof maxOutputTokens === "number" && Number.isFinite(maxOutputTokens)) {
    generationConfig.maxOutputTokens = maxOutputTokens;
  }
  if (responseMimeType) {
    generationConfig.responseMimeType = responseMimeType;
  }

  // Always set thinkingLevel explicitly — never rely on Gemini's default
  const thinkingLevel =
    model === GUEST_MODEL
      ? GEMINI_MODEL_THINKING_LEVELS[FALLBACK_MODEL]
      : isAllowedGeminiModel(model)
        ? GEMINI_MODEL_THINKING_LEVELS[model]
        : undefined;
  if (thinkingLevel) {
    // includeThoughts streams thought parts during reasoning; without it,
    // high-thinking models emit nothing until thinking completes and trip
    // the first-token guard. Thought parts are filtered from visible output
    // by extractGeminiTextFromResponse.
    generationConfig.thinkingConfig = { thinkingLevel, includeThoughts: true };
  }

  return {
    ...(systemTexts.length > 0
      ? {
          systemInstruction: {
            parts: [{ text: systemTexts.join("\n\n") }],
          },
        }
      : {}),
    contents,
    generationConfig,
  };
}

/**
 * Extracts only visible non-thought text from a Gemini generateContent or SSE chunk payload.
 */
export function extractGeminiTextFromResponse(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const candidates = (payload as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return "";

  const firstCandidate = candidates[0] as {
    content?: { parts?: Array<{ text?: unknown; thought?: unknown }> };
  };
  const parts = firstCandidate?.content?.parts;
  if (!Array.isArray(parts)) return "";

  let combined = "";
  for (const part of parts) {
    if (!part || part.thought === true) continue;
    if (typeof part.text === "string" && part.text.length > 0) {
      combined += part.text;
    }
  }
  return combined;
}

export function extractGeminiFinishReason(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const candidates = (payload as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return undefined;
  const reason = (candidates[0] as { finishReason?: unknown })?.finishReason;
  return typeof reason === "string" ? reason : undefined;
}
