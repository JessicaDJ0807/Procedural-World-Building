/**
 * The Design Lab's creature: what one forest inhabitant is, as numbers.
 *
 * A design is a small record — a body, a crown, a palette, four personality
 * traits, a name and a seed — and everything on screen is rebuilt from it.
 * The seed only decides the details no slider names: which leaf is a little
 * longer, where a twig forks. So a design reproduces exactly from this record,
 * and a JSON export of it is the whole creature.
 *
 * No three.js here: the record is shared by the geometry, the animation, the
 * editor and the save format, and Wildform could read it without any of them.
 */

/**
 * Six body morphologies, one continuous body each (morphology.ts). The first five take the places
 * of the old shapes — round, pear, slender, squat, bean — so the gallery dealer draws its random
 * numbers as before and every creature it dealt keeps its crown, palette and personality; `root`
 * is new. A design saved with an old shape name opens with the morphology that replaced it.
 */
export type BodyShape = 'stalk' | 'teardrop' | 'trunk' | 'pod' | 'sprout' | 'root' | 'peanut' | 'mochi' | 'pearbelly'
export const BODY_SHAPES: BodyShape[] = ['stalk', 'teardrop', 'trunk', 'pod', 'sprout', 'root', 'peanut', 'mochi', 'pearbelly']
/** The three head-and-belly studies (morphology.ts, `blended`), for Nori first. */
export const SOFT_SHAPES: BodyShape[] = ['peanut', 'mochi', 'pearbelly']
export const SHAPE_LABEL: Record<BodyShape, string> = { stalk: 'Stalk', teardrop: 'Teardrop', trunk: 'Trunk', pod: 'Pod', sprout: 'Sprout', root: 'Root', peanut: 'Peanut', mochi: 'Mochi', pearbelly: 'Pear-belly' }
/** What each old shape became. */
export const LEGACY_SHAPES: Record<string, BodyShape> = { round: 'stalk', pear: 'teardrop', slender: 'trunk', squat: 'pod', bean: 'sprout' }

export type CrownType = 'leaf' | 'tendril' | 'pods' | 'cap' | 'droop' | 'twig'
export const CROWN_TYPES: CrownType[] = ['leaf', 'tendril', 'pods', 'cap', 'droop', 'twig']
export const CROWN_LABEL: Record<CrownType, string> = {
  leaf: 'Leaf crown',
  tendril: 'Curled tendrils',
  pods: 'Seed pods',
  cap: 'Mushroom cap',
  droop: 'Drooping foliage',
  twig: 'Branching twigs',
}
/** One letter each, as the brief lettered them: A–F. */
export const CROWN_LETTER: Record<CrownType, string> = { leaf: 'A', tendril: 'B', pods: 'C', cap: 'D', droop: 'E', twig: 'F' }

/** Where on the head the crown grows from. */
export type Attach = 'top' | 'back' | 'brow' | 'side'
export const ATTACHES: Attach[] = ['top', 'back', 'brow', 'side']
export const ATTACH_LABEL: Record<Attach, string> = { top: 'Top', back: 'Back', brow: 'Brow', side: 'Side' }

export type Body = {
  shape: BodyShape
  /** Multiplies the shape's own height: 1 is 1.1 units, the height of Wildform's inhabitants. */
  height: number
  width: number
  /**
   * Upper and lower volume: above its middle (0.45) girth moves up the body, below it down. (It
   * was the head's share of the height, when there was a head; the key is kept so saved designs load.)
   */
  head: number
  /** Front-to-back, × the species' own. */
  depth: number
  /** Curvature: the body bends forward (+) or back (−), most at the top. */
  lean: number
  /** How lopsided, × the species' own: 0 symmetric, 0.5 as the species is, 1 twice that. */
  asymmetry: number
  legs: number
  arms: number
  eyeSize: number
  eyeSpacing: number
}

export type Crown = {
  type: CrownType
  attach: Attach
  size: number
  /** How many leaves, tendrils, pods, caps, strands or branches. Each type has its own range. */
  count: number
  spread: number
  curl: number
  /** Leans the whole crown back (positive) or forward, in radians. */
  tilt: number
  asymmetry: number
  /** One optional detail per type: a midrib, buds, open husks, spots, leaflets, tiny leaves. */
  accent: boolean
}

