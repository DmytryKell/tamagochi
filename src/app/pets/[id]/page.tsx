import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Battery, Drumstick, PartyPopper, Smile } from 'lucide-react'

import { PetAvatar } from '@/components/pets/pet-avatar'
import { StatBar } from '@/components/pets/stat-bar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { nf, requestTime, timeAgo } from '@/lib/format'
import { currentStats, petState } from '@/lib/pet-stats'
import { getPetMeta, isUuid } from '@/lib/public-data'
import { siteConfig } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import type { CareAction, FeedPet } from '@/lib/types'

import { CarePanel } from './care-panel'
import { Comments, type CommentRow } from './comments'
import { DeletePetButton } from './delete-pet-button'
import { LikeButton } from './like-button'

export async function generateMetadata({ params }: PageProps<'/pets/[id]'>): Promise<Metadata> {
  const { id } = await params
  const pet = await getPetMeta(id)
  if (!pet) return { title: 'Тамагочі не знайдено', robots: { index: false } }
  const description =
    pet.bio?.slice(0, 160) ||
    `${pet.name} — ${pet.race}, ${pet.species}. Тамагочі користувача @${pet.owner_username} у ${siteConfig.name}.`
  return {
    title: `${pet.name} (${pet.race})`,
    description,
    alternates: { canonical: `/pets/${pet.id}` },
    openGraph: { type: 'profile', title: pet.name, description, url: `/pets/${pet.id}` },
  }
}

const ACTION_LABEL: Record<CareAction, string> = { feed: 'погодував', play: 'пограв', sleep: 'вклав спати' }

export default function PetPage({ params, searchParams }: PageProps<'/pets/[id]'>) {
  return (
    <Suspense fallback={<PetSkeleton />}>
      <PetContent params={params} searchParams={searchParams} />
    </Suspense>
  )
}

function PetSkeleton() {
  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-10 lg:grid-cols-[1fr_340px]" aria-busy="true">
      <div className="h-80 animate-pulse rounded-2xl bg-muted" />
      <div className="h-80 animate-pulse rounded-2xl bg-muted" />
    </div>
  )
}

async function PetContent({ params, searchParams }: Pick<PageProps<'/pets/[id]'>, 'params' | 'searchParams'>) {
  const { id } = await params
  const { created } = await searchParams
  if (!isUuid(id)) notFound()

  const supabase = await createClient()
  const [{ data: petRow }, { data: claims }] = await Promise.all([
    supabase.from('pet_feed').select('*').eq('id', id).maybeSingle(),
    supabase.auth.getClaims(),
  ])
  const pet = petRow as FeedPet | null
  if (!pet) notFound()

  const userId = (claims?.claims?.sub as string | undefined) ?? null

  const [{ data: comments }, { data: care }, { data: myLike }] = await Promise.all([
    supabase
      .from('comments')
      .select('id, body, created_at, user_id, profiles(username)')
      .eq('pet_id', id)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('care_log')
      .select('id, action, created_at, profiles(username)')
      .eq('pet_id', id)
      .order('created_at', { ascending: false })
      .limit(10),
    userId
      ? supabase.from('likes').select('pet_id').eq('pet_id', id).eq('user_id', userId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const now = requestTime()
  const stats = currentStats(pet, now)
  const state = petState(stats)
  const isOwner = userId === pet.owner_id

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    mainEntity: {
      '@type': 'Thing',
      name: pet.name,
      description: pet.bio ?? `${pet.race}, ${pet.species}`,
      url: `${siteConfig.url}/pets/${pet.id}`,
    },
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-10 lg:grid-cols-[1fr_340px]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <div className="grid content-start gap-6">
        {created && (
          <p className="flex items-center gap-2 rounded-xl bg-primary/10 p-4 text-sm">
            <PartyPopper className="size-4 text-primary" aria-hidden />
            Вітаємо! {pet.name} вже чекає на турботу. Поділіться посиланням з друзями.
          </p>
        )}

        <Card>
          <CardContent className="grid gap-6 sm:grid-cols-[180px_1fr]">
            <div
              className="mx-auto size-44 rounded-3xl p-4"
              style={{ background: `color-mix(in oklch, ${pet.color} 18%, transparent)` }}
            >
              <PetAvatar color={pet.color} mood={stats.mood} title={pet.name} />
            </div>
            <div className="grid content-start gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-bold">{pet.name}</h1>
                <Badge variant={state.tone === 'bad' ? 'destructive' : 'secondary'}>{state.label}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Власник:{' '}
                <Link href={`/u/${pet.owner_username}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                  @{pet.owner_username}
                </Link>
              </p>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                {[
                  ['Раса', pet.race],
                  ['Вид', pet.species],
                  ['Вік', `${nf.format(pet.age)} р.`],
                  ['Ріст', `${nf.format(pet.height_cm)} см`],
                  ['Вага', `${nf.format(pet.weight_kg)} кг`],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="font-medium break-words">{v}</dd>
                  </div>
                ))}
              </dl>
              {pet.bio && <p className="whitespace-pre-line">{pet.bio}</p>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <LikeButton petId={pet.id} liked={Boolean(myLike)} count={pet.likes_count} signedIn={Boolean(userId)} />
                {isOwner && <DeletePetButton petId={pet.id} petName={pet.name} />}
              </div>
            </div>
          </CardContent>
        </Card>

        <Comments
          petId={pet.id}
          userId={userId}
          comments={(comments ?? []) as unknown as CommentRow[]}
        />
      </div>

      <aside className="grid content-start gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Потреби</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            <StatBar label="Ситість" value={stats.fullness} icon={Drumstick} />
            <StatBar label="Настрій" value={stats.mood} icon={Smile} />
            <StatBar label="Енергія" value={stats.energy} icon={Battery} />
            <Separator />
            <CarePanel petId={pet.id} signedIn={Boolean(userId)} isOwner={isOwner} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Хто доглядав</CardTitle>
          </CardHeader>
          <CardContent>
            {care?.length ? (
              <ul className="grid gap-2 text-sm">
                {(care as unknown as { id: number; action: CareAction; created_at: string; profiles: { username: string } | null }[]).map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <span>
                      <span className="font-medium">@{c.profiles?.username ?? '—'}</span> {ACTION_LABEL[c.action]}
                    </span>
                    <time dateTime={c.created_at} className="shrink-0 text-muted-foreground">
                      {timeAgo(c.created_at, now)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Ще ніхто не доглядав. Будьте першим!</p>
            )}
          </CardContent>
        </Card>
      </aside>
    </div>
  )
}
