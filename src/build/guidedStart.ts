import { GLASS, LEDGE } from '../green/building'
import { PER_HOME, homesOf } from '../inhabitants/homes'
import { blockEdge } from './draper'
import { BuildGame, MINIMAL, type Start } from './game'
import { Landscape, type LandscapeSettings } from './landscape'
import { outside } from './lawn'
import { DEFAULT_PARAMS, GENERATOR_VERSION, candidates, fallback, forbidden, hopBetween, hopPairs, inspect, plantPaths, score, type Candidate, type DeepMetrics, type HardCheck, type Hop, type LayoutParams, type Variant } from './layout'
import { SURFACE } from './surfaces'
import { D, H, LOCK, Town, W } from './town'
import { TOWN_SCALE } from './townBuilding'
import { cellX, cellZ } from './townMesh'

/**
 * Guided Start's selection: layout.ts' candidates, the best few checked on a
 * world actually built from them, and the strongest that passes kept — or a
 * fallback, never a loop.
 *
 * The full check builds the candidate the way the game will (`new BuildGame`
 * with its blocks: townBuilding.ts' surfaces, the growth model's light, water
 * and suitability fields, inhabitants/homes.ts' nests) and counts what is
 * there to plant on and where the sleepers went. Nothing is relaxed for it:
 * the plants' rules are the game's, and a layout they don't like is refused.
 * About 70 ms a check, so only the `deepChecks` best by the grid's own scores
 * get one.
 */

/**
 * Floors for each group, below which a layout is refused for too few places to plant: half of what
 * the lawn's smaller (east) building has, by the same count — 1,893 Climber wall cells, 433 facing
 * the gap, 672 flat-roof and ledge cells for a Spreader, 16 Draper edges — the building the game
 * was tuned on. Over 221 checked candidates (three world seeds, twenty layouts each) the poorest
 * group had 2,784, 728, 516 and 24: the floors are a net, not the selection.
 */
export const SURFACE_FLOORS = {
  /** Wall cells a Climber can be planted on and likes. */
  climberWalls: 950,
  /** …of them facing the other group: where growth meets growth across the gap. */
  gapWalls: 215,
  /** Flat roof and ledge cells a Spreader likes, together. */
  spreader: 335,
  /** Draper edges: roof and ledge edges with open air in front. */
  draperEdges: 8,
}

/** Cells of the grid (x + z·W) a path runs over, its half-width and 0.7 to spare: no block goes there. */
export function pathCells(L: Landscape): number[] {
  const out = new Set<number>()
  for (const p of L.paths)
    for (let i = 0; i < p.x.length; i++) {
      if (outside(p.x[i], p.z[i]) > 1) continue
      for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (Math.hypot(cellX(x) - p.x[i], cellZ(z) - p.z[i]) < p.half[i] + 0.7) out.add(x + z * W)
    }
  return [...out]
}

const S = TOWN_SCALE

/** The town block a growth cell is on: behind a wall, under a roof. */
function blockOf(game: BuildGame, i: number): number {
  const b = game.building
  const x = Math.floor((b.px[i] - b.nx[i] * 0.3) / S + W / 2)
  const z = Math.floor((b.pz[i] - b.nz[i] * 0.3) / S + D / 2)
  if (x < 0 || x >= W || z < 0 || z >= D) return -1
  // Walls: the storey they're on. Roofs (normal up): the top block of their column below them.
  let y = Math.floor((b.py[i] - b.ny[i] * 0.3) / S)
  y = Math.min(H - 1, Math.max(0, y))
  while (y > 0 && !game.town.filled(x, y, z)) y--
  return game.town.filled(x, y, z) ? Town.index(x, y, z) : -1
}

