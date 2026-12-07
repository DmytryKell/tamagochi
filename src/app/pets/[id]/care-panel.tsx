'use client'

import Link from 'next/link'
import { useTransition } from 'react'
import { Drumstick, Gamepad2, Moon } from 'lucide-react'
import { toast } from 'sonner'

import { carePet } from '@/app/actions'
import { PushButton } from '@/components/uiverse/push-button'
import { track } from '@/lib/analytics'
import type { CareAction } from '@/lib/types'

const ACTIONS: { action: CareAction; label: string; icon: typeof Drumstick; color: string; done: string }[] = [
  { action: 'feed', label: 'Погодувати', icon: Drumstick, color: '#f97316', done: 'Смакота! Ситість зросла' },
  { action: 'play', label: 'Пограти', icon: Gamepad2, color: '#ec4899', done: 'Весело! Настрій покращився' },
  { action: 'sleep', label: 'Вкласти спати', icon: Moon, color: '#6366f1', done: 'Хррр… Енергія відновлюється' },
]

export function CarePanel({ petId, signedIn, isOwner }: { petId: string; signedIn: boolean; isOwner: boolean }) {
  const [pending, startTransition] = useTransition()

  if (!signedIn) {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href={`/auth/login?next=/pets/${petId}`} className="font-medium text-primary underline-offset-4 hover:underline">
          Увійдіть
        </Link>
        , щоб доглядати за цим тамагочі.
      </p>
    )
  }

  const run = (action: CareAction, done: string) =>
    startTransition(async () => {
      const res = await carePet(petId, action)
      if ('error' in res) toast.error(res.error)
      else {
        toast.success(done)
        track('care_pet', { action, own_pet: isOwner ? 1 : 0 })
      }
    })

  return (
    <div className="grid gap-3">
      {!isOwner && <p className="text-sm text-muted-foreground">Це чужий тамагочі — але ви теж можете подбати про нього.</p>}
      <div className="grid gap-3">
        {ACTIONS.map(({ action, label, icon: Icon, color, done }) => (
          <PushButton key={action} color={color} disabled={pending} onClick={() => run(action, done)} className="w-full">
            <Icon className="size-4" aria-hidden /> {label}
          </PushButton>
        ))}
      </div>
    </div>
  )
}
