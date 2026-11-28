import { mulberry32 } from '../noise'
import { findTarget, type V3 } from './living'
import { D, H, LOCK, Town, W } from './town'
import { cellX, cellZ, roofKind } from './townMesh'

/**
 * Guided Start: a procedural starting architecture for a new world — a small
 * neighbourhood rather than two buildings far apart: two **homes** (where the
 * inhabitants sleep, and what the goal joins) and, between them, smaller
 * **intermediate volumes**, with gaps the plants can reach across.
 *
 * It writes nothing the game doesn't already have: a layout is a set of the
 * town's own blocks (town.ts), marked as the scenario's existing buildings
 * (`locked`) as the lawn's two blocks are — a home's as LOCK.home, an
 * intermediate volume's as LOCK.intermediate, free and not removable but
 * nobody's home. Walls, windows, ledges, roofs, stilts, the growth surfaces,
 * the homes and their nests all follow from the blocks by the rules that
 * already make them (townMesh.ts, townBuilding.ts, inhabitants/homes.ts):
 *
 * - a roof is chosen by the top storey's shape (townMesh.ts' `roofKind`):
 *   two blocks or more across both ways is a flat terrace, a one-block-wide
 *   row a gable, a lone block a hip;
 * - ledges are the string courses at every storey line, and the setbacks the
 *   steps between volumes of different height;
 * - a block with nothing under it stands on stilts.
 *
 * Two variants:
 *
 * - **Staggered Row** (preferred): the two homes on a gently diagonal axis
 *   across the clearing, one or two small intermediate volumes between them,
 *   each a short gap from the next, the whole row a little irregular.
 * - **Compact Pair** (the fallback): the two homes alone, a short gap apart.
 *
 * How hard a gap is comes from the **reach graph**: the game's own search for
 * a bridge's far end (living.ts' `findTarget`), cast from every wall facing the
 * next building. A layout is kept only if a chain of gaps the search can cross
 * runs from one home to the other — a plant-only way exists — and no block
 * touches another group: every connection is the plants' to make.
 *
 * Pure and seeded: the same world seed, layout seed, variant and generator
 * version give the same blocks (tests/guidedStart.test.ts). The checks that
 * need a built world — growth surfaces, nests — are guidedStart.ts'; this file
 * is the grammar, the grid-level validation, the reach graph and the scoring.
 */

/**
 * Bumped whenever the same seeds would produce different blocks. A saved world
 * keeps its blocks (worldState.ts), so a change here never alters a world
 * already made — the version is recorded so a world says which rules made it.
 * 1: two groups far apart. 2: profiles and a hub home (never shipped). 3: Staggered Row and
 * Compact Pair, intermediate volumes that are nobody's home, a plant-only path required.
 */
export const GENERATOR_VERSION = 3

// ------------------------------------------------------------ the numbers it is calibrated on

/**
 * A living bridge reaches 5 blocks from the wall it grows on (living.ts' `findTarget`, 5 × 3
 * units), at its own storey or one up or down; a Draper's walkway also 5, two storeys up or down;
 * a crown's arm 4.
 */
export const BRIDGE_REACH = 5
const S = 3

/** Launch faces a gap needs to count as strong: walls (block sides) from which `findTarget` reaches the next building. */
export const STRONG_FACES = 4

export type Variant = 'row' | 'pair'
export const VARIANTS: Record<Variant, { title: string; text: string }> = {
  row: { title: 'Staggered Row', text: 'Two homes in a loose row, with smaller buildings between them.' },
  pair: { title: 'Compact Pair', text: 'Two homes, a short gap apart.' },
}

/** The tunable parameters: the Lab's experiment sets them; Play uses the defaults. */
export type LayoutParams = {
  /**
   * Gaps the row is drawn with, blocks: 3 where the row fits, narrowed to 2 where it doesn't. Grown
   * one gap at a time, two Climber + Spreader pairs either side for 3,000 steps, gaps of 3 were
   * crossed 13 times in 16, gaps of 2 14 times in 24: a two-block gap is too tight for the growth
   * that makes a bridge. Both well inside a bridge's reach.
   */
  rowGap: [number, number]
  /** The pair's gap: 3–4. */
  pairGap: [number, number]
  /** 0–1: how often a row has two intermediate volumes rather than one. */
  linkVariety: number
  /** 0–1: how far heights may vary from the archetype's middle. */
  heightVariation: number
  /** 0–1: how often a secondary volume takes a pitched form rather than a flat one. */
  roofVariation: number
  /** 0–1: how many secondary volumes a group tends to have. */
  density: number
  /** Candidates built per layout, how many of them are rows (the rest pairs), and how many of the best get the full check. */
  candidates: number
  rows: number
  deepChecks: number
  /** How much each score counts (normalised). Hard constraints are never traded for these. */
  weights: ScoreWeights
}

export type ScoreWeights = { composition: number; growth: number; habitability: number; flexibility: number }

export const DEFAULT_WEIGHTS: ScoreWeights = { composition: 0.3, growth: 0.25, habitability: 0.2, flexibility: 0.25 }

export const DEFAULT_PARAMS: LayoutParams = {
  rowGap: [3, 3],
  pairGap: [3, 4],
  linkVariety: 0.35,
  heightVariation: 0.5,
  roofVariation: 0.5,
  density: 0.5,
  candidates: 12,
  rows: 8,
  deepChecks: 4,
  weights: DEFAULT_WEIGHTS,
}

/**
 * The grid ring kept empty: the paths come onto the town's lawn only at its edge (landscape.ts'
 * `planPaths`: measured over six seeds, every path point inside the grid lies in column 0 or 13),
 * and a building on the outermost row stands with its back to the meadow's rough grass.
 */
export const MARGIN = 1

// ------------------------------------------------------------ the data

export type Archetype = 'vertical' | 'terraced' | 'link'
export type Role = 'primary' | 'setback' | 'wing' | 'step' | 'accent' | 'arm' | 'stilt'

/** A volume of blocks, in grid cells, from storey `y0` up (0: on the ground; 1: a stilt, on posts). */
export type Module = { cluster: number; role: Role; x0: number; z0: number; y0: number; w: number; d: number; h: number; colour: number; pitched: boolean }

export type Cluster = {
  archetype: Archetype
  /** A home (its residents nest there; the goal joins the homes), or an intermediate volume. */
  home: boolean
  /** Its place west to east. */
  side: number
  modules: Module[]
  /** Its primary volume's centre, grid units. */
  anchor: [number, number]
  /** Footprint bounds, inclusive, grid cells. */
  bounds: { x0: number; x1: number; z0: number; z1: number }
}

