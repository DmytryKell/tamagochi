'use client'

import { useEffect } from 'react'

import { PetAvatar } from '@/components/pets/pet-avatar'
import { Button } from '@/components/ui/button'

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <div className="size-32"><PetAvatar color="#fb7185" mood={0} /></div>
      <h1 className="text-2xl font-bold">Ой, щось пішло не так</h1>
      <p className="text-muted-foreground">
        Спробуйте ще раз. Якщо ви розробник — перевірте ключі Supabase у <code>.env.local</code>.
      </p>
      <Button onClick={reset}>Спробувати знову</Button>
    </div>
  )
}
