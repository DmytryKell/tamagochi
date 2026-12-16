'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Battery, Coins, Drumstick, Dumbbell, Flame, Hand, Minus, MousePointerClick, Plus, Smile, Sparkles, TrendingUp, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'

import { COMBAT_STATS, statScale } from '@/components/pets/combat-stats'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { track } from '@/lib/analytics'
import {
  BOOST_FACTOR,
  POINTS_PER_LEVEL,
  SHOP,
  STAT_MAX,
  SUPER_SECONDS,
  activeLeft,
  addXp,
  clickerError,
  cooldownLeft,
  xpForNext,
  xpPerClick,
  type Progress,
  type ShopItem,
} from '@/lib/clicker'
import { nf } from '@/lib/format'
import { FREE_TRAINING_DAY, levelCap, stageName } from '@/lib/evolution'
import { ageInDays, formatCountdown, nextBirthday } from '@/lib/pet-life'
import { createClient } from '@/lib/supabase/client'
import type { CombatStats } from '@/lib/types'
import { condition } from '@/lib/condition'
import { skillValues, skills } from '@/lib/skills'
import { currentStats } from '@/lib/pet-stats'
import { cn } from '@/lib/utils'

type Popup = { id: number; x: number; y: number; text: string; coin?: boolean }

type Props = {
  petId: string
  initial: Progress
  stats: CombatStats
  /** Stored needs; decay is applied on the client from stats_updated_at. */
  needs: Needs
  /** For the age-based level limit. */
  life: { age: number; hatch_at: string | null; created_at: string }
  /** Owner has no age-based level limit (profiles.skip_level_cap). */
  noLevelCap?: boolean
  /** Server time at render, to keep timers in step with the server clock. */
  now: number
  /** The pet's portrait: the thing you click. */
  children: React.ReactNode
}

type Needs = { fullness: number; mood: number; energy: number; stats_updated_at: string }
type ClickResult = { progress: Progress; needs: Needs }

/**
 * Needs change from clicks (our responses) and from care (page refresh).
 * Care moves stats_updated_at, so a later timestamp wins. Training only lowers
 * the stored values and keeps the timestamp (pet_click in
 * 20261221000000_review_fixes.sql), so with equal timestamps the lower value is newer.
 */
function newerNeeds(server: Needs, click: Needs | null): Needs {
  if (!click) return server
  const a = Date.parse(server.stats_updated_at)
  const b = Date.parse(click.stats_updated_at)
  if (a !== b) return b > a ? click : server
  return {
    fullness: Math.min(server.fullness, click.fullness),
    mood: Math.min(server.mood, click.mood),
    energy: Math.min(server.energy, click.energy),
    stats_updated_at: server.stats_updated_at,
  }
}

type StatKey = keyof CombatStats
const noAlloc = (): Record<StatKey, number> => ({ hp: 0, defense: 0, resist: 0, attack: 0, speed: 0, intellect: 0 })

const SYNC_MS = 800
const SHOP_ICONS: Record<ShopItem, typeof Hand> = { click: MousePointerClick, coin: Coins, xp: TrendingUp }

/**
 * "Прокачка" button + modal: the clicker and stat points. State lives outside the
 * modal, so autoclicks keep being collected while it is closed.
 */
