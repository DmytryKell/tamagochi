'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

import { EGG_STAGES, PixelEgg } from '@/components/pets/pixel-art'
import { eggStage, formatCountdown, hatchProgress } from '@/lib/pet-life'

type Props = { name: string; color: string; createdAt: string; hatchAt: string; now: number }

/** Live egg: cracks more as hatching nears, then bursts and reloads the page with the pet. */
export function EggCountdown({ name, color, createdAt, hatchAt, now: serverNow }: Props) {
  const router = useRouter()
  const [now, setNow] = useState(serverNow)
  const left = new Date(hatchAt).getTime() - now
  const progress = hatchProgress(createdAt, hatchAt, now)
  const hatching = left <= 0

  useEffect(() => {
    // Follow the server clock, so a fast or slow device clock can't hatch early.
    const offset = serverNow - Date.now()
    const id = setInterval(() => setNow(Date.now() + offset), 1000)
    return () => clearInterval(id)
  }, [serverNow])

  useEffect(() => {
    if (!hatching) return
    const id = setTimeout(() => router.refresh(), 1400)
    return () => clearTimeout(id)
  }, [hatching, router])

  return (
    <div className="grid justify-items-center gap-3 text-center">
      <div className={hatching ? 'egg-hatch size-full' : 'size-full'}>
        <PixelEgg color={color} stage={hatching ? EGG_STAGES : eggStage(progress)} title={`${name} (яйце)`} />
      </div>
      <div className="w-full">
        <div
          className="h-2 overflow-hidden rounded-[2px] bg-muted"
          role="progressbar"
          aria-label="До вилуплення"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${progress * 100}%` }} />
        </div>
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums" aria-live="off">
          {hatching ? 'Вилуплюється!' : formatCountdown(left)}
        </p>
      </div>
    </div>
  )
}
