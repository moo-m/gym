// Configure only with the Supabase project URL and publishable (anon) key.
// Never put a service_role/secret key or a Gmail account password in this file.
export const SUPABASE_URL = "https://fzjdkxrmzrmjwwnvevhm.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_lAqDSA1fjMMgz_pZq81UGw_mSKbagTP";

export const isSupabaseConfigured = () =>
  /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(SUPABASE_URL) &&
  !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
  SUPABASE_PUBLISHABLE_KEY.length > 20 &&
  !SUPABASE_PUBLISHABLE_KEY.includes("YOUR_");