/** A gap between two groups, read off the reach graph. */
export type Hop = {
  a: number
  b: number
  /** Nearest block to nearest block, blocks. */
  gap: number
  /** Block sides, on either group, from which `findTarget` reaches the other at a bridge's reach; and at which storeys. */
  faces: number
  storeys: number[]
  /** Strong: a bridge has several places to start. Weak: one to three. Closed: none. */
  strength: 'strong' | 'weak' | 'closed'
}

export type HardCheck =
  | 'bounds'
  | 'protected'
  | 'overlap'
  | 'unsupported'
  | 'groups'
  | 'crowded'
  | 'path'
  | 'slot'
  | 'roofSeams'
  | 'silhouette'
  | 'modules'
  | 'occlusion'
  | 'frame'
  | 'surfaces'
  | 'nests'
  | 'similar'

export const CHECK_TEXT: Record<HardCheck, string> = {
  bounds: 'A block outside the safe clearing',
  protected: 'A block on a path or the grid’s edge',
  overlap: 'Two volumes overlap',
  unsupported: 'A block with nothing under it and nothing beside it',
  groups: 'Groups touching, or not two homes',
  crowded: 'A gap under two blocks',
  path: 'No chain of gaps a bridge can cross from one home to the other',
  slot: 'A one-block slot between volumes',
  roofSeams: 'Too many different roofs meeting',
  silhouette: 'The tower isn’t the tallest, or a small building outgrows a home',
  modules: 'Too few or too many volumes in a group',
  occlusion: 'One group hides another from the opening view',
  frame: 'Out of the opening view’s frame',
  surfaces: 'Too few places to plant',
  nests: 'No room for a nest on a ledge',
  similar: 'Nearly the same as the last layout',
}

/** What was measured of a candidate. Per-group arrays run west to east. */
export type Metrics = {
  modules: number[]
  blocks: number[]
  heights: number[]
  /** The narrowest gap between any two groups, blocks. */
  gap: number
  /** The gaps along the row (each group to the next), and the homes' direct one. */
  hops: Hop[]
  /** Plant-only ways from home to home: chains of strong gaps (0, 1 or 2 — along the row, and directly). */
  paths: number
  roofs: { terrace: number; gable: number; hip: number }
  roofSeams: number
  /** Share of the most hidden group hidden by the others from the opening view, 0–1. */
  occlusion: number
  /** Share of the frame the groups fill from the opening view, 0–1. */
  frameShare: number
  /** Width and depth of the whole composition, blocks: how compact it is. */
  span: [number, number]
  /** Empty, unprotected ground cells between neighbouring groups: where blocks can go toward a gap. */
  gapGround: number
}

/** Set by guidedStart.ts' full check, on a built world. Per group, west to east (intermediate volumes counted too). */
export type DeepMetrics = {
  /** Cells a Climber can be planted on and likes (wall, not glass, suitability ≥ 0.2). */
  climberWalls: number[]
  /** …of them facing a neighbouring group. */
  gapWalls: number[]
  /** Flat roof cells a Spreader likes, and ledge cells. */
  flatRoof: number[]
  ledges: number[]
  /** Pitched roof cells (gable and hip slopes). */
  pitched: number[]
  /** Draper edges along roofs and ledges. */
  draperEdges: number[]
  /** Nests on a storey-line ledge per group (the fallback on the lawn doesn't count; none on an intermediate volume), and how many face another group. */
  ledgeNests: number[]
  facingNests: number
  residents: number
  ms: number
}

export type Scores = { composition: number; growth: number; habitability: number; flexibility: number; total: number }

export type Candidate = {
  index: number
  seed: number
  variant: Variant
  clusters: Cluster[]
  /** The town's cells: 0 empty, else colour + 1 (town.ts). */
  cells: Uint8Array
  /** Each block's role (LOCK): home or intermediate. */
  roles: Uint8Array
  metrics: Metrics
  deep: DeepMetrics | null
  failures: HardCheck[]
  scores: Scores
}

// ------------------------------------------------------------ the grammar

type Rand = () => number

/** Main and accent stones, by palette index + 1 (town.ts' PALETTE): one pair for every group, so they read as one place. */
const STONE_PAIRS: [number, number][] = [
  [1, 4], // off-white and taupe
  [3, 5], // cream and clay
  [2, 6], // sandstone and terracotta
  [1, 5], // off-white and clay
  [3, 4], // cream and taupe
  [7, 2], // limestone and sandstone
]

/** A module in the group's own frame: u toward the gap (the front is u = max), v along it. */
type Local = { role: Role; u0: number; v0: number; y0?: number; w: number; d: number; h: number; pitched: boolean }

const int = (r: Rand, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))

/** Whether two modules' footprints share a cell. */
const meets = (a: Local, b: Local) => a.u0 < b.u0 + b.w && b.u0 < a.u0 + a.w && a.v0 < b.v0 + b.d && b.v0 < a.v0 + a.d

/**
 * A wing against one face of the primary: `face` is the side it stands on (back −u, front +u,
 * left −v, right +v). Pitched: one block along the face, so its roof — a block whose only
 * neighbour at its height is the wall behind it — is a gable. Flat: two or more, a terrace.
 * `maxDepth` caps how far it reaches out (1 for Guided Start's compact homes).
 */
function wing(r: Rand, p: Local, face: 'back' | 'front' | 'left' | 'right', h: number, pitched: boolean, role: Role, maxDepth = 2): Local {
  const alongU = face === 'left' || face === 'right'
  const faceLen = alongU ? p.w : p.d
  const len = pitched ? 1 : Math.min(faceLen, int(r, 2, Math.max(2, faceLen)))
  const depth = face === 'front' ? 1 : int(r, 1, maxDepth)
  // Flush with one end of the face, or the other: the asymmetry is in where it sits.
  const at = r() < 0.5 ? 0 : faceLen - len
  if (face === 'back') return { role, u0: p.u0 - depth, v0: p.v0 + at, w: depth, d: len, h, pitched }
  if (face === 'front') return { role, u0: p.u0 + p.w, v0: p.v0 + at, w: depth, d: len, h, pitched }
  if (face === 'left') return { role, u0: p.u0 + at, v0: p.v0 - depth, w: len, d: depth, h, pitched }
  return { role, u0: p.u0 + at, v0: p.v0 + p.d, w: len, d: depth, h, pitched }
}

/**
 * The vertical group: a tall primary (three or four storeys), a pitched setback on top of a
 * three-storey one (its front row left a storey lower — a terrace toward the gap under a gable),
 * one or two lower wings, and sometimes a one-storey porch. Climbers and Drapers want height
 * and edges: tall walls, a ledge on every storey line, roof edges at three or four heights.
 * `compact`: wings one block deep, for Guided Start, where the homes share the width with what stands between them.
 */
