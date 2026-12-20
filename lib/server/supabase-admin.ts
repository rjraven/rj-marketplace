// SERVER ONLY. Uses the Supabase SECRET (service role) key, which bypasses Row Level Security.
// It is read from SUPABASE_SERVICE_ROLE_KEY (no NEXT_PUBLIC_ prefix, so Next.js never puts it
// in the browser bundle), and "server-only" makes the build fail if a client file imports this.
import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let admin: SupabaseClient | null = null;

function jwtRole(key: string): string | null {
  try {
    return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString("utf8")).role ?? null;
  } catch {
    return null;
  }
}

/** Returns the admin client, or null if the server key is missing or is not a secret key. */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const isSecret = key.startsWith("sb_secret_") || jwtRole(key) === "service_role";
  if (!isSecret) return null;
  admin ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return admin;
}
