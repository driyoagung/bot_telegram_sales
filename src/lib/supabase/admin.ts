import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServerKey, requiredEnv } from "@/lib/env";

let adminClient: SupabaseClient | undefined;

export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) return adminClient;

  adminClient = createClient(
    requiredEnv("SUPABASE_URL"),
    getSupabaseServerKey(),
    {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { "X-Client-Info": "telegram-sales-assistant" } },
    },
  );
  return adminClient;
}