function vertical(r: Rand, q: LayoutParams, compact = false): Local[] {
  const tall = r() < 0.3 + 0.4 * q.heightVariation
  const p: Local = { role: 'primary', u0: 0, v0: 0, w: 2, d: r() < 0.35 + 0.3 * q.density ? 3 : 2, h: tall ? 4 : 3, pitched: false }
  const out: Local[] = [p]
  // Compact (three groups): always up to four, with a setback if not with the primary — the tower
  // has to stand over a three-storey accent or terraced home, or the silhouette check refuses it.
  const crown = r() < 0.4 + 0.5 * q.roofVariation
  if (p.h === 3 && (crown || compact)) out.push({ role: 'setback', u0: 0, v0: 0, w: 1, d: p.d, h: 4, pitched: true })
  const faces: ('back' | 'left' | 'right')[] = ['back', 'left', 'right']
  const n = 1 + (r() < 0.3 + 0.5 * q.density ? 1 : 0)
  let lastH = -1
  for (let k = 0; k < n; k++) {
    const face = faces.splice(int(r, 0, faces.length - 1), 1)[0]
    let h = p.h - 1 - (r() < 0.6 * q.heightVariation ? 1 : 0)
    // Staggered roofs: never two wings at one height.
    if (h === lastH) h = h > 1 ? h - 1 : h + 1
    h = Math.max(1, Math.min(p.h - 1, h))
    lastH = h
    out.push(wing(r, p, face, h, r() < 0.25 + 0.5 * q.roofVariation, 'wing', compact ? 1 : 2))
  }
  if (out.length < 3 || r() < 0.25 * q.density) {
    const free = faces.length ? faces[int(r, 0, faces.length - 1)] : 'back'
    const porch = wing(r, p, free, 1, true, 'accent', 1)
    if (!out.some((m) => m !== p && m.role !== 'setback' && meets(m, porch))) out.push(porch)
  }
  return out
}

/**
 * The terraced group: a wider, lower primary (two or three storeys) and steps down from it —
 * along the gap, and sometimes one toward it — each a storey lower, so every step is a flat roof
 * against a wall: terraces for the Spreader, at two or three heights. Sometimes a one-block
 * tower at a back corner, a storey above the rest, with a hip roof: the one pitched accent.
 * `compact`: a primary two blocks across the gap, not three.
 */
function terraced(r: Rand, q: LayoutParams, compact = false): Local[] {
  const p: Local = { role: 'primary', u0: 0, v0: 0, w: !compact && r() < 0.5 ? 3 : 2, d: r() < 0.4 + 0.3 * q.density ? 4 : 3, h: r() < 0.3 + 0.5 * q.heightVariation ? 3 : 2, pitched: false }
  const out: Local[] = [p]
  // Steps down toward +v, which `compose` lays to the south: the opening view looks from the
  // south-east, and steps descending north were behind their own building — a terraced group
  // that read from there as a plain block.
  // The first step, along the gap, the primary's whole depth (or a block short of it).
  const depth = int(r, 1, 2)
  const len = p.w - (p.w > 2 && r() < 0.5 ? 1 : 0)
  const s1: Local = { role: 'step', u0: p.u0 + (p.w - len), v0: p.v0 + p.d, w: len, d: depth, h: p.h - 1, pitched: false }
  out.push(s1)
  // A second step on down from the first, where there is a storey left to step down.
  if (s1.h >= 2 && r() < 0.5 + 0.4 * q.density) out.push({ role: 'step', u0: s1.u0 + (s1.w > 2 ? 1 : 0), v0: s1.v0 + s1.d, w: s1.w - (s1.w > 2 ? 1 : 0), d: 1, h: s1.h - 1, pitched: false })
  // A step toward the gap: a terrace facing the other group.
  if (r() < 0.35 + 0.3 * q.density) out.push({ role: 'step', u0: p.u0 + p.w, v0: p.v0 + 1, w: 1, d: p.d - 1, h: Math.max(1, p.h - 1), pitched: false })
  // Only on a two-storey primary, so the accent tops out at three: the terraced group stays the lower
  // one (from a three-storey primary it rose to four, as tall as the tower it is meant to answer).
  if (p.h === 2 && (out.length < 3 || r() < 0.3 + 0.5 * q.roofVariation)) out.push({ role: 'accent', u0: p.u0, v0: p.v0, w: 1, d: 1, h: p.h + 1, pitched: true })
  return out
}

/**
 * An intermediate volume: small, low and irregular — a shed, a pavilion, a stair of rooms; never
 * a third tower. A core one or two blocks across the row and two or three along it, one or two
 * storeys; sometimes a block raised a storey on stilts toward a neighbour (a block with nothing
 * under it, which townMesh stands on posts), a hip-roofed cottage a storey above a corner of the
 * core, or a gabled lean-to on the lawn. One to four volumes. u runs west to east here.
 */
function link(r: Rand, q: LayoutParams): Local[] {
  // Two blocks across the row, never one. A node may not form within 5 units of a structure's node
  // (living.ts' SPACING), and the first bridges of a row mostly start on the building between: a
  // one-block core put its other face 3 units away, and the second gap never got a node — in 3 of 8
  // rows grown gap by gap, after its first gap's bridges formed, nothing more formed at all,
  // though each of those gaps was crossed when grown on its own. Two blocks put the faces 6 apart.
  const p: Local = { role: 'primary', u0: 0, v0: 0, w: 2, d: 2 + (r() < 0.5 ? 1 : 0), h: r() < 0.7 ? 2 : 1, pitched: false }
  const out: Local[] = [p]
  if (p.h === 2 && r() < 0.45) {
    const back = r() < 0.5
    const len = Math.min(p.d, int(r, 1, 2))
    out.push({ role: 'stilt', u0: back ? p.u0 - 1 : p.u0 + p.w, v0: p.v0 + (r() < 0.5 ? 0 : p.d - len), y0: 1, w: 1, d: len, h: 1, pitched: len === 1 })
  }
  if (r() < 0.35 + 0.4 * q.roofVariation) out.push({ role: 'accent', u0: r() < 0.5 ? p.u0 : p.u0 + p.w - 1, v0: r() < 0.5 ? p.v0 : p.v0 + p.d - 1, w: 1, d: 1, h: p.h + 1, pitched: true })
  if (r() < 0.3 * q.density) {
    const lean = wing(r, p, r() < 0.5 ? 'left' : 'right', 1, true, 'wing', 1)
    if (!out.some((m) => m !== p && m.role !== 'accent' && meets(m, lean))) out.push(lean)
  }
  return out
}

/**
 * The group's modules in grid cells. `mirror`: its front (u max) toward −x — the east end, facing
 * back across the clearing; otherwise toward +x. `flipV` mirrors it along the gap.
 */
