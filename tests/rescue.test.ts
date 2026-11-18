// Player-assisted rescue: a fallen inhabitant, a Spreader planted on the lawn,
// and the way home it may (or may not) grow. Tested in the studio's own
// scenes — real games, real growth, real navigation. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RESCUES, StudioSim } from '../src/inhabitants/scenarios'
import { audit, land, spawn } from '../src/inhabitants/agent'
import { GROUND_MAT, GROUND_MATURE, navFromGame } from '../src/inhabitants/nav'
import { giveCheck, planRescue, rescueStatus } from '../src/inhabitants/rescue'
import { blockedBy, groundY, MAX_REACH } from '../src/build/rescue'
import { SURFACE } from '../src/build/surfaces'
import { recipeGame } from '../src/architecture/specimens'
import { deserializeWorld, serializeWorld } from '../src/build/worldState'
import type { BuildGame } from '../src/build/game'

const scene = (id: string) => new StudioSim(RESCUES.find((s) => s.id === id)!)
/** Runs a scene, pressing Give Plant for the listed inhabitants as soon as each is stranded on the lawn. */
const run = (sim: StudioSim, seconds: number, give: number[] = [], each?: () => void) => {
  const given = new Set<number>()
  for (let t = 0; t < seconds; t += 0.1) {
    sim.update(0.1)
    each?.()
    for (const a of sim.agents)
      if (give.includes(a.id) && !given.has(a.id) && a.fallen && a.behavior === 'stranded') {
        assert.ok(sim.give(a).ok, `#${a.id} could be given a plant`)
        given.add(a.id)
      }
  }
}
const groundGrown = (game: BuildGame) => [...game.groundCells.values()].filter((c) => game.sim.growth.depth[c] > 0).length

test('A: a plant grows across the gap, joins the growth at the wall’s foot, and it walks home', () => {
  const invalid = audit.invalid
  const sim = scene('rescue-gap')
  const a = sim.agents[0]
  const states: string[] = []
  let arrived: number[] | null = null
  run(sim, 60, [1], () => {
    if (states[states.length - 1] !== a.behavior) {
      // Where it was the moment it arrived: after that it goes back to its own life.
      if (a.behavior === 'idle' && states[states.length - 1] === 'travelling' && !arrived) arrived = [...a.pos]
      states.push(a.behavior)
    }
  })
  assert.deepEqual(states.slice(0, 6), ['recovering', 'stranded', 'planting', 'waiting', 'travelling', 'idle'])
  assert.ok(!a.fallen && a.cell >= 0 && sim.nav.walkable[a.cell], 'back on the walkable graph')
  // On the building, near where it fell from.
  const home = sim.homes.get(1)!
  assert.ok(arrived && Math.hypot(arrived[0] - home[0], arrived[1] - home[1], arrived[2] - home[2]) < 1.6, 'home again')
  // Walked, not moved: the whole way over walkable cells, at walking speed.
  assert.ok(a.walked > 9, `walked ${a.walked.toFixed(1)} units`)
  assert.equal(audit.invalid, invalid)
  // One rescue seed, counted apart from the player's own plantings (the recipe's four).
  assert.equal(sim.game.rescues.length, 1)
  assert.deepEqual(sim.game.seeds, [2, 2, 0])
})

