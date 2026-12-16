import type { PetStats } from './pet-stats'
import { skillValues } from './skills'
import type { CombatStats } from './types'

/**
 * How needs affect training and combat stats. Training rules must match
 * pet_click() in supabase/migrations/20261221000000_review_fixes.sql and
 * pet_super() in 20261220000000_intellect_skills.sql; the stat factor is
 * display-only for now (stored stats never change).
 */
export const TRAINING = {
  energyBlock: 10,
  energyTired: 40,
  fullnessBlock: 10,
  fullnessHungry: 25,
  moodNoCoins: 10,
  moodSad: 25,
  clicksPerEnergy: 25,
  clicksPerFullness: 50,
} as const

export type Effect = { level: 'warn' | 'bad'; text: string }

export type Condition = {
  /** Why training is impossible right now, or null. */
  blocked: string | null
  /** Tired: shop upgrades and super bonuses don't work. */
  bonusesOff: boolean
  xpFactor: number
  coinChance: number
  /** Multiplier for combat stats (0..1). */
  statFactor: number
  effects: Effect[]
}

/** Visible states: sleepy, hungry, sad. Resist moves the lines down. */
export function petMoods({ fullness, mood, energy }: PetStats, stats: Partial<CombatStats> = {}) {
  const shift = skillValues(stats).thresholdShift
  return {
    sleepy: energy < TRAINING.energyTired - shift,
    hungry: fullness < TRAINING.fullnessHungry - shift,
    sad: mood < TRAINING.moodSad - shift,
  }
}

export function condition(needs: PetStats, stats: Partial<CombatStats> = {}): Condition {
  const { fullness, mood, energy } = needs
  const t = TRAINING
  const m = petMoods(needs, stats)
  const effects: Effect[] = []
  let statFactor = 1
  let blocked: string | null = null

  if (energy < t.energyBlock) {
    blocked = 'Тамагочі виснажений. Вкладіть його спати, щоб продовжити прокачку.'
    statFactor *= 0
    effects.push({ level: 'bad', text: 'Виснажений: прокачка неможлива, характеристики 0' })
  } else if (m.sleepy) {
    statFactor *= 0.5
    effects.push({ level: 'warn', text: 'Сонний: прискорювачі, супербонуси й навички атаки, швидкості та інтелекту не діють, характеристики −50%' })
  }

  if (fullness < t.fullnessBlock) {
    blocked ??= 'Тамагочі дуже голодний. Погодуйте його, щоб продовжити прокачку.'
    statFactor *= 0.5
    effects.push({ level: 'bad', text: 'Дуже голодний: прокачка неможлива, характеристики −50%' })
  } else if (m.hungry) {
    statFactor *= 0.75
    effects.push({ level: 'warn', text: 'Голодний: досвід ×0.5, характеристики −25%' })
  }

  if (mood < t.moodNoCoins) {
    statFactor *= 0.5
    effects.push({ level: 'bad', text: 'Нудьгує: монети не випадають, характеристики −50%' })
  } else if (m.sad) {
    statFactor *= 0.75
    effects.push({ level: 'warn', text: 'Засмучений: монет випадає вдвічі менше, характеристики −25%' })
  }

  return {
    blocked,
    bonusesOff: energy < t.energyBlock || m.sleepy,
    xpFactor: m.hungry ? 0.5 : 1,
    coinChance: mood < t.moodNoCoins ? 0 : m.sad ? 0.075 : 0.15,
    statFactor,
    effects,
  }
}