function place(local: Local[], cluster: number, x0: number, z0: number, mirror: boolean, flipV: boolean, colours: [number, number]): Module[] {
  const u0 = Math.min(...local.map((m) => m.u0))
  const v0 = Math.min(...local.map((m) => m.v0))
  const U = Math.max(...local.map((m) => m.u0 + m.w)) - u0
  const V = Math.max(...local.map((m) => m.v0 + m.d)) - v0
  return local.map((m) => {
    const u = m.u0 - u0
    const v = m.v0 - v0
    const x = mirror ? x0 + (U - u - m.w) : x0 + u
    const z = flipV ? z0 + (V - v - m.d) : z0 + v
    const main = m.role === 'primary' || m.role === 'setback'
    return { cluster, role: m.role, x0: x, z0: z, y0: m.y0 ?? 0, w: m.w, d: m.d, h: m.h, colour: main ? colours[0] : colours[1], pitched: m.pitched }
  })
}

const extent = (local: Local[]) => ({
  U: Math.max(...local.map((m) => m.u0 + m.w)) - Math.min(...local.map((m) => m.u0)),
  V: Math.max(...local.map((m) => m.v0 + m.d)) - Math.min(...local.map((m) => m.v0)),
})


const boundsOf = (ms: Module[]) => ({ x0: Math.min(...ms.map((m) => m.x0)), x1: Math.max(...ms.map((m) => m.x0 + m.w - 1)), z0: Math.min(...ms.map((m) => m.z0)), z1: Math.max(...ms.map((m) => m.z0 + m.d - 1)) })

/** The layout's cells, roles and clusters, from its modules (`homes`: which groups are homes). */
function build(mods: Module[][], archetypes: Archetype[]): { clusters: Cluster[]; cells: Uint8Array; roles: Uint8Array } {
  const cells = new Uint8Array(W * H * D)
  const roles = new Uint8Array(W * H * D)
  mods.forEach((ms, k) => {
    const role = archetypes[k] === 'link' ? LOCK.intermediate : LOCK.home
    for (const m of ms)
      for (let x = m.x0; x < m.x0 + m.w; x++)
        for (let z = m.z0; z < m.z0 + m.d; z++)
          for (let y = m.y0; y < m.y0 + m.h; y++)
            if (x >= 0 && x < W && z >= 0 && z < D && y < H) {
              cells[Town.index(x, y, z)] = m.colour
              roles[Town.index(x, y, z)] = role
            }
  })
  const clusters = mods.map((ms, k): Cluster => {
    const p = ms.find((m) => m.role === 'primary')!
    return { archetype: archetypes[k], home: archetypes[k] !== 'link', side: k, modules: ms, anchor: [p.x0 + p.w / 2, p.z0 + p.d / 2], bounds: boundsOf(ms) }
  })
  return { clusters, cells, roles }
}

