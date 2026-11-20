import { mulberry32 } from '../../noise'
import { PALETTES } from './palettes'
import {
  BODY_SHAPES,
  SOFT_SHAPES,
  SHAPE_LABEL,
  CROWN_TERMS,
  CROWN_TYPES,
  NAME_POOL,
  PRESET_IDS,
  clamp,
  repair,
  type Body,
  type BodyShape,
  type Crown,
  type CrownType,
  type Design,
  type PresetId,
  type Traits,
} from './params'

/**
 * Where designs come from: four curated presets, and a generator that varies
 * them. Deterministic throughout — the same seed and settings always give the
 * same creatures.
 *
 * The generator is deliberately not uniform over the ranges. A creature is a
 * preset's body language (its traits and posture) with a different body and
 * crown, each drawn near the middle of its range: variety in silhouette and
 * crown, coherence in everything else. A gallery also deals its crown types
 * and body shapes out like cards, so six creatures show six different crowns
 * rather than whatever six independent rolls produce.
 */

export const PRESET_LABEL: Record<PresetId, string> = { explorer: 'Explorer', homebody: 'Homebody', lookout: 'Lookout', wanderer: 'Wanderer' }
export const PRESET_BLURB: Record<PresetId, string> = {
  explorer: 'Curious and bold: a bean-shaped body leaning into the walk, upright leaves swept back from the brow, a bouncy step.',
  homebody: 'Cautious and comfort-loving: a round body, a soft mushroom cap, relaxed and unhurried.',
  lookout: 'Observant: a tall slender body, a high branching crown, often looking up.',
  wanderer: 'Balanced: middle proportions, two curling tendrils, a gentle exploring walk.',
}

/** A preset is everything but a name and a seed. */
type Preset = Omit<Design, 'name' | 'seed' | 'preset'>

export const PRESETS: Record<PresetId, Preset> = {
  explorer: {
    palette: 0,
    body: { shape: 'sprout', height: 1, width: 0.95, head: 0.46, legs: 0.62, arms: 0.55, eyeSize: 1.1, eyeSpacing: 0.55, depth: 1, lean: 0, asymmetry: 0.5 },
    crown: { type: 'leaf', attach: 'brow', size: 1.05, count: 2, spread: 0.35, curl: 0.25, tilt: 0.42, asymmetry: 0.15, accent: true },
    traits: { curiosity: 0.9, caution: 0.15, energy: 0.8, comfort: 0.65, playfulness: 0.8, sociability: 0.75 },
  },
  homebody: {
    palette: 3,
    body: { shape: 'stalk', height: 0.92, width: 1.12, head: 0.52, legs: 0.15, arms: 0.3, eyeSize: 0.95, eyeSpacing: 0.62, depth: 1, lean: 0, asymmetry: 0.5 },
    crown: { type: 'cap', attach: 'top', size: 1.35, count: 1, spread: 0.4, curl: 0.62, tilt: 0.08, asymmetry: 0.2, accent: true },
    traits: { curiosity: 0.3, caution: 0.7, energy: 0.3, comfort: 0.85, playfulness: 0.3, sociability: 0.5 },
  },
  lookout: {
    palette: 2,
    body: { shape: 'trunk', height: 1.24, width: 0.86, head: 0.38, legs: 0.8, arms: 0.7, eyeSize: 1.2, eyeSpacing: 0.45, depth: 1, lean: 0, asymmetry: 0.5 },
    crown: { type: 'twig', attach: 'top', size: 1.2, count: 3, spread: 0.55, curl: 0.3, tilt: -0.05, asymmetry: 0.35, accent: true },
    traits: { curiosity: 0.75, caution: 0.45, energy: 0.5, comfort: 0.6, playfulness: 0.4, sociability: 0.3 },
  },
  wanderer: {
    palette: 5,
    body: { shape: 'teardrop', height: 1, width: 1, head: 0.45, legs: 0.45, arms: 0.5, eyeSize: 1, eyeSpacing: 0.6, depth: 1, lean: 0, asymmetry: 0.5 },
    crown: { type: 'tendril', attach: 'top', size: 1, count: 2, spread: 0.55, curl: 0.55, tilt: 0.2, asymmetry: 0.3, accent: false },
    traits: { curiosity: 0.55, caution: 0.4, energy: 0.5, comfort: 0.6, playfulness: 0.7, sociability: 0.65 },
  },
}

