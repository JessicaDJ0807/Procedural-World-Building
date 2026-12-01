import { Color } from 'three'
import { seeded } from './agent'
import { CREATURE_NAMES, pickName, RANGES, repairLook, surpriseLook, type Look } from './look'
import { temperOf, type Temper } from '../journal/names'
import type { Traits } from './mind'

/**
 * Who a settler is (settlement.ts): its look, name and nature, generated from one seed.
 *
 * - **Look.** Creature Design's own grammar: `surpriseLook`, the rule behind Surprise me and
 *   + New — a coat hue at a moderate saturation and lightness, a paler belly and darker feet of
 *   the same hue, a crown in another colour, eyes and crown size from the middle of their
 *   ranges — plus a blush from a short list of cheek colours at a moderate strength. Body shape
 *   is the same for every look (look.ts), so diversity comes from colour, crown, eyes and blush.
 * - **Distinct.** `CANDIDATES` looks are drawn and the one furthest from every resident already
 *   in the world is kept (`lookDistance`): best-candidate sampling. Nobody already there is
 *   changed to make room.
 * - **Name.** From `CREATURE_NAMES`, never one already in the world.
 * - **Nature.** mind.ts' traits, in one of the three tempers the Journal names (curious,
 *   cautious, easygoing), the temper the world has fewest of most likely.
 *
 * Deterministic: the same seed and the same residents, the same settler.
 */

/** Bump when the rule changes: a settler keeps the version it was made with (homes.ts' Arrival). */
export const GENERATOR_VERSION = 1

/** Looks drawn per settler; the most distinct is kept. */
export const CANDIDATES = 16

/** Cheek colours a settler's blush is drawn from: the game's pink and the defaults' peach, rose and dusty. */
export const BLUSH_COLOURS = ['#f0a3a0', '#f2a07a', '#e8707f', '#d98a7a', '#f3b0c3']

const rgb = (hex: string) => {
  const c = new Color(hex)
  return [c.r, c.g, c.b]
}
const colourGap = (a: string, b: string) => {
  const p = rgb(a)
  const q = rgb(b)
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / Math.sqrt(3)
}
const span = (k: keyof typeof RANGES) => RANGES[k].max - RANGES[k].min

/**
 * How different two looks are, weighted by what tells them apart at Play's camera distance: the
 * coat most (it is most of the creature), then the crown, the eyes, the blush. 0: the same.
 * Weights: coat colour 4 (its RGB distance, 0–1), crown type 0.8 (different or not), eyes 0.4
 * (size, spacing and height, each as a share of its range), blush 0.3. The coat leads: with it
 * at 2, best-candidate sampling traded colour for crown and dealt two bright greens beside Moss.
 */
export function lookDistance(a: Look, b: Look): number {
  const coat = 4 * colourGap(a.body, b.body)
  const crown = a.crown === b.crown ? 0.2 * colourGap(a.crownColor, b.crownColor) : 0.8
  const eyes = 0.4 * ((Math.abs(a.eyeSize - b.eyeSize) / span('eyeSize') + Math.abs(a.eyeSpacing - b.eyeSpacing) / span('eyeSpacing') + Math.abs(a.eyeHeight - b.eyeHeight) / span('eyeHeight')) / 3)
  const blush = 0.3 * (Math.abs(a.cheekOpacity - b.cheekOpacity) + colourGap(a.cheeks, b.cheeks))
  return coat + crown + eyes + blush
}

/** The nearest of `others` to a look: what best-candidate sampling maximises. Infinity with nobody else. */
export const nearestLook = (look: Look, others: readonly Look[]) => others.reduce((m, o) => Math.min(m, lookDistance(look, o)), Infinity)

const round = (v: number, step: number) => Math.round(v / step) * step

/** One look from the grammar, seeded. `base` gives what the grammar doesn't set: eye colour. */
export function drawLook(rng: () => number, base: Look): Look {
  const look = surpriseLook(base, rng)
  look.cheeks = BLUSH_COLOURS[Math.floor(rng() * BLUSH_COLOURS.length)]
  look.cheekOpacity = round(0.35 + 0.55 * rng(), RANGES.cheekOpacity.step)
  // Through the page's own check: a generated look is always one the page could have made.
  return repairLook(look, base)
}

const TEMPERS: Temper[] = ['curious', 'cautious', 'easygoing']
/** Each temper's traits, inside mind.ts' ranges (curiosity 0.25–0.85, caution 0.2–0.8) and named as `temperOf` names them. */
const BANDS: Record<Temper, { curiosity: [number, number]; caution: [number, number] }> = {
  curious: { curiosity: [0.7, 0.85], caution: [0.2, 0.38] },
  cautious: { curiosity: [0.25, 0.42], caution: [0.62, 0.8] },
  easygoing: { curiosity: [0.46, 0.63], caution: [0.42, 0.58] },
}

/** A coherent nature: a temper (the world's rarest most likely), then traits within its band. */
export function drawTraits(rng: () => number, others: readonly Traits[]): Traits {
  const count = (t: Temper) => others.filter((o) => temperOf(o) === t).length
  const weights = TEMPERS.map((t) => 1 / (1 + 2 * count(t)))
  let r = rng() * weights.reduce((a, b) => a + b, 0)
  let temper = TEMPERS[TEMPERS.length - 1]
  for (let k = 0; k < TEMPERS.length; k++) {
    r -= weights[k]
    if (r <= 0) {
      temper = TEMPERS[k]
      break
    }
  }
  const b = BANDS[temper]
  const within = ([lo, hi]: [number, number]) => lo + (hi - lo) * rng()
  return { curiosity: within(b.curiosity), caution: within(b.caution), sociability: rng() }
}

export type Newcomer = { look: Look; name: string; traits: Traits; via: 'generated' | 'design'; distance: number }

/**
 * A settler, from `seed`. `designs`: the player's designs marked In the game (beyond the four
 * originals) that nobody in the world wears yet — the first of them in the seed's order is worn,
 * under its own name; with none, a look is generated. `residents`: everyone already there.
 */
export function newcomer(seed: number, residents: readonly { look?: Look; name: string; traits: Traits }[], designs: readonly Look[], base: Look): Newcomer {
  const rng = seeded(seed)
  const looks = residents.flatMap((r) => (r.look ? [r.look] : []))
  const names = residents.map((r) => r.name)
  const traits = drawTraits(rng, residents.map((r) => r.traits))
  const unworn = designs.filter((d) => !names.some((n) => n.trim().toLowerCase() === d.name.trim().toLowerCase()))
  if (unworn.length) {
    const look = { ...unworn[Math.floor(rng() * unworn.length)] }
    return { look, name: look.name, traits, via: 'design', distance: nearestLook(look, looks) }
  }
  let best: Look | null = null
  let bestD = -1
  for (let k = 0; k < CANDIDATES; k++) {
    const look = drawLook(rng, base)
    const d = nearestLook(look, looks)
    if (d > bestD) {
      best = look
      bestD = d
    }
  }
  const name = pickName(names, rng)
  return { look: { ...best!, name }, name, traits, via: 'generated', distance: bestD }
}

export { CREATURE_NAMES }
