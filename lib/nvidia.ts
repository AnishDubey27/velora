import { getEnv } from "./env";

export const NVIDIA_API_URL =
  getEnv("NVIDIA_API_URL")?.trim() ||
  "https://integrate.api.nvidia.com/v1/chat/completions";

export const NVIDIA_ALLOWED_MODELS = [
  "nvidia/nemotron-3.5-bolt-e4b",
  "minimaxai/minimax-m3.1-flash",
  "nvidia/nemotron-3.5-lightning-30b-a3b",
] as const;

export type NvidiaAllowedModel = (typeof NVIDIA_ALLOWED_MODELS)[number];

/** Default model used when no explicit model is requested */
export const DEFAULT_MODEL: NvidiaAllowedModel = "nvidia/nemotron-3.5-bolt-e4b";

export function isAllowedNvidiaModel(model: string): model is NvidiaAllowedModel {
  return (NVIDIA_ALLOWED_MODELS as readonly string[]).includes(model);
}

/**
 * Resolves a requested or env-configured NVIDIA model to an allowlisted model.
 * Falls back to DEFAULT_MODEL ("nvidia/nemotron-3.5-bolt-e4b") on unknown values instead of throwing.
 */
export function resolveNvidiaModel(requested?: unknown): NvidiaAllowedModel {
  const rawEnv = getEnv("NVIDIA_DEFAULT_MODEL")?.trim();
  let envDefault: NvidiaAllowedModel = DEFAULT_MODEL;
  if (rawEnv) {
    if (isAllowedNvidiaModel(rawEnv)) {
      envDefault = rawEnv;
    } else {
      console.warn(
        `[lib/nvidia] Unknown NVIDIA_DEFAULT_MODEL "${rawEnv}". Falling back to ${DEFAULT_MODEL}.`
      );
    }
  }

  const rawRequest = typeof requested === "string" ? requested.trim() : "";
  if (!rawRequest) {
    return envDefault;
  }

  if (isAllowedNvidiaModel(rawRequest)) {
    return rawRequest;
  }

  if (rawRequest === "deep") {
    return "minimaxai/minimax-m3.1-flash";
  }
  if (rawRequest === "fast") {
    return DEFAULT_MODEL;
  }

  console.warn(
    `[lib/nvidia] Unknown requested NVIDIA model "${rawRequest}". Falling back to ${envDefault}.`
  );
  return envDefault;
}

/**
 * Builds the ordered fallback chain from NVIDIA_ALLOWED_MODELS:
 * resolved primary model first, followed by all remaining allowlisted models.
 */
export function getNvidiaFallbackChain(requested?: unknown): NvidiaAllowedModel[] {
  const primary = resolveNvidiaModel(requested);
  return [
    primary,
    ...NVIDIA_ALLOWED_MODELS.filter((model) => model !== primary),
  ];
}
