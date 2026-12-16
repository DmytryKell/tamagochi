'use client'

import { useActionState, useState } from 'react'
import { Egg } from 'lucide-react'

import { createPet, type FormState } from '@/app/actions'
import { PixelEgg, PixelPet } from '@/components/pets/pixel-art'
import { PushButton } from '@/components/uiverse/push-button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { track } from '@/lib/analytics'
import { nf } from '@/lib/format'
import { RACES, bodySize, generateBio } from '@/lib/pet-catalog'
import { cn } from '@/lib/utils'

const COLORS = ['#a78bfa', '#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#fb7185', '#2dd4bf', '#f97316']

const optionClass =
  'cursor-pointer rounded-xl border-2 border-transparent bg-muted/50 transition-colors hover:bg-muted has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50'

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  )
}

export function PetForm({ skipEgg = false }: { skipEgg?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createPet, {})
  const [raceId, setRaceId] = useState(RACES[0].id)
  const [speciesId, setSpeciesId] = useState(RACES[0].species[0].id)
  const [color, setColor] = useState(COLORS[0])
  const [name, setName] = useState('')
  const fe = state.fieldErrors ?? {}

  const race = RACES.find((r) => r.id === raceId) ?? RACES[0]
  const species = race.species.find((s) => s.id === speciesId) ?? race.species[0]
  const size = bodySize(race, species)

  const pickRace = (id: string) => {
    const next = RACES.find((r) => r.id === id)
    if (!next) return
    setRaceId(next.id)
    setSpeciesId(next.species[0].id)
  }

  return (
    <form action={action} onSubmit={() => track('create_pet', { race: race.id })} className="mt-8 grid gap-6">
      <Card>
        <CardContent className="grid gap-6">
          <fieldset className="grid gap-3">
            <legend className="mb-3 font-semibold">1. Раса</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {RACES.map((r) => (
                <label key={r.id} className={cn(optionClass, 'grid justify-items-center gap-1 p-3 text-center')}>
                  <input
                    type="radio"
                    name="race"
                    value={r.id}
                    checked={raceId === r.id}
                    onChange={() => pickRace(r.id)}
                    className="sr-only"
                  />
                  <span className="size-14" aria-hidden>
                    <PixelPet race={r.id} speciesId={r.species[0].id} color={color} accent={r.species[0].accent} />
                  </span>
                  <span className="text-sm font-semibold">{r.name}</span>
                </label>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{race.summary}</p>
            <FieldError id="race-error" message={fe.race} />
          </fieldset>

          <fieldset className="grid gap-3">
            <legend className="mb-3 font-semibold">2. Вид</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {race.species.map((s) => (
                <label key={s.id} className={cn(optionClass, 'flex items-center gap-3 p-3')}>
                  <input
                    type="radio"
                    name="species"
                    value={s.id}
                    checked={species.id === s.id}
                    onChange={() => setSpeciesId(s.id)}
                    className="sr-only"
                  />
                  <span className="size-10 shrink-0" aria-hidden>
                    <PixelPet race={race.id} speciesId={s.id} color={color} accent={s.accent} />
                  </span>
                  <span className="font-medium">{s.name}</span>
                </label>
              ))}
            </div>
            <FieldError id="species-error" message={fe.species} />
          </fieldset>

          <div className="grid gap-6 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor="name" className="font-semibold">3. Імʼя</Label>
              <Input
                id="name"
                name="name"
                placeholder="Пухнастик"
                maxLength={40}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-invalid={fe.name ? true : undefined}
                aria-describedby={fe.name ? 'name-error' : undefined}
              />
              <FieldError id="name-error" message={fe.name} />
            </div>

            <fieldset className="grid content-start gap-2">
              <legend className="mb-2 font-semibold">4. Колір</legend>
              <div className="flex flex-wrap items-center gap-2">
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
                      className="block size-7 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                      style={{ background: c }}
                    />
                    <span className="sr-only">{c}</span>
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                  <input
                    type="radio"
                    name="color"
                    value={color}
                    checked={!COLORS.includes(color)}
                    onChange={() => {}}
                    className="sr-only"
                  />
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="size-7 cursor-pointer rounded-full border-0 bg-transparent p-0"
                    aria-label="Свій колір"
                  />
                  Свій
                </label>
              </div>
              <FieldError id="color-error" message={fe.color} />
            </fieldset>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-6 sm:grid-cols-[160px_1fr]">
          <div className="grid justify-items-center gap-2">
            <div className="size-36 rounded-3xl p-3" style={{ background: `${color}2e` }}>
              <PixelPet race={race.id} speciesId={species.id} color={color} accent={species.accent} title="Попередній перегляд" />
            </div>
          </div>
          <div className="grid content-start gap-3">
            <h2 className="text-xl font-bold">{name.trim() || 'Ваш тамагочі'}</h2>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              {[
                ['Раса', race.name],
                ['Вид', species.name],
                ['Вік', '0 дн.'],
                ['Ріст', `${nf.format(size.height_cm)} см`],
                ['Вага', `${nf.format(size.weight_kg)} кг`],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm">{generateBio(species, name)}</p>
            <p className="flex items-center gap-3 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
              <span className="size-8 shrink-0" aria-hidden>
                {skipEgg ? (
                  <PixelPet race={race.id} speciesId={species.id} color={color} accent={species.accent} />
                ) : (
                  <PixelEgg color={color} stage={0} />
                )}
              </span>
              {skipEgg
                ? 'Тамагочі зʼявиться одразу, без яйця, і його характеристики будуть видно відразу.'
                : 'Тамагочі зʼявиться в яйці й вилупиться через добу. Тоді ж дізнаєтесь його характеристики.'}
            </p>
          </div>
        </CardContent>
      </Card>

      {state.error && (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      )}

      <PushButton type="submit" disabled={pending} className="justify-self-start">
        <Egg className="size-4" aria-hidden />
        {skipEgg
          ? pending ? 'Створюємо…' : 'Створити тамагочі'
          : pending ? 'Відкладаємо яйце…' : 'Відкласти яйце'}
      </PushButton>
    </form>
  )
}
