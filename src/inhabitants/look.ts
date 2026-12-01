import { Color } from 'three'
import { COATS } from './agent'

/**
 * How an inhabitant looks: its colours, its eyes and its crown. The model in
 * inhabitantMesh.ts is built from one of these, and the four coats the game
 * has always had are four of them (`COAT_LOOKS`) — so a look made on the
 * Creature Design page is drawn by exactly the code that draws Play.
 *
 * Only appearance. The body's shape, its animations and what it does are the
 * same for every look; the room a body takes (space.ts) is measured from each
 * look (inhabitantMesh.ts' `bodyFor`), crown included.
 */

export type CrownType = 'ivy' | 'seedling' | 'flower' | 'clover' | 'mushroom' | 'berries' | 'tuft' | 'none'
export const CROWN_TYPES: CrownType[] = ['ivy', 'seedling', 'flower', 'clover', 'mushroom', 'berries', 'tuft', 'none']
export const CROWN_NAMES: Record<CrownType, string> = {
  ivy: 'Ivy leaf',
  seedling: 'Seedling',
  flower: 'Flower',
  clover: 'Clover',
  mushroom: 'Mushroom',
  berries: 'Berries',
  tuft: 'Grass tuft',
  none: 'None',
}
/** What each crown's second colour paints, for the control's label. */
export const CROWN_ACCENT: Record<CrownType, string | null> = {
  ivy: null,
  seedling: null,
  flower: 'Centre',
  clover: null,
  mushroom: 'Spots',
  berries: 'Berries',
  tuft: 'Tips',
  none: null,
}

export type Look = {
  name: string
  /** The coat, and the paler patch on its front. */
  body: string
  belly: string
  feet: string
  cheeks: string
  /** 0 hides them. */
  cheekOpacity: number
  eyes: string
  /** Eye size, as a multiple of the game's. */
  eyeSize: number
  /** Half the distance between the eyes, in model units (the body is 0.2 across its radius). */
  eyeSpacing: number
  /** How high on the body the eyes sit, model units from the feet. */
  eyeHeight: number
  crown: CrownType
  /** The crown's size, as a multiple of the game's leaf. */
  crownSize: number
  crownColor: string
  stemColor: string
  crownAccent: string
}

export type Range = { min: number; max: number; step: number }
export const RANGES = {
  cheekOpacity: { min: 0, max: 1, step: 0.05 },
  eyeSize: { min: 0.6, max: 1.8, step: 0.05 },
  eyeSpacing: { min: 0.04, max: 0.11, step: 0.005 },
  eyeHeight: { min: 0.27, max: 0.42, step: 0.005 },
  crownSize: { min: 0.6, max: 1.8, step: 0.05 },
} satisfies Record<string, Range>

/**
 * The feet the game has always drawn: the coat at 60% — in three.js's linear colour, as the model
 * did it. Scaling the sRGB bytes instead came out darker (Moss's feet #4c6236, not the game's).
 */
function darker(hex: string, k = 0.6): string {
  return `#${new Color(hex).multiplyScalar(k).getHexString()}`
}

/** The game's look, with a coat's colours: what Play has always drawn. */
export function coatLook(c: (typeof COATS)[number]): Look {
  return {
    name: c.name,
    body: c.body,
    belly: c.belly,
    feet: darker(c.body),
    cheeks: '#f0a3a0',
    cheekOpacity: 0.75,
    eyes: '#2b2a26',
    eyeSize: 1,
    eyeSpacing: 0.075,
    eyeHeight: 0.34,
    crown: 'ivy',
    crownSize: 1,
    crownColor: '#6f9e4a',
    stemColor: '#5d7a3a',
    crownAccent: '#f3d36b',
  }
}

export const COAT_LOOKS: Look[] = COATS.map(coatLook)

const HEX = /^#[0-9a-f]{6}$/i
const clamp = (v: number, r: Range) => Math.min(r.max, Math.max(r.min, v))

/** A look read from storage or a pasted file: every field checked, anything missing or wrong taken from `base`. */
export function repairLook(raw: unknown, base: Look = COAT_LOOKS[0]): Look {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = { ...base }
  if (typeof o.name === 'string' && o.name.trim()) out.name = o.name.trim().slice(0, 32)
  for (const k of ['body', 'belly', 'feet', 'cheeks', 'eyes', 'crownColor', 'stemColor', 'crownAccent'] as const) {
    const v = o[k]
    if (typeof v === 'string' && HEX.test(v)) out[k] = v.toLowerCase()
  }
  for (const k of Object.keys(RANGES) as (keyof typeof RANGES)[]) {
    const v = o[k]
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = clamp(v, RANGES[k])
  }
  if (typeof o.crown === 'string' && (CROWN_TYPES as string[]).includes(o.crown)) out.crown = o.crown as CrownType
  return out
}

/**
 * The four creatures a first visit to Creature Design starts from, and what new worlds wear until
 * the page has saved a roster: the four coats, each colour kept exactly, made four characters by
 * everything else — eyes, crown, blush. `COAT_LOOKS` stays the game's original drawing: worlds saved
 * before looks (no look on their residents) and "Start over as" in its first form are still those.
 */