test('bare lawn is never walkable; ground growth only once it is mature mat', () => {
  const sim = scene('rescue-gap')
  run(sim, 2, [1])
  const game = sim.game
  const nav = navFromGame(game)
  // The ground patch exists only where a rescue put it, and none of its bare cells is walkable.
  assert.ok(game.groundCells.size > 100)
  for (const c of game.groundCells.values()) if (!game.sim.growth.depth[c]) assert.equal(nav.walkable[c], 0)
  // Every walkable ground cell is old enough and part of a mat.
  run(sim, 6)
  const later = navFromGame(sim.game)
  let walkable = 0
  for (const c of sim.game.groundCells.values()) {
    if (!later.walkable[c]) continue
    walkable++
    assert.ok(sim.game.sim.step - sim.game.sim.growth.bornAt(1, c) >= GROUND_MATURE)
    let grown = 0
    for (let k = 0; k < 8; k++) {
      const n = sim.game.building.neighbours[c * 8 + k]
      if (n >= 0 && sim.game.sim.growth.depth[n]) grown++
    }
    assert.ok(grown >= GROUND_MAT)
  }
  assert.ok(walkable > 0)
  // Grown but too young: present, not walkable.
  const young = [...sim.game.groundCells.values()].filter((c) => sim.game.sim.growth.depth[c] && sim.game.sim.step - sim.game.sim.growth.bornAt(1, c) < GROUND_MATURE)
  for (const c of young) assert.equal(later.walkable[c], 0)
})

test('touching is not joining: a mat against a bare wall makes no way; a way exists only where both ends of a stitch are walkable', () => {
  // A strip laid by hand toward Scene B's plinth (bare: built after the growth), not planned —
  // the planner would never aim at a wall with nothing growing at its foot.
  const sim = scene('rescue-elevated')
  const g = sim.game
  const at = (x: number, z: number): [number, number, number] => [x, groundY(x, z), z]
  const r = g.giveRescue({ inhabitant: 1, origin: at(-1.5, 6.5), seed: at(-1.375, 6.625), target: at(-1.5, 3.15), home: null, route: [] })
  assert.ok(r)
  g.advance(400)
  const nav = navFromGame(g)
  const b = g.building
  let touching = 0
  let ways = 0
  for (const c of g.groundCells.values()) {
    if (!nav.walkable[c]) continue
    for (let k = 0; k < 8; k++) {
      const n = b.neighbours[c * 8 + k]
      if (n < 0 || g.surface.kind[n] === SURFACE.ground) continue
      if (nav.walkable[n]) ways++
      else touching++
    }
  }
  assert.ok(touching > 0, 'a walkable mat lies against the bare wall, stitched to it')
  const s = rescueStatus(g, nav, r!)
  assert.ok(s.left < 0.6, `it got there (${s.left.toFixed(2)} from the wall)`)
  // Connected exactly when some stitch has walkable cells at both ends — never on contact alone.
  assert.equal(s.state === 'connected', ways > 0, `${ways} walkable joins, state ${s.state}`)
})

test('B: growth that starts up the wall can’t be reached from the lawn — refused, with the reason', () => {
  const sim = scene('rescue-elevated')
  run(sim, 2)
  const a = sim.agents[0]
  assert.equal(a.behavior, 'stranded')
  const plan = giveCheck(sim.game, sim.nav, a)
  assert.ok(!plan.ok)
  assert.match(plan.reason, /starts [\d.]+ units up the wall/)
  assert.ok(plan.elevated.length > 0 && plan.candidates.length === 0)
  const before = sim.game.rescues.length
  assert.ok(!sim.give(a).ok)
  assert.equal(sim.game.rescues.length, before, 'nothing planted, nothing counted')
})

test('C: the way across the lawn goes round what stands on it, within its reach, and the plant follows it', () => {
  const sim = scene('rescue-obstacle')
  run(sim, 2)
  const a = sim.agents[0]
  const plan = giveCheck(sim.game, sim.nav, a)
  assert.ok(plan.ok)
  const blocked = blockedBy(sim.game.building.volumes)
  for (const [i, j] of plan.route) assert.ok(!blocked(i, j), 'never through a block')
  assert.ok(plan.length <= MAX_REACH && plan.length > Math.hypot(a.pos[0] - plan.target[0], a.pos[2] - plan.target[2]) + 0.5, `round, not through: ${plan.length.toFixed(1)}`)
  sim.give(a)
  // Its ground never under a block, and never more than its strip.
  for (const c of sim.game.groundCells.values()) assert.ok(!blocked(Math.floor(sim.game.building.px[c] / 0.25), Math.floor(sim.game.building.pz[c] / 0.25)))
  // How long varies with the step it was planted at (the growth's random stream): 45–70 s at the
  // studio's 10 steps a second in the runs measured. Given two minutes, it gets home.
  run(sim, 120)
  assert.ok(!a.fallen && a.cell >= 0 && sim.nav.walkable[a.cell], 'home, over the mat')
})

