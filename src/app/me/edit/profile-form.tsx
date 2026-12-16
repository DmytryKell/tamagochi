'use client'

import { useActionState, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { ImageUp, Trash2 } from 'lucide-react'

import { updateProfile, type FormState } from '@/app/actions'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AVATAR_MAX_BYTES, AVATAR_TYPES, avatarUrl } from '@/lib/avatar'
import { createClient } from '@/lib/supabase/client'

type Props = { userId: string; username: string; displayName: string; avatarPath: string | null }

export function ProfileForm({ userId, username, displayName, avatarPath }: Props) {
  const [state, action, saving] = useActionState<FormState, FormData>(updateProfile, {})
  const [uploading, startUpload] = useTransition()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removed, setRemoved] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [name, setName] = useState(displayName)
  const fileRef = useRef<HTMLInputElement>(null)
  // Path of the already uploaded current file: a retry after a failed save
  // (e.g. nickname taken) reuses it instead of uploading another copy.
  const uploadedRef = useRef<string | null>(null)
  const fe = state.fieldErrors ?? {}
  const pending = saving || uploading

  // Free the preview blob when it is replaced or the form goes away.
  useEffect(() => {
    if (!preview) return
    return () => URL.revokeObjectURL(preview)
  }, [preview])

  const shown = removed ? null : (file ? preview : avatarUrl(avatarPath))
  const initial = (name || username).slice(0, 1).toUpperCase()

  const pickFile = (f: File | undefined) => {
    setLocalError(null)
    if (!f) return
    if (!AVATAR_TYPES[f.type]) return setLocalError('Підходять лише PNG, JPG, WEBP або GIF')
    if (f.size > AVATAR_MAX_BYTES) return setLocalError('Фото має бути до 2 МБ')
    setPreview(URL.createObjectURL(f))
    setFile(f)
    uploadedRef.current = null
    setRemoved(false)
  }

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    startUpload(async () => {
      if (file && !uploadedRef.current) {
        const path = `${userId}/avatar-${Date.now()}.${AVATAR_TYPES[file.type]}`
        const { error } = await createClient()
          .storage.from('avatars')
          .upload(path, file, { contentType: file.type, cacheControl: '31536000' })
        if (error) {
          setLocalError('Не вдалося завантажити фото. Спробуйте ще раз.')
          return
        }
        uploadedRef.current = path
      }
      if (file && uploadedRef.current) form.set('avatar_path', uploadedRef.current)
      if (removed) form.set('remove_avatar', '1')
      // After an await the transition context is lost, so start a new one.
      startUpload(() => action(form))
    })
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 grid gap-6">
      <Card>
        <CardContent className="grid gap-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar className="size-24">
              {shown && <AvatarImage src={shown} alt="Фото профілю" />}
              <AvatarFallback className="bg-primary/15 text-3xl font-bold text-primary">{initial}</AvatarFallback>
            </Avatar>
            <div className="grid gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={Object.keys(AVATAR_TYPES).join(',')}
                className="sr-only"
                id="avatar"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={pending}>
                  <ImageUp aria-hidden /> {shown ? 'Змінити фото' : 'Завантажити фото'}
                </Button>
                {shown && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => {
                      setFile(null)
                      setPreview(null)
                      setRemoved(true)
                      uploadedRef.current = null
                      if (fileRef.current) fileRef.current.value = ''
                    }}
                  >
                    <Trash2 aria-hidden /> Прибрати
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">PNG, JPG, WEBP або GIF, до 2 МБ</p>
              {(localError || fe.avatar) && (
                <p role="alert" className="text-sm text-destructive">{localError ?? fe.avatar}</p>
              )}
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="username">Нікнейм</Label>
            <div className="flex items-center gap-1">
              <span className="text-muted-foreground" aria-hidden>@</span>
              <Input
                id="username"
                name="username"
                defaultValue={username}
                required
                minLength={3}
                maxLength={24}
                pattern="[a-zA-Z0-9_]{3,24}"
                autoComplete="username"
                aria-invalid={fe.username ? true : undefined}
                aria-describedby="username-hint"
              />
            </div>
            <p id="username-hint" className={fe.username ? 'text-sm text-destructive' : 'text-xs text-muted-foreground'}>
              {fe.username ?? 'Латинські літери, цифри та _ (3–24 символи). Змінить адресу вашого профілю.'}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="display_name">Імʼя (необовʼязково)</Label>
            <Input
              id="display_name"
              name="display_name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={40}
              aria-invalid={fe.display_name ? true : undefined}
            />
            {fe.display_name && <p className="text-sm text-destructive">{fe.display_name}</p>}
          </div>
        </CardContent>
      </Card>

      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <div className="flex gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? 'Зберігаємо…' : 'Зберегти'}
        </Button>
        <Link href="/me" className={buttonVariants({ variant: 'ghost' })}>
          Скасувати
        </Link>
      </div>
    </form>
  )
}
