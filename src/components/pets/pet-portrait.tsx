import { PetAvatar } from '@/components/pets/pet-avatar'
import { PixelEgg, PixelPet } from '@/components/pets/pixel-art'
import { petMoods } from '@/lib/condition'
import { findByNames } from '@/lib/pet-catalog'
import { eggStage, hatchProgress, isEgg } from '@/lib/pet-life'
import type { PetStats } from '@/lib/pet-stats'
import type { CombatStats, Pet } from '@/lib/types'

type Props = {
  pet: Pick<Pet, 'name' | 'race' | 'species' | 'color' | 'created_at' | 'hatch_at'> &
    Partial<CombatStats> & { level?: number }
  /** Current needs (with decay): drive the face and the sleepy/hungry/sad look. */
  needs: PetStats
  now: number
  className?: string
}

/**
 * Egg while incubating, then the pixel sprite, which grows and changes with the
 * level, stats and needs. Pets made before the catalogue keep their old look.
 */
export function PetPortrait({ pet, needs, now, className }: Props) {
  if (pet.hatch_at && isEgg(pet, now)) {
    const stage = eggStage(hatchProgress(pet.created_at, pet.hatch_at, now))
    return <PixelEgg color={pet.color} stage={stage} title={`${pet.name} (яйце)`} className={className} />
  }
  const kind = findByNames(pet.race, pet.species)
  if (kind) {
    return (
      <PixelPet
        race={kind.race.id}
        speciesId={kind.species.id}
        color={pet.color}
        accent={kind.species.accent}
        mood={needs.mood}
        level={pet.level ?? 1}
        stats={pet}
        {...petMoods(needs, pet)}
        title={pet.name}
        className={className}
      />
    )
  }
  return <PetAvatar color={pet.color} mood={needs.mood} title={pet.name} className={className} />
}
