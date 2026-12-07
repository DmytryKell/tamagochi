'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'

import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'

export function LogoutButton() {
  const router = useRouter()

  const logout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/')
    router.refresh()
  }

  return (
    <Button variant="outline" size="sm" onClick={logout}>
      <LogOut aria-hidden /> <span className="hidden sm:inline">Вийти</span>
      <span className="sr-only sm:hidden">Вийти</span>
    </Button>
  )
}
