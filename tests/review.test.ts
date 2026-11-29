// The final review's debug system: what it records is the simulation's own answer, recording it
// changes nothing, and the demonstration presets are the same world every time. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RECIPES, recipeGame } from '../src/architecture/specimens'
import type { BuildGame } from '../src/build/game'
import { BuildGame as Game } from '../src/build/game'
import { KINDS, Landscape, scatter, scatterTrees, type PlacementVerdict } from '../src/build/landscape'
import { buildPreset, PRESETS } from '../src/game/demoPresets'
import { tipReadout } from '../src/build/debugReadout'
import type { TipDecision } from '../src/wildform/growth'

function run(steps: number, trace: boolean, each?: (g: BuildGame, t: TipDecision[] | null) => void) {
  const g = recipeGame(RECIPES.bridge[0])
  for (let k = 0; k < steps; k++) {
    // A rebuild makes a new growth: the trace is set again on it, as the Debug layer does every frame.
    if (trace && !g.sim.growth.trace) g.sim.growth.trace = []
    g.advance(1)
    each?.(g, g.sim.growth.trace)
  }
  return g
}

test('growth trace: recording every decision grows exactly the same world', () => {
  const a = run(700, true)
  const b = run(700, false)
  assert.equal(a.sim.growth.grown, b.sim.growth.grown)
  assert.deepEqual([...a.sim.growth.depth], [...b.sim.growth.depth])
  assert.deepEqual([...a.sim.growth.mask], [...b.sim.growth.mask])
  assert.deepEqual(
    a.living.map((l) => [l.kind, l.born, l.node]),
    b.living.map((l) => [l.kind, l.born, l.node]),
  )
  assert.ok(a.living.length > 0, 'a structure formed, so the comparison covers the mutation path')
})

test('growth trace: each decision is the one advance made — best is the top score, and an entry grows there', () => {
  let entered = 0
  let checked = 0
  run(300, true, (g, trace) => {
    for (const d of trace ?? []) {
      assert.equal(d.step, g.sim.growth.step)
      // Died or idled before looking: no neighbours scored. Otherwise all eight, scored or refused.
      if (d.outcome === 'died' || d.outcome === 'idled') {
        assert.equal(d.candidates.length, 0)
        continue
      }
      assert.equal(d.candidates.length, 8, 'eight neighbours looked at, scored or refused')
      const scored = d.candidates.filter((c) => !c.refused)
      checked++
      if (!scored.length) {
        assert.equal(d.best, -1)
        continue
      }
      const top = scored.reduce((p, q) => (q.score > p.score ? q : p))
      assert.equal(d.best, top.cell, 'best is the highest score')
      // The terms add to the score, in the order advance adds them.
      for (const c of scored) {
        const t = c.terms
        assert.equal(t.suit + t.rise + t.lateral + t.straight + t.ledge - t.crowding - t.diagonal + t.jitter, c.score)
      }
      if (d.outcome === 'entered' || d.outcome === 'branched') {
        entered++
        assert.ok(g.sim.growth.has(d.species, d.best), 'the entered cell holds the species')
        assert.ok(d.bestSuit > 0.1 && Math.abs(d.chance - (0.05 + 0.95 * d.bestSuit * d.bestSuit)) < 1e-9)
      }
    }
  })
  assert.ok(checked > 100 && entered > 50, `${entered} entries of ${checked} decisions checked`)
})

test('placement recorder: the same placements with a recorder, and every one of them recorded as kept', () => {
  const L = new Landscape(5)
  for (const kind of KINDS) {
    const counts = new Map<PlacementVerdict, number>()
    const rec = (_x: number, _z: number, v: PlacementVerdict) => counts.set(v, (counts.get(v) ?? 0) + 1)
    const plain = scatter(L, kind, 'medium')
    assert.deepEqual(scatter(L, kind, 'medium', rec), plain, kind)
    assert.equal(counts.get('kept') ?? 0, plain.length, `${kind}: kept = placed`)
  }
  const counts = new Map<PlacementVerdict, number>()
  const plainTrees = scatterTrees(L, 'medium')
  assert.deepEqual(scatterTrees(L, 'medium', (_x, _z, v) => counts.set(v, (counts.get(v) ?? 0) + 1)), plainTrees)
  assert.equal(counts.get('kept'), plainTrees.length)
  assert.ok((counts.get('spacing') ?? 0) > 0 && (counts.get('path or water') ?? 0) > 0, 'the forest is refused for spacing and for the paths and water')
})

test('formations: a structure’s recorded evidence meets the rule it formed by', () => {
  const g = run(700, false)
  const l = g.living[0]
  const f = g.formations.find((x) => x.id === l.id)
  assert.ok(f && f.wall, 'a wall node keeps its evidence')
  assert.equal(f.combo, l.combo)
  assert.ok(f.wall.count >= f.wall.need && f.wall.age >= f.wall.minAge && f.wall.height >= f.wall.minHeight)
  assert.ok(f.wall.nearest >= f.wall.spacing)
  assert.equal(f.reaches, !!l.ends.to)
  if (l.matured) assert.ok((f.surfaceCells ?? 0) > 0, 'a matured structure records the surface it added')
})

test('presets: the same preset is the same world, and each is what it says', () => {
  const sig = (g: BuildGame) => JSON.stringify({ seed: g.seed, land: g.landscape.seed, cells: [...g.town.cells], step: g.sim.step, grown: g.sim.growth.grown, living: g.living.map((l) => [l.kind, l.born]), residents: g.residents.length })
  for (const p of PRESETS) {
    const a = new Game()
    const b = new Game()
    buildPreset(a, p.id)
    buildPreset(b, p.id)
    assert.equal(sig(a), sig(b), p.id)
  }
  const nav = new Game()
  buildPreset(nav, 'navigation')
  const bridge = nav.living.find((l) => l.kind === 'bridge')
  assert.ok(bridge && !bridge.matured, 'the navigation preset stops before its bridge matures')
  assert.ok(nav.residents.length >= 2, 'with residents to walk it')
  const c = new Game()
  buildPreset(c, 'candidates')
  assert.equal(c.sim.step, 40)
  const guided = new Game()
  const { plan } = buildPreset(guided, 'guided')
  assert.ok(plan && guided.start.kind === 'guided' && guided.start.layoutSeed === 3)
})

test('plant inspector: a tip traces back to its seed, and counts the layers grown from it', () => {
  const g = new Game()
  buildPreset(g, 'species-climber')
  g.sim.growth.trace = []
  for (let k = 0; k < 60; k++) g.advance(1)
  const trace = g.sim.growth.trace ?? []
  assert.ok(trace.length > 0)
  const r = tipReadout(g, trace, 0)
  assert.ok(r && r.plant, 'the tip traces back to a root')
  // Four seeds of one species: every layer belongs to one of their plants, and this one has some.
  assert.ok(r.plant.layers > 0 && r.plant.layers <= g.sim.growth.grown)
})
