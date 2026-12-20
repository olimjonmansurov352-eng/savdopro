import { isDemoMode } from '../lib/config'
import { supabase } from '../lib/supabase'
import type { Api } from './api'
import { createDemoApi } from './demoApi'
import { createSupabaseApi } from './supabaseApi'

export const api: Api = isDemoMode || !supabase ? createDemoApi() : createSupabaseApi(supabase)
export type { Api } from './api'
