// Guided Start (src/build/layout.ts, src/build/guidedStart.ts): a small neighbourhood generated for a new world —
// a Staggered Row (two homes, smaller buildings between) or a Compact Pair — checked on the grid and on a world
// built from it; and the building rules around it: no block budget, no block that joins the homes. Over many
// seeds, not one good-looking one. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BuildGame, JOIN_REFUSAL, MINIMAL, type Start } from '../src/build/game'
import { SURFACE_FLOORS, deepCheck, pathCells, planGuidedStart, startGroups, worldHops, type Plan } from '../src/build/guidedStart'
import { DEFAULT_PARAMS, FALLBACK, GENERATOR_VERSION, MARGIN, candidates, fallback, forbidden, inspect, overlapShare, plantPaths, type Variant } from '../src/build/layout'
import { Landscape, landShapeKey } from '../src/build/landscape'
import { D, H, LOCK, Town, W } from '../src/build/town'
import { TOWN_SCALE } from '../src/build/townBuilding'
import { deserializeWorld, serializeWorld } from '../src/build/worldState'
import { PER_HOME, homesOf, nestHolds } from '../src/inhabitants/homes'
import { blockSuggestion } from '../src/game/onboarding'

const WORLDS = [1, 7, 42]
/** Plans, made once: each is a few hundred milliseconds. Play's own (rows preferred), and pairs alone. */
const ROWS: Plan[] = WORLDS.flatMap((worldSeed) => [1, 2, 3, 5, 8, 13, 21, 34].map((layoutSeed) => planGuidedStart({ worldSeed, layoutSeed })))
const PAIRS: Plan[] = WORLDS.flatMap((worldSeed) => [1, 2, 3].map((layoutSeed) => planGuidedStart({ worldSeed, layoutSeed, params: { rows: 0 } })))
const all = [...ROWS, ...PAIRS]
const gameOf = (start: Start, seed: number) => new BuildGame(start, seed)
const S = TOWN_SCALE
const blank = { composition: 0, growth: 0, habitability: 0, flexibility: 0, total: 0 }

test('the same seeds give the same blocks and roles; the version and variant are recorded', () => {
  for (const [w, l, rows] of [[1, 3, 8], [42, 99, 8], [7, 5, 0]] as const) {
    const a = planGuidedStart({ worldSeed: w, layoutSeed: l, params: { rows } })
    const b = planGuidedStart({ worldSeed: w, layoutSeed: l, params: { rows } })
    assert.deepEqual(a.start.cells, b.start.cells)
    assert.deepEqual(a.start.roles, b.start.roles)
    assert.deepEqual(a.start.record, b.start.record)
    assert.ok(a.start.record.kind === 'guided' && a.start.record.version === GENERATOR_VERSION && a.start.record.variant === (rows ? 'row' : 'pair'))
  }
  assert.deepEqual(candidates(1, 5).map((c) => c.cells), candidates(1, 5).map((c) => c.cells))
})

test('different seeds give different neighbourhoods — not one design moved about', () => {
  const cells = ROWS.map((p) => p.start.cells!)
  const shares: number[] = []
  for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) shares.push(overlapShare(cells[i], cells[j]))
  shares.sort((a, b) => a - b)
  assert.ok(shares[shares.length >> 1] < 0.6, `median overlap ${shares[shares.length >> 1].toFixed(2)}`)
  assert.equal(shares.filter((s) => s > 0.999).length, 0, 'no two identical')
  const tallWest = ROWS.filter((p) => p.chosen!.clusters[0].archetype === 'vertical').length
  assert.ok(tallWest > 0 && tallWest < ROWS.length, `tall home west in ${tallWest} of ${ROWS.length}`)
  assert.ok(new Set(ROWS.map((p) => p.chosen!.metrics.modules.join('/'))).size >= 3, 'module counts')
  assert.ok(new Set(ROWS.map((p) => p.chosen!.clusters[0].modules[0].colour)).size >= 3, 'stones')
  const stilts = ROWS.filter((p) => p.chosen!.clusters.some((g) => !g.home && g.modules.some((m) => m.role === 'stilt'))).length
  assert.ok(stilts > 0 && stilts < ROWS.length, `stilts in ${stilts}`)
})

