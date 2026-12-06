import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient<any, any, any> | null = null;

export function createClient(): SupabaseClient<any, any, any> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    if (typeof window !== "undefined") {
      throw new Error("Supabase environment variables are missing");
    }
    // Static prerender must not fail when CI has no browser env.
    return createSupabaseClient("https://placeholder.supabase.co", "ci-placeholder", {
      db: { schema: "ysf" },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  }
  if (!browserClient) {
    browserClient = createSupabaseClient(
      url,
      key,
      {
        db: {
          schema: "ysf",
        },
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }
    );
  }
  return browserClient;
}