/** A name for a seed: short, from the curated pool. */
export function nameFor(seed: number): string {
  return NAME_POOL[Math.floor(mulberry32(seed * 7919 + 3)() * NAME_POOL.length)]
}

export function fromPreset(id: PresetId, seed: number, name = nameFor(seed)): Design {
  const p = PRESETS[id]
  return repair({ name, seed, preset: id, palette: p.palette, body: { ...p.body }, crown: { ...p.crown }, traits: { ...p.traits } })
}

export function defaultDesign(): Design {
  return fromPreset('wanderer', 1, 'Pip')
}

/** Shape defaults: what each body shape looks like at its most typical. */
// The first five are the old shapes' norms, unchanged, so a rolled body comes out as it did.
const SHAPE_NORM: Record<BodyShape, Pick<Body, 'height' | 'width' | 'head' | 'legs'>> = {
  stalk: { height: 0.94, width: 1.1, head: 0.5, legs: 0.2 },
  teardrop: { height: 1, width: 1, head: 0.42, legs: 0.4 },
  trunk: { height: 1.2, width: 0.85, head: 0.4, legs: 0.7 },
  pod: { height: 0.86, width: 1.2, head: 0.44, legs: 0.15 },
  sprout: { height: 1.02, width: 0.95, head: 0.46, legs: 0.5 },
  root: { height: 0.98, width: 1.05, head: 0.5, legs: 0.35 },
  peanut: { height: 1, width: 1, head: 0.45, legs: 0.4 },
  mochi: { height: 0.96, width: 1.05, head: 0.48, legs: 0.35 },
  pearbelly: { height: 1, width: 1, head: 0.42, legs: 0.4 },
}

/**
 * Nori three ways, for comparing bodies side by side: the same Nori — crown, palette, personality,
 * face — on each of the head-and-belly studies.
 */
export function noriStudy(): Design[] {
  const nori = starterSet()[3]
  return SOFT_SHAPES.map((shape) => repair({ ...nori, name: `Nori · ${SHAPE_LABEL[shape]}`, body: { ...nori.body, shape } }))
}

/** Triangular around a centre: most draws near it, none outside ±spread. */
const near = (r: () => number, centre: number, spread: number) => centre + (r() + r() - 1) * spread

function rollBody(r: () => number, shape: BodyShape): Body {
  const n = SHAPE_NORM[shape]
  return {
    shape,
    height: near(r, n.height, 0.08),
    width: near(r, n.width, 0.08),
    head: near(r, n.head, 0.06),
    legs: clamp(near(r, n.legs, 0.18), 0, 1),
    arms: clamp(near(r, 0.5, 0.3), 0, 1),
    eyeSize: near(r, 1.05, 0.2),
    eyeSpacing: near(r, 0.58, 0.15),
    // The species' own depth, lean and lopsidedness; not drawn, so the crown's numbers after these
    // come out as they did. Each individual's small differences are the model's seeded jitter.
    depth: 1,
    lean: 0,
    asymmetry: 0.5,
  }
}

function rollCrown(r: () => number, type: CrownType): Crown {
  const [lo, hi] = CROWN_TERMS[type].count
  const attaches: Crown['attach'][] = type === 'cap' ? ['top', 'top', 'back'] : type === 'droop' ? ['top', 'back'] : ['top', 'top', 'back', 'brow', 'side']
  return {
    type,
    attach: attaches[Math.floor(r() * attaches.length)],
    size: near(r, 1.05, 0.2),
    count: Math.round(lo + r() * (hi - lo)),
    spread: near(r, 0.5, 0.3),
    curl: near(r, 0.5, 0.3),
    tilt: near(r, 0.12, 0.25),
    asymmetry: clamp(near(r, 0.25, 0.25), 0, 1),
    accent: r() < 0.5,
  }
}

