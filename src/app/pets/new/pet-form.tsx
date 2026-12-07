'use client'

import { useActionState, useState } from 'react'
import { Sparkles } from 'lucide-react'

import { createPet, type FormState } from '@/app/actions'
import { PetAvatar } from '@/components/pets/pet-avatar'
import { PushButton } from '@/components/uiverse/push-button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { track } from '@/lib/analytics'

const COLORS = ['#a78bfa', '#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#fb7185', '#2dd4bf', '#f97316']

type FieldProps = {
  name: string
  label: string
  error?: string
} & React.ComponentProps<typeof Input>

function Field({ name, label, error, ...props }: FieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        {...props}
      />
      {error && (
        <p id={`${name}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

export function PetForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createPet, {})
  const [color, setColor] = useState(COLORS[0])
  const fe = state.fieldErrors ?? {}

  return (
    <form
      action={action}
      onSubmit={() => track('create_pet')}
      className="mt-8 grid gap-6"
    >
      <Card>
        <CardContent className="grid gap-6 md:grid-cols-[160px_1fr]">
          <div className="flex flex-col items-center gap-3">
            <div className="size-36 rounded-3xl p-3" style={{ background: `${color}2e` }}>
              <PetAvatar color={color} />
            </div>
            <fieldset className="flex flex-wrap justify-center gap-2">
              <legend className="sr-only">Колір</legend>
              {COLORS.map((c) => (
                <label key={c} className="cursor-pointer">
                  <input
                    type="radio"
                    name="color"
                    value={c}
                    checked={color === c}
                    onChange={() => setColor(c)}
                    className="peer sr-only"
                  />
                  <span
                    className="block size-6 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                    style={{ background: c }}
                  />
                  <span className="sr-only">{c}</span>
                </label>
              ))}
            </fieldset>
          </div>

          <div className="grid gap-4">
            <Field name="name" label="Імʼя" placeholder="Пухнастик" maxLength={40} required error={fe.name} />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="race" label="Раса" placeholder="Місячний дракон" maxLength={40} required error={fe.race} />
              <Field name="species" label="Вид" placeholder="Летючий" maxLength={40} required error={fe.species} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field name="age" label="Вік (роки)" type="number" min={0} step={1} required error={fe.age} />
              <Field name="height_cm" label="Ріст (см)" type="number" min={0.1} step={0.1} required error={fe.height_cm} />
              <Field name="weight_kg" label="Вага (кг)" type="number" min={0.1} step={0.1} required error={fe.weight_kg} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="bio">Про тамагочі (необовʼязково)</Label>
              <Textarea id="bio" name="bio" maxLength={500} rows={3} placeholder="Любить зорі та малинове варення…" />
              {fe.bio && <p className="text-sm text-destructive">{fe.bio}</p>}
            </div>
          </div>
        </CardContent>
      </Card>

      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <PushButton type="submit" disabled={pending} className="justify-self-start">
        <Sparkles className="size-4" aria-hidden />
        {pending ? 'Створюємо…' : 'Створити тамагочі'}
      </PushButton>
    </form>
  )
}
