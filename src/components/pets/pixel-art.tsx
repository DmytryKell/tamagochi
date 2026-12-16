import { cn } from '@/lib/utils'
import { ACCESSORY_STAT, spriteScale } from '@/lib/evolution'
import type { RaceId } from '@/lib/pet-catalog'

/*
 * 16×16 pixel sprites, drawn as SVG so they stay crisp at any size and take the
 * pet's colour. Palette keys:
 *   . empty   o outline   b body   d body shade   l body light
 *   a accent (species)    c accent shade          p cheek
 *   e eye     h eye highlight      w white
 */
type Sprite = { rows: string[]; mouth: [number, number] }

const SPRITES: Record<RaceId, Sprite> = {
  dragon: {
    mouth: [6, 8],
    rows: [
      '................',
      '..a..........a..',
      '..aa.oooooo.aa..',
      '...aobbbbbboa...',
      '...obbbbbbbbo...',
      '..obbbbbbbbbbo..',
      '..obhebbbbhebo..',
      '..obeebbbbeebo..',
      'c.obbbbbbbbbbo.c',
      'cc.obllllllbo.cc',
      'ccc.obllllbo.ccc',
      '....obllllbo....',
      '....obbbbbbo....',
      '...obbo..obbo.a.',
      '...oooo..oooo...',
      '................',
    ],
  },
  slime: {
    mouth: [7, 10],
    rows: [
      '................',
      '................',
      '................',
      '.......oo.......',
      '......obao......',
      '.....obblbo.....',
      '....obblbbbo....',
      '...obllbbbbbo...',
      '..obbhebbbhebo..',
      '..obbeebbbeebo..',
      '.obbbbbbbbbbbbo.',
      '.obpbbbbbbbbpbo.',
      '.obdbbbbbbbbdbo.',
      '..oddddddddddo..',
      '...oooooooooo...',
      '................',
    ],
  },
  bunny: {
    mouth: [6, 9],
    rows: [
      '...oo......oo...',
      '..obao....obao..',
      '..obao....obao..',
      '..obao....obao..',
      '..obboooooobbo..',
      '..obbbbbbbbbbo..',
      '.obbbbbbbbbbbbo.',
      '.obbhebbbbhebbo.',
      '.obbeebbbbeebbo.',
      '.obpbbbbbbbbpbo.',
      '.obbbbbbbbbbbbo.',
      '..obllllllllbo..',
      '..obllllllllbo..',
      '..obbbbbbbbbbo..',
      '...oooo..oooo...',
      '................',
    ],
  },
  ghost: {
    mouth: [6, 8],
    rows: [
      '................',
      '.....oooooo.....',
      '....obbbbbbo....',
      '...obllbbbbbo...',
      '..obllbbbbbbbo..',
      '..obbbbbbbbbbo..',
      '..obhebbbbhebo..',
      '..obeebbbbeebo..',
      '..obpbbbbbbpbo..',
      '..obbbbbbbbbbo..',
      '..obbbbbbbbbbo..',
      '..obbbbbbbbbbo..',
      '..obbbbbbbbbbo..',
      '..obo.obbo.obo..',
      '..oo...oo...oo..',
      '................',
    ],
  },
  mushroom: {
    mouth: [6, 10],
    rows: [
      '................',
      '.....oooooo.....',
      '...oobbabbbboo..',
      '..obbaabbbbabbo.',
      '.obbbbbbbaabbbbo',
      '.obabbbbbbbbbabo',
      '.oooooooooooooo.',
      '...ollllllllo...',
      '...olhellhelo...',
      '...oleelleelo...',
      '...opllllllpo...',
      '...ollllllllo...',
      '...ollllllllo...',
      '...oddddddddo...',
      '....oooooooo....',
      '................',
    ],
  },
}

/** Extra pixels that make a species look different from its race-mates. */
const SPECIES_MARKS: Record<string, [number, number, string][]> = {
  'slime/star': [[7, 12, 'a'], [6, 11, 'a'], [8, 11, 'a']],
  'bunny/flower': [[7, 2, 'a'], [8, 2, 'a'], [7, 3, 'a'], [8, 3, 'a'], [6, 2, 'w'], [9, 3, 'w']],
  'ghost/lantern': [[14, 7, 'o'], [14, 8, 'a'], [14, 9, 'a'], [14, 10, 'o']],
  'ghost/sleepy': [[12, 0, 'a'], [13, 0, 'a'], [14, 0, 'a'], [13, 1, 'a'], [12, 2, 'a'], [13, 2, 'a'], [14, 2, 'a']],
  'mushroom/firefly': [[1, 9, 'a'], [14, 11, 'a'], [14, 1, 'a']],
  'dragon/fire': [[15, 12, 'a'], [14, 12, 'a']],
}

