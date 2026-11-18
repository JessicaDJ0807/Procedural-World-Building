import type { Volume } from '../green/building'
import { rayHits, sunDirection } from '../green/fields'
import { lawnHeight } from './lawn'
import type { V3 } from './living'
import { SURFACE, type Patch, type PatchCell } from './surfaces'
import { TOWN_SCALE } from './townBuilding'

/**
 * A rescue's ground: the game side of player-assisted rescue.
 *
 * The growth model only knows walls, roofs and the surfaces of living
 * architecture. A rescue adds the lawn — but only where it is needed: a
 * **patch** of ground cells, laid on the lawn along a route from where an
 * inhabitant landed to the vegetation it is trying to reach, appended to the
 * building and stitched to the walls beside it exactly as a pitched roof or a
 * matured bridge is (surfaces.ts). On it a Spreader, planted at the landing
 * point, grows as any Spreader does — the same tips, branching, light and
 * water — with two rules of its own (wildform/growth.ts): it never steps off
 * the ground onto a wall (and the building's plants never step onto the
 * lawn), and it has its own small tip budget.
 *
 * A rescue saves only its record — where it landed and was planted, what it
 * was aiming for. Everything else is rebuilt from that: the route, the patch,
 * the pull toward the target. Whether it has connected or failed is never
 * stored either: it is read off the growth and the walkable graph whenever it
 * is asked (inhabitants/rescue.ts), so it can't disagree with the world.
 *
 * Units are the growth's: a block is 3 across, cells 0.25.
 */

export type RescueRecord = {
  /** The rescue's own number, from 1. */
  id: number
  /** The inhabitant it was given to. */
  inhabitant: number
  /** Where the inhabitant landed. */
  origin: V3
  /** Where the seed went in: the ground cell nearest the landing point. */
  seed: V3
  /** The vegetation it is growing toward: a walkable cell at the foot of a building (or an earlier rescue's mat). */
  target: V3
  /** Where the inhabitant had been — the region it is trying to get back to. Null if not known. */
  home: V3 | null
  /**
   * The way across the lawn it was planned along, as ground-lattice cells, seed first. Kept, not
   * re-planned: planned again on every rebuild, a change of season's sun re-routed it, and the
   * growth on the old strip was dropped. The strip changes only if something is built on it.
   */
  route: [number, number][]
  /** The growth step it was planted at. */
  plantedAt: number
}

/** Ground cell size: the building's own. */
export const G = 0.25
/** How far a rescue can reach across the lawn, along its route, units (four blocks). */
export const MAX_REACH = 12
/** Half-width of the strip of lawn a rescue may grow on, either side of its route, units. */
export const CORRIDOR = 1.25
/** Room round the seed, units: it starts in a small clearing of its own, not a one-cell thread. */
const SEED_ROOM = 1.0
/** Leaves sit this far above the lawn, as patches' cells do over their surfaces. */
const LIFT = 0.03
/**
 * The pull toward the target: of `pick` of the mat's cells drawn at random, the one nearest the
 * target puts out the ground's side shoot (wildform/growth.ts). 1 is no pull. An object so a
 * measurement can vary it.
 */
export const GUIDE = { pick: 2 }
/** Solids lower than this stand on the lawn and block it. */
const ON_THE_GROUND = 0.4

/** The lawn's height at a point in growth units (lawn.ts works in blocks). */
export function groundY(x: number, z: number): number {
  return lawnHeight(x / TOWN_SCALE, z / TOWN_SCALE) * TOWN_SCALE
}

/** The lawn's upward normal at a point. */
function groundNormal(x: number, z: number): V3 {
  const e = 0.1
  const dx = (groundY(x + e, z) - groundY(x - e, z)) / (2 * e)
  const dz = (groundY(x, z + e) - groundY(x, z - e)) / (2 * e)
  const l = Math.hypot(dx, 1, dz)
  return [-dx / l, 1 / l, -dz / l]
}

/** Lattice index → the centre of that ground cell. World-aligned, so every rescue's cells fall on the same points. */
export const centre = (i: number) => (i + 0.5) * G
/** A position → its lattice index. */
export const index = (x: number) => Math.floor(x / G)
const key = (i: number, j: number) => `${i},${j}`

function inside(poly: [number, number][], x: number, z: number): boolean {
  let hit = false
  for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) {
    const [xa, za] = poly[a]
    const [xb, zb] = poly[b]
    if (za > z !== zb > z && x < ((xb - xa) * (z - za)) / (zb - za) + xa) hit = !hit
  }
  return hit
}

