import { PixelPet } from '@/components/pets/pixel-art'
import type { RaceId } from '@/lib/pet-catalog'

/*
 * Decorative pixel landscape behind every page: stepped sky, sun, drifting
 * clouds, two layers of hills with trees, grass, and pets walking along it.
 * Everything is generated SVG (no image files); hills and grass are seamless
 * tiles repeated with CSS. Purely visual: aria-hidden and click-through.
 */

const svgUrl = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' width='${w}' height='${h}' shape-rendering='crispEdges'>${body}</svg>`
  )}")`

/** One column per pixel: a stepped hill line that tiles seamlessly (whole sine cycles). */
function hillPath(w: number, h: number, base: number, waves: [number, number][]) {
  let d = ''
  for (let x = 0; x < w; x++) {
    const y = Math.round(
      base + waves.reduce((sum, [amp, cycles]) => sum + amp * Math.sin((2 * Math.PI * cycles * x) / w), 0)
    )
    d += `M${x} ${y}h1V${h}h-1z`
  }
  return d
}

function hillTop(w: number, base: number, waves: [number, number][], x: number) {
  return Math.round(base + waves.reduce((s, [amp, c]) => s + amp * Math.sin((2 * Math.PI * c * x) / w), 0))
}

/** Pixel tree: trunk + three-step crown, with its foot at (x, y). */
function tree(x: number, y: number, leaf: string, dark: string) {
  return [
    `<rect x='${x + 2}' y='${y - 3}' width='1' height='3' fill='#7c4a2d'/>`,
    `<rect x='${x}' y='${y - 7}' width='5' height='4' fill='${leaf}'/>`,
    `<rect x='${x + 1}' y='${y - 9}' width='3' height='2' fill='${leaf}'/>`,
    `<rect x='${x + 2}' y='${y - 10}' width='1' height='1' fill='${leaf}'/>`,
    `<rect x='${x + 3}' y='${y - 6}' width='2' height='3' fill='${dark}'/>`,
  ].join('')
}

const FAR_W = 160, FAR_H = 40
const FAR_WAVES: [number, number][] = [[6, 1], [3, 3]]
const NEAR_W = 128, NEAR_H = 32
const NEAR_WAVES: [number, number][] = [[4, 2], [2, 5]]

const FAR_HILLS = svgUrl(FAR_W, FAR_H, `<path d='${hillPath(FAR_W, FAR_H, 18, FAR_WAVES)}' fill='#b9e4c9'/>`)

const NEAR_HILLS = svgUrl(
  NEAR_W,
  NEAR_H,
  `<path d='${hillPath(NEAR_W, NEAR_H, 18, NEAR_WAVES)}' fill='#86d19b'/>` +
    [14, 47, 90, 111].map((x) => tree(x, hillTop(NEAR_W, 18, NEAR_WAVES, x + 2) + 1, '#4fb36a', '#3c9455')).join('')
)

const GROUND = svgUrl(
  32,
  16,
  [
    `<rect y='1' width='32' height='15' fill='#c08a5a'/>`,
    `<rect y='1' width='32' height='4' fill='#5cc46f'/>`,
    `<rect y='5' width='32' height='1' fill='#45a85a'/>`,
    // grass tufts and flowers on the edge
    `<rect x='3' y='0' width='1' height='1' fill='#5cc46f'/><rect x='12' y='0' width='1' height='1' fill='#5cc46f'/><rect x='25' y='0' width='1' height='1' fill='#5cc46f'/>`,
    `<rect x='8' y='2' width='1' height='1' fill='#fde68a'/><rect x='21' y='3' width='1' height='1' fill='#f9a8d4'/>`,
    // pebbles in the soil
    `<rect x='5' y='10' width='2' height='1' fill='#a87449'/><rect x='18' y='13' width='2' height='1' fill='#a87449'/><rect x='27' y='9' width='1' height='1' fill='#a87449'/>`,
  ].join('')
)

const CLOUD = [
  '....xxxx......',
  '..xxxxxxxx.xx.',
  '.xxxxxxxxxxxxx',
  'xxxxxxxxxxxxxx',
  '.ssssssssssss.',
]