/**
 * Stable personality. These belong to the creature and are saved with it;
 * the moment-to-moment state — what it is doing, how excited or drowsy it is
 * now — lives in the animator and is never saved.
 */
/**
 * Personality. The first four shape posture and motion (personality.ts); playfulness and
 * sociability shape life in the habitat (life.ts) — who goes over to whom, who answers a chase
 * by running off, who hides and for how long.
 */
export type Traits = { curiosity: number; caution: number; energy: number; comfort: number; playfulness: number; sociability: number }
export const TRAIT_KEYS: (keyof Traits)[] = ['curiosity', 'caution', 'energy', 'comfort', 'playfulness', 'sociability']

export type PresetId = 'explorer' | 'homebody' | 'lookout' | 'wanderer'
export const PRESET_IDS: PresetId[] = ['explorer', 'homebody', 'lookout', 'wanderer']

export type Design = {
  name: string
  seed: number
  /** The preset this creature was started from, for Reset; null when rolled freely. */
  preset: PresetId | null
  palette: number
  body: Body
  crown: Crown
  traits: Traits
}

export type Range = { min: number; max: number; step: number; label: string; info: string; format: (v: number) => string }

const pct = (v: number) => `${Math.round(v * 100)}%`
const times = (v: number) => `${v.toFixed(2)}×`
const deg = (v: number) => `${Math.round((v * 180) / Math.PI)}°`

/**
 * The ranges are the species. Every value inside them is meant to produce a
 * creature that still belongs to the family — so they are narrower than the
 * geometry could take: a body never less than three quarters or more than
 * one and a third of the norm, a head never so small the face is lost at
 * game distance.
 */