/** The seed of candidate k: the world's seed, the layout's seed, the variant and the version, mixed. */
export function candidateSeed(worldSeed: number, layoutSeed: number, k: number, variant: Variant = 'row'): number {
  const v = variant === 'row' ? 1 : 2
  let h = Math.imul(worldSeed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(layoutSeed + 0x632be5ab, 0xc2b2ae35) ^ Math.imul(k + 1 + GENERATOR_VERSION * 7919 + v * 104729, 0x27d4eb2f)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return h >>> 0
}

/** About a row north of the grid's middle (the opening view's frame). */
const MID = (D - 1) / 2 - 1

/**
 * Where a group's z sits on the row's axis: west to the south, east to the north. The opening view
 * looks from the south-east, and the grid's south-east corner is out of its frame (rows 8 and on,
 * from column 12; 9 and on from 10): an east building south of the middle was refused there. So
 * the row runs on a gentle diagonal across the view, which also keeps the near buildings from
 * hiding the far ones.
 */
function axisZ(t: number, V: number, jitter: number, east: boolean) {
  const centre = MID + 1.5 - 3 * t + jitter
  const z = Math.round(centre - V / 2 + 0.5)
  return Math.max(MARGIN, Math.min((east ? 8 : D - MARGIN) - V, z))
}

/** The homes' grammars, tall west or east, and their colours' roles. */
function homes(r: Rand, q: LayoutParams) {
  const tallWest = r() < 0.6
  const ends = [vertical(r, q, true), terraced(r, q, true)]
  if (!tallWest) ends.reverse()
  return { ends, kinds: (tallWest ? ['vertical', 'terraced'] : ['terraced', 'vertical']) as Archetype[] }
}

/**
 * The Staggered Row: two homes and one or two intermediate volumes between them, each a gap of
 * `rowGap` from the next, the whole centred across the clearing; each group's z on the row's
 * diagonal axis, an intermediate one nudged a row either way so the row isn't ruled straight. A
 * row too wide for the clearing narrows its gaps, then drops to one intermediate volume.
 */
function composeRow(r: Rand, q: LayoutParams, colours: [number, number]) {
  const { ends, kinds } = homes(r, q)
  let links = [link(r, q)]
  if (r() < q.linkVariety) links.push(link(r, q))
  const width = (gaps: number[]) => ends.concat(links).reduce((s, g) => s + extent(g).U, 0) + gaps.reduce((s, g) => s + g, 0)
  let gaps = Array.from({ length: links.length + 1 }, () => int(r, q.rowGap[0], q.rowGap[1]))
  const room = W - 2 * MARGIN
  // Too wide for the clearing: one gap narrowed at a time, the widest first, never below two (the
  // crowded check's floor); then a second building between dropped.
  const narrow = () => {
    while (width(gaps) > room) {
      const k = gaps.indexOf(Math.max(...gaps))
      if (gaps[k] <= 2) break
      gaps[k]--
    }
  }
  narrow()
  if (width(gaps) > room && links.length > 1) {
    links = links.slice(0, 1)
    gaps = gaps.slice(0, 2)
    narrow()
  }
  const order = [ends[0], ...links, ends[1]]
  const archetypes: Archetype[] = [kinds[0], ...links.map(() => 'link' as Archetype), kinds[1]]
  const total = width(gaps)
  let x = MARGIN + Math.max(0, Math.min(room - total, Math.floor((room - total) / 2) + int(r, -1, 1)))
  const mods: Module[][] = []
  order.forEach((g, k) => {
    const e = extent(g)
    const t = (x + e.U / 2 - MARGIN) / room
    const jitter = archetypes[k] === 'link' ? int(r, -1, 1) : int(r, 0, 1) * (k === 0 ? 1 : -1)
    const z = axisZ(t, e.V, jitter, k === order.length - 1)
    const vertical = archetypes[k] === 'vertical'
    const colours2: [number, number] = archetypes[k] === 'link' ? [colours[1], colours[0]] : colours
    mods.push(place(g, k, x, z, k === order.length - 1, vertical && r() < 0.5, colours2))
    x += e.U + (gaps[k] ?? 0)
  })
  return build(mods, archetypes)
}

/** The Compact Pair: the two homes alone, `pairGap` apart, centred, on the same diagonal axis. */
function composePair(r: Rand, q: LayoutParams, colours: [number, number]) {
  const { ends, kinds } = homes(r, q)
  const [a, b] = ends.map(extent)
  const room = W - 2 * MARGIN
  const gap = int(r, q.pairGap[0], q.pairGap[1])
  const total = a.U + gap + b.U
  const xa = MARGIN + Math.max(0, Math.min(room - total, Math.floor((room - total) / 2) + int(r, -1, 1)))
  const xb = xa + a.U + gap
  const za = axisZ((xa + a.U / 2 - MARGIN) / room, a.V, int(r, 0, 1), false)
  const zb = axisZ((xb + b.U / 2 - MARGIN) / room, b.V, -int(r, 0, 1), true)
  return build([place(ends[0], 0, xa, za, false, kinds[0] === 'vertical' && r() < 0.5, colours), place(ends[1], 1, xb, zb, true, kinds[1] === 'vertical' && r() < 0.5, colours)], kinds)
}

/** One candidate, from its seed and variant. */
export function compose(seed: number, q: LayoutParams, variant: Variant): { clusters: Cluster[]; cells: Uint8Array; roles: Uint8Array } {
  const r = mulberry32(seed)
  const colours = STONE_PAIRS[int(r, 0, STONE_PAIRS.length - 1)]
  return variant === 'row' ? composeRow(r, q, colours) : composePair(r, q, colours)
}

// ------------------------------------------------------------ the fallback

/**
 * Layouts made by hand, used when no candidate passes, checked like any candidate
 * (tests/guidedStart.test.ts): a three-storey tower with a gabled setback and a two-storey wing,
 * and a two-storey terraced block stepping down to one with a hip-roofed accent. Row: those two and
 * a two-storey intermediate volume with a stilted arm, between them on the diagonal. Pair: the two
 * homes three blocks apart.
 */
export function fallback(variant: Variant = 'row'): { clusters: Cluster[]; cells: Uint8Array; roles: Uint8Array } {
  const west: Local[] = [
    { role: 'primary', u0: 0, v0: 0, w: 2, d: 2, h: 3, pitched: false },
    { role: 'setback', u0: 0, v0: 0, w: 1, d: 2, h: 4, pitched: true },
    { role: 'wing', u0: 0, v0: 2, w: 2, d: 1, h: 2, pitched: false },
  ]
  const east: Local[] = [
    { role: 'primary', u0: 0, v0: 0, w: 2, d: 3, h: 2, pitched: false },
    { role: 'step', u0: 0, v0: 3, w: 2, d: 1, h: 1, pitched: false },
    { role: 'accent', u0: 0, v0: 0, w: 1, d: 1, h: 3, pitched: true },
  ]
  if (variant === 'pair') return build([place(west, 0, FALLBACK.pair.west[0], FALLBACK.pair.west[1], false, false, [1, 4]), place(east, 1, FALLBACK.pair.east[0], FALLBACK.pair.east[1], true, false, [1, 4])], ['vertical', 'terraced'])
  const mid: Local[] = [
    { role: 'primary', u0: 0, v0: 0, w: 2, d: 2, h: 2, pitched: false },
    { role: 'stilt', u0: 2, v0: 0, y0: 1, w: 1, d: 1, h: 1, pitched: true },
  ]
  const f = FALLBACK.row
  return build([place(west, 0, f.west[0], f.west[1], false, false, [1, 4]), place(mid, 1, f.mid[0], f.mid[1], false, false, [4, 1]), place(east, 2, f.east[0], f.east[1], true, false, [1, 4])], ['vertical', 'link', 'terraced'])
}

/** Where the fallbacks' groups stand (grid x, z): found by trying positions against every check (see the tests). */
export const FALLBACK = {
  row: { west: [2, 6] as [number, number], mid: [6, 4] as [number, number], east: [11, 2] as [number, number] },
  pair: { west: [3, 5] as [number, number], east: [8, 3] as [number, number] },
}

let frameMap: Uint8Array | null = null
/** Which grid columns a three-storey block can stand on and stay in the opening view's frame (computed once). */
export function inFrame(): Uint8Array {
  if (frameMap) return frameMap
  frameMap = new Uint8Array(W * D)
  const cells = new Uint8Array(W * H * D)
  for (let x = 0; x < W; x++)
    for (let z = 0; z < D; z++) {
      cells.fill(0)
      for (let y = 0; y < 3; y++) cells[Town.index(x, y, z)] = 1
      frameMap[x + z * W] = viewOf(cells, () => 0, 1).outOfFrame ? 0 : 1
    }
  return frameMap
}

// ------------------------------------------------------------ the opening view

/**
 * Play's opening camera (BuildViewport.tsx reads it from here): 16° down, 31 units out from the
 * south-east, aimed just behind and above the middle of the grid. Town units — a block is one.
 */
export const OPENING_VIEW = { target: [-1.2, 3.2, -2.6] as [number, number, number], azimuth: 0.63, elevation: 0.28, distance: 31, fov: 32 }

export function openingPosition(): [number, number, number] {
  const { target: t, azimuth: a, elevation: e, distance: r } = OPENING_VIEW
  return [t[0] + Math.sin(a) * Math.cos(e) * r, t[1] + Math.sin(e) * r, t[2] + Math.cos(a) * Math.cos(e) * r]
}

const RASTER = { w: 192, h: 108 }

/**
 * How the groups look from the opening view, on a coarse raster (192 × 108, a 16:9 frame): each
 * block's projected bounding rectangle, nearest depth kept per group. Approximate — a block's
 * rectangle is a little more than the block — and so a little pessimistic about occlusion.
 */
export function viewOf(cells: Uint8Array, groupOf: (i: number) => number, groups = 2) {
  const C = openingPosition()
  const T = OPENING_VIEW.target
  const f = norm([T[0] - C[0], T[1] - C[1], T[2] - C[2]])
  const right = norm(cross(f, [0, 1, 0]))
  const up = cross(right, f)
  const ty = Math.tan(((OPENING_VIEW.fov / 2) * Math.PI) / 180)
  const tx = ty * (16 / 9)
  const depth = Array.from({ length: groups }, () => new Float32Array(RASTER.w * RASTER.h).fill(Infinity))
  let outOfFrame = 0
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue
    const g = groupOf(i)
    if (g < 0 || g >= groups) continue
    const x = i % W
    const z = Math.floor(i / W) % D
    const y = Math.floor(i / (W * D))
    let sx0 = Infinity, sx1 = -Infinity, sy0 = Infinity, sy1 = -Infinity, near = Infinity
    for (const ox of [-0.5, 0.5])
      for (const oy of [0, 1])
        for (const oz of [-0.5, 0.5]) {
          const d = [cellX(x) + ox - C[0], y + oy - C[1], cellZ(z) + oz - C[2]]
          const depthHere = dot(d, f)
          const px = dot(d, right) / (depthHere * tx)
          const py = dot(d, up) / (depthHere * ty)
          sx0 = Math.min(sx0, px)
          sx1 = Math.max(sx1, px)
          sy0 = Math.min(sy0, py)
          sy1 = Math.max(sy1, py)
          near = Math.min(near, depthHere)
        }
    // The toolbar covers the foot of Play's frame and the HUD its corners: inside ±0.92 across, −0.72…0.92 up.
    if (sx0 < -0.92 || sx1 > 0.92 || sy0 < -0.72 || sy1 > 0.92) outOfFrame++
    const c0 = Math.max(0, Math.floor(((sx0 + 1) / 2) * RASTER.w)), c1 = Math.min(RASTER.w - 1, Math.floor(((sx1 + 1) / 2) * RASTER.w))
    const r0 = Math.max(0, Math.floor(((1 - sy1) / 2) * RASTER.h)), r1 = Math.min(RASTER.h - 1, Math.floor(((1 - sy0) / 2) * RASTER.h))
    const buf = depth[g]
    for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) if (near < buf[rr * RASTER.w + cc]) buf[rr * RASTER.w + cc] = near
  }
  const seen = new Array(groups).fill(0)
  const hidden = new Array(groups).fill(0)
  let covered = 0
  for (let k = 0; k < RASTER.w * RASTER.h; k++) {
    let nearest = Infinity
    for (let g = 0; g < groups; g++) nearest = Math.min(nearest, depth[g][k])
    if (nearest < Infinity) covered++
    for (let g = 0; g < groups; g++) {
      if (depth[g][k] === Infinity) continue
      seen[g]++
      if (nearest < depth[g][k]) hidden[g]++
    }
  }
  return { occlusion: Math.max(...seen.map((s, g) => hidden[g] / Math.max(1, s))), frameShare: covered / (RASTER.w * RASTER.h), outOfFrame }
}

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: number[]) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

