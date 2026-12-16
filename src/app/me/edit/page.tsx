import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/lib/types'

import { ProfileForm } from './profile-form'

export const metadata: Metadata = {
  title: 'Редагувати профіль',
  robots: { index: false },
}

export default function EditProfilePage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <h1 className="text-3xl font-bold">Мій профіль</h1>
      <p className="mt-2 text-muted-foreground">Змініть нікнейм, імʼя або фото.</p>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-muted" aria-busy="true" />}>
        <EditProfile />
      </Suspense>
    </div>
  )
}

async function EditProfile() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (typeof userId !== 'string') redirect('/auth/login?next=/me/edit')

  const { data: row } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  const profile = row as Profile | null
  if (!profile) redirect('/')

  return (
    <ProfileForm
      userId={profile.id}
      username={profile.username}
      displayName={profile.display_name ?? ''}
      avatarPath={profile.avatar_path ?? null}
    />
  )
}
