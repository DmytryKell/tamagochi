import type { LucideIcon } from 'lucide-react'

import { Progress, ProgressLabel } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

type Props = { label: string; value: number; icon: LucideIcon; compact?: boolean }

const tone = (v: number) =>
  v >= 60
    ? '[&_[data-slot=progress-indicator]]:bg-emerald-500'
    : v >= 25
      ? '[&_[data-slot=progress-indicator]]:bg-amber-500'
      : '[&_[data-slot=progress-indicator]]:bg-red-500'

export function StatBar({ label, value, icon: Icon, compact }: Props) {
  return (
    <Progress
      value={value}
      aria-label={label}
      className={cn('gap-1.5', tone(value), compact ? '[&_[data-slot=progress-track]]:h-1.5' : '[&_[data-slot=progress-track]]:h-2.5')}
    >
      <ProgressLabel className={cn('flex items-center gap-1.5', compact && 'text-xs')}>
        <Icon className="size-3.5 text-muted-foreground" aria-hidden />
        {label}
      </ProgressLabel>
      {/* Plain text: a function child can't cross the Server → Client boundary. */}
      <span className={cn('ml-auto text-sm text-muted-foreground tabular-nums', compact && 'text-xs')} aria-hidden>
        {value}%
      </span>
    </Progress>
  )
}