const EGG: string[] = [
  '................',
  '......oooo......',
  '.....obbbbo.....',
  '....obblbbbo....',
  '....oblbbbbo....',
  '...obllbbabbo...',
  '...oblbbaaabo...',
  '...obbbbbabbo...',
  '..obabbbbbbbbo..',
  '..obaabbbbbbbo..',
  '..obbbbbbbaabo..',
  '..obbbbbbbbabo..',
  '...obbbbbbbdo...',
  '....oddddddo....',
  '.....oooooo.....',
  '................',
]

/** Crack pixels added at each stage (cumulative). */
const CRACKS: [number, number][][] = [
  [],
  [[7, 8], [8, 7], [8, 6]],
  [[6, 7], [9, 8]],
  [[5, 8], [4, 7], [10, 7], [11, 8]],
  [[3, 8], [12, 8], [8, 5], [7, 9]],
]

export const EGG_STAGES = CRACKS.length - 1

// ---------- colour helpers ----------
function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function mix(a: string, b: string, t: number) {
  const [r1, g1, b1] = hexToRgb(a)
  const [r2, g2, b2] = hexToRgb(b)
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0')
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`
}
const safeHex = (hex: string) => (/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#a78bfa')

const INK = '#1f1235'

function palette(color: string, accent: string): Record<string, string> {
  return {
    o: INK,
    e: INK,
    b: color,
    d: mix(color, '#000000', 0.25),
    l: mix(color, '#ffffff', 0.45),
    a: accent,
    c: mix(accent, '#000000', 0.18),
    p: mix(color, '#ff5c93', 0.6),
    h: '#ffffff',
    w: '#ffffff',
  }
}

/** One <path> per colour: far fewer DOM nodes than one <rect> per pixel. */
function pixelPaths(pixels: Map<string, string>, colors: Record<string, string>) {
  const byKey = new Map<string, string>()
  for (const [pos, key] of pixels) {
    const [x, y] = pos.split(',')
    byKey.set(key, (byKey.get(key) ?? '') + `M${x} ${y}h1v1h-1z`)
  }
  return [...byKey].map(([key, d]) => ({ key, d, fill: colors[key] ?? INK }))
}

function gridToPixels(rows: string[]) {
  const pixels = new Map<string, string>()
  rows.forEach((row, y) =>
    [...row].forEach((key, x) => {
      if (key !== '.') pixels.set(`${x},${y}`, key)
    })
  )
  return pixels
}

const MOUTHS = {
  happy: [[0, 0], [3, 0], [1, 1], [2, 1]],
  ok: [[1, 1], [2, 1]],
  sad: [[1, 0], [2, 0], [0, 1], [3, 1]],
} as const

// Sprite sits on a 20×20 canvas, 2 px from the sides and 4 px from the top,
// leaving room for crowns, swords, "Z"s and other extras.
const CANVAS = 20
const OX = 2
const OY = 4

const GOLD = { y: '#facc15', Y: '#ca8a04', r: '#ef4444' }
const EXTRA_COLORS: Record<string, string> = {
  ...GOLD,
  H: '#ef4444', // heart
  S: '#64748b', // shield
  G: '#facc15', // shield boss
  B: '#e5e7eb', // blade
  W: '#92400e', // hilt
  M: '#94a3b8', // motion lines
  R: '#67e8f9', // resist bubbles
  L: '#bae6fd', // glasses lens
  T: '#60a5fa', // tear
  D: '#93c5fd', // drool
  Z: '#6366f1', // sleep
  X: '#fde68a', // sparkle
}

/** Accessories in sprite coordinates (may stick out of the 16×16 box). */
const ACCESSORIES: Record<string, [number, number, string][]> = {
  hp: [[-1, 0, 'H'], [1, 0, 'H'], [-1, 1, 'H'], [0, 1, 'H'], [1, 1, 'H'], [0, 2, 'H']],
  defense: [[-2, 9, 'S'], [-1, 9, 'S'], [0, 9, 'S'], [-2, 10, 'S'], [-1, 10, 'G'], [0, 10, 'S'], [-2, 11, 'S'], [-1, 11, 'S'], [0, 11, 'S'], [-1, 12, 'S']],
  attack: [[16, 6, 'B'], [16, 7, 'B'], [16, 8, 'B'], [15, 9, 'W'], [16, 9, 'W'], [17, 9, 'W'], [16, 10, 'W']],
  speed: [[-2, 13, 'M'], [-1, 13, 'M'], [-2, 15, 'M'], [-1, 15, 'M'], [0, 15, 'M']],
  resist: [[-1, 4, 'R'], [16, 3, 'R'], [17, 12, 'R'], [-2, 7, 'R']],
}

/** A "Z" plus a smaller one, above the head on the right (sprite coordinates). */
const ZZZ = new Map(
  [
    [13, -4], [14, -4], [15, -4], [16, -4], [15, -3], [14, -2], [13, -1], [14, -1], [15, -1], [16, -1],
    [10, -2], [11, -2], [11, -1], [10, 0], [11, 0],
  ].map(([x, y]) => [`${x},${y}`, 'Z'] as const)
)

export type PetLook = {
  level?: number
  /** Base combat stats: high ones add accessories. */
  stats?: Partial<Record<'hp' | 'defense' | 'resist' | 'attack' | 'speed' | 'intellect', number>>
  sleepy?: boolean
  hungry?: boolean
  sad?: boolean
}

type PixelPetProps = {
  race: RaceId
  speciesId: string
  color: string
  accent: string
  mood?: number
  title?: string
  className?: string
} & PetLook


export function PixelPet({
  race,
  speciesId,
  color,
  accent,
  mood = 80,
  title,
  className,
  level = 1,
  stats = {},
  sleepy,
  hungry,
  sad,
}: PixelPetProps) {
  const sprite = SPRITES[race]
  const pixels = gridToPixels(sprite.rows)
  for (const [x, y, key] of SPECIES_MARKS[`${race}/${speciesId}`] ?? []) pixels.set(`${x},${y}`, key)
  const mouth = mood >= 60 && !sad ? MOUTHS.happy : mood >= 25 && !sad ? MOUTHS.ok : MOUTHS.sad
  const [mx, my] = sprite.mouth
  for (const [dx, dy] of mouth) pixels.set(`${mx + dx},${my + dy}`, 'o')

  // Eyes: find both, so moods and glasses can be drawn around them.
  const eyePos = [...pixels].filter(([, k]) => k === 'e' || k === 'h').map(([p]) => p.split(',').map(Number))
  const left = eyePos.filter(([x]) => x < 8)
  const right = eyePos.filter(([x]) => x >= 8)
  const top = Math.min(...eyePos.map(([, y]) => y))
  const bottom = Math.max(...eyePos.map(([, y]) => y))
  const span = (eye: number[][]) => [Math.min(...eye.map(([x]) => x)), Math.max(...eye.map(([x]) => x))]

  if (sleepy) {
    // Closed eyes: a line where the bottom of each eye was.
    for (const [x, y] of eyePos) {
      const under = pixels.get(`${Math.min(...eyePos.map(([ex]) => ex)) - 1},${y}`) ?? 'b'
      pixels.set(`${x},${y}`, y === bottom ? 'o' : under)
    }
  }
  if (sad) {
    const [lx] = span(left)
    pixels.set(`${lx},${bottom + 1}`, 'T')
    pixels.set(`${lx},${bottom + 2}`, 'T')
  }
  if (hungry) {
    pixels.set(`${mx + 3},${my + 2}`, 'D')
    pixels.set(`${mx + 3},${my + 3}`, 'D')
  }

  // Accessories from high stats.
  for (const [stat, art] of Object.entries(ACCESSORIES)) {
    if ((stats[stat as keyof typeof stats] ?? 0) >= ACCESSORY_STAT) {
      for (const [x, y, k] of art) pixels.set(`${x},${y}`, k)
    }
  }
  if ((stats.intellect ?? 0) >= ACCESSORY_STAT && left.length && right.length && !sleepy) {
    const [, lMax] = span(left)
    const [rMin, rMax] = span(right)
    const [lMin] = span(left)
    for (let x = lMax + 1; x < rMin; x++) pixels.set(`${x},${top}`, 'o')
    pixels.set(`${lMin - 1},${top}`, 'o')
    pixels.set(`${rMax + 1},${top}`, 'o')
    for (const [x, y] of eyePos) if (pixels.get(`${x},${y}`) === 'h') pixels.set(`${x},${y}`, 'L')
  }

  // Crown from level 20, on top of the head.
  if (level >= 20) {
    const headTop = Math.min(...[...pixels.keys()].map((p) => p.split(',').map(Number)).filter(([x]) => x >= 6 && x <= 9).map(([, y]) => y))
    const crown = ['y.yy.y', 'yyyyyy', 'yrYYry']
    crown.forEach((row, dy) =>
      [...row].forEach((k, dx) => {
        if (k !== '.') pixels.set(`${5 + dx},${headTop - 3 + dy}`, k)
      })
    )
  }

  // Pixel glow around the silhouette from level 10.
  const aura = new Map<string, string>()
  if (level >= 10) {
    for (const pos of pixels.keys()) {
      const [x, y] = pos.split(',').map(Number)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = `${x + dx},${y + dy}`
        if (!pixels.has(n)) aura.set(n, 'A')
      }
    }
  }

  // Shift everything onto the canvas.
  const shift = (m: Map<string, string>) =>
    new Map([...m].map(([p, k]) => {
      const [x, y] = p.split(',').map(Number)
      return [`${x + OX},${y + OY}`, k] as const
    }))

  const all = shift(pixels)
  // Eyes go in their own group so they can blink (not while asleep).
  const eyes = new Map([...all].filter(([, k]) => k === 'e' || k === 'h' || k === 'L'))
  for (const pos of eyes.keys()) all.delete(pos)

  const colors = {
    ...palette(safeHex(color), safeHex(accent)),
    ...EXTRA_COLORS,
    A: safeHex(color),
    ...(level >= 30 ? { o: '#92400e', e: INK } : {}),
  }
  const scale = spriteScale(level)
  const grow = `translate(${CANVAS / 2} ${CANVAS}) scale(${scale}) translate(${-CANVAS / 2} ${-CANVAS})`

  return (
    <svg
      viewBox={`0 0 ${CANVAS} ${CANVAS}`}
      role="img"
      aria-label={title ?? 'Тамагочі'}
      shapeRendering="crispEdges"
      className={cn('pet-bob-px h-full w-full', className)}
    >
      <g transform={grow}>
        {aura.size > 0 && (
          <g opacity={0.35}>
            {pixelPaths(shift(aura), colors).map((p) => (
              <path key={p.key} d={p.d} fill={p.fill} />
            ))}
          </g>
        )}
        {pixelPaths(all, colors).map((p) => (
          <path key={p.key} d={p.d} fill={p.fill} />
        ))}
        <g className={sleepy ? undefined : 'pet-eye'}>
          {pixelPaths(eyes, colors).map((p) => (
            <path key={p.key} d={p.d} fill={p.fill} />
          ))}
        </g>
        {sleepy && (
          <g className="pet-zzz">
            {pixelPaths(shift(ZZZ), colors).map((p) => (
              <path key={p.key} d={p.d} fill={p.fill} />
            ))}
          </g>
        )}
      </g>
      {level >= 5 && (
        <g className="pet-sparkle">
          {pixelPaths(new Map([['1,7', 'X'], ['18,10', 'X'], ['2,16', 'X'], ['17,2', 'X']]), colors).map((p) => (
            <path key={p.key} d={p.d} fill={p.fill} />
          ))}
        </g>
      )}
    </svg>
  )
}

type PixelEggProps = {
  color: string
  /** 0 = whole, EGG_STAGES = about to hatch. */
  stage: number
  title?: string
  className?: string
}

export function PixelEgg({ color, stage, title, className }: PixelEggProps) {
  const pixels = gridToPixels(EGG)
  const s = Math.max(0, Math.min(EGG_STAGES, Math.floor(stage)))
  for (const crack of CRACKS.slice(0, s + 1)) for (const [x, y] of crack) pixels.set(`${x},${y}`, 'o')
  const base = safeHex(color)
  const colors = {
    o: INK,
    b: mix(base, '#ffffff', 0.7),
    l: '#ffffff',
    d: mix(base, '#ffffff', 0.4),
    a: base,
  }
  return (
    <svg
      viewBox="0 0 16 16"
      role="img"
      aria-label={title ?? 'Яйце'}
      shapeRendering="crispEdges"
      className={cn('h-full w-full', `egg-wobble-${s}`, className)}
    >
      {pixelPaths(pixels, colors).map((p) => (
        <path key={p.key} d={p.d} fill={p.fill} />
      ))}
    </svg>
  )
}
