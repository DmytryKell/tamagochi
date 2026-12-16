import type { Pet } from './types'

/**
 * Points lost per hour. Keep in sync with care_pet() in
 * supabase/migrations/20261216000000_eggs_profiles.sql and pet_current_needs()
 * in 20261219000000_needs_training.sql.
 */
export const DECAY_PER_HOUR = { fullness: 4, mood: 3, energy: 2 } as const

export type PetStats = { fullness: number; mood: number; energy: number }

/** Current needs, with the time since the last update taken into account. */
export function currentStats(
  pet: Pick<Pet, 'fullness' | 'mood' | 'energy' | 'stats_updated_at'>,
  now: number = Date.now()
): PetStats {
  const hours = Math.max(0, (now - new Date(pet.stats_updated_at).getTime()) / 3_600_000)
  const decay = (value: number, rate: number) => Math.max(0, Math.round(value - rate * hours))
  return {
    fullness: decay(pet.fullness, DECAY_PER_HOUR.fullness),
    mood: decay(pet.mood, DECAY_PER_HOUR.mood),
    energy: decay(pet.energy, DECAY_PER_HOUR.energy),
  }
}

export function petState(stats: PetStats): { label: string; tone: 'good' | 'ok' | 'bad' } {
  const min = Math.min(stats.fullness, stats.mood, stats.energy)
  if (min >= 60) return { label: 'Щасливий', tone: 'good' }
  if (min >= 25) return { label: 'Потребує уваги', tone: 'ok' }
  if (stats.fullness < 25) return { label: 'Голодний!', tone: 'bad' }
  if (stats.energy < 25) return { label: 'Дуже втомився', tone: 'bad' }
  return { label: 'Сумує', tone: 'bad' }
}