export const BODY_RANGES: Record<Exclude<keyof Body, 'shape'>, Range> = {
  height: { min: 0.8, max: 1.3, step: 0.01, label: 'Body height', info: 'Multiplies the shape\'s height. At 1× a sprout or a trunk stands 1.1 units, as Wildform\'s inhabitants do; a stalk, teardrop and root a little less, a pod about 0.66 — its width is what it has instead.', format: times },
  width: { min: 0.75, max: 1.3, step: 0.01, label: 'Body width', info: 'Multiplies the body\'s girth all the way up.', format: times },
  head: { min: 0.3, max: 0.62, step: 0.01, label: 'Upper volume', info: 'Where the body carries its volume: low (bottom-heavy, settled) or high (top-heavy, young and lively). The face stays where it is.', format: pct },
  depth: { min: 0.75, max: 1.3, step: 0.01, label: 'Body depth', info: 'Front to back, × the species\' own: flatter or rounder seen from the side.', format: times },
  lean: { min: -1, max: 1, step: 0.01, label: 'Curvature', info: 'Bends the whole body forward or back, most at the top, on top of the species\' own lean.', format: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}` },
  asymmetry: { min: 0, max: 1, step: 0.01, label: 'Asymmetry', info: 'How lopsided: 0 is symmetric, the middle is the species\' own, 1 twice that. The seed decides which side bulges.', format: pct },
  legs: { min: 0, max: 1, step: 0.01, label: 'Leg length', info: 'From stubby feet under the body (0) to legs a fifth of the height (100%).', format: pct },
  arms: { min: 0, max: 1, step: 0.01, label: 'Arm length', info: 'From nubs (0) to twig arms that hang to the hips (100%). They never reach the ground.', format: pct },
  eyeSize: { min: 0.6, max: 1.5, step: 0.01, label: 'Eye size', info: 'Repair caps it so the two eyes never touch, however close they sit.', format: times },
  eyeSpacing: { min: 0.25, max: 1, step: 0.01, label: 'Eye spacing', info: 'How far round the head the eyes sit: from close-set (0.25) to wide on the sides of the face (1). They stay on the front, where the face is.', format: pct },
}

export const CROWN_RANGES: Record<Exclude<keyof Crown, 'type' | 'attach' | 'accent'>, Range> = {
  size: { min: 0.6, max: 1.5, step: 0.01, label: 'Size', info: 'Scales the crown. However large, a crown is scaled back to stand no taller than 80% of the body: the creature carries the plant, not the other way round.', format: times },
  count: { min: 1, max: 9, step: 1, label: 'Count', info: '', format: (v) => String(Math.round(v)) },
  spread: { min: 0, max: 1, step: 0.01, label: 'Spread', info: '', format: pct },
  curl: { min: 0, max: 1, step: 0.01, label: 'Curvature', info: '', format: pct },
  tilt: { min: -0.5, max: 0.8, step: 0.01, label: 'Angle', info: 'Leans the whole crown back (positive) or forward over the face (negative).', format: deg },
  asymmetry: { min: 0, max: 1, step: 0.01, label: 'Asymmetry', info: 'How far the parts differ from one another and lean to one side. 0 is mirror-symmetric; the seed decides which side.', format: pct },
}

/** What the generic crown sliders mean for each type, and how many parts it may have. */
export const CROWN_TERMS: Record<CrownType, { count: [number, number]; countLabel: string; spread: string; curl: string; accent: string }> = {
  leaf: { count: [1, 4], countLabel: 'Leaves', spread: 'Fan angle between the leaves', curl: 'How far each blade bends back along its length and cups across it', accent: 'Midrib and veins' },
  tendril: { count: [1, 4], countLabel: 'Tendrils', spread: 'How far apart the tendrils lean', curl: 'Turns of the spiral at each tip: from a gentle hook to a full coil', accent: 'A bud at each tip' },
  pods: { count: [2, 6], countLabel: 'Pods', spread: 'Arrangement: a tight cluster (0), a fan (50%) or a ring (100%)', curl: 'How far the stalks bow under the pods', accent: 'Open husks' },
  cap: { count: [1, 3], countLabel: 'Caps', spread: 'How far a second and third cap sit from the first', curl: 'Dome height: a flat shelf (0) to a deep bell (100%)', accent: 'Spots' },
  droop: { count: [3, 9], countLabel: 'Strands', spread: 'How wide the ring the strands rise from', curl: 'How far the strands hang: they rise and fall under their own weight', accent: 'Leaflets along each strand' },
  twig: { count: [2, 5], countLabel: 'Branches', spread: 'How wide the branches splay', curl: 'How much each branch bends', accent: 'Tiny leaves at the tips' },
}

export const TRAIT_RANGES: Record<keyof Traits, Range> = {
  curiosity: { min: 0, max: 1, step: 0.01, label: 'Curiosity', info: 'Upright posture, a crown that perks up, more head tilts and looking around.', format: pct },
  caution: { min: 0, max: 1, step: 0.01, label: 'Caution', info: 'A withdrawn posture, smaller gestures, a slower walk, and pauses mid-step to check.', format: pct },
  energy: { min: 0, max: 1, step: 0.01, label: 'Energy', info: 'A bouncier idle and walk, a quicker tempo, and a crown that moves more.', format: pct },
  comfort: { min: 0, max: 1, step: 0.01, label: 'Comfort', info: 'Low comfort droops the crown, hunches the body and damps every movement.', format: pct },
  playfulness: { min: 0, max: 1, step: 0.01, label: 'Playfulness', info: 'In the habitat: how often it goes over to another to play, whether it answers by running off, and how soon it pops out of camouflage.', format: pct },
  sociability: { min: 0, max: 1, step: 0.01, label: 'Sociability', info: 'In the habitat: how readily it seeks others out; the less sociable camouflage more often.', format: pct },
}

export const NAME_POOL = ['Pip', 'Momo', 'Twig', 'Bibi', 'Nori', 'Poko', 'Lumi', 'Tavi', 'Fen', 'Tuft', 'Burr', 'Wren', 'Nib', 'Kip', 'Lolo', 'Sorrel', 'Moss', 'Juniper', 'Bramble', 'Clover'] as const

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/**
 * Pull a design back inside the species. Clamp every number to its range,
 * then the rules between numbers:
 * - a crown has the number of parts its type allows (a single cap, not nine);
 * - eyes are never so large for their spacing that they touch;
 * - a trunk or sprout is never wider than it is tall, a pod never taller.
 */
export function repair(d: Design): Design {
  const body = { ...d.body }
  for (const k of Object.keys(BODY_RANGES) as (keyof typeof BODY_RANGES)[]) {
    const r = BODY_RANGES[k]
    body[k] = clamp(Number.isFinite(body[k]) ? body[k] : (r.min + r.max) / 2, r.min, r.max)
  }
  // A trunk or sprout is never wider than tall; a pod never taller than wide.
  if (body.shape === 'trunk' || body.shape === 'sprout') body.width = Math.min(body.width, body.height)
  if (body.shape === 'pod') body.height = Math.min(body.height, body.width)
  // The eyes sit eyeSpacing × 34° either side of the face's centre on a head
  // of radius ~1; their radius is ~0.17 × eyeSize. Touching means the chord
  // between centres, 2 sin(34° × spacing), is under two radii.
  const gap = 2 * Math.sin(((34 * Math.PI) / 180) * body.eyeSpacing)
  body.eyeSize = Math.min(body.eyeSize, (gap * 0.92) / (2 * 0.17))
  body.eyeSize = Math.max(body.eyeSize, BODY_RANGES.eyeSize.min)

  const crown = { ...d.crown }
  for (const k of Object.keys(CROWN_RANGES) as (keyof typeof CROWN_RANGES)[]) {
    const r = CROWN_RANGES[k]
    crown[k] = clamp(Number.isFinite(crown[k]) ? crown[k] : (r.min + r.max) / 2, r.min, r.max)
  }
  const [lo, hi] = CROWN_TERMS[crown.type].count
  crown.count = clamp(Math.round(crown.count), lo, hi)

  const traits = { ...d.traits }
  for (const k of TRAIT_KEYS) traits[k] = clamp(Number.isFinite(traits[k]) ? traits[k] : 0.5, 0, 1)

  return {
    ...d,
    name: (d.name || 'Pip').slice(0, 24),
    seed: clamp(Math.round(d.seed) || 1, 1, 99999),
    palette: Math.round(d.palette) || 0,
    body,
    crown,
    traits,
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const pickOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback)
const numOf = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/**
 * Anything — a saved record, an imported file, a hand-edited JSON — back into
 * a valid design. Never throws: unknown keys are dropped, missing or mistyped
 * ones take the fallback's value, and the result is repaired.
 */
export function parseDesign(raw: unknown, fallback: Design, paletteCount: number): Design {
  if (!isRecord(raw)) return fallback
  const b = isRecord(raw.body) ? raw.body : {}
  const c = isRecord(raw.crown) ? raw.crown : {}
  const t = isRecord(raw.traits) ? raw.traits : {}
  const fb = fallback
  const d: Design = {
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : fb.name,
    seed: numOf(raw.seed, fb.seed),
    preset: raw.preset === null ? null : pickOf(raw.preset, PRESET_IDS, fb.preset ?? 'wanderer'),
    palette: clamp(Math.round(numOf(raw.palette, fb.palette)), 0, paletteCount - 1),
    body: {
      shape: pickOf(typeof b.shape === 'string' ? (LEGACY_SHAPES[b.shape] ?? b.shape) : b.shape, BODY_SHAPES, fb.body.shape),
      height: numOf(b.height, fb.body.height),
      width: numOf(b.width, fb.body.width),
      head: numOf(b.head, fb.body.head),
      legs: numOf(b.legs, fb.body.legs),
      arms: numOf(b.arms, fb.body.arms),
      eyeSize: numOf(b.eyeSize, fb.body.eyeSize),
      eyeSpacing: numOf(b.eyeSpacing, fb.body.eyeSpacing),
      depth: numOf(b.depth, fb.body.depth ?? 1),
      lean: numOf(b.lean, fb.body.lean ?? 0),
      asymmetry: numOf(b.asymmetry, fb.body.asymmetry ?? 0.5),
    },
    crown: {
      type: pickOf(c.type, CROWN_TYPES, fb.crown.type),
      attach: pickOf(c.attach, ATTACHES, fb.crown.attach),
      size: numOf(c.size, fb.crown.size),
      count: numOf(c.count, fb.crown.count),
      spread: numOf(c.spread, fb.crown.spread),
      curl: numOf(c.curl, fb.crown.curl),
      tilt: numOf(c.tilt, fb.crown.tilt),
      asymmetry: numOf(c.asymmetry, fb.crown.asymmetry),
      accent: typeof c.accent === 'boolean' ? c.accent : fb.crown.accent,
    },
    traits: {
      curiosity: numOf(t.curiosity, fb.traits.curiosity),
      caution: numOf(t.caution, fb.traits.caution),
      energy: numOf(t.energy, fb.traits.energy),
      comfort: numOf(t.comfort, fb.traits.comfort),
      playfulness: numOf(t.playfulness, fb.traits.playfulness),
      sociability: numOf(t.sociability, fb.traits.sociability),
    },
  }
  return repair(d)
}
