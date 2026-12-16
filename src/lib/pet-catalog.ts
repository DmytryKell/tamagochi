/**
 * Ready-made races and species. Height and weight come from the race's base size
 * and the species' size factor; the description is generated from the species
 * template. Race and species are stored in the DB by their Ukrainian names.
 *
 * The numbers are also seeded in the public.pet_species table
 * (supabase/migrations/20261221000000_review_fixes.sql): the insert trigger
 * takes height, weight and bio from there. Change both together.
 */

export type RaceId = 'dragon' | 'slime' | 'bunny' | 'ghost' | 'mushroom'

export type Species = {
  id: string
  name: string
  /** Colour of horns, wings, spots and other details of the sprite. */
  accent: string
  /** Multiplies the race's base height; weight scales with its cube. */
  size: number
  /** {name} is replaced by the pet's name. */
  bio: string
}

export type Race = {
  id: RaceId
  name: string
  summary: string
  baseHeightCm: number
  baseWeightKg: number
  species: Species[]
}

export const RACES: Race[] = [
  {
    id: 'dragon',
    name: 'Дракончик',
    summary: 'Маленький крилатий дракон зі своїм характером.',
    baseHeightCm: 30,
    baseWeightKg: 2.5,
    species: [
      { id: 'fire', name: 'Вогняний', accent: '#f97316', size: 1.1, bio: '{name} — вогняний дракончик. Коли радіє, чхає іскрами, а взимку гріє лапки біля свічки.' },
      { id: 'ice', name: 'Крижаний', accent: '#7dd3fc', size: 0.95, bio: '{name} — крижаний дракончик. Дихає сніжинками й обожнює спати на холодному підвіконні.' },
      { id: 'storm', name: 'Грозовий', accent: '#facc15', size: 1.0, bio: '{name} — грозовий дракончик. Під час грози його крила потріскують маленькими блискавками.' },
    ],
  },
  {
    id: 'slime',
    name: 'Слизик',
    summary: 'Желеподібна краплинка, що вміє змінювати форму.',
    baseHeightCm: 15,
    baseWeightKg: 1.2,
    species: [
      { id: 'jelly', name: 'Желейний', accent: '#f472b6', size: 1.0, bio: '{name} — желейний слизик. Пружинить на кожному кроці й пахне малиною.' },
      { id: 'honey', name: 'Медовий', accent: '#f59e0b', size: 0.9, bio: '{name} — медовий слизик. Трохи липкий, дуже солодкий і завжди радий обіймам.' },
      { id: 'star', name: 'Зоряний', accent: '#c4b5fd', size: 1.15, bio: '{name} — зоряний слизик. Вночі світиться зсередини, ніби проковтнув маленьку зірку.' },
    ],
  },
  {
    id: 'bunny',
    name: 'Хмаровух',
    summary: 'Пухнастий вухань, що живе між хмарами.',
    baseHeightCm: 25,
    baseWeightKg: 1.8,
    species: [
      { id: 'fluffy', name: 'Пухнастий', accent: '#fbcfe8', size: 1.0, bio: '{name} — пухнастий хмаровух. Такий мʼякий, що на ньому можна заснути, як на подушці.' },
      { id: 'night', name: 'Нічний', accent: '#818cf8', size: 0.9, bio: '{name} — нічний хмаровух. Прокидається разом з місяцем і рахує зорі замість овечок.' },
      { id: 'flower', name: 'Квітковий', accent: '#86efac', size: 1.1, bio: '{name} — квітковий хмаровух. За його вухами проростають конюшинки, а гризе він лише пелюстки.' },
    ],
  },
  {
    id: 'ghost',
    name: 'Привидик',
    summary: 'Невагомий і зовсім не страшний дух.',
    baseHeightCm: 35,
    baseWeightKg: 0.3,
    species: [
      { id: 'quiet', name: 'Тихий', accent: '#cbd5e1', size: 1.0, bio: '{name} — тихий привидик. Літає навшпиньки й ховається у шафі, коли соромиться.' },
      { id: 'lantern', name: 'Ліхтарний', accent: '#fde047', size: 1.1, bio: '{name} — ліхтарний привидик. Носить з собою крихітний ліхтарик, щоб нікому не було темно.' },
      { id: 'sleepy', name: 'Сонний', accent: '#a5b4fc', size: 0.85, bio: '{name} — сонний привидик. Позіхає частіше, ніж говорить, і дрімає просто в повітрі.' },
    ],
  },
  {
    id: 'mushroom',
    name: 'Грибовик',
    summary: 'Лісовий мешканець у капелюшку.',
    baseHeightCm: 20,
    baseWeightKg: 0.8,
    species: [
      { id: 'forest', name: 'Лісовий', accent: '#fef3c7', size: 1.0, bio: '{name} — лісовий грибовик. Знає кожну стежку в лісі й дружить з їжачками.' },
      { id: 'cave', name: 'Печерний', accent: '#5eead4', size: 0.9, bio: '{name} — печерний грибовик. Любить прохолоду, тишу й відлуння власного сміху.' },
      { id: 'firefly', name: 'Світлячковий', accent: '#bef264', size: 1.1, bio: '{name} — світлячковий грибовик. Його капелюшок мерехтить у темряві, як ліхтарик.' },
    ],
  },
]

export function findRace(id: string) {
  return RACES.find((r) => r.id === id)
}

/** Look up by stored (display) names. Pets created before the catalogue return null. */
export function findByNames(raceName: string, speciesName: string) {
  const race = RACES.find((r) => r.name === raceName)
  const species = race?.species.find((s) => s.name === speciesName)
  return race && species ? { race, species } : null
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Newborn body size for a race and species. */
export function bodySize(race: Race, species: Species) {
  return {
    height_cm: round1(race.baseHeightCm * species.size),
    weight_kg: round1(race.baseWeightKg * species.size ** 3),
  }
}

export function generateBio(species: Species, name: string) {
  const bio = species.bio.replaceAll('{name}', name.trim() || 'Малюк')
  // The bio starts with the name: make the sentence start with a capital.
  return bio.charAt(0).toUpperCase() + bio.slice(1)
}
