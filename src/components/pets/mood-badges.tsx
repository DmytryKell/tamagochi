import { Moon, Frown, Utensils } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { petMoods } from '@/lib/condition'
import type { PetStats } from '@/lib/pet-stats'
import type { CombatStats } from '@/lib/types'

/** "Сонний", "Голодний", "Засмучений" — or "Щасливий" when none apply. */
export function MoodBadges({ needs, stats, className }: { needs: PetStats; stats: Partial<CombatStats>; className?: string }) {
  const m = petMoods(needs, stats)
  const list = [
    m.sleepy && { label: 'Сонний', icon: Moon },
    m.hungry && { label: 'Голодний', icon: Utensils },
    m.sad && { label: 'Засмучений', icon: Frown },
  ].filter(Boolean) as { label: string; icon: typeof Moon }[]

  return (
    <span className={className ?? 'flex flex-wrap gap-1'}>
      {list.length === 0 ? (
        <Badge variant="secondary">Щасливий</Badge>
      ) : (
        list.map(({ label, icon: Icon }) => (
          <Badge key={label} variant="destructive">
            <Icon aria-hidden /> {label}
          </Badge>
        ))
      )}
    </span>
  )
}
