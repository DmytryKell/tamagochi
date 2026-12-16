/** Public URL of an avatar stored in the "avatars" bucket. */
export function avatarUrl(path: string | null | undefined) {
  if (!path) return null
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/avatars/${path}`
}

/** Same rule as the profiles.avatar_path check constraint. */
export function avatarPathPattern(userId: string) {
  return new RegExp(`^${userId}/avatar-[0-9]{1,16}\\.(png|jpg|webp|gif)$`)
}

export const AVATAR_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
}
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
