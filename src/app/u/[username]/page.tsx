import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Plus } from 'lucide-react'

import { PetCard } from '@/components/pets/pet-card'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { buttonVariants } from '@/components/ui/button'
import { requestTime } from '@/lib/format'
import { getProfileMeta, isUsername } from '@/lib/public-data'
import { createClient } from '@/lib/supabase/server'
import type { FeedPet, Profile } from '@/lib/types'


export async function generateMetadata({ params }: PageProps<'/u/[username]'>): Promise<Metadata> {
  const { username } = await params
  const profile = await getProfileMeta(username)
  if (!profile) return { title: 'Користувача не знайдено', robots: { index: false } }
  const name = profile.display_name || profile.username
  return {
    title: `${name} (@${profile.username})`,
    description: `Тамагочі користувача @${profile.username}.`,
    alternates: { canonical: `/u/${profile.username}` },
  }
}

export default function ProfilePage({ params }: PageProps<'/u/[username]'>) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-6xl animate-pulse px-4 py-10"><div className="h-full rounded-2xl bg-muted" /></div>}>
      <ProfileContent params={params} />
    </Suspense>
  )
}

async function ProfileContent({ params }: Pick<PageProps<'/u/[username]'>, 'params'>) {
  const { username } = await params
  if (!isUsername(username)) notFound()

  const supabase = await createClient()
  const { data: profileRow } = await supabase.from('profiles').select('*').eq('username', username).maybeSingle()
  const profile = profileRow as Profile | null
  if (!profile) notFound()

  const [{ data: claims }, { data: pets }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from('pet_feed').select('*').eq('owner_id', profile.id).order('created_at', { ascending: false }),
  ])
  const isMe = claims?.claims?.sub === profile.id
  const name = profile.display_name || profile.username
  const now = requestTime()

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="mb-8 flex flex-wrap items-center gap-4">
        <Avatar className="size-16">
          <AvatarFallback className="bg-primary/15 text-xl font-bold text-primary">
            {name.slice(0, 1).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="mr-auto">
          <h1 className="text-2xl font-bold">{name}</h1>
          <p className="text-muted-foreground">@{profile.username} · тамагочі: {pets?.length ?? 0}</p>
        </div>
        {isMe && (
          <Link href="/pets/new" className={buttonVariants()}>
            <Plus aria-hidden /> Новий тамагочі
          </Link>
        )}
      </header>

      {pets?.length ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {(pets as FeedPet[]).map((pet) => (
            <PetCard key={pet.id} pet={pet} now={now} />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {isMe ? 'У вас ще немає тамагочі — час створити першого!' : 'У цього користувача поки немає тамагочі.'}
        </p>
      )}
    </div>
  )
}
