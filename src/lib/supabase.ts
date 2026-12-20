import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isDemoMode, supabaseConfig } from './config'

/** Browser client using the public anon key only. RLS protects all data. */
export const supabase: SupabaseClient | null = isDemoMode
  ? null
  : createClient(supabaseConfig.url, supabaseConfig.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true },
    })
