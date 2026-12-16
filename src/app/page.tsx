import Link from 'next/link'
import { Suspense } from 'react'
import { HandHeart, Sparkles, Users } from 'lucide-react'

import { PixelPet } from '@/components/pets/pixel-art'
import { PetCard } from '@/components/pets/pet-card'
import { buttonVariants } from '@/components/ui/button'
import { requestTime } from '@/lib/format'
import { createClient } from '@/lib/supabase/server'
import type { FeedPet } from '@/lib/types'

export default function HomePage() {
  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr]">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight text-balance md:text-5xl">
            Створи свого тамагочі та доглядай за ним разом з друзями
          </h1>
          <p className="mt-4 max-w-prose text-lg text-muted-foreground">
            Обери одну з пʼяти рас і вид, дай малюку імʼя та колір — і чекай, поки він
            вилупиться з яйця. Годуй, грайся, вкладай спати — і заходь до тамагочі інших людей,
            щоб подбати і про них.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/pets/new"
              className={buttonVariants({ size: 'lg' })}
            >
              <Sparkles aria-hidden /> Створити тамагочі
            </Link>
            <a href="#feed" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
              Дивитися стрічку
            </a>
          </div>
          <ul className="mt-8 grid gap-2 text-sm text-muted-foreground">
            <li className="flex items-center gap-2"><HandHeart className="size-4 text-primary" aria-hidden /> Потреби падають з часом — не забувай про улюбленця</li>
            <li className="flex items-center gap-2"><Users className="size-4 text-primary" aria-hidden /> Лайки, коментарі й догляд за чужими тамагочі</li>
          </ul>
        </div>
        <div className="mx-auto flex size-64 items-center justify-center rounded-full bg-primary/10 p-8 md:size-80" aria-hidden>
          <PixelPet race="dragon" speciesId="fire" color="#a78bfa" accent="#f97316" mood={95} level={20} />
        </div>
      </section>

      <section id="feed" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-20" aria-labelledby="feed-title">
        <h2 id="feed-title" className="mb-6 text-2xl font-bold">Нові тамагочі</h2>
        <Suspense fallback={<FeedSkeleton />}>
          <Feed />
        </Suspense>
      </section>
    </>
  )
}

function FeedSkeleton() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Завантаження стрічки">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-64 animate-pulse rounded-2xl bg-muted" />
      ))}
    </div>
  )
}

/** Live feed: needs fresh stats on every request. */
async function Feed() {
  const supabase = await createClient()
  const { data: pets, error } = await supabase
    .from('pet_feed')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(24)
  const now = requestTime()

  if (error) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        Не вдалося завантажити стрічку. Спробуйте оновити сторінку трохи пізніше.
      </p>
    )
  }
  if (!pets?.length) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        Тут поки порожньо. Створіть першого тамагочі!
      </p>
    )
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {(pets as FeedPet[]).map((pet) => (
        <PetCard key={pet.id} pet={pet} now={now} />
      ))}
    </div>
  )
}
