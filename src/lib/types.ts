export type CareAction = 'feed' | 'play' | 'sleep'

export type Pet = {
  id: string
  owner_id: string
  name: string
  race: string
  species: string
  age: number
  height_cm: number
  weight_kg: number
  bio: string | null
  color: string
  fullness: number
  mood: number
  energy: number
  stats_updated_at: string
  created_at: string
  /** When the egg hatches. Missing before the eggs migration runs: treat as hatched. */
  hatch_at?: string | null
} & Partial<CombatStats>

export type CombatStats = {
  hp: number
  defense: number
  resist: number
  attack: number
  speed: number
  intellect: number
}

export type FeedPet = Pet & {
  owner_username: string
  owner_display_name: string | null
  likes_count: number
  comments_count: number
  /** Clicker level; missing before the clicker migration runs. */
  level?: number
}

export type Profile = {
  id: string
  username: string
  display_name: string | null
  avatar_path?: string | null
  skip_egg?: boolean
  skip_level_cap?: boolean
  created_at: string
}
