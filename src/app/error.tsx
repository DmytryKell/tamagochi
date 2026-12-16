'use client'

import { useEffect } from 'react'

import { PetAvatar } from '@/components/pets/pet-avatar'
import { Button } from '@/components/ui/button'

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    // Details stay in the console / server logs, never on screen.
    console.error(error)
  }, [error])

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <div className="size-32"><PetAvatar color="#fb7185" mood={0} /></div>
      <h1 className="text-2xl font-bold">Щось пішло не так</h1>
      <p className="text-muted-foreground">Спробуйте ще раз трохи пізніше.</p>
      <Button onClick={() => retry()}>Спробувати знову</Button>
    </div>
  )
}