// ------------------------------------------------------------ the reach graph

const SIDES: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

/**
 * A hop between groups `a` and `b` of a town (`group`: each cell's group, −1 for none), read with
 * the game's own search for a bridge's far end. From every block side of either group that faces
 * open air toward the other (within 70° of the way to its anchor), at the upper part of its
 * storey (a node forms at least 1.8 units up), `findTarget` is cast along that way, a little
 * either side of it and straight out, at a bridge's reach and a storey up or down. A side from
 * which it lands on the other group is a **launch face**. Approximate — a bridge also needs the
 * plants to meet there — but it is the very test a bridge makes.
 */
export function hopBetween(town: Town, group: Int8Array, anchors: [number, number][], a: number, b: number, masses = town.masses()): Hop {
  let faces = 0
  const storeys = new Set<number>()
  let gap = Infinity
  const foot = [new Set<number>(), new Set<number>()]
  for (let i = 0; i < group.length; i++) {
    if (group[i] === a) foot[0].add(i % (W * D))
    if (group[i] === b) foot[1].add(i % (W * D))
  }
  for (const p of foot[0]) for (const q of foot[1]) gap = Math.min(gap, Math.hypot(Math.max(0, Math.abs((p % W) - (q % W)) - 1), Math.max(0, Math.abs(Math.floor(p / W) - Math.floor(q / W)) - 1)))
  for (const [from, to] of [[a, b], [b, a]]) {
    for (let i = 0; i < group.length; i++) {
      if (group[i] !== from || !town.cells[i]) continue
      const x = i % W
      const z = Math.floor(i / W) % D
      const y = Math.floor(i / (W * D))
      const tx = anchors[to][0] - (x + 0.5)
      const tz = anchors[to][1] - (z + 0.5)
      const tl = Math.hypot(tx, tz) || 1
      const toward: V3 = [tx / tl, 0, tz / tl]
      for (const [dx, dz] of SIDES) {
        if (town.filled(x + dx, y, z + dz)) continue
        if (dx * toward[0] + dz * toward[2] < 0.35) continue
        const origin: V3 = [(cellX(x) + dx * 0.55) * S, y * S + 2.0, (cellZ(z) + dz * 0.55) * S]
        const turn = (t: number): V3 => [toward[0] * Math.cos(t) - toward[2] * Math.sin(t), 0, toward[0] * Math.sin(t) + toward[2] * Math.cos(t)]
        const hit = findTarget(town, masses, masses[i], origin, [toward, turn(0.35), turn(-0.35), [dx, 0, dz]], BRIDGE_REACH * S)
        if (hit && group[Town.index(...hit.block)] === to) {
          faces++
          storeys.add(y)
        }
      }
    }
  }
  return { a, b, gap: Number.isFinite(gap) ? gap : 0, faces, storeys: [...storeys].sort((p, q) => p - q), strength: faces >= STRONG_FACES ? 'strong' : faces > 0 ? 'weak' : 'closed' }
}

/** The gaps a layout of n groups (west to east) is judged by: each to the next along the row, and the homes' direct one. */
export function hopPairs(n: number): [number, number][] {
  const out: [number, number][] = []
  for (let k = 0; k + 1 < n; k++) out.push([k, k + 1])
  if (n > 2) out.push([0, n - 1])
  return out
}

/**
 * Plant-only ways from the west home (group 0) to the east (group n − 1): along the row, if every
 * gap of it is strong; and directly, if the homes' own gap is. 0 means the plants can't do it alone.
 */
export function plantPaths(hops: Hop[], n: number): number {
  const along = hops.filter((h) => h.b === h.a + 1)
  const row = along.length === n - 1 && along.every((h) => h.strength === 'strong') ? 1 : 0
  const direct = n > 2 && hops.some((h) => h.a === 0 && h.b === n - 1 && h.strength === 'strong') ? 1 : 0
  return row + direct
}

// ------------------------------------------------------------ validation and scoring on the grid
/** Limits of the grid-level checks. */
export const LIMITS = {
  /** Roof seams per group at most: a top block whose neighbour at its height has another roof. */
  roofSeams: 6,
  /** The most hidden group, at most, from the opening view. */
  occlusion: 0.35,
  /** Previous layout's blocks shared, at most (intersection over union), for "similar". */
  similar: 0.7,
  /** Two groups at least this far apart (blocks): room to plant and build between them. */
  crowded: 2,
}

/** Grid cells (x + z·W) the generator may not build on: the margin ring, and any `protectedCells` passed (the paths). */
export function forbidden(protectedCells: Iterable<number> = []): Set<number> {
  const out = new Set<number>(protectedCells)
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (x < MARGIN || z < MARGIN || x >= W - MARGIN || z >= D - MARGIN) out.add(x + z * W)
  return out
}

