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
    supabase.from('pets').select('id, stats_updated_at').order('created_at', { ascending: false }).limit(5000),
    supabase.from('profiles').select('username, created_at').limit(5000),
  ])

  for (const p of pets ?? []) {
    entries.push({ url: `${siteConfig.url}/pets/${p.id}`, lastModified: p.stats_updated_at, changeFrequency: 'daily', priority: 0.8 })
  }
  for (const u of profiles ?? []) {
    entries.push({ url: `${siteConfig.url}/u/${u.username}`, lastModified: u.created_at, changeFrequency: 'weekly', priority: 0.5 })
  }
  return entries
}
