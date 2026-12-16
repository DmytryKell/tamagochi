'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
import { avatarPathPattern } from '@/lib/avatar'
import { bodySize, findRace, generateBio } from '@/lib/pet-catalog'
import type { CareAction } from '@/lib/types'

export type FormState = { error?: string; fieldErrors?: Record<string, string> }

async function requireUser() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  return { supabase, userId: typeof userId === 'string' ? userId : null }
}

function text(form: FormData, key: string) {
  return String(form.get(key) ?? '').trim()
}

// ---------- Create pet ----------
// Race/species come from the catalogue; body size and description are derived
// from them. Age 0, the egg timer and combat stats are set by the DB trigger.
export async function createPet(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser()
  if (!userId) redirect('/auth/login?next=/pets/new')

  const name = text(form, 'name')
  const color = text(form, 'color')
  const race = findRace(text(form, 'race'))
  const species = race?.species.find((s) => s.id === text(form, 'species'))

  const fieldErrors: Record<string, string> = {}
  if (!name || name.length > 40) fieldErrors.name = 'Вкажіть імʼя (до 40 символів)'
  if (!race) fieldErrors.race = 'Оберіть расу'
  else if (!species) fieldErrors.species = 'Оберіть вид'
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) fieldErrors.color = 'Оберіть колір'
  if (Object.keys(fieldErrors).length || !race || !species) return { fieldErrors }

  const { data, error } = await supabase
    .from('pets')
    .insert({
      owner_id: userId,
      name,
      race: race.name,
      species: species.name,
      age: 0,
      ...bodySize(race, species),
      bio: generateBio(species, name),
      color: color.toLowerCase(),
    })
    .select('id')
    .single()

  if (error) return { error: 'Не вдалося створити тамагочі. Спробуйте ще раз.' }

  revalidatePath('/')
  redirect(`/pets/${data.id}?created=1`)
}

// ---------- Delete pet ----------
export async function deletePet(petId: string) {
  const { supabase, userId } = await requireUser()
  if (!userId) return { error: 'Потрібно увійти' }
  const { error } = await supabase.from('pets').delete().eq('id', petId).eq('owner_id', userId)
  if (error) return { error: 'Не вдалося видалити' }
  revalidatePath('/')
  redirect('/me')
}

// ---------- Care ----------
export async function carePet(petId: string, action: CareAction) {
  const { supabase, userId } = await requireUser()
  if (!userId) return { error: 'Увійдіть, щоб доглядати за тамагочі' }

  const { error } = await supabase.rpc('care_pet', { p_pet_id: petId, p_action: action })
  if (error) {
    if (error.message.includes('COOLDOWN')) {
      return { error: 'Зарано! Цю дію можна повторити через 10 хвилин.' }
    }
    if (error.message.includes('EGG')) {
      return { error: 'Тамагочі ще не вилупився з яйця' }
    }
    return { error: 'Не вдалося виконати дію' }
  }
  revalidatePath(`/pets/${petId}`)
  return { ok: true as const }
}

// ---------- Likes ----------
export async function toggleLike(petId: string, liked: boolean) {
  const { supabase, userId } = await requireUser()
  if (!userId) return { error: 'Увійдіть, щоб ставити вподобання' }

  const { error } = liked
    ? await supabase.from('likes').delete().eq('pet_id', petId).eq('user_id', userId)
    : await supabase.from('likes').insert({ pet_id: petId, user_id: userId })

  // 23505 = already liked (double click) — treat as success.
  if (error && error.code !== '23505') return { error: 'Не вдалося оновити вподобання' }
  revalidatePath(`/pets/${petId}`)
  return { ok: true as const }
}

// ---------- Comments ----------
export async function addComment(petId: string, _prev: FormState, form: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser()
  if (!userId) return { error: 'Увійдіть, щоб коментувати' }

  const body = text(form, 'body')
  if (!body) return { error: 'Коментар порожній' }
  if (body.length > 500) return { error: 'Коментар — до 500 символів' }

  const { error } = await supabase.from('comments').insert({ pet_id: petId, user_id: userId, body })
  if (error) return { error: 'Не вдалося надіслати коментар' }

  revalidatePath(`/pets/${petId}`)
  return {}
}

export async function deleteComment(commentId: string, petId: string) {
  const { supabase, userId } = await requireUser()
  if (!userId) return { error: 'Потрібно увійти' }
  await supabase.from('comments').delete().eq('id', commentId).eq('user_id', userId)
  revalidatePath(`/pets/${petId}`)
  return { ok: true as const }
}

// ---------- Profile ----------
// The photo is uploaded from the browser straight to Storage (no body-size limit
// on the action); here we only check it is in the user's own folder.
export async function updateProfile(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser()
  if (!userId) redirect('/auth/login?next=/me/edit')

  const username = text(form, 'username').toLowerCase()
  const displayName = text(form, 'display_name')
  const avatarPath = text(form, 'avatar_path')
  const removeAvatar = form.get('remove_avatar') === '1'

  const fieldErrors: Record<string, string> = {}
  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    fieldErrors.username = 'Від 3 до 24 символів: латинські літери, цифри та _'
  }
  if (displayName.length > 40) fieldErrors.display_name = 'Імʼя — до 40 символів'
  if (avatarPath && !avatarPathPattern(userId).test(avatarPath)) fieldErrors.avatar = 'Не вдалося завантажити фото'
  if (Object.keys(fieldErrors).length) return { fieldErrors }

  const changes: Record<string, string | null> = { username, display_name: displayName || null }
  if (avatarPath) changes.avatar_path = avatarPath
  else if (removeAvatar) changes.avatar_path = null

  const { error } = await supabase.from('profiles').update(changes).eq('id', userId)
  if (error) {
    if (error.code === '23505') return { fieldErrors: { username: 'Цей нікнейм уже зайнятий' } }
    return { error: 'Не вдалося зберегти профіль. Спробуйте ще раз.' }
  }

  // Remove older avatar files; failures here don't matter to the user.
  if (avatarPath || removeAvatar) {
    const { data: files } = await supabase.storage.from('avatars').list(userId)
    const keep = avatarPath.split('/')[1]
    const stale = (files ?? []).filter((f) => f.name !== keep).map((f) => `${userId}/${f.name}`)
    if (stale.length) await supabase.storage.from('avatars').remove(stale)
  }

  revalidatePath('/', 'layout')
  redirect(`/u/${username}?saved=1`)
}