test('Play gets a Staggered Row; a Compact Pair when asked; every one passed every check, quickly enough to regenerate', () => {
  for (const p of all) {
    assert.ok(p.chosen, `world ${p.worldSeed} layout ${p.layoutSeed}`)
    assert.equal(p.fallback, null)
    assert.deepEqual(p.chosen!.failures, [])
    assert.ok(p.chosen!.deep, 'checked on a built world')
    assert.ok(p.candidates.length <= DEFAULT_PARAMS.candidates + 2)
    assert.ok(p.candidates.filter((c) => c.deep).length <= DEFAULT_PARAMS.deepChecks + 2)
  }
  for (const p of ROWS) assert.equal(p.chosen!.variant, 'row')
  for (const p of PAIRS) assert.equal(p.chosen!.variant, 'pair')
  const ms = all.map((p) => p.ms).sort((a, b) => a - b)
  assert.ok(ms[ms.length >> 1] < 2000, `median ${ms[ms.length >> 1].toFixed(0)} ms`)
})

test('compact: a row spans most of the clearing’s width but stays inside it; a pair is narrower', () => {
  for (const p of ROWS) assert.ok(p.chosen!.metrics.span[0] <= W - 2 * MARGIN && p.chosen!.metrics.span[1] <= 10, `span ${p.chosen!.metrics.span}`)
  for (const p of PAIRS) assert.ok(p.chosen!.metrics.span[0] <= 10, `span ${p.chosen!.metrics.span}`)
})

test('separate, and a plant-only way across: every group its own building, every gap at least two, a chain of strong gaps home to home', () => {
  for (const p of all) {
    const g = gameOf(p.start, p.worldSeed)
    const { groups } = startGroups(g.town)
    assert.equal(groups.length, p.chosen!.clusters.length)
    assert.equal(groups.filter((x) => x.home).length, 2)
    assert.ok(groups[0].home && groups[groups.length - 1].home, 'the homes at either end')
    const masses = g.town.masses()
    assert.equal(new Set(groups.map((x) => masses[Math.min(...x.blocks)])).size, groups.length, 'nothing touching')
    assert.equal(g.living.length, 0)
    assert.equal(g.joined, false)
    assert.equal(g.mergedByBlocks, false)
    const hops = worldHops(g)
    assert.ok(hops.every((h) => h.gap >= 2), `gaps ${hops.map((h) => h.gap.toFixed(1))}`)
    assert.ok(plantPaths(hops, groups.length) >= 1, `strengths ${hops.map((h) => h.strength)}`)
    // The plan's reading and the built world's agree.
    assert.deepEqual(hops.map((h) => h.strength), p.chosen!.metrics.hops.map((h) => h.strength))
  }
})

test('the buildings between are nobody’s home: no nests, no residents, but locked like the homes', () => {
  for (const p of ROWS.slice(0, 8)) {
    const g = gameOf(p.start, p.worldSeed)
    assert.equal(homesOf(g.town).length, 2)
    assert.equal(g.residents.length, 2 * PER_HOME)
    const { groups } = startGroups(g.town)
    for (const x of groups.filter((y) => !y.home)) {
      for (const i of x.blocks) assert.equal(g.town.locked[i], LOCK.intermediate)
      const i = Math.min(...x.blocks)
      assert.equal(g.edit(i % W, Math.floor(i / (W * D)), Math.floor(i / W) % D, 0), false, 'not removable')
    }
  }
})

