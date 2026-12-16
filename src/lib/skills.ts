import type { CombatStats } from './types'

/**
 * Skills that combat stats give to training. Must match pet_click() in
 * supabase/migrations/20261221000000_review_fixes.sql. Base stats are used
 * (not the needs penalty); attack, speed and intellect switch off while tired.
 */
export function skillValues(s: Partial<CombatStats>) {
  const v = (k: keyof CombatStats) => s[k] ?? 0
  return {
    /** Training clicks per 1% of energy. */
    clicksPerEnergy: 25 + Math.floor(v('hp') / 4),
    /** Training clicks per 1% of fullness. */
    clicksPerFullness: 50 + Math.floor(v('defense') / 2),
    /** How far the tired/hungry/sad lines move down. */
    thresholdShift: Math.min(15, Math.floor(v('resist') / 10)),
    clickBonus: Math.floor(v('attack') / 50),
    autoRate: 10 + Math.floor(v('speed') / 20),
    xpFactor: 1 + v('intellect') / 400,
  }
}

export type Skill = { stat: keyof CombatStats; name: string; effect: string; offWhenTired: boolean }

export function skills(s: Partial<CombatStats>): Skill[] {
  const k = skillValues(s)
  return [
    { stat: 'hp', name: 'Витривалість', effect: `−1% енергії за ${k.clicksPerEnergy} кліків`, offWhenTired: false },
    { stat: 'defense', name: 'Ситий шлунок', effect: `−1% ситості за ${k.clicksPerFullness} кліків`, offWhenTired: false },
    { stat: 'resist', name: 'Стійкість', effect: `пороги поганого стану нижчі на ${k.thresholdShift}%`, offWhenTired: false },
    { stat: 'attack', name: 'Сила кліку', effect: `+${k.clickBonus} до кліку`, offWhenTired: true },
    { stat: 'speed', name: 'Спритні лапки', effect: `автоклік ${k.autoRate} кліків/с`, offWhenTired: true },
    { stat: 'intellect', name: 'Кмітливість', effect: `+${Math.round((k.xpFactor - 1) * 100)}% досвіду`, offWhenTired: true },
  ]
}
