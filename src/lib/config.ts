const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
const forceDemo = String(import.meta.env.VITE_DEMO_MODE ?? '').toLowerCase() === 'true'

export const supabaseConfig = { url: url?.trim() ?? '', anonKey: anonKey?.trim() ?? '' }

/** Demo mode runs entirely in memory when Supabase credentials are missing or demo is forced. */
export const isDemoMode = forceDemo || !supabaseConfig.url || !supabaseConfig.anonKey