test('out of reach: nothing grows to the ground within its reach — refused', () => {
  const g = recipeGame(RESCUES[0].recipe)
  g.advance(900)
  const nav = navFromGame(g)
  const far: [number, number, number] = [-1.5, groundY(-1.5, 17), 17]
  const plan = planRescue(g, nav, far, null)
  assert.ok(!plan.ok)
  assert.match(plan.reason, /within 12 units/)
})

test('rescue growth stays: after it is home, the mat is still there, and the way stays open', () => {
  const sim = scene('rescue-gap')
  run(sim, 60, [1])
  const grown = groundGrown(sim.game)
  assert.ok(grown > 150)
  run(sim, 10)
  assert.ok(groundGrown(sim.game) >= grown * 0.9)
  assert.equal(rescueStatus(sim.game, sim.nav, sim.game.rescues[0]).state, 'connected')
})

test('E: one plant can bring two home — the second walks the first one’s mat, no seed of its own', () => {
  const sim = scene('rescue-two')
  run(sim, 60, [1])
  assert.equal(sim.game.rescues.length, 1)
  for (const a of sim.agents) {
    assert.ok(!a.fallen, `#${a.id} got up off the lawn`)
    assert.ok(a.log.some((l) => l.text.startsWith('Goal: Return')), `#${a.id} went home`)
  }
})

test('E: two plants given are two rescues, one seed each; asking twice charges nothing more', () => {
  const sim = scene('rescue-two')
  run(sim, 2)
  const [a, b] = sim.agents
  assert.ok(sim.give(a).ok)
  assert.ok(!sim.give(a).ok, 'a second press while its plant grows is refused')
  assert.ok(sim.give(b).ok)
  assert.equal(sim.game.rescues.length, 2)
  // Their strips overlap: one set of ground cells, never two in one place.
  const keys = new Set<string>()
  for (const c of sim.game.groundCells.values()) {
    const k = `${sim.game.building.px[c].toFixed(3)},${sim.game.building.pz[c].toFixed(3)}`
    assert.ok(!keys.has(k))
    keys.add(k)
  }
})

test('D: winter stalls the plant — failed, stranded again — and spring can pick it up again', () => {
  const sim = scene('rescue-winter')
  const a = sim.agents[0]
  run(sim, 80, [1])
  assert.ok(sim.wintered)
  assert.equal(a.behavior, 'stranded')
  assert.ok(a.fallen && a.rescue < 0)
  const r = sim.game.rescues[0]
  assert.equal(rescueStatus(sim.game, sim.nav, r).state, 'failed')
  assert.match(a.why, /cold/)
  // Spring: the mat grows again — not rescued on a timer, rescued if the growth gets there.
  sim.setWeather(0, false)
  run(sim, 90)
  const s = rescueStatus(sim.game, sim.nav, r)
  assert.ok(s.state === 'connected' || s.state === 'growing', s.state)
  if (s.state === 'connected') assert.ok(!a.fallen, 'connected under it: it went home')
})

