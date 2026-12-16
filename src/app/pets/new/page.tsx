import type { Metadata } from 'next'
import { Suspense } from 'react'

import { createClient } from '@/lib/supabase/server'

import { PetForm } from './pet-form'

export const metadata: Metadata = {
  title: 'Новий тамагочі',
  robots: { index: false },
}

export default function NewPetPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">Створи свого тамагочі</h1>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-2xl bg-muted" aria-busy="true" />}>
        <NewPet />
      </Suspense>
    </div>
  )
}

async function NewPet() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  let skipEgg = false
  if (typeof userId === 'string') {
    const { data: row } = await supabase.from('profiles').select('skip_egg').eq('id', userId).maybeSingle()
    skipEgg = row?.skip_egg === true
  }

  return (
    <>
      <p className="mt-2 text-muted-foreground">
        {skipEgg
          ? 'Оберіть расу й вид, дайте імʼя і колір — тамагочі з’явиться одразу, без яйця.'
          : 'Оберіть расу й вид, дайте імʼя і колір — і чекайте, поки малюк вилупиться з яйця.'}
      </p>
      <PetForm skipEgg={skipEgg} />
    </>
  )
}