const CHARACTER: Record<string, Partial<Look>> = {
  // Low, wide-set, a little sleepy; a grass tuft with sun-bleached tips, light blush.
  Moss: { eyeSize: 0.9, eyeSpacing: 0.085, eyeHeight: 0.325, cheekOpacity: 0.45, crown: 'tuft', crownSize: 1.15, crownColor: '#4f8a3c', crownAccent: '#e6d98a' },
  // Big eyes close together; a rust mushroom cap with cream spots; peach cheeks.
  Lichen: { eyeSize: 1.3, eyeSpacing: 0.062, eyeHeight: 0.355, cheeks: '#f2a07a', cheekOpacity: 0.8, crown: 'mushroom', crownSize: 1.05, crownColor: '#c4553a', stemColor: '#efe3c4', crownAccent: '#f8f0dc' },
  // High, bright eyes; a cream flower with a gold centre; the strongest blush.
  Blossom: { eyeSize: 1.15, eyeSpacing: 0.07, eyeHeight: 0.375, cheeks: '#e8707f', cheekOpacity: 0.95, crown: 'flower', crownSize: 1.1, crownColor: '#fbf1e6', crownAccent: '#f3c74b' },
  // Small eyes sitting low; red berries on a sprig; barely a blush.
  Bark: { eyeSize: 0.8, eyeSpacing: 0.08, eyeHeight: 0.31, cheeks: '#d98a7a', cheekOpacity: 0.3, crown: 'berries', crownSize: 1.0, crownColor: '#5f8f45', crownAccent: '#c8423a' },
}

export const DEFAULT_LOOKS: Look[] = COAT_LOOKS.map((c) => ({ ...c, ...CHARACTER[c.name] }))

/**
 * Names a new creature is given, in the coats' vein: things that grow, or that growing things grow on.
 * Renamed freely on the page; this is only where one starts.
 */
export const CREATURE_NAMES = [
  'Fern', 'Clover', 'Sorrel', 'Thistle', 'Bramble', 'Pebble', 'Acorn', 'Willow', 'Hazel', 'Juniper',
  'Poppy', 'Sage', 'Tansy', 'Yarrow', 'Nettle', 'Bracken', 'Heather', 'Rowan', 'Sedge', 'Mallow',
  'Briar', 'Thyme', 'Marigold', 'Daisy', 'Primrose', 'Bluebell', 'Cedar', 'Birch', 'Alder', 'Aspen',
  'Hawthorn', 'Truffle', 'Morel', 'Pinecone', 'Twig', 'Petal', 'Sprout', 'Loam', 'Dew', 'Pollen',
  'Sprig', 'Bud', 'Maple', 'Nori', 'Wisp', 'Reed', 'Bloom', 'Fennel',
]

/**
 * A name from `CREATURE_NAMES` that no creature in `taken` has, chosen at random (seeded, for a
 * settler: settlement.ts). All of them taken: one again with a number, so a name is still never repeated.
 */
export function pickName(taken: readonly string[], random: () => number = Math.random): string {
  const used = new Set(taken.map((n) => n.trim().toLowerCase()))
  const free = CREATURE_NAMES.filter((n) => !used.has(n.toLowerCase()))
  if (free.length) return free[Math.floor(random() * free.length)]
  const base = CREATURE_NAMES[Math.floor(random() * CREATURE_NAMES.length)]
  for (let k = 2; ; k++) if (!used.has(`${base} ${k}`.toLowerCase())) return `${base} ${k}`
}

/**
 * A random but agreeable look: a coat hue, a paler belly of the same hue, a crown that isn't the
 * coat's colour, eyes and crown size from the middle of their ranges. Surprise me, and every
 * + New creature. Eye and cheek colours and the name come from `base`.
 */
export function surpriseLook(base: Look, random: () => number = Math.random): Look {
  const hue = random() * 360
  const hsl = (h: number, s: number, l: number) => {
    const a = s * Math.min(l, 1 - l)
    const f = (n: number) => {
      const k = (n + h / 30) % 12
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
    }
    return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
  }
  const pick = <T>(xs: readonly T[]) => xs[Math.floor(random() * xs.length)]
  const crown = pick(CROWN_TYPES.filter((c) => c !== 'none'))
  const r = (k: keyof typeof RANGES, lo = 0, hi = 1) => {
    const { min, max, step } = RANGES[k]
    const v = min + (max - min) * (lo + random() * (hi - lo))
    return Math.round(v / step) * step
  }
  return {
    ...base,
    body: hsl(hue, 0.35 + random() * 0.25, 0.5 + random() * 0.12),
    belly: hsl(hue, 0.4, 0.86),
    feet: hsl(hue, 0.3, 0.32),
    crown,
    crownColor: hsl((hue + 100 + random() * 60) % 360, 0.45, 0.45),
    stemColor: hsl(95, 0.3, 0.33),
    crownAccent: hsl((hue + 200) % 360, 0.7, 0.68),
    eyeSize: r('eyeSize', 0.2, 0.6),
    eyeSpacing: r('eyeSpacing', 0.25, 0.75),
    eyeHeight: r('eyeHeight', 0.3, 0.75),
    crownSize: r('crownSize', 0.25, 0.6),
  }
}
