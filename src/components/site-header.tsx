import Link from 'next/link'
import { Egg, Plus, UserRound } from 'lucide-react'

import { buttonVariants } from '@/components/ui/button'
import { LogoutButton } from '@/components/logout-button'
import { createClient } from '@/lib/supabase/server'
import { siteConfig } from '@/lib/site'

function HeaderShell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4" aria-label="Головна навігація">
        <Link href="/" className="mr-auto flex items-center gap-2 font-semibold">
          <Egg className="size-6 text-primary" aria-hidden />
          <span>{siteConfig.name}</span>
        </Link>
        {children}
      </nav>
    </header>
  )
}

export function SiteHeaderFallback() {
  return <HeaderShell />
}

/** Reads the session, so it must render inside <Suspense>. */
export async function SiteHeader() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const signedIn = Boolean(data?.claims)

  return (
    <HeaderShell>

        {signedIn ? (
          <>
            <Link href="/pets/new" className={buttonVariants({ size: 'sm' })}>
              <Plus aria-hidden /> <span className="hidden sm:inline">Новий тамагочі</span>
              <span className="sr-only sm:hidden">Новий тамагочі</span>
            </Link>
            <Link href="/me" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              <UserRound aria-hidden /> <span className="hidden sm:inline">Мій профіль</span>
              <span className="sr-only sm:hidden">Мій профіль</span>
            </Link>
            <LogoutButton />
          </>
        ) : (
          <>
            <Link href="/auth/login" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              Увійти
            </Link>
            <Link href="/auth/sign-up" className={buttonVariants({ size: 'sm' })}>
              Реєстрація
            </Link>
          </>
        )}
    </HeaderShell>
  )
}