test('modules don’t overlap, nothing floats on its own, every block is inside the clearing and off the paths', () => {
  for (const p of all) {
    const c = p.chosen!
    const cells = c.cells
    const t = new Town()
    t.cells.set(cells)
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue
      const x = i % W
      const z = Math.floor(i / W) % D
      const y = Math.floor(i / (W * D))
      assert.ok(x >= MARGIN && z >= MARGIN && x < W - MARGIN && z < D - MARGIN && y < H, `block ${x},${y},${z}`)
      if (y > 0 && !cells[i - W * D]) assert.ok([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => t.filled(x + dx, y, z + dz) && t.filled(x + dx, y - 1, z + dz)), `block ${x},${y},${z} floats`)
    }
    const paths = new Set(pathCells(new Landscape(p.worldSeed)))
    for (let i = 0; i < W * D; i++) if (cells[i]) assert.ok(!paths.has(i), `a block on a path at ${i % W},${Math.floor(i / W)}`)
    for (const g of c.clusters)
      for (const [a, b] of g.modules.flatMap((m, i) => g.modules.slice(i + 1).map((n) => [m, n] as const))) {
        const shared = a.x0 < b.x0 + b.w && b.x0 < a.x0 + a.w && a.z0 < b.z0 + b.d && b.z0 < a.z0 + a.d
        const onPrimary = [a.role, b.role].includes('primary') && [a.role, b.role].some((r) => r === 'setback' || r === 'accent')
        assert.ok(!shared || onPrimary, `${a.role} and ${b.role} overlap`)
      }
    c.clusters.forEach((g, k) => assert.ok(g.home ? c.metrics.modules[k] >= 3 && c.metrics.modules[k] <= 6 : c.metrics.modules[k] <= 4, `modules ${c.metrics.modules}`))
    // The tower the tallest; nothing between taller than either home.
    const tall = c.clusters.findIndex((g) => g.archetype === 'vertical')
    assert.ok(c.metrics.heights.every((h, k) => k === tall || h < c.metrics.heights[tall]), `heights ${c.metrics.heights}`)
    const homeMin = Math.min(...c.clusters.map((g, k) => (g.home ? c.metrics.heights[k] : Infinity)))
    c.clusters.forEach((g, k) => !g.home && assert.ok(c.metrics.heights[k] <= homeMin, `heights ${c.metrics.heights}`))
  }
})

test('each home has places to plant, as the plants’ own rules count them', () => {
  for (const p of all) {
    const d = p.chosen!.deep!
    p.chosen!.clusters.forEach((g, k) => {
      if (!g.home) return
      assert.ok(d.climberWalls[k] >= SURFACE_FLOORS.climberWalls)
      assert.ok(d.gapWalls[k] >= SURFACE_FLOORS.gapWalls)
      assert.ok(d.flatRoof[k] + d.ledges[k] >= SURFACE_FLOORS.spreader)
      assert.ok(d.draperEdges[k] >= SURFACE_FLOORS.draperEdges)
    })
  }
})

test('nests: two per home, on a ledge of its own building, open, and the same after a save and load', () => {
  for (const p of [...ROWS.slice(0, 5), ...PAIRS.slice(0, 2)]) {
    const g = gameOf(p.start, p.worldSeed)
    const homes = homesOf(g.town)
    for (const h of homes) {
      const mine = g.residents.filter((r) => r.home === h.id)
      assert.equal(mine.length, PER_HOME)
      for (const r of mine) {
        assert.ok(r.nest.pos[1] > 0.5, 'on a ledge, not the lawn')
        assert.ok(nestHolds(g, r.nest, homes), 'its room is open and its wall is its home’s')
        const [x, y, z] = [Math.floor(r.nest.pos[0] / S + W / 2), Math.floor((r.nest.pos[1] + 0.2) / S), Math.floor(r.nest.pos[2] / S + D / 2)]
        assert.equal(g.town.filled(x, y, z), false, 'not inside a block')
      }
    }
    const w = serializeWorld(g)
    const back = new BuildGame()
    back.load(deserializeWorld(w.head, w.body))
    assert.deepEqual(back.residents, g.residents)
  }
})

/** Cells, ground first, that take a block without joining the homes: for filling a world up. */
const freeCells = (g: BuildGame) => {
  const out: [number, number, number][] = []
  for (let y = 0; y < 3; y++) for (let z = MARGIN; z < D - MARGIN; z++) for (let x = MARGIN; x < W - MARGIN; x++) if (!g.town.filled(x, y, z) && (y === 0 || g.town.filled(x, y - 1, z))) out.push([x, y, z])
  return out
}

test('no budget: far more than thirty blocks place, each refunded when removed; the starting buildings stay', () => {
  const p = ROWS[0]
  const g = gameOf(p.start, p.worldSeed)
  const first = g.town.cells.findIndex((v) => v > 0)
  const [fx, fy, fz] = [first % W, Math.floor(first / (W * D)), Math.floor(first / W) % D]
  assert.equal(g.town.owner(fx, fy, fz), 'start')
  assert.equal(g.edit(fx, fy, fz, 0), false, 'a starting block can’t be removed')
  let placed = 0
  for (const c of freeCells(g)) {
    if (placed >= 80) break
    if (g.edit(...c, 1)) placed++
  }
  assert.equal(placed, 80, 'eighty placed, none refused for a count')
  assert.equal(g.town.placed(), 80)
  assert.equal(g.mergedByBlocks, false, 'and still never two homes made one')
  // Removing works as ever.
  const mine = g.town.cells.findIndex((v, i) => v > 0 && !g.town.locked[i])
  assert.equal(g.edit(mine % W, Math.floor(mine / (W * D)), Math.floor(mine / W) % D, 0), true)
  assert.equal(g.town.placed(), 79)
  g.restart()
  assert.equal(g.town.placed(), 0)
  assert.deepEqual(g.town.cells, p.start.cells)
})