test('save and load: an unfinished rescue resumes as it would have; a finished one stays finished', () => {
  // Unfinished: saved a few seconds after planting, loaded into a fresh game, run on.
  const a1 = scene('rescue-gap')
  run(a1, 4, [1])
  const { head, body } = serializeWorld(a1.game)
  const b1 = recipeGame(RESCUES[0].recipe)
  b1.load(deserializeWorld(head, body))
  assert.deepEqual(b1.rescues, a1.game.rescues)
  assert.equal(b1.groundCells.size, a1.game.groundCells.size)
  assert.equal(groundGrown(b1), groundGrown(a1.game), 'its ground and every cell grown on it, as saved')
  // Consistent: the same save, loaded twice, plays out the same — growth and outcome. (Not
  // necessarily as the original went on: loading restarts the growth's random stream at the
  // saved step, as every rebuild does — true of every saved world, rescue or none; build.md.)
  const c1 = recipeGame(RESCUES[0].recipe)
  c1.load(deserializeWorld(head, body))
  b1.advance(150)
  c1.advance(150)
  assert.deepEqual([...b1.sim.growth.depth], [...c1.sim.growth.depth])
  assert.equal(rescueStatus(b1, navFromGame(b1), b1.rescues[0]).state, rescueStatus(c1, navFromGame(c1), c1.rescues[0]).state)
  // The studio's reload: the one waiting on its plant comes back where it landed, still waiting.
  const a2 = scene('rescue-gap')
  run(a2, 4, [1])
  a2.reload()
  const w = a2.agents[0]
  assert.ok(w.fallen && w.rescue === 1, `back on the lawn, its rescue still its own (${w.behavior}, rescue ${w.rescue})`)
  run(a2, 60)
  assert.ok(!a2.agents[0].fallen && a2.agents[0].log.some((l) => l.text.startsWith('Goal: Return')), 'and it still gets home')
  // Finished: a world saved after the return keeps its rescue and its mat.
  const done = scene('rescue-gap')
  run(done, 60, [1])
  const saved = serializeWorld(done.game)
  const back = recipeGame(RESCUES[0].recipe)
  back.load(deserializeWorld(saved.head, saved.body))
  assert.equal(rescueStatus(back, navFromGame(back), back.rescues[0]).state, 'connected')
  // An older save, without rescues, loads as before.
  const old = JSON.parse(saved.body)
  delete old.rescues
  const plain = recipeGame(RESCUES[0].recipe)
  plain.load(deserializeWorld(saved.head, JSON.stringify(old)))
  assert.equal(plain.rescues.length, 0)
  assert.equal(plain.groundCells.size, 0)
})

test('a world without a rescue is untouched: no ground, the growth as it always was', () => {
  const a = recipeGame(RESCUES[0].recipe)
  const b = recipeGame(RESCUES[0].recipe)
  a.advance(500)
  b.advance(500)
  assert.equal(a.groundCells.size, 0)
  assert.equal(a.sim.growth.ground, null)
  assert.deepEqual([...a.sim.growth.depth], [...b.sim.growth.depth])
  // And building on a rescued world still works: a block placed, structures still forming.
  const sim = scene('rescue-gap')
  run(sim, 30, [1])
  assert.ok(sim.game.edit(9, 0, 9, 1))
  assert.ok(sim.game.rescues.length === 1 && sim.game.groundCells.size > 0)
  assert.ok(sim.game.living.length > 0, 'structures still there')
})

test('the same rescue, twice: the same growth, the same outcome', () => {
  const a = scene('rescue-gap')
  const b = scene('rescue-gap')
  run(a, 20, [1])
  run(b, 20, [1])
  assert.equal(groundGrown(a.game), groundGrown(b.game))
  assert.equal(a.agents[0].behavior, b.agents[0].behavior)
  // A fallen one that lands within a step of walkable growth is simply connected: no rescue needed.
  const g = recipeGame(RESCUES[0].recipe)
  g.advance(900)
  const nav = navFromGame(g)
  const bb = g.building
  let foot = -1
  for (let i = 0; i < bb.count; i++) if (nav.walkable[i] && bb.py[i] < 0.4 && Math.round(bb.nz[i]) === 1) foot = i
  const x = spawn(1, nav, foot, 7)
  land(x, [bb.px[foot], groundY(bb.px[foot], bb.pz[foot] + 0.3), bb.pz[foot] + 0.3], nav.pos(foot))
  assert.equal(x.behavior, 'recovering')
})
