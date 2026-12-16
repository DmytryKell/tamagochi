/**
 * Clicker levelling. The server is the source of truth; these numbers must match
 * the current SQL definitions in supabase/migrations/:
 *   pet_click()        — 20261221000000_review_fixes.sql (XP per click, coins, levels)
 *   pet_buy()          — 20261217000000_clicker.sql (shop prices and limits)
 *   pet_super()        — 20261220000000_intellect_skills.sql (autoclick, boost)
 *   pet_spend_points() — 20261220000000_intellect_skills.sql (STAT_MAX)
 *   level-up trigger   — 20261218000000_stat_points.sql (POINTS_PER_LEVEL)
 * The client uses them only to show optimistic progress and prices.
 */

export type Progress = {
  pet_id: string
  level: number
  xp: number
  coins: number
  click_power: number
  coin_bonus: number
  xp_mult: number
  total_clicks: number
  /** Unspent points for combat stats (missing before the stat points migration). */
  stat_points?: number
  autoclick_used_at: string | null
  autoclick_until: string | null
  boost_used_at: string | null
  boost_until: string | null
}

/** Stat points granted per level gained. */
export const POINTS_PER_LEVEL = 3
/** Highest value a combat stat can reach. */
export const STAT_MAX = 999

export const SUPER_SECONDS = 60
export const SUPER_COOLDOWN_MS = 24 * 3_600_000
export const BOOST_FACTOR = 5

export const defaultProgress = (petId: string): Progress => ({
  pet_id: petId,
  level: 1,
  xp: 0,
  coins: 0,
  click_power: 1,
  coin_bonus: 0,
  xp_mult: 0,
  total_clicks: 0,
  stat_points: 0,
  autoclick_used_at: null,
  autoclick_until: null,
  boost_used_at: null,
  boost_until: null,
})

/** XP needed to go from `level` to `level + 1`. */
export const xpForNext = (level: number) => 10 * level * level

/**
 * XP per click. Tired (`bonusesOff`) ignores upgrades, the boost and skills;
 * `hunger` is the hungry factor; `skill` comes from skillValues().
 */
export function xpPerClick(
  p: Progress,
  boosted: boolean,
  bonusesOff = false,
  hunger = 1,
  skill: { clickBonus: number; xpFactor: number } = { clickBonus: 0, xpFactor: 1 }
) {
  if (bonusesOff) return hunger
  return (p.click_power + skill.clickBonus) * 2 ** p.xp_mult * skill.xpFactor * (boosted ? BOOST_FACTOR : 1) * hunger
}

/** Adds XP and rolls over levels, stopping at `cap` (age limit) if given. */
export function addXp(level: number, xp: number, add: number, cap: number | null = null) {
  if (cap != null && level >= cap) return { level, xp: 0 }
  let l = level
  let x = xp + add
  while (x >= xpForNext(l) && (cap == null || l < cap)) {
    x -= xpForNext(l)
    l += 1
  }
  if (cap != null && l >= cap) x = 0
  return { level: l, xp: x }
}

export type ShopItem = 'click' | 'coin' | 'xp'

export const SHOP: Record<ShopItem, { label: string; hint: (p: Progress) => string; cost: (p: Progress) => number; maxed: (p: Progress) => boolean }> = {
  click: {
    label: '+1 до кліку',
    hint: (p) => `Зараз: ${p.click_power} за клік`,
    cost: (p) => 20 * p.click_power,
    maxed: (p) => p.click_power >= 100,
  },
  coin: {
    label: '+1 до монети',
    hint: (p) => `Зараз: +${p.coin_bonus} до кожної монетки`,
    cost: (p) => 30 * (p.coin_bonus + 1),
    maxed: (p) => p.coin_bonus >= 50,
  },
  xp: {
    label: '×2 до прокачки рівня',
    hint: (p) => `Зараз: ×${2 ** p.xp_mult} досвіду`,
    cost: (p) => 150 * 4 ** p.xp_mult,
    maxed: (p) => p.xp_mult >= 5,
  },
}

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : 0)

/** Milliseconds a super bonus still runs (0 if not running). */
export const activeLeft = (until: string | null, now: number) => Math.max(0, ms(until) - now)

/** Milliseconds until a super bonus can be used again (0 if ready). */
export const cooldownLeft = (usedAt: string | null, now: number) =>
  usedAt ? Math.max(0, ms(usedAt) + SUPER_COOLDOWN_MS - now) : 0

export const CLICKER_ERRORS: Record<string, string> = {
  NO_COINS: 'Недостатньо монет',
  NO_POINTS: 'Недостатньо очок',
  BAD_ALLOC: 'Оберіть, куди додати очки',
  MAXED: 'Це покращення вже на максимумі',
  COOLDOWN: 'Цей бонус можна використати раз на добу',
  EGG: 'Тамагочі ще в яйці',
  NOT_OWNER: 'Прокачувати можна лише свого тамагочі',
  TIRED: 'Тамагочі втомився — супербонуси недоступні. Вкладіть його спати',
  HUNGRY: 'Тамагочі дуже голодний — спершу погодуйте',
}

export function clickerError(message: string | undefined) {
  const key = Object.keys(CLICKER_ERRORS).find((k) => message?.includes(k))
  return key ? CLICKER_ERRORS[key] : 'Не вдалося. Спробуйте ще раз.'
}
