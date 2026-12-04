import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase access helpers. `getSupabaseServerClient()` is server-only —
 * never import it from a Client Component. The browser helper is memoized so
 * multiple subscribers share one realtime socket.
 */

function readConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && anonKey ? { url, anonKey } : null;
}

export function isSupabaseConfigured(): boolean {
  return readConfig() !== null;
}

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  const config = readConfig();
  if (!config) return null;
  if (!browserClient) {
    browserClient = createClient(config.url, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return browserClient;
}

let serverClient: SupabaseClient | null = null;

/** Server-only: uses the service role key when present, anon key otherwise. */
export function getSupabaseServerClient(): SupabaseClient | null {
  const config = readConfig();
  if (!config) return null;
  if (!serverClient) {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || config.anonKey;
    serverClient = createClient(config.url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return serverClient;
}