/** The grid-level hard checks and the measurements they read. */
export function inspect(clusters: Cluster[], cells: Uint8Array, banned: Set<number>, avoid?: Uint8Array): { metrics: Metrics; failures: HardCheck[] } {
  const n = clusters.length
  const failures = new Set<HardCheck>()
  const town = new Town()
  town.cells.set(cells)
  const group = new Int8Array(cells.length).fill(-1)
  clusters.forEach((c, k) => {
    for (const m of c.modules)
      for (let x = m.x0; x < m.x0 + m.w; x++)
        for (let z = m.z0; z < m.z0 + m.d; z++) {
          if (x < 0 || x >= W || z < 0 || z >= D || m.y0 + m.h > H) failures.add('bounds')
          else if (banned.has(x + z * W)) failures.add('protected')
          for (let y = m.y0; y < m.y0 + m.h && y < H; y++) if (x >= 0 && x < W && z >= 0 && z < D) group[Town.index(x, y, z)] = k
        }
    // Volumes overlap only as a setback or accent rising from its own primary.
    const ms = c.modules
    for (let i = 0; i < ms.length; i++)
      for (let j = i + 1; j < ms.length; j++) {
        const a = ms[i], b = ms[j]
        const shared = a.x0 < b.x0 + b.w && b.x0 < a.x0 + a.w && a.z0 < b.z0 + b.d && b.z0 < a.z0 + a.d
        const allowed = (a.role === 'primary' && (b.role === 'setback' || b.role === 'accent')) || (b.role === 'primary' && (a.role === 'setback' || a.role === 'accent'))
        if (shared && !allowed) failures.add('overlap')
      }
  })
  // Supported: every block stands on one, or the ground — or, a stilt, beside a block of its own group
  // at its own storey that stands on something (townMesh puts it on posts). Never floating on its own.
  for (let i = W * D; i < cells.length; i++) {
    if (!cells[i] || cells[i - W * D]) continue
    const x = i % W
    const z = Math.floor(i / W) % D
    const y = Math.floor(i / (W * D))
    if (!SIDES.some(([dx, dz]) => town.filled(x + dx, y, z + dz) && town.filled(x + dx, y - 1, z + dz) && group[Town.index(x + dx, y, z + dz)] === group[i])) failures.add('unsupported')
  }
  // Every group its own building — nothing touching, so no connection exists before the plants make
  // one — and exactly two homes.
  const masses = town.masses()
  const ids = new Set<number>()
  for (let i = 0; i < cells.length; i++) if (cells[i]) ids.add(masses[i])
  if (ids.size !== n || clusters.filter((c) => c.home).length !== 2 || !clusters[0].home || !clusters[n - 1].home) failures.add('groups')
  const anchors = clusters.map((c) => c.anchor)
  const hops = hopPairs(n).map(([a, b]) => hopBetween(town, group, anchors, a, b, masses))
  const gap = Math.min(...hops.map((h) => h.gap))
  if (gap < LIMITS.crowded) failures.add('crowded')
  const paths = plantPaths(hops, n)
  if (!paths) failures.add('path')
  // Slots: an empty cell between two blocks of one group, face to face across it — a one-block
  // gap nothing can use (and that plants would fill and the camera never see into).
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        if (town.filled(x, y, z)) continue
        const g = (dx: number, dz: number) => (town.filled(x + dx, y, z + dz) ? group[Town.index(x + dx, y, z + dz)] : -2)
        if ((g(1, 0) >= 0 && g(1, 0) === g(-1, 0)) || (g(0, 1) >= 0 && g(0, 1) === g(0, -1))) failures.add('slot')
      }
  // Roofs: what townMesh will put on each top block, and where two kinds meet at one height.
  const roofs = { terrace: 0, gable: 0, hip: 0 }
  const seams = new Array(n).fill(0)
  const kindAt = (x: number, y: number, z: number) => {
    const k = roofKind(town, x, y, z)
    return k === 'gable-x' || k === 'gable-z' ? 'gable' : k
  }
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        const k = kindAt(x, y, z)
        if (!k) continue
        roofs[k]++
        if (x + 1 < W && kindAt(x + 1, y, z) && kindAt(x + 1, y, z) !== k) seams[group[Town.index(x, y, z)]]++
        if (z + 1 < D && kindAt(x, y, z + 1) && kindAt(x, y, z + 1) !== k) seams[group[Town.index(x, y, z)]]++
      }
  if (Math.max(...seams) > LIMITS.roofSeams) failures.add('roofSeams')
  const view = viewOf(cells, (i) => group[i], n)
  if (view.occlusion > LIMITS.occlusion) failures.add('occlusion')
  if (view.outOfFrame > 0) failures.add('frame')
  // Ground toward the gaps: empty, unprotected cells lying between neighbouring groups (no further
  // from either than they are from each other, and a block more).
  const foot = clusters.map((_, k) => {
    const s = new Set<number>()
    for (let i = 0; i < cells.length; i++) if (cells[i] && group[i] === k) s.add(i % (W * D))
    return [...s]
  })
  const to = (c: number, k: number) => Math.min(...foot[k].map((f) => Math.hypot(Math.max(0, Math.abs((f % W) - (c % W)) - 1), Math.max(0, Math.abs(Math.floor(f / W) - Math.floor(c / W)) - 1))))
  let gapGround = 0
  const along = hops.filter((h) => h.b === h.a + 1)
  for (let c = 0; c < W * D; c++) {
    if (cells[c] || banned.has(c)) continue
    if (along.some((h) => to(c, h.a) + to(c, h.b) <= h.gap + 1)) gapGround++
  }
  if (avoid && overlapShare(cells, avoid) > LIMITS.similar) failures.add('similar')
  // The archetypes read as themselves: the tower the tallest, and every intermediate volume smaller
  // than either home — a third tower in the middle would be another home in all but name.
  const tops = clusters.map((c) => Math.max(...c.modules.map((m) => m.y0 + m.h)))
  const tall = clusters.findIndex((c) => c.archetype === 'vertical')
  const homeTops = clusters.filter((c) => c.home).map((c) => Math.max(...c.modules.map((m) => m.y0 + m.h)))
  if (tall >= 0 && tops.some((t, k) => k !== tall && t >= tops[tall])) failures.add('silhouette')
  if (clusters.some((c, k) => !c.home && tops[k] > Math.min(...homeTops))) failures.add('silhouette')
  // Three to six volumes a home: a primary and what answers it; one to four an intermediate one.
  if (clusters.some((c) => (c.home ? c.modules.length < 3 || c.modules.length > 6 : c.modules.length > 4))) failures.add('modules')
  const blocks = new Array(n).fill(0)
  const heights = new Array(n).fill(0)
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i] || group[i] < 0) continue
    blocks[group[i]]++
    heights[group[i]] = Math.max(heights[group[i]], Math.floor(i / (W * D)) + 1)
  }
  const b = clusters.map((c) => c.bounds)
  const span: [number, number] = [Math.max(...b.map((x) => x.x1)) - Math.min(...b.map((x) => x.x0)) + 1, Math.max(...b.map((x) => x.z1)) - Math.min(...b.map((x) => x.z0)) + 1]
  return {
    metrics: { modules: clusters.map((c) => c.modules.length), blocks, heights, gap: Number.isFinite(gap) ? gap : 0, hops, paths, roofs, roofSeams: seams.reduce((s, v) => s + v, 0), occlusion: view.occlusion, frameShare: view.frameShare, span, gapGround },
    failures: [...failures],
  }
}

