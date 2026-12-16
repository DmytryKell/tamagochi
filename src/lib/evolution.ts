/** How a pet looks and grows with its level. */

/** Sprite size: grows every level from 70% (level 1) to 100% (level 20). */
export function spriteScale(level: number) {
  return 0.7 + 0.3 * Math.min(1, Math.max(0, level - 1) / 19)
}

/** Body size relative to a newborn (height; weight grows with its cube). */
export function growth(level: number) {
  return spriteScale(level) / spriteScale(1)
}

export const STAGES = [
  { from: 1, name: 'Малюк' },
  { from: 5, name: 'Підліток' },
  { from: 10, name: 'Юнак' },
  { from: 20, name: 'Дорослий' },
  { from: 30, name: 'Легенда' },
] as const

export function stageName(level: number) {
  return [...STAGES].reverse().find((s) => level >= s.from)!.name
}

/** From this age (days) training has no level limit. */
export const FREE_TRAINING_DAY = 7

/**
 * Highest level reachable at this age: 5 on day 0, +5 every day, no limit from
 * day 7. Must match pet_click() in supabase/migrations/20261221000000_review_fixes.sql.
 */
export function levelCap(ageDays: number): number | null {
  return ageDays >= FREE_TRAINING_DAY ? null : 5 + 5 * Math.max(0, ageDays)
}

/** A stat at or above this shows its accessory on the sprite. */
export const ACCESSORY_STAT = 120
