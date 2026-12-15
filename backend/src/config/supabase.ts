import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';

let supabaseAdminClient: SupabaseClient | null = null;
let supabasePublicClient: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!env.SUPABASE_URL || env.SUPABASE_URL.includes('your-project-ref')) {
    return null;
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY.includes('your-supabase')) {
    return null;
  }
  if (!supabaseAdminClient) {
    supabaseAdminClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return supabaseAdminClient;
}

export function getSupabasePublic(): SupabaseClient | null {
  if (!env.SUPABASE_URL || env.SUPABASE_URL.includes('your-project-ref')) {
    return null;
  }
  if (!env.SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY.includes('your-supabase')) {
    return null;
  }
  if (!supabasePublicClient) {
    supabasePublicClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return supabasePublicClient;
}