/** Intersection over union of two towns' occupied cells. */
export function overlapShare(a: Uint8Array, b: Uint8Array): number {
  let both = 0
  let either = 0
  for (let i = 0; i < a.length; i++) {
    const x = !!a[i], y = !!b[i]
    if (x && y) both++
    if (x || y) either++
  }
  return either ? both / either : 1
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** 1 at `best`, falling to 0 at `best ± spread`. */
const near = (v: number, best: number, spread: number) => clamp01(1 - Math.abs(v - best) / spread)
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length)

/**
 * The quality scores, 0–1 each. Composition and flexibility read the grid; growth and
 * habitability read the built world (`deep`) when it has been checked, else what the grid
 * suggests. Only candidates with no hard failure are ranked by them.
 */
export function score(c: Pick<Candidate, 'clusters' | 'metrics' | 'deep'>, q: LayoutParams): Scores {
  const m = c.metrics
  const homesAt = c.clusters.map((g, k) => (g.home ? k : -1)).filter((k) => k >= 0)
  // Composition: compact, a clear primary in each home, silhouettes that differ, a mix of roofs, a
  // little irregular, not too busy.
  const compact = near(m.span[0] * m.span[1], 50, 70)
  const hierarchy = c.clusters.filter((g) => g.home).map((g) => {
    const p = g.modules.find((x) => x.role === 'primary')!
    const rest = g.modules.filter((x) => x.role !== 'primary' && x.role !== 'setback')
    return rest.every((x) => x.w * x.d * x.h < p.w * p.d * p.h) ? 1 : 0.4
  })
  const silhouette = clamp01(new Set(m.heights).size / 3 + (Math.max(...m.blocks) - Math.min(...m.blocks)) / 40)
  const kinds = [m.roofs.terrace, m.roofs.gable, m.roofs.hip].filter((k) => k > 0).length
  const roofMix = kinds >= 3 ? 1 : kinds === 2 ? 0.75 : 0.2
  const zs = c.clusters.map((g) => g.anchor[1])
  const irregular = 1 - near(Math.max(...zs) - Math.min(...zs), 0, 1.5) * 0.6
  const busy = 1 - clamp01((m.modules.reduce((s, v) => s + v, 0) - 4.5 * homesAt.length - 2.5 * (c.clusters.length - homesAt.length)) / 4) - clamp01(m.roofSeams / 12) * 0.5
  const composition = clamp01(0.25 * compact + 0.2 * mean(hierarchy) + 0.15 * silhouette + 0.15 * roofMix + 0.1 * irregular + 0.15 * busy) * (1 - 0.5 * m.occlusion)
  // Growth: places to plant on the homes, walls facing a neighbour everywhere, kinds of surface.
  const d = c.deep
  const growth = d
    ? clamp01(
        // Saturating, each: as much wall as the lawn's buildings had is plenty.
        0.3 * clamp01(Math.min(...homesAt.map((k) => d.climberWalls[k])) / 1800) +
          0.25 * clamp01(Math.min(...d.gapWalls) / 200) +
          0.2 * clamp01(Math.min(...homesAt.map((k) => d.flatRoof[k] + d.ledges[k])) / 500) +
          0.1 * clamp01(Math.min(...homesAt.map((k) => d.draperEdges[k])) / 16) +
          0.15 * (d.pitched.some((p) => p > 0) ? 1 : 0),
      )
    : clamp01(0.5 * clamp01(m.blocks.reduce((s, v) => s + v, 0) / 60) + 0.5 * (m.roofs.terrace > 0 ? 1 : 0.3))
  // Habitability: nests on ledges, facing another group.
  const habitability = d ? clamp01(0.6 * mean(homesAt.map((k) => Math.min(d.ledgeNests[k], 2) / 2)) + 0.4 * (d.facingNests / Math.max(1, d.residents))) : clamp01(Math.min(...homesAt.map((k) => m.heights[k])) >= 2 ? 0.6 : 0.2)
  // Flexibility, and more than one way: plant-only paths (along the row, and directly), launch
  // faces to spare on every gap, more than one storey to bridge at, and ground to build on.
  const along = m.hops.filter((h) => h.b === h.a + 1)
  const spare = mean(along.map((h) => clamp01(h.faces / (STRONG_FACES * 3))))
  const levels = mean(along.map((h) => clamp01(h.storeys.length / 3)))
  // Gaps of three over two: grown gap by gap, threes were crossed 13 times in 16, twos 14 in 24.
  const ease = mean(along.map((h) => clamp01(h.gap - 2)))
  const flexibility = clamp01(0.2 * clamp01(m.paths / 2 + 0.25) + 0.2 * spare + 0.15 * levels + 0.15 * clamp01(m.gapGround / 30) + 0.3 * ease)
  const w = q.weights
  const sum = w.composition + w.growth + w.habitability + w.flexibility || 1
  const total = (w.composition * composition + w.growth * growth + w.habitability * habitability + w.flexibility * flexibility) / sum
  return { composition, growth, habitability, flexibility, total }
}

/** Candidates for one layout seed — the first `q.rows` rows, the rest pairs — checked on the grid and scored on it: the full check is guidedStart.ts'. */
export function candidates(worldSeed: number, layoutSeed: number, q: LayoutParams = DEFAULT_PARAMS, banned = forbidden(), avoid?: Uint8Array): Candidate[] {
  const out: Candidate[] = []
  for (let k = 0; k < q.candidates; k++) {
    const variant: Variant = k < q.rows ? 'row' : 'pair'
    const seed = candidateSeed(worldSeed, layoutSeed, k, variant)
    const { clusters, cells, roles } = compose(seed, q, variant)
    const { metrics, failures } = inspect(clusters, cells, banned, avoid)
    const c: Candidate = { index: k, seed, variant, clusters, cells, roles, metrics, deep: null, failures, scores: { composition: 0, growth: 0, habitability: 0, flexibility: 0, total: 0 } }
    c.scores = score(c, q)
    out.push(c)
  }
  return out
}
