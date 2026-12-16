import type { Metadata } from 'next'

import { PetForm } from './pet-form'

export const metadata: Metadata = {
  title: 'Новий тамагочі',
  robots: { index: false },
}

export default function NewPetPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-3xl font-bold">Створи свого тамагочі</h1>
      <p className="mt-2 text-muted-foreground">
        Оберіть расу й вид, дайте імʼя і колір — і чекайте, поки малюк вилупиться з яйця.
      </p>
      <PetForm />
    </div>
  )
}