/** The full check of one candidate: its world built, its surfaces counted per group, its homes' nests placed. */
export function deepCheck(c: Candidate, worldSeed: number): { deep: DeepMetrics; failures: HardCheck[] } {
  const t0 = performance.now()
  const n = c.clusters.length
  const game = new BuildGame({ record: { kind: 'guided', layoutSeed: 0, version: GENERATOR_VERSION, candidate: c.index, fallback: false, variant: c.variant }, cells: c.cells, roles: c.roles }, worldSeed)
  const failures: HardCheck[] = []
  const { groups, group } = startGroups(game.town)
  if (groups.length !== n || groups.filter((g) => g.home).length !== 2) failures.push('groups')
  const homes = homesOf(game.town)
  const b = game.building
  const suit = game.sim.world.suitability
  const zeros = () => new Array(n).fill(0)
  const deep: DeepMetrics = { climberWalls: zeros(), gapWalls: zeros(), flatRoof: zeros(), ledges: zeros(), pitched: zeros(), draperEdges: zeros(), ledgeNests: zeros(), facingNests: 0, residents: game.residents.length, ms: 0 }
  // Each group's neighbours along the row, and the way to each.
  const ways = groups.map((_, k) =>
    [k - 1, k + 1]
      .filter((o) => o >= 0 && o < groups.length)
      .map((o) => {
        const dx = groups[o].centre[0] - groups[k].centre[0]
        const dz = groups[o].centre[1] - groups[k].centre[1]
        const l = Math.hypot(dx, dz) || 1
        return [dx / l, dz / l]
      }),
  )
  for (let i = 0; i < b.count; i++) {
    if (b.flags[i] & GLASS) continue
    const at = blockOf(game, i)
    const k = at >= 0 ? group[at] : -1
    if (k < 0) continue
    const kind = game.surface.kind[i]
    if (kind === SURFACE.wall) {
      if (suit[0][i] >= 0.2) {
        deep.climberWalls[k]++
        // Facing a neighbouring group: within 45° of the way to it.
        if (ways[k]?.some(([wx, wz]) => b.nx[i] * wx + b.nz[i] * wz > 0.7)) deep.gapWalls[k]++
      }
      if (b.flags[i] & LEDGE && suit[1][i] >= 0.2) deep.ledges[k]++
    } else if (kind === SURFACE.roofFlat) {
      if (suit[1][i] >= 0.2) deep.flatRoof[k]++
    } else if (kind === SURFACE.roofSlope) deep.pitched[k]++
  }
  groups.forEach((g, k) => {
    for (const i of g.blocks) {
      const x = i % W
      const z = Math.floor(i / W) % D
      const y = Math.floor(i / (W * D))
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (blockEdge(game.town, x, y, z, dx, dz, 'top')) deep.draperEdges[k]++
    }
  })
  // The residents' homes (homesOf: homes only) to groups.
  const groupOfHome = homes.map((h) => group[Math.min(...h.blocks)])
  for (const r of game.residents) {
    const k = groupOfHome[r.home]
    // On a ledge (a storey line), not the lawn-side fallback.
    if (r.nest.pos[1] > 0.5 && k >= 0) deep.ledgeNests[k]++
    const home = homes[r.home]
    if (!home) continue
    const faces = groups.some((o, j) => {
      if (j === k) return false
      const dx = (o.centre[0] - W / 2 + 0.5) * S - home.centre[0]
      const dz = (o.centre[1] - D / 2 + 0.5) * S - home.centre[2]
      return (r.nest.normal[0] * dx + r.nest.normal[2] * dz) / (Math.hypot(dx, dz) || 1) > 0.5
    })
    if (faces) deep.facingNests++
  }
  groups.forEach((g, k) => {
    // The homes need room to plant on their own; an intermediate volume is a stepping stone, judged by the gaps.
    if (!g.home) return
    if (deep.climberWalls[k] < SURFACE_FLOORS.climberWalls || deep.gapWalls[k] < SURFACE_FLOORS.gapWalls || deep.flatRoof[k] + deep.ledges[k] < SURFACE_FLOORS.spreader || deep.draperEdges[k] < SURFACE_FLOORS.draperEdges) failures.push('surfaces')
    if (deep.ledgeNests[k] < PER_HOME) failures.push('nests')
  })
  deep.ms = performance.now() - t0
  return { deep, failures: [...new Set(failures)] }
}

export type Plan = {
  /** What the world is made from. Minimal (the lawn) only if even the fallbacks failed. */
  start: Start
  worldSeed: number
  layoutSeed: number
  params: LayoutParams
  /** Every candidate built, in order, with what was found; the chosen one, if any. */
  candidates: Candidate[]
  chosen: Candidate | null
  /** 'layout': a hand-made layout (the row's, or the pair's); 'lawn': the lawn scenario; or null. */
  fallback: 'layout' | 'lawn' | null
  /** The path cells kept clear, for the debug view. */
  banned: number[]
  ms: number
}

/**
 * A Guided Start for a world: `params.candidates` built from the seeds (rows first, then pairs),
 * those that pass the grid's checks ranked — every row ahead of every pair, then by score — the
 * best `params.deepChecks` checked on a built world, and on past them only while no row has
 * passed; the strongest that passes kept. A Staggered Row whenever one passes; a Compact Pair if
 * none does. If nothing passes, the hand-made row, then the hand-made pair (checked the same way);
 * if even those fail, the lawn's two blocks. Bounded: at most candidates + deepChecks + 2 builds.
 * `avoid`: the previous layout's cells, when regenerating.
 */
