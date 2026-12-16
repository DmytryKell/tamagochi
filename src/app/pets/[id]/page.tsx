import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { Battery, Drumstick, Egg, PartyPopper, Smile } from 'lucide-react'

import { CombatStats } from '@/components/pets/combat-stats'
import { MoodBadges } from '@/components/pets/mood-badges'
import { PetPortrait } from '@/components/pets/pet-portrait'
import { StatBar } from '@/components/pets/stat-bar'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { defaultProgress, type Progress } from '@/lib/clicker'
import { nf, requestTime, timeAgo } from '@/lib/format'
import { condition } from '@/lib/condition'
import { ageLabel, isEgg } from '@/lib/pet-life'
import { currentStats } from '@/lib/pet-stats'
import { growth, stageName } from '@/lib/evolution'
import { getPetMeta, isUuid } from '@/lib/public-data'
import { siteConfig } from '@/lib/site'
import { createClient } from '@/lib/supabase/server'
import type { CareAction, FeedPet } from '@/lib/types'

import { CarePanel } from './care-panel'
import { Comments, type CommentRow } from './comments'
import { DeletePetButton } from './delete-pet-button'
import { EggCountdown } from './egg-countdown'
import { TrainingDialog } from './training-dialog'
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

  const [{ data: comments }, { data: care }, { data: myLike }, { data: progressRow }, { data: ownerFlags }] = await Promise.all([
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
    // Fails quietly (null) until the clicker migration is run.
    supabase.from('pet_progress').select('*').eq('pet_id', id).maybeSingle(),
    // Null until the skip_level_cap migration is run.
    supabase.from('profiles').select('skip_level_cap').eq('id', pet.owner_id).maybeSingle(),
  ])

  const now = requestTime()
  const stats = currentStats(pet, now)
  // Body grows with the level (stored height/weight are the newborn size).
  const grow = growth(pet.level ?? 1)
  const cond = condition(stats, pet)
  const isOwner = userId === pet.owner_id
  const egg = isEgg(pet, now)
  const progress = (progressRow as Progress | null) ?? defaultProgress(pet.id)
  // Only offer the clicker once the DB supports it (the feed view then has `level`).
  const clicker = isOwner && !egg && pet.level != null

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
            <PartyPopper className="size-4 shrink-0 text-primary" aria-hidden />
            {egg
              ? `Вітаємо! Яйце відкладено — ${pet.name} вилупиться через добу. Поділіться посиланням з друзями.`
              : `Вітаємо! ${pet.name} вже чекає на турботу. Поділіться посиланням з друзями.`}
          </p>
        )}

        <Card>
          <CardContent className="grid gap-6 sm:grid-cols-[180px_1fr]">
            <div
              className="mx-auto size-44 rounded-3xl p-4"
              style={{ background: `color-mix(in oklch, ${pet.color} 18%, transparent)` }}
            >
              {egg && pet.hatch_at ? (
                <EggCountdown name={pet.name} color={pet.color} createdAt={pet.created_at} hatchAt={pet.hatch_at} now={now} />
              ) : (
                <PetPortrait pet={pet} needs={stats} now={now} />
              )}
            </div>
            <div className="grid content-start gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-bold">{pet.name}</h1>
                {!egg && pet.level != null && (
                  <Badge>
                    Рівень {progress.level} · {stageName(progress.level)}
                  </Badge>
                )}
                {egg ? (
                  <Badge variant="secondary"><Egg aria-hidden /> Яйце</Badge>
                ) : (
                  <MoodBadges needs={stats} stats={pet} />
                )}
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
                  ['Вік', ageLabel(pet, now)],
                  ['Ріст', `${nf.format(Math.round(pet.height_cm * grow * 10) / 10)} см`],
                  ['Вага', `${nf.format(Math.round(pet.weight_kg * grow ** 3 * 10) / 10)} кг`],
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
                {clicker && pet.hp != null && (
                  <TrainingDialog
                    petId={pet.id}
                    noLevelCap={ownerFlags?.skip_level_cap === true}
                    initial={progress}
                    stats={{
                      hp: pet.hp,
                      defense: pet.defense ?? 0,
                      resist: pet.resist ?? 0,
                      attack: pet.attack ?? 0,
                      speed: pet.speed ?? 0,
                      intellect: pet.intellect ?? 0,
                    }}
                    needs={{
                      fullness: pet.fullness,
                      mood: pet.mood,
                      energy: pet.energy,
                      stats_updated_at: pet.stats_updated_at,
                    }}
                    life={{ age: pet.age, hatch_at: pet.hatch_at ?? null, created_at: pet.created_at }}
                    now={now}
                  >
                    <PetPortrait pet={pet} needs={stats} now={now} />
                  </TrainingDialog>
                )}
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
            {egg ? (
              <p className="text-sm text-muted-foreground">
                Поки {pet.name} в яйці, доглядати за ним не потрібно. Заходьте, коли вилупиться!
              </p>
            ) : (
              <>
                <StatBar label="Ситість" value={stats.fullness} icon={Drumstick} />
                <StatBar label="Настрій" value={stats.mood} icon={Smile} />
                <StatBar label="Енергія" value={stats.energy} icon={Battery} />
                <Separator />
                <CarePanel petId={pet.id} signedIn={Boolean(userId)} isOwner={isOwner} />
              </>
            )}
          </CardContent>
        </Card>

        {pet.hp != null && (
          <Card>
            <CardHeader>
              <CardTitle>Характеристики</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <CombatStats stats={pet} hidden={egg} factor={egg ? 1 : cond.statFactor} />
              {!egg && cond.effects.length > 0 && (
                <ul className="grid gap-1 text-xs">
                  {cond.effects.map((e) => (
                    <li key={e.text} className={e.level === 'bad' ? 'text-destructive' : 'text-amber-700 dark:text-amber-300'}>
                      {e.text}
                    </li>
                  ))}
                </ul>
              )}
              {egg && <p className="text-xs text-muted-foreground">Стануть відомі, коли тамагочі вилупиться.</p>}
              {clicker && (progress.stat_points ?? 0) > 0 && (
                <p className="text-xs font-medium text-primary">
                  Є вільні очки: {progress.stat_points}. Розподіліть їх у «Прокачці».
                </p>
              )}
            </CardContent>
          </Card>
        )}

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
