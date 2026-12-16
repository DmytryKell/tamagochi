import Link from 'next/link'
import { Battery, Drumstick, Egg, Heart, MessageCircle, Smile } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { MoodBadges } from '@/components/pets/mood-badges'
import { PetPortrait } from '@/components/pets/pet-portrait'
import { StatBar } from '@/components/pets/stat-bar'
import { formatCountdown, hatchTime, isEgg } from '@/lib/pet-life'
import { currentStats } from '@/lib/pet-stats'
import type { FeedPet } from '@/lib/types'

/** Feed card with a pixel border that jumps in the pet's colour on hover (.pixel-card in globals.css). */
export function PetCard({ pet, now }: { pet: FeedPet; now: number }) {
  const stats = currentStats(pet, now)
  const egg = isEgg(pet, now)

  return (
    <article
      className="pixel-card group"
      style={{ ['--pet-color' as string]: pet.color }}
    >
      <Link
        href={`/pets/${pet.id}`}
        className="flex h-full flex-col gap-4 p-5 outline-none"
      >
        <div className="flex items-start gap-4">
          <div
            className="size-20 shrink-0 rounded-2xl p-1.5"
            style={{ background: `color-mix(in oklch, ${pet.color} 18%, transparent)` }}
          >
            <PetPortrait pet={pet} needs={stats} now={now} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="flex items-baseline gap-2 text-lg font-semibold">
              <span className="truncate">{pet.name}</span>
              {!egg && pet.level != null && (
                <span className="shrink-0 text-xs font-bold text-primary">Рів. {pet.level}</span>
              )}
            </h3>
            <p className="truncate text-sm text-muted-foreground">
              {pet.race} · {pet.species}
            </p>
            {egg ? (
              <Badge variant="secondary" className="mt-2">
                <Egg aria-hidden /> Яйце
              </Badge>
            ) : (
              <MoodBadges needs={stats} stats={pet} className="mt-2 flex flex-wrap gap-1" />
            )}
          </div>
        </div>

        {egg ? (
          <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
            Вилупиться приблизно через {formatCountdown(hatchTime(pet) - now)}
          </p>
        ) : (
          <div className="grid gap-2">
            <StatBar compact label="Ситість" value={stats.fullness} icon={Drumstick} />
            <StatBar compact label="Настрій" value={stats.mood} icon={Smile} />
            <StatBar compact label="Енергія" value={stats.energy} icon={Battery} />
          </div>
        )}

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