/** Whether a ground cell is taken by something standing on the lawn: a block, a structure's foot. */
export function blockedBy(volumes: Volume[]): (i: number, j: number) => boolean {
  const low = volumes.filter((v) => v.y0 < ON_THE_GROUND)
  const cache = new Map<string, boolean>()
  return (i, j) => {
    const k = key(i, j)
    let v = cache.get(k)
    if (v === undefined) {
      const x = centre(i)
      const z = centre(j)
      v = low.some((vol) => inside(vol.polygon, x, z))
      cache.set(k, v)
    }
    return v
  }
}

const STEPS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
]

/**
 * The shortest way across the lawn from a point to any of `goals`, round
 * whatever stands on it: A* over the ground lattice (8 neighbours, a diagonal
 * only where both its sides are free, so it never squeezes between two blocks'
 * corners), no further than MAX_REACH. Returns the lattice cells, start first,
 * and its length in units; null if no goal is in reach.
 */
export function groundRoute(from: [number, number], goals: [number, number][], blocked: (i: number, j: number) => boolean, weight: (i: number, j: number) => number = () => 1): { cells: [number, number][]; length: number; goal: number } | null {
  const [si, sj] = [index(from[0]), index(from[1])]
  const goalAt = new Map<string, number>()
  goals.forEach(([x, z], g) => {
    const k = key(index(x), index(z))
    if (!goalAt.has(k)) goalAt.set(k, g)
  })
  if (!goalAt.size) return null
  const span = Math.ceil(MAX_REACH / G)
  const h = (i: number, j: number) => {
    let best = Infinity
    for (const [x, z] of goals) best = Math.min(best, Math.hypot(centre(i) - x, centre(j) - z))
    return best / G
  }
  // Cost (length × each cell's weight) decides the way; length alone is held to MAX_REACH.
  const cost = new Map<string, number>([[key(si, sj), 0]])
  const length = new Map<string, number>([[key(si, sj), 0]])
  const came = new Map<string, string>()
  // A binary heap would be quicker; a few thousand cells at most, so a sorted insert is enough.
  const open: { i: number; j: number; f: number }[] = [{ i: si, j: sj, f: h(si, sj) }]
  const closed = new Set<string>()
  while (open.length) {
    const { i, j } = open.shift()!
    const k = key(i, j)
    if (closed.has(k)) continue
    closed.add(k)
    if (goalAt.has(k)) {
      const cells: [number, number][] = []
      for (let c: string | undefined = k; c; c = came.get(c)) {
        const [a, b] = c.split(',').map(Number)
        cells.push([a, b])
      }
      cells.reverse()
      return { cells, length: (length.get(k) ?? 0) * G, goal: goalAt.get(k)! }
    }
    const g = cost.get(k)!
    for (const [di, dj, w] of STEPS) {
      const ni = i + di
      const nj = j + dj
      if (Math.abs(ni - si) > span || Math.abs(nj - sj) > span) continue
      if (blocked(ni, nj)) continue
      if (di && dj && (blocked(i + di, j) || blocked(i, j + dj))) continue
      const nk = key(ni, nj)
      const nl = length.get(k)! + w
      const ng = g + w * weight(ni, nj)
      if (nl * G > MAX_REACH || ng >= (cost.get(nk) ?? Infinity)) continue
      cost.set(nk, ng)
      length.set(nk, nl)
      came.set(nk, k)
      const f = ng + h(ni, nj)
      let at = open.findIndex((o) => o.f > f)
      if (at < 0) at = open.length
      open.splice(at, 0, { i: ni, j: nj, f })
    }
  }
  return null
}

/**
 * The lawn one rescue may grow on: every free ground cell within CORRIDOR of
 * its route from the seed to the target, and within SEED_ROOM of the seed —
 * a strip that follows the route round anything in the way and ends at the
 * target. Its extent is the rescue's whole growth budget: a seed can't spread
 * further across the landscape than this. Empty if the route is gone (the
 * target was built over).
 */
export function footprint(r: RescueRecord, blocked: (i: number, j: number) => boolean): Set<string> {
  const route = r.route.length ? { cells: r.route } : groundRoute([r.seed[0], r.seed[2]], [[r.target[0], r.target[2]]], blocked)
  const out = new Set<string>()
  if (!route) return out
  const reach = Math.ceil(CORRIDOR / G)
  const add = (ci: number, cj: number, radius: number) => {
    const n = Math.ceil(radius / G)
    for (let di = -n; di <= n; di++)
      for (let dj = -n; dj <= n; dj++) {
        if (Math.hypot(di, dj) * G > radius) continue
        if (!blocked(ci + di, cj + dj)) out.add(key(ci + di, cj + dj))
      }
  }
  add(index(r.seed[0]), index(r.seed[2]), SEED_ROOM)
  for (const [i, j] of route.cells) add(i, j, reach * G)
  return out
}

