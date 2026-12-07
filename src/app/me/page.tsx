import { redirect } from 'next/navigation'
import { Suspense } from 'react'

import { createClient } from '@/lib/supabase/server'

export default function MePage() {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted-foreground">Завантаження…</p>}>
      <RedirectToProfile />
    </Suspense>
  )
}

async function RedirectToProfile(): Promise<null> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub
  if (!userId) redirect('/auth/login?next=/me')

  const { data: profile } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle()
  if (!profile) redirect('/')
  redirect(`/u/${profile.username}`)
}
