'use client'

import { useActionState, useEffect, useRef, useTransition } from 'react'
import Link from 'next/link'
import { Send, Trash2 } from 'lucide-react'

import { addComment, deleteComment, type FormState } from '@/app/actions'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { track } from '@/lib/analytics'
import { timeAgo } from '@/lib/format'

export type CommentRow = {
  id: string
  body: string
  created_at: string
  user_id: string
  profiles: { username: string } | null
}

type Props = { petId: string; userId: string | null; comments: CommentRow[] }

export function Comments({ petId, userId, comments }: Props) {
  const [state, action, pending] = useActionState<FormState, FormData>(addComment.bind(null, petId), {})
  const [deleting, startDelete] = useTransition()
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    if (!pending && !state.error) formRef.current?.reset()
  }, [pending, state])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Коментарі ({comments.length})</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-5">
        {userId ? (
          <form ref={formRef} action={action} onSubmit={() => track('comment_pet')} className="grid gap-2">
            <label htmlFor="comment" className="sr-only">Ваш коментар</label>
            <Textarea id="comment" name="body" maxLength={500} required rows={2} placeholder="Напишіть щось приємне…" />
            {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
            <Button type="submit" disabled={pending} className="justify-self-end">
              <Send aria-hidden /> {pending ? 'Надсилаємо…' : 'Надіслати'}
            </Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">
            <Link href={`/auth/login?next=/pets/${petId}`} className="font-medium text-primary underline-offset-4 hover:underline">
              Увійдіть
            </Link>
            , щоб залишити коментар.
          </p>
        )}

        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">Поки що без коментарів.</p>
        ) : (
          <ul className="grid gap-4">
            {comments.map((c) => (
              <li key={c.id} className="grid gap-1 rounded-xl bg-muted/50 p-3">
                <div className="flex items-center gap-2 text-sm">
                  {c.profiles ? (
                    <Link href={`/u/${c.profiles.username}`} className="font-semibold hover:underline">
                      @{c.profiles.username}
                    </Link>
                  ) : (
                    <span className="font-semibold">—</span>
                  )}
                  <time dateTime={c.created_at} className="text-muted-foreground" suppressHydrationWarning>{timeAgo(c.created_at)}</time>
                  {c.user_id === userId && (
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="ml-auto"
                      disabled={deleting}
                      onClick={() => startDelete(async () => { await deleteComment(c.id, petId) })}
                    >
                      <Trash2 aria-hidden />
                      <span className="sr-only">Видалити коментар</span>
                    </Button>
                  )}
                </div>
                <p className="text-sm break-words whitespace-pre-line">{c.body}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
