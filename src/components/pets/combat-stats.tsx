import { Brain, Heart, Shield, Sparkles, Swords, Zap, type LucideIcon } from 'lucide-react'

import type { CombatStats as Stats } from '@/lib/types'

export const COMBAT_STATS: { key: keyof Stats; label: string; icon: LucideIcon }[] = [
  { key: 'hp', label: 'Здоровʼя', icon: Heart },
  { key: 'defense', label: 'Захист', icon: Shield },
  { key: 'resist', label: 'Резист', icon: Sparkles },
  { key: 'attack', label: 'Атака', icon: Swords },
  { key: 'speed', label: 'Швидкість', icon: Zap },
  { key: 'intellect', label: 'Інтелект', icon: Brain },
]

/** Bars are relative to 100, or to the highest stat once points push one past it. */
export function statScale(stats: Partial<Stats>) {
  return Math.max(100, ...COMBAT_STATS.map(({ key }) => stats[key] ?? 0))
}

type Props = {
  stats: Partial<Stats>
  hidden?: boolean
  /** Needs penalty (0..1): shows the effective value, with the base crossed out. */
  factor?: number
}

/** Combat stats. Hidden until the egg hatches. */
export function CombatStats({ stats, hidden, factor = 1 }: Props) {
  const scale = statScale(stats)
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
      {COMBAT_STATS.map(({ key, label, icon: Icon }) => {
        const base = stats[key]
        const value = base == null ? base : Math.round(base * factor)
        return (
          <div key={key} className="grid gap-1">
            <dt className="flex items-center gap-1.5 text-muted-foreground">
              <Icon className="size-3.5" aria-hidden /> {label}
            </dt>
            <dd className="flex items-center gap-2">
              <span className="h-2 flex-1 overflow-hidden rounded-[2px] bg-muted" aria-hidden>
                {!hidden && value != null && (
                  <span className="block h-full bg-primary" style={{ width: `${(value / scale) * 100}%` }} />
                )}
              </span>
              <span className="min-w-8 text-right font-mono font-semibold tabular-nums">
                {hidden || value == null ? (
                  '??'
                ) : value !== base ? (
                  <>
                    <s className="mr-1 text-xs font-normal text-muted-foreground">{base}</s>
                    <span className="text-destructive">{value}</span>
                  </>
                ) : (
                  value
                )}
              </span>
            </dd>
          </div>
        )
      })}
    </dl>
  )
}
