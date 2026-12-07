import 'server-only'

import { cacheLife } from 'next/cache'

import { createPublicClient } from '@/lib/supabase/public'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const isUuid = (id: string) => UUID.test(id)
export const isUsername = (u: string) => /^[a-z0-9_]{3,24}$/.test(u)

/** Static pet info for metadata (name, race…) — rarely changes, so cache it. */
export async function getPetMeta(id: string) {
  'use cache'
  cacheLife('minutes')
  if (!isUuid(id)) return null
  const { data } = await createPublicClient()
    .from('pet_feed')
    .select('id, name, race, species, bio, owner_username')
    .eq('id', id)
    .maybeSingle()
  return data as { id: string; name: string; race: string; species: string; bio: string | null; owner_username: string } | null
}

export async function getProfileMeta(username: string) {
  'use cache'
  cacheLife('minutes')
  if (!isUsername(username)) return null
  const { data } = await createPublicClient()
    .from('profiles')
    .select('username, display_name')
    .eq('username', username)
    .maybeSingle()
  return data as { username: string; display_name: string | null } | null
}
