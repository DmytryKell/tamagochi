'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'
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
export async function createPet(_prev: FormState, form: FormData): Promise<FormState> {
  const { supabase, userId } = await requireUser()
  if (!userId) redirect('/auth/login?next=/pets/new')

  const name = text(form, 'name')
  const race = text(form, 'race')
  const species = text(form, 'species')
  const bio = text(form, 'bio')
  const color = text(form, 'color') || '#a78bfa'
  const age = Number(text(form, 'age'))
  const height = Number(text(form, 'height_cm').replace(',', '.'))
  const weight = Number(text(form, 'weight_kg').replace(',', '.'))

  const fieldErrors: Record<string, string> = {}
  if (!name || name.length > 40) fieldErrors.name = 'Вкажіть імʼя (до 40 символів)'
  if (!race || race.length > 40) fieldErrors.race = 'Вкажіть расу (до 40 символів)'
  if (!species || species.length > 40) fieldErrors.species = 'Вкажіть вид (до 40 символів)'
  if (!Number.isInteger(age) || age < 0 || age > 100000) fieldErrors.age = 'Вік — ціле число від 0'
  if (!(height > 0 && height < 100000)) fieldErrors.height_cm = 'Ріст має бути більше 0'
  if (!(weight > 0 && weight < 1000000)) fieldErrors.weight_kg = 'Вага має бути більше 0'
  if (bio.length > 500) fieldErrors.bio = 'Опис — до 500 символів'
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) fieldErrors.color = 'Некоректний колір'
  if (Object.keys(fieldErrors).length) return { fieldErrors }

  const { data, error } = await supabase
    .from('pets')
    .insert({
      owner_id: userId,
      name,
      race,
      species,
      age,
      height_cm: height,
      weight_kg: weight,
      bio: bio || null,
      color,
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
