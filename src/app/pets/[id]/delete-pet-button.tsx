'use client'

import { useTransition } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'

import { deletePet } from '@/app/actions'
import { Button } from '@/components/ui/button'

export function DeletePetButton({ petId, petName }: { petId: string; petName: string }) {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      variant="ghost"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Видалити ${petName}? Цю дію не можна скасувати.`)) return
        startTransition(async () => {
          const res = await deletePet(petId)
          if (res?.error) toast.error(res.error)
        })
      }}
    >
      <Trash2 aria-hidden /> Видалити
    </Button>
  )
}