/**
 * The ground patch for all of a world's rescues: the union of their
 * footprints, so rescues near each other share cells (and can share a mat) —
 * never two cells in one place. Null with no rescues, so a world without one
 * builds exactly as before.
 */
export function groundPatch(rescues: RescueRecord[], volumes: Volume[]): { patch: Patch; cells: Set<string>; footprints: Map<number, Set<string>> } | null {
  if (!rescues.length) return null
  const blocked = blockedBy(volumes)
  const cells = new Set<string>()
  const footprints = new Map<number, Set<string>>()
  for (const r of rescues) {
    const f = footprint(r, blocked)
    footprints.set(r.id, f)
    for (const k of f) cells.add(k)
  }
  if (!cells.size) return null
  let i0 = Infinity, j0 = Infinity, i1 = -Infinity, j1 = -Infinity
  for (const k of cells) {
    const [i, j] = k.split(',').map(Number)
    i0 = Math.min(i0, i)
    j0 = Math.min(j0, j)
    i1 = Math.max(i1, i)
    j1 = Math.max(j1, j)
  }
  const at = (a: number, b: number): PatchCell | null => {
    const i = i0 + a
    const j = j0 + b
    if (!cells.has(key(i, j))) return null
    const x = centre(i)
    const z = centre(j)
    // "Across" is +x and "up" −z, as on a flat roof.
    return { p: [x, groundY(x, z) + LIFT, z], n: groundNormal(x, z), a: [1, 0, 0], u: [0, 0, -1], kind: SURFACE.ground, attachment: 0.2 }
  }
  return { patch: { cols: i1 - i0 + 1, rows: j1 - j0 + 1, at, source: 'ground', structure: -1, plan: (c) => c.p }, cells, footprints }
}

/**
 * How far along toward a target each ground cell is, 0–1: 1 at a rescue's
 * target, 0 at the patch's furthest cell from every target, by distance
 * *across the patch* (a uniform-cost walk over its cells, so it goes round an
 * obstacle, not through it).
 *
 * It leans the growth through its side shoots only — which of the mat's
 * cells shoots (GUIDE). A first version weighted the Spreader's suitability by
 * it instead, as surfaces weight theirs: since a tip enters with chance
 * ∝ suitability², the cells away from the target lost their tips, and a
 * stronger pull made a rescue *slower* (4.5 units: 220–160 steps with none,
 * 360–700 at 0.6, never on one seed at 0.25).
 */
export function progress(rescues: RescueRecord[], cellAt: Map<string, number>): Map<number, number> {
  const dist = new Map<string, number>()
  const queue: string[] = []
  for (const r of rescues) {
    const ti = index(r.target[0])
    const tj = index(r.target[2])
    for (let di = -2; di <= 2; di++)
      for (let dj = -2; dj <= 2; dj++) {
        const k = key(ti + di, tj + dj)
        if (!cellAt.has(k) || dist.has(k)) continue
        dist.set(k, Math.hypot(di, dj))
        queue.push(k)
      }
  }
  // Uniform-cost order, so diagonals count as √2.
  queue.sort((a, b) => dist.get(a)! - dist.get(b)!)
  while (queue.length) {
    const k = queue.shift()!
    const d = dist.get(k)!
    const [i, j] = k.split(',').map(Number)
    for (const [di, dj, w] of STEPS) {
      const nk = key(i + di, j + dj)
      if (!cellAt.has(nk)) continue
      const nd = d + w
      if (nd >= (dist.get(nk) ?? Infinity)) continue
      dist.set(nk, nd)
      let at = queue.findIndex((q) => dist.get(q)! > nd)
      if (at < 0) at = queue.length
      queue.splice(at, 0, nk)
    }
  }
  let far = 0
  for (const d of dist.values()) far = Math.max(far, d)
  const out = new Map<number, number>()
  for (const [k, cell] of cellAt) {
    const d = dist.get(k)
    out.set(cell, d === undefined || far === 0 ? 0 : 1 - d / far)
  }
  return out
}

/**
 * Whether the lawn at a ground cell is in the sun's shadow: the same exact
 * ray against every solid the light field casts (green/fields.ts), from just
 * above the lawn.
 */
export function shadedAt(volumes: Volume[], azimuth: number): (i: number, j: number) => boolean {
  const [lx, ly, lz] = sunDirection(azimuth)
  const h = Math.hypot(lx, lz)
  return (i, j) => {
    const x = centre(i)
    const z = centre(j)
    const y = groundY(x, z) + 0.05
    return volumes.some((v) => rayHits(v, x, y, z, lx / h, lz / h, ly / h))
  }
}

/** The lattice key of a ground cell's position. */
export const groundKey = (x: number, z: number) => key(index(x), index(z))
