import { EGG_STAGES } from '@/components/pets/pixel-art'
import type { Pet } from './types'

const DAY = 86_400_000

export function hatchTime(pet: Pick<Pet, 'hatch_at' | 'created_at'>) {
  return new Date(pet.hatch_at ?? pet.created_at).getTime()
}

export function isEgg(pet: Pick<Pet, 'hatch_at' | 'created_at'>, now: number) {
  return hatchTime(pet) > now
}

/** 0 when laid, 1 when ready to hatch. */
export function hatchProgress(createdAt: string, hatchAt: string, now: number) {
  const start = new Date(createdAt).getTime()
  const end = new Date(hatchAt).getTime()
  if (end <= start) return 1
  return Math.min(1, Math.max(0, (now - start) / (end - start)))
}

/** Egg crack stage: 0 (whole) … EGG_STAGES (about to hatch). */
export function eggStage(progress: number) {
  return Math.min(EGG_STAGES, Math.floor(progress * (EGG_STAGES + 1)))
}

/** Countdown like "5 год 12 хв" or "40 с". */
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h) return `${h} год ${m} хв`
  if (m) return `${m} хв ${s} с`
  return `${s} с`
}

/**
 * Age grows from hatching. `pet.age` is the age at hatching in years: 0 for new
 * pets, whatever the owner typed for pets made before eggs existed.
 */
export function ageInDays(pet: Pick<Pet, 'age' | 'hatch_at' | 'created_at'>, now: number) {
  return Math.max(0, Math.floor(pet.age * 365 + (now - hatchTime(pet)) / DAY))
}

/** When the pet turns one day older (ms timestamp). */
export function nextBirthday(pet: Pick<Pet, 'age' | 'hatch_at' | 'created_at'>, now: number) {
  return hatchTime(pet) + (Math.floor((now - hatchTime(pet)) / DAY) + 1) * DAY
}

export function ageLabel(pet: Pick<Pet, 'age' | 'hatch_at' | 'created_at'>, now: number) {
  if (isEgg(pet, now)) return 'ще в яйці'
  const days = ageInDays(pet, now)
  if (days < 365) return `${days} дн.`
  return `${Math.floor(days / 365)} р.`
}
