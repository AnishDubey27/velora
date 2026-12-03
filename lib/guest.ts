import { getEnv } from "@/lib/env";

export type GuestCheckableUser =
  | {
      is_anonymous?: boolean | null;
    }
  | null
  | undefined;

/**
 * Returns true strictly when a Supabase user has is_anonymous === true.
 * Safe for use in both server routes and client components.
 */
export function isGuestUser(user: GuestCheckableUser): boolean {
  return user?.is_anonymous === true;
}

/**
 * Server-side kill switch check for GUEST_MODE_ENABLED.
 * Guest mode is enabled unless GUEST_MODE_ENABLED is explicitly "false".
 * Never call in client components; expose only the boolean result to clients.
 */
export function isGuestModeEnabled(): boolean {
  const raw = getEnv("GUEST_MODE_ENABLED");
  if (typeof raw !== "string" || raw.trim() === "") {
    return true;
  }
  return raw.trim().toLowerCase() !== "false";
}
