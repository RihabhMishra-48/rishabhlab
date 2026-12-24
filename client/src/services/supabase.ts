import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

// Guard against missing, invalid, or placeholder references
const isDeadOrPlaceholder = (url: string) =>
  !url ||
  url.includes('placeholder') ||
  url.includes('your-project') ||
  !url.startsWith('https://') ||
  !url.includes('.supabase.co');

export const isSupabaseConfigured = Boolean(
  rawUrl &&
  rawKey &&
  !isDeadOrPlaceholder(rawUrl) &&
  !rawKey.includes('placeholder') &&
  !rawKey.includes('your_supabase')
);

// Non-routable placeholder used solely so createClient() never throws when env vars are unset
const safeUrl = isSupabaseConfigured ? rawUrl : 'https://unconfigured.invalid';
const safeKey = isSupabaseConfigured ? rawKey : 'unconfigured';

export const supabase: SupabaseClient = createClient(safeUrl, safeKey, {
  auth: {
    persistSession: isSupabaseConfigured,
    autoRefreshToken: isSupabaseConfigured,
    detectSessionInUrl: isSupabaseConfigured,
  },
});
