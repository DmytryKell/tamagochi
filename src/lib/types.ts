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
}

export type FeedPet = Pet & {
  owner_username: string
  owner_display_name: string | null
  likes_count: number
  comments_count: number
}

export type Profile = {
  id: string
  username: string
  display_name: string | null
  created_at: string
}