test('no shortcut: a block that would join the two homes isn’t placed, and says why — through a building between too', () => {
  for (const p of [ROWS[1], PAIRS[0], { start: MINIMAL, worldSeed: 1 }]) {
    const g = gameOf(p.start, p.worldSeed)
    const homes = homesOf(g.town)
    // A ground path from the west home to the east, block by block: every block placed until one would join them.
    const a = [...homes[0].blocks].filter((i) => i < W * D)
    const b = [...homes[1].blocks].filter((i) => i < W * D)
    const md = (i: number, j: number) => Math.abs((i % W) - (j % W)) + Math.abs(Math.floor(i / W) - Math.floor(j / W))
    let best = [a[0], b[0]]
    for (const i of a) for (const j of b) if (md(i, j) < md(best[0], best[1])) best = [i, j]
    let x = best[0] % W, z = Math.floor(best[0] / W)
    const tx = best[1] % W, tz = Math.floor(best[1] / W)
    let refused = 0
    while (x !== tx || z !== tz) {
      if (x !== tx) x += Math.sign(tx - x)
      else z += Math.sign(tz - z)
      if (g.town.filled(x, 0, z)) continue
      if (!g.edit(x, 0, z, 1)) {
        refused++
        assert.equal(g.refusal, JOIN_REFUSAL)
        assert.equal(g.wouldJoinHomes(x, 0, z), true, 'the ghost would have shown it red')
      }
    }
    assert.ok(refused >= 1, `world ${p.worldSeed}: the joining block was refused`)
    assert.equal(g.mergedByBlocks, false)
    assert.equal(g.joined, false)
    assert.equal(g.goalComplete, false)
  }
})

test('the build step suggests a block on the weakest gap, that the game takes, clear of the nests', () => {
  for (const p of [...ROWS.slice(0, 8), ...PAIRS.slice(0, 2), { start: MINIMAL, worldSeed: 1 }]) {
    const g = gameOf(p.start, p.worldSeed)
    const at = blockSuggestion(g)
    assert.ok(at, `world ${p.worldSeed}`)
    const [x, y, z] = at!
    assert.equal(y, 0)
    assert.equal(g.town.filled(x, y, z), false)
    const { groups } = startGroups(g.town)
    const hops = worldHops(g).filter((h) => h.b === h.a + 1)
    const rank = { closed: 0, weak: 1, strong: 2 }
    const weakest = [...hops].sort((p2, q) => rank[p2.strength] - rank[q.strength] || p2.faces - q.faces || q.gap - p2.gap)[0]
    const touching = groups.findIndex((h) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => h.blocks.has(Town.index(x + dx, 0, z + dz))))
    assert.ok(touching === weakest.a || touching === weakest.b, `against group ${touching}, the weakest gap is ${weakest.a}–${weakest.b}`)
    const before = g.residents.map((r) => r.nest.pos.join())
    assert.equal(g.edit(x, y, z, 1), true, 'the game takes it')
    assert.deepEqual(g.residents.map((r) => r.nest.pos.join()), before, 'no nest moved')
  }
})

test('setup: another layout keeps the terrain, and is refused once anything has happened', () => {
  const g = gameOf(MINIMAL, 7)
  g.newWorld(7)
  const land = landShapeKey(g.landscape)
  const seed = g.seed
  const changes = g.changes
  const a = planGuidedStart({ worldSeed: g.seed, layoutSeed: 1, landscape: g.landscape })
  assert.equal(g.setStart(a.start), true)
  const b = planGuidedStart({ worldSeed: g.seed, layoutSeed: 2, landscape: g.landscape, avoid: a.chosen!.cells })
  assert.equal(g.setStart(b.start), true)
  assert.deepEqual(g.town.cells, b.start.cells)
  assert.equal(g.seed, seed)
  assert.equal(landShapeKey(g.landscape), land)
  assert.equal(g.changes, changes, 'an untouched world swapped for another is not an unsaved change')
  assert.ok(overlapShare(a.start.cells!, b.start.cells!) <= 0.7, 'regenerating passes over a near copy')
  const cell = g.building.ground.find((c) => g.plant(0, c))
  assert.ok(cell !== undefined)
  assert.equal(g.setStart(a.start), false)
})