export function planGuidedStart(o: { worldSeed: number; layoutSeed: number; landscape?: LandscapeSettings; params?: Partial<LayoutParams>; avoid?: Uint8Array }): Plan {
  const t0 = performance.now()
  const q: LayoutParams = { ...DEFAULT_PARAMS, ...o.params, weights: { ...DEFAULT_PARAMS.weights, ...o.params?.weights } }
  const land = o.landscape ?? { seed: o.worldSeed, density: 'medium' as const }
  const banned = pathCells(new Landscape(land.seed, land))
  const ban = forbidden(banned)
  const all = candidates(o.worldSeed, o.layoutSeed, q, ban, o.avoid)
  const rank = (cs: Candidate[]) => [...cs].sort((a, b) => Number(a.variant !== 'row') - Number(b.variant !== 'row') || b.scores.total - a.scores.total || a.index - b.index)
  let pool = rank(all.filter((c) => !c.failures.length))
  // Everything new was too like the last one: like it is better than nothing.
  if (!pool.length) pool = rank(all.filter((c) => c.failures.length && c.failures.every((f) => f === 'similar')))
  let chosen: Candidate | null = null
  let checked = 0
  for (const c of pool) {
    // The best few; past them only to find a pair when no row passed, and never past the bound.
    if (checked >= q.deepChecks + 2 || (checked >= q.deepChecks && (chosen || c.variant === 'row'))) break
    if (chosen && chosen.variant === 'row' && c.variant !== 'row') break
    const { deep, failures } = deepCheck(c, o.worldSeed)
    checked++
    c.deep = deep
    c.failures = [...c.failures.filter((f) => f !== 'similar'), ...failures]
    c.scores = score(c, q)
    if (!failures.length && (!chosen || (c.variant === chosen.variant && c.scores.total > chosen.scores.total))) chosen = c
  }
  let fell: Plan['fallback'] = null
  if (!chosen) {
    fell = 'lawn'
    for (const variant of ['row', 'pair'] as Variant[]) {
      const f = fallback(variant)
      const { metrics, failures } = inspect(f.clusters, f.cells, ban)
      const c: Candidate = { index: variant === 'row' ? -1 : -2, seed: 0, variant, clusters: f.clusters, cells: f.cells, roles: f.roles, metrics, deep: null, failures, scores: { composition: 0, growth: 0, habitability: 0, flexibility: 0, total: 0 } }
      if (!failures.length) {
        const d = deepCheck(c, o.worldSeed)
        c.deep = d.deep
        c.failures = d.failures
      }
      c.scores = score(c, q)
      all.push(c)
      if (!c.failures.length) {
        chosen = c
        fell = 'layout'
        break
      }
    }
  }
  const start: Start = chosen ? { record: { kind: 'guided', layoutSeed: o.layoutSeed, version: GENERATOR_VERSION, candidate: chosen.index, fallback: fell === 'layout', variant: chosen.variant }, cells: chosen.cells, roles: chosen.roles } : MINIMAL
  return { start, worldSeed: o.worldSeed, layoutSeed: o.layoutSeed, params: q, candidates: all, chosen, fallback: fell, banned, ms: performance.now() - t0 }
}

/** A fresh layout seed: any 31-bit number. */
export const newLayoutSeed = () => Math.floor(Math.random() * 2 ** 31)

// ------------------------------------------------------------ the debug view's reading of a world

export type StartReport = {
  /** The starting groups, west to east — homes and intermediate volumes: their ground cells (x + z·W), centre (grid units), blocks, height, and whether a home. */
  groups: { foot: number[]; centre: [number, number]; blocks: number; height: number; home: boolean }[]
  /** The hops between them, read off the reach graph as the world stands now (the player's blocks count). */
  hops: Hop[]
  /** Plant-only ways from home to home (layout.ts' `plantPaths`). */
  paths: number
  /** Each hop's nearest two blocks, grid cells, for the line drawn across it. */
  hopEnds: { a: [number, number]; b: [number, number] }[]
  /** Cells no layout may build on: the margin ring and the paths. */
  banned: number[]
  /** Empty ground between groups a hop apart, off the paths: where blocks can go toward a gap. */
  gapGround: number[]
  /** Wall cells a Climber likes that face a group a hop away (growth cells). */
  gapWalls: number[]
}

const banCache = new Map<string, number[]>()

/** A starting group of a world: its blocks (locked, face to face), whether it is a home, its centre (grid units). */
export type StartGroup = { blocks: Set<number>; home: boolean; centre: [number, number] }

/**
 * A world's starting groups, west to east: its locked blocks — homes' and intermediate volumes' —
 * in connected groups of one role. Read off the town, so it serves any world: Guided, Minimal, loaded.
 */
