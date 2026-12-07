import Link from 'next/link'
import { Battery, Drumstick, Heart, MessageCircle, Smile } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { PetAvatar } from '@/components/pets/pet-avatar'
import { StatBar } from '@/components/pets/stat-bar'
import { currentStats, petState } from '@/lib/pet-stats'
import type { FeedPet } from '@/lib/types'

/** Feed card with an animated gradient border (21st.dev "glow card" pattern). */
export function PetCard({ pet, now }: { pet: FeedPet; now: number }) {
  const stats = currentStats(pet, now)
  const state = petState(stats)

  return (
    <article
      className="glow-card group"
      style={{ ['--pet-color' as string]: pet.color }}
    >
      <Link
        href={`/pets/${pet.id}`}
        className="flex h-full flex-col gap-4 rounded-[inherit] p-5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="flex items-start gap-4">
          <div
            className="size-20 shrink-0 rounded-2xl p-1.5"
            style={{ background: `color-mix(in oklch, ${pet.color} 18%, transparent)` }}
          >
            <PetAvatar color={pet.color} mood={stats.mood} title={pet.name} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-lg font-semibold">{pet.name}</h3>
            <p className="truncate text-sm text-muted-foreground">
              {pet.race} · {pet.species}
            </p>
            <Badge
              variant={state.tone === 'bad' ? 'destructive' : 'secondary'}
              className="mt-2"
            >
              {state.label}
            </Badge>
          </div>
        </div>

        <div className="grid gap-2">
          <StatBar compact label="Ситість" value={stats.fullness} icon={Drumstick} />
          <StatBar compact label="Настрій" value={stats.mood} icon={Smile} />
          <StatBar compact label="Енергія" value={stats.energy} icon={Battery} />
        </div>

        <footer className="mt-auto flex items-center justify-between text-sm text-muted-foreground">
          <span className="truncate">@{pet.owner_username}</span>
          <span className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Heart className="size-4" aria-hidden /> {pet.likes_count}
              <span className="sr-only">вподобань</span>
            </span>
            <span className="flex items-center gap-1">
              <MessageCircle className="size-4" aria-hidden /> {pet.comments_count}
              <span className="sr-only">коментарів</span>
            </span>
          </span>
        </footer>
      </Link>
    </article>
  )
}
