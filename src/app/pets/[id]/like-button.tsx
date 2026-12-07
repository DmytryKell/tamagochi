'use client'

import { useOptimistic, useTransition } from 'react'
import { Heart } from 'lucide-react'
import { toast } from 'sonner'

import { toggleLike } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { track } from '@/lib/analytics'
import { cn } from '@/lib/utils'

type Props = { petId: string; liked: boolean; count: number; signedIn: boolean }

export function LikeButton({ petId, liked, count, signedIn }: Props) {
  const [, startTransition] = useTransition()
  const [optimistic, setOptimistic] = useOptimistic({ liked, count })

  const onClick = () => {
    if (!signedIn) {
      toast.info('Увійдіть, щоб ставити вподобання')
      return
    }
    startTransition(async () => {
      const next = { liked: !optimistic.liked, count: optimistic.count + (optimistic.liked ? -1 : 1) }
      setOptimistic(next)
      const res = await toggleLike(petId, optimistic.liked)
      if ('error' in res) toast.error(res.error)
      else if (next.liked) track('like_pet')
    })
  }

  return (
    <Button variant="outline" onClick={onClick} aria-pressed={optimistic.liked}>
      <Heart className={cn(optimistic.liked && 'fill-red-500 text-red-500')} aria-hidden />
      {optimistic.count}
      <span className="sr-only">{optimistic.liked ? 'Прибрати вподобання' : 'Вподобати'}</span>
    </Button>
  )
}