export function TrainingDialog({ petId, initial, stats: initialStats, needs: serverNeeds, life, now: serverNow, noLevelCap = false, children }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [progress, setProgress] = useState(initial)
  const [stats, setStats] = useState(initialStats)
  const [alloc, setAlloc] = useState(noAlloc)
  const [clickNeeds, setClickNeeds] = useState<Needs | null>(null)
  const [pending, setPending] = useState(0)
  const [now, setNow] = useState(serverNow)
  const [popups, setPopups] = useState<Popup[]>([])
  const [busy, setBusy] = useState(false)
  const [bump, setBump] = useState(0)

  const pendingRef = useRef(0)
  const progressRef = useRef(initial)
  const offsetRef = useRef(0)
  const flushingRef = useRef(false)
  // Every request goes through one chain so responses apply in order.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve())
  const popupId = useRef(0)
  const [supabase] = useState(createClient)

  const boosted = activeLeft(progress.boost_until, now) > 0
  const autoLeft = activeLeft(progress.autoclick_until, now)
  const autoOn = autoLeft > 0
  const needs = newerNeeds(serverNeeds, clickNeeds)
  const days = ageInDays(life, now)
  const cap = noLevelCap ? null : levelCap(days)
  const atCap = cap != null && progress.level >= cap
  const baseCond = condition(currentStats(needs, now), stats)
  const cond = atCap
    ? {
        ...baseCond,
        blocked:
          baseCond.blocked ??
          `На сьогодні досить: у ${days} дн. можна прокачатись до ${cap} рівня. Новий ліміт — через ${formatCountdown(nextBirthday(life, now) - now)}.`,
      }
    : baseCond
  const skill = skillValues(stats)
  const perClick = xpPerClick(progress, boosted, cond.bonusesOff, cond.xpFactor, skill)
  const shown = addXp(progress.level, progress.xp, Math.floor(pending * perClick), cap)
  const need = xpForNext(shown.level)
  const points = progress.stat_points ?? 0
  const allocated = Object.values(alloc).reduce((a, b) => a + b, 0)
  const freePoints = points - allocated
  // Skills as they will be after saving the current allocation.
  const skillPreview = skills(
    Object.fromEntries(COMBAT_STATS.map(({ key }) => [key, stats[key] + alloc[key]])) as CombatStats
  )

  const addPopup = useCallback((popup: Omit<Popup, 'id'>) => {
    const id = ++popupId.current
    setPopups((list) => [...list.slice(-20), { ...popup, id }])
    setTimeout(() => setPopups((list) => list.filter((p) => p.id !== id)), 900)
  }, [])

  const apply = useCallback(
    (next: Progress) => {
      const prev = progressRef.current
      progressRef.current = next
      setProgress(next)
      const gained = next.coins - prev.coins
      if (gained > 0) addPopup({ x: 85, y: 8, text: `+${gained}`, coin: true })
      if (next.level > prev.level) {
        const gainedPoints = (next.level - prev.level) * POINTS_PER_LEVEL
        toast.success(`Новий рівень: ${next.level}! +${gainedPoints} очок характеристик`)
        track('pet_level_up', { level: next.level })
      }
    },
    [addPopup]
  )

  const enqueue = useCallback(<T,>(job: () => Promise<T>) => {
    const run = queueRef.current.then(job, job)
    queueRef.current = run.catch(() => {})
    return run
  }, [])

  /** Sends unsent clicks (and collects autoclicks) to the server. */
  const flush = useCallback(() => {
    if (flushingRef.current) return
    const p = progressRef.current
    const t = Date.now() + offsetRef.current
    const autoPending = p.autoclick_until != null && t < new Date(p.autoclick_until).getTime() + 2000
    const n = pendingRef.current
    if (n === 0 && !autoPending) return

    flushingRef.current = true
    enqueue(async () => {
      const { data, error } = await supabase.rpc('pet_click', { p_pet_id: petId, p_clicks: n })
      pendingRef.current -= n
      setPending(pendingRef.current)
      if (error) toast.error(clickerError(error.message))
      else if (data) {
        // Older DB versions return the progress row itself.
        const res = data as ClickResult | Progress
        if ('progress' in res) {
          apply(res.progress)
          setClickNeeds(res.needs)
        } else apply(res)
      }
    }).finally(() => {
      flushingRef.current = false
    })
  }, [apply, enqueue, petId, supabase])

  useEffect(() => {
    offsetRef.current = serverNow - Date.now()
    const tick = setInterval(() => setNow(Date.now() + offsetRef.current), 250)
    const sync = setInterval(flush, SYNC_MS)
    return () => {
      clearInterval(tick)
      clearInterval(sync)
      flush()
    }
  }, [serverNow, flush])

  // While autoclick runs, show its "taps" on the pet.
  useEffect(() => {
    if (!autoOn || !open || cond.blocked) return
    const id = setInterval(() => {
      addPopup({ x: 20 + Math.random() * 60, y: 20 + Math.random() * 50, text: `+${nf.format(perClick)}` })
    }, 300)
    return () => clearInterval(id)
  }, [autoOn, open, cond.blocked, perClick, addPopup])

  const onPetClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (cond.blocked) return
    pendingRef.current += 1
    setPending(pendingRef.current)
    setBump((b) => b + 1)
    const box = e.currentTarget.getBoundingClientRect()
    // Keyboard "clicks" have no pointer position: use the centre.
    const x = e.detail ? ((e.clientX - box.left) / box.width) * 100 : 50
    const y = e.detail ? ((e.clientY - box.top) / box.height) * 100 : 40
    addPopup({ x, y, text: `+${nf.format(perClick)}` })
  }

  const call = (fn: 'pet_buy' | 'pet_super', args: Record<string, string>, done: string) => {
    flush()
    setBusy(true)
    enqueue(async () => {
      const { data, error } = await supabase.rpc(fn, { p_pet_id: petId, ...args })
      if (error) toast.error(clickerError(error.message))
      else {
        apply(data as Progress)
        toast.success(done)
        track(fn, args)
      }
    }).finally(() => setBusy(false))
  }

  const spendPoints = () => {
    const payload = Object.fromEntries(Object.entries(alloc).filter(([, v]) => v > 0))
    setBusy(true)
    enqueue(async () => {
      const { data, error } = await supabase.rpc('pet_spend_points', { p_pet_id: petId, p_alloc: payload })
      if (error) {
        toast.error(clickerError(error.message))
        return
      }
      const res = data as { progress: Progress; stats: CombatStats }
      apply(res.progress)
      setStats(res.stats)
      setAlloc(noAlloc())
      toast.success('Характеристики покращено!')
      track('pet_spend_points', { points: allocated })
      router.refresh()
    }).finally(() => setBusy(false))
  }

  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      // Send what's left, then update the page (level badge, stats card).
      flush()
      enqueue(async () => router.refresh())
    }
  }

  const supers = [
    {
      kind: 'autoclick',
      label: 'Автоклік',
      icon: Hand,
      desc: `${SUPER_SECONDS} с кліків без рук`,
      left: autoLeft,
      cooldown: cooldownLeft(progress.autoclick_used_at, now),
    },
    {
      kind: 'boost',
      label: `×${BOOST_FACTOR} до кліків`,
      icon: Flame,
      desc: `Діє ${SUPER_SECONDS} с`,
      left: activeLeft(progress.boost_until, now),
      cooldown: cooldownLeft(progress.boost_used_at, now),
    },
  ] as const

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button />}>
        <Dumbbell aria-hidden /> Прокачка
        {points > 0 && (
          <span className="rounded-full bg-primary-foreground/20 px-1.5 text-xs font-bold tabular-nums">
            {points}
            <span className="sr-only"> вільних очок</span>
          </span>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Прокачка</DialogTitle>
          <DialogDescription>
            Клікайте, щоб підняти рівень. За кожен рівень — {POINTS_PER_LEVEL} очки характеристик.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="clicker" className="gap-4">
          <TabsList>
            <TabsTrigger value="clicker">Клікер</TabsTrigger>
            <TabsTrigger value="points">
              Очки{points > 0 && <span className="font-bold text-primary tabular-nums"> · {points}</span>}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="clicker" className="grid gap-6 md:grid-cols-[220px_1fr]">
            <div className="grid content-start gap-3">
              <button
                type="button"
                onClick={onPetClick}
                className={cn(
                  'relative aspect-square w-full touch-manipulation overflow-hidden rounded-3xl bg-primary/10 p-6 transition-transform select-none active:scale-95',
                  'outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  boosted && !cond.bonusesOff && 'ring-4 ring-orange-400',
                  cond.blocked && 'cursor-not-allowed grayscale active:scale-100',
                  autoLeft > 0 && 'clicker-auto'
                )}
                aria-label={cond.blocked ?? `Клікнути: +${nf.format(perClick)} досвіду`}
                aria-disabled={cond.blocked ? true : undefined}
              >
                <span key={bump} className="clicker-bump block size-full">
                  {children}
                </span>
                {popups.map((p) => (
                  <span
                    key={p.id}
                    className={cn(
                      'clicker-pop pointer-events-none absolute font-mono text-lg font-bold',
                      p.coin ? 'text-amber-500' : 'text-primary'
                    )}
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    aria-hidden
                  >
                    {p.text}
                    {p.coin && <Coins className="ml-0.5 inline size-4" />}
                  </span>
                ))}
              </button>
              {cond.blocked ? (
                <p role="status" className="text-center text-xs font-medium text-destructive">{cond.blocked}</p>
              ) : (
                <p className="text-center text-xs text-muted-foreground">Клікайте по тамагочі, щоб він ріс</p>
              )}
              <NeedsMini needs={currentStats(needs, now)} />
            </div>

            <div className="grid content-start gap-5">
              <div className="grid gap-2">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold">
                    Рівень {shown.level}
                    <span className="ml-2 text-sm font-semibold text-muted-foreground">{stageName(shown.level)}</span>
                  </span>
                  <span className="flex items-center gap-1 font-mono text-lg font-bold text-amber-500" aria-label="Монети">
                    <Coins className="size-5" aria-hidden /> {nf.format(progress.coins)}
                  </span>
                </div>
                <div
                  className="h-3 overflow-hidden rounded-[3px] bg-muted"
                  role="progressbar"
                  aria-label="Досвід до наступного рівня"
                  aria-valuenow={shown.xp}
                  aria-valuemin={0}
                  aria-valuemax={need}
                >
                  <div className="h-full bg-primary transition-[width] duration-150" style={{ width: `${(shown.xp / need) * 100}%` }} />
                </div>
                <p className="flex justify-between text-xs text-muted-foreground tabular-nums">
                  <span>
                    {nf.format(shown.xp)} / {nf.format(need)} XP
                  </span>
                  <span>+{nf.format(perClick)} XP за клік{boosted && !cond.bonusesOff && ' 🔥'}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {cap == null
                    ? 'Без обмежень рівня'
                    : `Ліміт за віком: ${cap} рівень (день ${days + 1} з ${FREE_TRAINING_DAY}, далі — без обмежень)`}
                </p>
              </div>

              {cond.effects.length > 0 && (
                <ul className="grid gap-1.5 text-sm" aria-label="Стан тамагочі">
                  {cond.effects.map((e) => (
                    <li
                      key={e.text}
                      className={cn(
                        'flex items-start gap-2 rounded-lg px-3 py-2',
                        e.level === 'bad' ? 'bg-destructive/10 text-destructive' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                      )}
                    >
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {e.text}
                    </li>
                  ))}
                </ul>
              )}

              <section className="grid gap-2" aria-labelledby="shop-title">
                <h3 id="shop-title" className="text-sm font-semibold">Прискорювачі</h3>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(SHOP) as ShopItem[]).map((item) => {
                    const s = SHOP[item]
                    const Icon = SHOP_ICONS[item]
                    const cost = s.cost(progress)
                    const maxed = s.maxed(progress)
                    return (
                      <Button
                        key={item}
                        variant="outline"
                        className="h-auto flex-col items-start gap-1 p-3 text-left whitespace-normal"
                        disabled={busy || maxed || progress.coins < cost}
                        onClick={() => call('pet_buy', { p_item: item }, `Куплено: ${s.label}`)}
                      >
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Icon className="size-4" aria-hidden /> {s.label}
                        </span>
                        <span className="text-xs font-normal text-muted-foreground">{s.hint(progress)}</span>
                        <span className="flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                          {maxed ? 'Максимум' : (<><Coins className="size-3.5" aria-hidden /> {nf.format(cost)}</>)}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </section>

              <section className="grid gap-2" aria-labelledby="super-title">
                <h3 id="super-title" className="flex items-center gap-1.5 text-sm font-semibold">
                  <Sparkles className="size-4 text-primary" aria-hidden /> Супербонуси · раз на добу
                </h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {supers.map((b) => {
                    const Icon = b.icon
                    const ready = b.cooldown === 0
                    return (
                      <Button
                        key={b.kind}
                        variant={b.left > 0 ? 'default' : 'outline'}
                        className="h-auto flex-col items-start gap-1 p-3 text-left whitespace-normal"
                        disabled={busy || !ready || cond.bonusesOff || Boolean(cond.blocked)}
                        onClick={() => call('pet_super', { p_kind: b.kind }, `${b.label}: поїхали!`)}
                      >
                        <span className="flex items-center gap-1.5 font-semibold">
                          <Icon className="size-4" aria-hidden /> {b.label}
                        </span>
                        <span className="text-xs font-normal tabular-nums opacity-80">
                          {b.left > 0
                            ? `Діє ще ${formatCountdown(b.left)}`
                            : ready
                              ? b.desc
                              : `Знову через ${formatCountdown(b.cooldown)}`}
                        </span>
                      </Button>
                    )
                  })}
                </div>
              </section>
            </div>
          </TabsContent>

          <TabsContent value="points" className="grid gap-4">
            <p className="flex items-center justify-between rounded-xl bg-primary/10 p-3 text-sm">
              <span>Вільні очки</span>
              <span className="text-xl font-extrabold tabular-nums">{freePoints}</span>
            </p>
            <ul className="grid gap-4">
              {COMBAT_STATS.map(({ key, label, icon: Icon }) => {
                const skill = skillPreview.find((sk) => sk.stat === key)
                const base = stats[key]
                const add = alloc[key]
                const scale = statScale(stats)
                return (
                  <li key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                    <span className="flex items-center gap-1.5 text-sm">
                      <Icon className="size-4 text-muted-foreground" aria-hidden /> {label}
                      <span className="ml-auto font-mono font-semibold tabular-nums">
                        {base}
                        {add > 0 && <span className="text-primary"> +{add}</span>}
                      </span>
                    </span>
                    <span className="row-span-2 flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon-sm"
                        disabled={busy || add === 0}
                        onClick={() => setAlloc((a) => ({ ...a, [key]: a[key] - 1 }))}
                        aria-label={`${label}: мінус очко`}
                      >
                        <Minus aria-hidden />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        disabled={busy || freePoints === 0 || base + add >= STAT_MAX}
                        onClick={() => setAlloc((a) => ({ ...a, [key]: a[key] + 1 }))}
                        aria-label={`${label}: плюс очко`}
                      >
                        <Plus aria-hidden />
                      </Button>
                    </span>
                    <span className="flex h-2 overflow-hidden rounded-[2px] bg-muted" aria-hidden>
                      <span className="h-full bg-primary" style={{ width: `${(base / scale) * 100}%` }} />
                      <span className="h-full bg-primary/40" style={{ width: `${(add / scale) * 100}%` }} />
                    </span>
                    {skill && (
                      <span
                        className={cn(
                          'col-span-2 text-xs text-muted-foreground',
                          skill.offWhenTired && cond.bonusesOff && 'line-through'
                        )}
                      >
                        <span className="font-medium text-foreground">{skill.name}:</span> {skill.effect}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            {points === 0 && (
              <p className="text-sm text-muted-foreground">
                Поки немає очок. Підніміть рівень у клікері — і повертайтесь сюди.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy || allocated === 0} onClick={spendPoints}>
                Зберегти{allocated > 0 && ` (${allocated})`}
              </Button>
              <Button variant="ghost" disabled={busy || allocated === 0} onClick={() => setAlloc(noAlloc())}>
                Скинути
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

/** Compact needs readout under the clickable pet. */
function NeedsMini({ needs }: { needs: { fullness: number; mood: number; energy: number } }) {
  const items = [
    { label: 'Ситість', value: needs.fullness, icon: Drumstick },
    { label: 'Настрій', value: needs.mood, icon: Smile },
    { label: 'Енергія', value: needs.energy, icon: Battery },
  ]
  return (
    <dl className="grid grid-cols-3 gap-2 text-xs">
      {items.map(({ label, value, icon: Icon }) => (
        <div key={label} className="grid gap-1">
          <dt className="flex items-center gap-1 text-muted-foreground">
            <Icon className="size-3" aria-hidden />
            <span className="sr-only">{label}</span>
            <span className="tabular-nums">{value}%</span>
          </dt>
          <dd className="h-1.5 overflow-hidden rounded-[2px] bg-muted" aria-hidden>
            <span
              className={cn('block h-full', value >= 60 ? 'bg-emerald-500' : value >= 25 ? 'bg-amber-500' : 'bg-red-500')}
              style={{ width: `${value}%` }}
            />
          </dd>
        </div>
      ))}
    </dl>
  )
}
