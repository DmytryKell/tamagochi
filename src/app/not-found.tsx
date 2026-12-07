import Link from 'next/link'

import { PetAvatar } from '@/components/pets/pet-avatar'
import { buttonVariants } from '@/components/ui/button'

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <div className="size-32"><PetAvatar color="#94a3b8" mood={10} /></div>
      <h1 className="text-2xl font-bold">Сторінку не знайдено</h1>
      <p className="text-muted-foreground">Можливо, цей тамагочі втік на прогулянку.</p>
      <Link href="/" className={buttonVariants()}>На головну</Link>
    </div>
  )
}