function rollTraits(r: () => number, base: Traits): Traits {
  return {
    curiosity: clamp(near(r, base.curiosity, 0.15), 0, 1),
    caution: clamp(near(r, base.caution, 0.15), 0, 1),
    energy: clamp(near(r, base.energy, 0.15), 0, 1),
    comfort: clamp(near(r, base.comfort, 0.15), 0, 1),
    // Drawn last: added after the gallery existed, and drawn before the others they would have
    // changed every rolled creature's personality — Lumi and Tavi among them.
    playfulness: clamp(near(r, base.playfulness, 0.15), 0, 1),
    sociability: clamp(near(r, base.sociability, 0.15), 0, 1),
  }
}

/**
 * Re-roll a creature's appearance from a new seed — body, crown, palette —
 * and keep who it is: its name, its personality and the preset it came from.
 * The crown type, body shape and palette are kept too unless `free`.
 */
export function regenerate(d: Design, seed: number, free = false): Design {
  const r = mulberry32(seed * 2654435761)
  const shape = free ? BODY_SHAPES[Math.floor(r() * BODY_SHAPES.length)] : d.body.shape
  const type = free ? CROWN_TYPES[Math.floor(r() * CROWN_TYPES.length)] : d.crown.type
  return repair({ ...d, seed, body: rollBody(r, shape), crown: rollCrown(r, type), palette: free ? Math.floor(r() * PALETTES.length) : d.palette })
}

function shuffled<T>(list: readonly T[], r: () => number): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/**
 * A gallery of `n` creatures from one seed. Crown types, body shapes, names
 * and palettes are dealt without replacement (cycling when n exceeds the
 * deck), personalities cycle through the four presets with a little jitter.
 */
export function gallery(seed: number, n: number): Design[] {
  const r = mulberry32(seed * 40503 + 17)
  const crowns = shuffled(CROWN_TYPES, r)
  // Five shapes shuffled as before (the same draws, so names, palettes and presets deal as they
  // did), then the sixth, root, for the sixth creature: six creatures, six bodies.
  const shapes = [...shuffled(BODY_SHAPES.slice(0, 5), r), 'root' as BodyShape]
  const names = shuffled(NAME_POOL, r)
  const palettes = shuffled(PALETTES.map((_, i) => i), r)
  const presets = shuffled(PRESET_IDS, r)
  const out: Design[] = []
  for (let i = 0; i < n; i++) {
    const s = seed * 100 + i + 1
    const cr = mulberry32(s * 2654435761)
    const preset = presets[i % presets.length]
    out.push(
      repair({
        name: names[i % names.length],
        seed: s,
        preset: null,
        palette: palettes[i % palettes.length],
        body: rollBody(cr, shapes[i % shapes.length]),
        crown: rollCrown(cr, crowns[i % crowns.length]),
        traits: rollTraits(cr, PRESETS[preset].traits),
      }),
    )
  }
  return out
}

/**
 * The gallery a first visit opens on: the four presets and two rolled
 * creatures, so all six crowns are on screen at once.
 */
export function starterSet(): Design[] {
  const names = ['Pip', 'Momo', 'Twig', 'Nori']
  const presets = PRESET_IDS.map((id, i) => fromPreset(id, i + 1, names[i]))
  const extra = gallery(1, 6).filter((d) => d.crown.type === 'pods' || d.crown.type === 'droop')
  // Lumi was dealt the round body Momo has; it is the root now, the one shape nobody else has.
  return [...presets, ...extra.map((d, i) => repair({ ...d, name: ['Lumi', 'Tavi'][i], body: i === 0 ? { ...d.body, shape: 'root' as BodyShape } : d.body }))]
}
