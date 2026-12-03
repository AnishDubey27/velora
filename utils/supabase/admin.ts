import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getEnv } from "@/lib/env";

/**
 * Creates a server-only Supabase admin client using the service role key.
 * Returns null if URL or service role key is not configured.
 * Never import this module from client components.
 */
export function createAdminClient(): SupabaseClient | null {
  const supabaseUrl = getEnv("NEXT_PUBLIC_SUPABASE_URL")?.trim();
  const serviceRoleKey =
    getEnv("SUPABASE_SERVICE_ROLE_KEY")?.trim() ||
    getEnv("SUPABASE_SECRET_KEY")?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
