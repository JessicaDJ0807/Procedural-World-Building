// Where a capture's developed world is sown: the Architecture page's recipe rule (specimens.ts —
// a Climber and a Spreader side by side, twice, at the foot of a face) applied to every wall foot
// that faces another building across a gap of at most `reach` blocks. Only the *conditions*: the
// cells are handed to BuildGame.plant, exactly as a click would, and everything after is advance().
import type { BuildGame } from '../../src/build/game'

export type Sowing = { cell: number; species: number }

const gridOf = (g: BuildGame, c: number) => {
  const b = g.building
  return [Math.floor(b.px[c] / 3 + 7), Math.floor(b.pz[c] / 3 + 7)]
}

/** Wall feet facing another block within `reach` blocks, grouped by wall (block column + facing). */
export function facingFeet(g: BuildGame, reach = 5, outer = false) {
  const b = g.building
  const walls = new Map<string, { cells: number[]; gap: number }>()
  for (const c of b.ground) {
    const nx = Math.round(b.nx[c]), nz = Math.round(b.nz[c])
    if (nx === 0 && nz === 0) continue
    const [gx, gz] = gridOf(g, c)
    let gap = 0
    for (let k = 1; k <= reach + 1; k++) {
      const x = gx + nx * k, z = gz + nz * k
      if (x < 0 || z < 0 || x >= 14 || z >= 14) break
      let hit = false
      for (let y = 0; y < 8; y++) if (g.town.filled(x, y, z)) hit = true
      if (hit) {
        gap = k - 1 || -1
        break
      }
      if (k === reach + 1) gap = 0
    }
    // gap 0: nothing within reach — an outer wall, sown only when `outer` asks for a greener town.
    if (gap < 0) continue
    if (gap === 0 && !outer) continue
    if (gap > reach) continue
    const key = `${gx},${gz},${nx},${nz}`
    const w = walls.get(key) ?? { cells: [], gap }
    w.cells.push(c)
    walls.set(key, w)
  }
  return walls
}

/** Per facing wall, a Climber + Spreader pair twice (recipe positions 0, 1, 6, 7 along the foot); `every` thins the walls. */
export function sowFacing(g: BuildGame, { reach = 5, every = 1, offset = 0, outer = false } = {}): Sowing[] {
  const b = g.building
  const out: Sowing[] = []
  const walls = [...facingFeet(g, reach, outer).entries()].sort((p, q) => (p[0] < q[0] ? -1 : 1))
  walls.forEach(([, w], i) => {
    if ((i + offset) % every) return
    const cs = w.cells.slice().sort((p, q) => b.px[p] + b.pz[p] - (b.px[q] + b.pz[q]))
    ;[0, 1, 6, 7].forEach((k, j) => {
      if (cs[k] !== undefined) out.push({ cell: cs[k], species: j % 2 })
    })
  })
  return out
}

/**
 * One Climber's stage for a growth clip: of the outer walls' feet (nothing across within 5 blocks,
 * so the plant has the frame to itself), not glass or a frame, in sun, the one whose Climber grows
 * tallest in `steps` — tried, as onboarding's firstSpot tries, by planting it on a fresh copy of
 * the world and running the real advance(). Suitability alone doesn't say: firstSpot's notes found
 * twin cells of equal suitability where one grew 174 cells and the other none.
 */
export function climberStage(g: BuildGame, copy: () => BuildGame, { steps = 600, tries = 10 } = {}) {
  const b = g.building
  const sun = g.sim.world.sun
  const walls = [...facingFeet(g, 5, true).values()].filter((w) => w.gap === 0)
  const picks = walls
    .map((w) => {
      const cs = w.cells.filter((c) => !(b.flags[c] & (1 | 4))).sort((p, q) => sun[q] - sun[p])
      return cs[0]
    })
    .filter((c) => c !== undefined && sun[c] > 0.3)
    .sort((p, q) => sun[q] - sun[p])
    .slice(0, tries)
  let best: { cell: number; grown: number; top: number; sun: number } | null = null
  const tried = []
  for (const cell of picks) {
    const t = copy()
    if (!t.plant(0, cell)) continue
    t.advance(steps)
    let top = 0
    const grown = t.sim.growth.grownBy[0]
    // The world was bare before this seed, so any cell with a plant on it is this Climber's.
    const depth = t.sim.growth.depth
    for (let c = 0; c < depth.length; c++) if (depth[c]) top = Math.max(top, t.building.py[c])
    const r = { cell, grown, top: Math.round(top * 10) / 10, sun: Math.round(sun[cell] * 100) / 100 }
    tried.push(r)
    if (!best || r.top * 100 + r.grown > best.top * 100 + best.grown) best = r
  }
  return { best, tried }
}