test('save and load: the generated buildings and their roles, forty of the player’s blocks and the variant come back, never regenerated', () => {
  const p = ROWS[3]
  const g = gameOf(p.start, p.worldSeed)
  let placed = 0
  for (const c of freeCells(g)) {
    if (placed >= 40) break
    if (g.edit(...c, 2)) placed++
  }
  g.plant(0, g.building.ground[0])
  g.advance(40)
  const w = serializeWorld(g)
  const back = new BuildGame()
  back.load(deserializeWorld(w.head, w.body))
  assert.deepEqual(back.town.cells, g.town.cells)
  assert.deepEqual(back.town.locked, g.town.locked)
  assert.ok([...back.town.locked].includes(LOCK.intermediate), 'the buildings between kept their role')
  assert.deepEqual(back.start, g.start)
  assert.ok(back.start.kind === 'guided' && back.start.variant === 'row')
  assert.equal(back.town.placed(), 40)
  assert.equal(back.sim.step, g.sim.step)
  assert.equal(homesOf(back.town).length, 2)
  assert.equal(back.setStart(p.start), false)
})

test('a world saved before Guided Start loads as the lawn’s; its goal and its blocks as before', () => {
  const g = new BuildGame()
  g.newWorld(5)
  const w = serializeWorld(g)
  const body = JSON.parse(w.body)
  delete body.start
  const back = new BuildGame()
  back.load(deserializeWorld(w.head, JSON.stringify(body)))
  assert.deepEqual(back.start, { kind: 'minimal' })
  assert.deepEqual(back.town.cells, g.town.cells)
  assert.equal(homesOf(back.town).length, 2)
  assert.equal(back.mergedByBlocks, false)
  // A row of blocks between the lawn's buildings stops one short of joining them.
  for (let x = 3; x <= 10; x++) back.edit(x, 0, 6, 1)
  assert.equal(back.mergedByBlocks, false)
  assert.equal(back.town.placed(), 7)
})

test('nothing passes: the hand-made row, then the hand-made pair, then the lawn — bounded, never a loop', () => {
  for (const variant of ['row', 'pair'] as Variant[])
    for (const w of WORLDS) {
      const f = fallback(variant)
      const { metrics, failures } = inspect(f.clusters, f.cells, forbidden(pathCells(new Landscape(w))))
      assert.deepEqual(failures, [], `${variant}, world ${w}`)
      assert.deepEqual(deepCheck({ index: -1, seed: 0, variant, clusters: f.clusters, cells: f.cells, roles: f.roles, metrics, deep: null, failures: [], scores: blank }, w).failures, [], `${variant}, world ${w}`)
    }
  const few = planGuidedStart({ worldSeed: 1, layoutSeed: 1, params: { candidates: 0 } })
  assert.equal(few.fallback, 'layout')
  assert.ok(few.start.record.kind === 'guided' && few.start.record.fallback && few.start.record.variant === 'row')
  // Both hand-made layouts broken (each group on top of the next): the lawn, in bounded time.
  const saved = JSON.parse(JSON.stringify(FALLBACK))
  FALLBACK.row.mid = [...FALLBACK.row.west] as [number, number]
  FALLBACK.pair.east = [...FALLBACK.pair.west] as [number, number]
  try {
    const t0 = performance.now()
    const p = planGuidedStart({ worldSeed: 1, layoutSeed: 1, params: { candidates: 0 } })
    assert.equal(p.chosen, null)
    assert.equal(p.fallback, 'lawn')
    assert.deepEqual(p.start, MINIMAL)
    assert.ok(performance.now() - t0 < 5000)
  } finally {
    Object.assign(FALLBACK.row, saved.row)
    Object.assign(FALLBACK.pair, saved.pair)
  }
})