export function startGroups(town: Town): { groups: StartGroup[]; group: Int8Array } {
  const seen = new Uint8Array(W * H * D)
  const found: StartGroup[] = []
  for (let start = 0; start < seen.length; start++) {
    if (!town.locked[start] || !town.cells[start] || seen[start]) continue
    const role = town.locked[start]
    const blocks = new Set<number>()
    const stack = [start]
    seen[start] = 1
    while (stack.length) {
      const i = stack.pop()!
      blocks.add(i)
      const x = i % W
      const z = Math.floor(i / W) % D
      const y = Math.floor(i / (W * D))
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        if (!town.inBounds(x + dx, y + dy, z + dz)) continue
        const j = Town.index(x + dx, y + dy, z + dz)
        if (town.locked[j] === role && town.cells[j] && !seen[j]) {
          seen[j] = 1
          stack.push(j)
        }
      }
    }
    let cx = 0
    let cz = 0
    for (const i of blocks) {
      cx += (i % W) + 0.5
      cz += (Math.floor(i / W) % D) + 0.5
    }
    found.push({ blocks, home: role === LOCK.home, centre: [cx / blocks.size, cz / blocks.size] })
  }
  found.sort((a, b) => a.centre[0] - b.centre[0] || a.centre[1] - b.centre[1])
  const group = new Int8Array(W * H * D).fill(-1)
  found.forEach((g, k) => g.blocks.forEach((i) => (group[i] = k)))
  return { groups: found, group }
}

/** The gaps between a world's starting groups as it stands (the player's blocks are in the way of a bridge, and in no group). */
export function worldHops(game: BuildGame): Hop[] {
  const { groups, group } = startGroups(game.town)
  return hopPairs(groups.length).map(([a, b]) => hopBetween(game.town, group, groups.map((g) => g.centre), a, b))
}

/**
 * What the Debug layer draws for a world's starting architecture, read off the world itself — so it
 * works for any world, Guided, Minimal or loaded, with or without the plan that made it.
 */
export function startReport(game: BuildGame): StartReport {
  const key = JSON.stringify([game.landscape.seed, game.landscape.stream, game.landscape.paths])
  let banned = banCache.get(key)
  if (!banned) {
    banned = [...forbidden(pathCells(new Landscape(game.landscape.seed, game.landscape)))]
    banCache.set(key, banned)
  }
  const sg = startGroups(game.town)
  const groups = sg.groups.map((g) => {
    const foot = new Set<number>()
    let height = 0
    for (const i of g.blocks) {
      foot.add(i % (W * D))
      height = Math.max(height, Math.floor(i / (W * D)) + 1)
    }
    return { foot: [...foot], centre: [g.centre[0] - 0.5, g.centre[1] - 0.5] as [number, number], blocks: g.blocks.size, height, home: g.home }
  })
  const hops = hopPairs(groups.length).map(([a, b]) => hopBetween(game.town, sg.group, sg.groups.map((g) => g.centre), a, b))
  const hopEnds = hops.map((h) => {
    let best: { a: [number, number]; b: [number, number]; d: number } = { a: [0, 0], b: [0, 0], d: Infinity }
    for (const p of groups[h.a].foot)
      for (const q of groups[h.b].foot) {
        const d = Math.hypot(Math.max(0, Math.abs((p % W) - (q % W)) - 1), Math.max(0, Math.abs(Math.floor(p / W) - Math.floor(q / W)) - 1))
        if (d < best.d) best = { a: [p % W, Math.floor(p / W)], b: [q % W, Math.floor(q / W)], d }
      }
    return { a: best.a, b: best.b }
  })
  const ban = new Set(banned)
  const along = hops.filter((h) => h.b === h.a + 1)
  const dist = (c: number, k: number) => Math.min(...groups[k].foot.map((f) => Math.hypot(Math.max(0, Math.abs((f % W) - (c % W)) - 1), Math.max(0, Math.abs(Math.floor(f / W) - Math.floor(c / W)) - 1))))
  const gapGround: number[] = []
  for (let c = 0; c < W * D; c++) if (!ban.has(c) && !game.town.filled(c % W, 0, Math.floor(c / W)) && along.some((h) => dist(c, h.a) + dist(c, h.b) <= h.gap + 1)) gapGround.push(c)
  const gapWalls: number[] = []
  const b = game.building
  const suit = game.sim.world.suitability[0]
  for (let i = 0; i < game.surface.baseCount; i++) {
    if (game.surface.kind[i] !== SURFACE.wall || b.flags[i] & GLASS || suit[i] < 0.2) continue
    const at = blockOf(game, i)
    const k = at >= 0 ? sg.group[at] : -1
    if (k < 0) continue
    const facing = along.some((h) => {
      if (h.a !== k && h.b !== k) return false
      const o = h.a === k ? h.b : h.a
      const dx = groups[o].centre[0] - groups[k].centre[0]
      const dz = groups[o].centre[1] - groups[k].centre[1]
      return (b.nx[i] * dx + b.nz[i] * dz) / (Math.hypot(dx, dz) || 1) > 0.7
    })
    if (facing) gapWalls.push(i)
  }
  return { groups, hops, hopEnds, paths: plantPaths(hops, groups.length), banned, gapGround, gapWalls }
}
