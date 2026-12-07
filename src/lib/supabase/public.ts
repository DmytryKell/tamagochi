import 'server-only'

import { createClient as createSupabase } from '@supabase/supabase-js'

/**
 * Cookie-less client for public data (SEO metadata, sitemap).
 * Safe to use inside `'use cache'` because it does not read the request.
 */
export function createPublicClient() {
  return createSupabase(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}
