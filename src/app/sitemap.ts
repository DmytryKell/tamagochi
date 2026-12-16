import type { MetadataRoute } from 'next'
import { cacheLife } from 'next/cache'

import { siteConfig } from '@/lib/site'
import { createPublicClient } from '@/lib/supabase/public'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache'
  cacheLife('hours')

  const entries: MetadataRoute.Sitemap = [
    { url: siteConfig.url, changeFrequency: 'hourly', priority: 1 },
  ]

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return entries

  const supabase = createPublicClient()
  const [{ data: pets }, { data: profiles }] = await Promise.all([
    supabase.from('pets').select('id, created_at, stats_updated_at').order('created_at', { ascending: false }).limit(5000),
    supabase.from('profiles').select('username, created_at').limit(5000),
  ])

  const now = Date.now()
  for (const p of pets ?? []) {
    // Eggs keep the hatch time (in the future) in stats_updated_at: clamp to now.
    const changed = Math.min(new Date(p.stats_updated_at ?? p.created_at).getTime(), now)
    entries.push({ url: `${siteConfig.url}/pets/${p.id}`, lastModified: new Date(changed), changeFrequency: 'daily', priority: 0.8 })
  }
  for (const u of profiles ?? []) {
    entries.push({ url: `${siteConfig.url}/u/${u.username}`, lastModified: u.created_at, changeFrequency: 'weekly', priority: 0.5 })
  }
  return entries
}
