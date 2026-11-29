import { Color } from 'three'
import { COATS } from './agent'

/**
 * How an inhabitant looks: its colours, its eyes and its crown. The model in
 * inhabitantMesh.ts is built from one of these, and the four coats the game
 * has always had are four of them (`COAT_LOOKS`) — so a look made on the
 * Creatures page is drawn by exactly the code that draws Play.
 *
 * Only appearance. The body's shape, its animations and what it does are the
 * same for every look; the room a body takes (space.ts) is measured from the
 * default look, so a tall crown is drawn but not yet given room for.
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