function Cloud() {
  let white = ''
  let shade = ''
  CLOUD.forEach((row, y) =>
    [...row].forEach((k, x) => {
      if (k === 'x') white += `M${x} ${y}h1v1h-1z`
      if (k === 's') shade += `M${x} ${y}h1v1h-1z`
    })
  )
  return (
    <svg viewBox="0 0 14 5" shapeRendering="crispEdges" className="h-full w-full">
      <path d={white} fill="#ffffff" />
      <path d={shade} fill="#e0eefb" />
    </svg>
  )
}

const CLOUDS = [
  { top: '8%', width: 140, duration: 160, delay: -20 },
  { top: '18%', width: 90, duration: 210, delay: -130 },
  { top: '30%', width: 120, duration: 180, delay: -70 },
  { top: '12%', width: 70, duration: 240, delay: -200 },
]

type Walker = {
  race: RaceId
  species: string
  color: string
  accent: string
  level: number
  /** Seconds to cross the screen; negative delay spreads them out on load. */
  duration: number
  delay: number
  reverse?: boolean
  /** Hidden on small screens to keep the ground calm. */
  wide?: boolean
}

const WALKERS: Walker[] = [
  { race: 'dragon', species: 'fire', color: '#a78bfa', accent: '#f97316', level: 12, duration: 46, delay: -8 },
  { race: 'slime', species: 'jelly', color: '#60a5fa', accent: '#f472b6', level: 4, duration: 70, delay: -40, reverse: true },
  { race: 'bunny', species: 'fluffy', color: '#f472b6', accent: '#fbcfe8', level: 8, duration: 38, delay: -25 },
  { race: 'ghost', species: 'lantern', color: '#e2e8f0', accent: '#fde047', level: 6, duration: 58, delay: -12, reverse: true, wide: true },
  { race: 'mushroom', species: 'forest', color: '#fb7185', accent: '#fef3c7', level: 20, duration: 64, delay: -50, wide: true },
  { race: 'bunny', species: 'night', color: '#34d399', accent: '#818cf8', level: 2, duration: 52, delay: -33, reverse: true, wide: true },
]

export function PixelWorld() {
  return (
    <div aria-hidden className="pixel-world pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none">
      {/* sun */}
      <div className="pixel-sun absolute top-[6%] right-[8%] size-16 md:size-20">
        <svg viewBox="0 0 8 8" shapeRendering="crispEdges" className="h-full w-full">
          <path d="M2 0h4v1H2zM1 1h6v1H1zM0 2h8v4H0zM1 6h6v1H1zM2 7h4v1H2z" fill="#fde68a" />
          <path d="M2 1h2v1H2zM1 2h2v1H1z" fill="#fef9c3" />
        </svg>
      </div>

      {CLOUDS.map((c, i) => (
        <div
          key={i}
          className="pixel-cloud absolute"
          style={{
            top: c.top,
            width: c.width,
            height: (c.width * 5) / 14,
            animationDuration: `${c.duration}s`,
            animationDelay: `${c.delay}s`,
          }}
        >
          <Cloud />
        </div>
      ))}

      {/* landscape, back to front */}
      <div className="pixel-tile absolute inset-x-0 bottom-16 h-40 md:h-52" style={{ backgroundImage: FAR_HILLS }} />
      <div className="pixel-tile absolute inset-x-0 bottom-12 h-28 md:h-36" style={{ backgroundImage: NEAR_HILLS }} />
      <div className="pixel-tile absolute inset-x-0 bottom-0 h-16" style={{ backgroundImage: GROUND }} />

      {/* pets walking on the grass */}
      {WALKERS.map((w, i) => (
        <div
          key={i}
          className={`pixel-walker absolute bottom-11 size-14 md:size-16 ${w.wide ? 'hidden md:block' : ''}`}
          style={{
            animationDuration: `${w.duration}s`,
            animationDelay: `${w.delay}s`,
            animationDirection: w.reverse ? 'reverse' : 'normal',
          }}
        >
          <div className="pixel-hop size-full" style={{ animationDelay: `${(i * 0.13).toFixed(2)}s` }}>
            <PixelPet race={w.race} speciesId={w.species} color={w.color} accent={w.accent} level={w.level} mood={90} />
          </div>
        </div>
      ))}
    </div>
  )
}
