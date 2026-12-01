// Procedural population and habitat settlement (src/inhabitants/settlement.ts, newcomers.ts): the
// four originals every world begins with, and the newcomers a world attracts once a habitat has
// developed — on Play's own world, with Play's own population, growth and navigation. `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BuildGame } from '../src/build/game'
import { deserializeWorld, serializeWorld } from '../src/build/worldState'
import { toTown, type V3 } from '../src/build/living'
import { copyResident, editResident, homesOf, natureOf, nestHolds, type ResidentRecord } from '../src/inhabitants/homes'
import { CREATURE_NAMES, DEFAULT_LOOKS, RANGES, repairLook } from '../src/inhabitants/look'
import { GENERATOR_VERSION, lookDistance, newcomer } from '../src/inhabitants/newcomers'
import { Population } from '../src/inhabitants/population'
import { HOMES, SETTLE, StudioSim } from '../src/inhabitants/scenarios'
import { DEFAULT_SETTLEMENT, evaluateSettlement } from '../src/inhabitants/settlement'
import { InhabitantsView, bodyFor } from '../src/inhabitants/inhabitantMesh'
import { NestsView } from '../src/inhabitants/nestMesh'
import { Chronicle } from '../src/journal/chronicle'
import { nameFor } from '../src/journal/names'

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const ORIGINALS = ['Moss', 'Lichen', 'Blossom', 'Bark']

/** The settlement plate on `seed`, planted by `home` (−1: both), run for `seconds` at 0.1 s a tick. */
function grow(seed: number, home: number, seconds: number, each?: (sim: StudioSim) => void): StudioSim {
  const sim = new StudioSim(SETTLE)
  if (seed !== SETTLE.homes!.seed) sim.reseed(seed)
  sim.growHome(home)
  for (let t = 0; t < seconds; t += 0.1) {
    sim.update(0.1)
    each?.(sim)
  }
  return sim
}

/** Runs shared by several tests: grown on both buildings, recorded as it went. */
type Run = { sim: StudioSim; sizes: number[]; arrivals: { id: number; step: number; at: ResidentRecord }[]; maxAt: number; podChecks: { id: number; holds: boolean; spacing: number }[] }
const runs = new Map<number, Run>()
function grownBoth(seed: number): Run {
  const had = runs.get(seed)
  if (had) return had
  const run: Run = { sim: null as unknown as StudioSim, sizes: [], arrivals: [], maxAt: 0, podChecks: [] }
  const seen = new Set<number>()
  run.sim = grow(seed, -1, 90, (sim) => {
    run.sizes.push(sim.game.residents.length)
    run.maxAt = Math.max(run.maxAt, sim.game.residents.length)
    for (const r of sim.game.residents) {
      if (r.origin !== 'settler' || seen.has(r.id)) continue
      seen.add(r.id)
      run.arrivals.push({ id: r.id, step: r.arrival!.step, at: copyResident(r) })
      // The pod as it was placed: on its home's wall, open in front, clear of every other nest.
      const others = sim.game.residents.filter((x) => x.id !== r.id).map((x) => dist(x.nest.pos, r.nest.pos))
      run.podChecks.push({ id: r.id, holds: nestHolds(sim.game, r.nest, homesOf(sim.game.town)), spacing: Math.min(...others) })
    }
  })
  runs.set(seed, run)
  return run
}

// --- initial state ---

test('every new world begins with exactly the four originals: Moss, Lichen, Blossom and Bark, two to a building', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = new BuildGame()
    g.newWorld(seed)
    assert.equal(g.residents.length, 4, `seed ${seed}`)
    assert.deepEqual(g.residents.map((r) => r.id), [1, 2, 3, 4], 'stable numbers')
    assert.deepEqual(new Set(g.residents.map((r) => r.name)), new Set(ORIGINALS))
    assert.deepEqual(g.residents.map((r) => r.home), [0, 0, 1, 1])
    for (const r of g.residents) {
      assert.equal(r.origin, 'original')
      assert.equal(r.awakenedAt, null, 'asleep in their nests')
      assert.equal(r.nest.kind, 'nest')
      // Their designs as they are (the four defaults here), each named for its own.
      const d = DEFAULT_LOOKS.find((l) => l.name === r.name)!
      assert.deepEqual(r.look, d)
      assert.deepEqual(r.firstLook, d)
      // Their natures kept — the same ones they have always had from the world's seed.
      assert.deepEqual(r.traits, natureOf(seed, r.id))
    }
  }
})

test('the originals wear the player’s versions: a renamed, restyled Moss is who the world begins with', () => {
  const g = new BuildGame()
  g.originals = () => DEFAULT_LOOKS.map((l, k) => (k === 0 ? { ...l, name: 'Mossy', crown: 'mushroom' as const } : l))
  g.newWorld(3)
  const mossy = g.residents.find((r) => r.name === 'Mossy')!
  assert.equal(mossy.look!.crown, 'mushroom')
  assert.equal(mossy.look!.body, DEFAULT_LOOKS[0].body)
})

test('waking and settling are kept apart: no settler without room, and an original never becomes one', () => {
  // The homes plate is about waking: its population doesn't settle anyone.
  const sim = new StudioSim(HOMES)
  for (const a of sim.agents) sim.growBy(a)
  for (let t = 0; t < 40; t += 0.1) sim.update(0.1)
  assert.equal(sim.game.residents.length, 4)
  assert.ok(sim.agents.some((a) => a.life === 'awake'), 'awakening still works')
  // In a settling world, the originals stay originals whatever happens.
  const run = grownBoth(7)
  assert.deepEqual(run.sim.game.residents.filter((r) => r.id <= 4).map((r) => r.origin), ['original', 'original', 'original', 'original'])
  assert.ok(run.sim.game.residents.filter((r) => r.id > 4).every((r) => r.origin === 'settler'))
})

// --- generation ---

test('a newcomer is generated deterministically: the same seed, the same creature; different seeds, different ones', () => {
  const residents = DEFAULT_LOOKS.map((l, k) => ({ look: l, name: l.name, traits: natureOf(1, k + 1) }))
  const a = newcomer(12345, residents, [], DEFAULT_LOOKS[0])
  const b = newcomer(12345, residents, [], DEFAULT_LOOKS[0])
  assert.deepEqual(a, b)
  const bodies = new Set<string>()
  const crowns = new Set<string>()
  const names = new Set<string>()
  for (let s = 0; s < 30; s++) {
    const n = newcomer(1000 + s * 7919, residents, [], DEFAULT_LOOKS[0])
    bodies.add(n.look.body)
    crowns.add(n.look.crown)
    names.add(n.name)
    // Within every range the page allows, and never one of the originals' names.
    assert.deepEqual(repairLook(n.look), n.look)
    assert.ok(!ORIGINALS.includes(n.name) && CREATURE_NAMES.includes(n.name))
    assert.ok(n.traits.curiosity >= 0.25 && n.traits.curiosity <= 0.85 && n.traits.caution >= 0.2 && n.traits.caution <= 0.8)
    assert.ok(n.look.eyeSize >= RANGES.eyeSize.min && n.look.eyeSize <= RANGES.eyeSize.max)
  }
  assert.ok(bodies.size >= 28, `${bodies.size} coats in 30`)
  assert.ok(crowns.size >= 5, `${crowns.size} crowns`)
  assert.ok(names.size >= 15, `${names.size} names`)
})

test('a newcomer is the most distinct of its candidates, and names never repeat — even past the list', () => {
  const residents = DEFAULT_LOOKS.map((l, k) => ({ look: l, name: l.name, traits: natureOf(1, k + 1) }))
  const n = newcomer(99, residents, [], DEFAULT_LOOKS[0])
  assert.ok(n.distance > 0.8, `nearest resident ${n.distance.toFixed(2)} away`)
  assert.ok(Math.min(...DEFAULT_LOOKS.map((l) => lookDistance(n.look, l))) === n.distance)
  // Every name taken but one: that one. All taken: one again, numbered, never a repeat.
  const allBut = CREATURE_NAMES.slice(1).map((name) => ({ name, traits: natureOf(1, 1) }))
  assert.equal(newcomer(5, allBut, [], DEFAULT_LOOKS[0]).name, CREATURE_NAMES[0])
  const all = CREATURE_NAMES.map((name) => ({ name, traits: natureOf(1, 1) }))
  const extra = newcomer(5, all, [], DEFAULT_LOOKS[0]).name
  assert.match(extra, / \d+$/)
  assert.ok(!CREATURE_NAMES.includes(extra))
})

test('the player’s own designs In the game are worn first, under their own names', () => {
  const fern = { ...DEFAULT_LOOKS[2], name: 'Fernlight', body: '#336699' }
  const residents = DEFAULT_LOOKS.map((l, k) => ({ look: l, name: l.name, traits: natureOf(1, k + 1) }))
  const n = newcomer(4, residents, [fern], DEFAULT_LOOKS[0])
  assert.equal(n.via, 'design')
  assert.equal(n.name, 'Fernlight')
  // Already worn in this world: generated instead.
  assert.equal(newcomer(4, [...residents, { look: fern, name: 'Fernlight', traits: natureOf(1, 5) }], [fern], DEFAULT_LOOKS[0]).via, 'generated')
})

// --- settlement ---

test('an unsuitable world attracts nobody: nothing planted, however long it runs', () => {
  const sim = new StudioSim(SETTLE)
  for (let t = 0; t < 30; t += 0.1) sim.update(0.1)
  sim.game.advance(1500)
  for (let t = 0; t < 10; t += 0.1) sim.update(0.1)
  assert.equal(sim.game.residents.length, 4)
  const r = sim.population!.settlement!
  assert.ok(!r.eligible && r.blockers.includes('site'), r.blockers.join())
  assert.equal(r.sites.filter((s) => !s.missing).length, 0)
})

test('a world with somewhere to live attracts newcomers — one at a time, a cooldown apart, never past the cap', () => {
  for (const seed of [7, 11]) {
    const run = grownBoth(seed)
    const cap = DEFAULT_SETTLEMENT.maxPopulation
    assert.ok(run.arrivals.length >= 2, `seed ${seed}: ${run.arrivals.length} arrived`)
    assert.ok(run.maxAt <= cap, `seed ${seed}: ${run.maxAt} at most`)
    // Never two at once: the population grows by one at a time.
    for (let k = 1; k < run.sizes.length; k++) assert.ok(run.sizes[k] - run.sizes[k - 1] <= 1)
    const steps = run.arrivals.map((a) => a.step)
    for (let k = 1; k < steps.length; k++) assert.ok(steps[k] - steps[k - 1] >= DEFAULT_SETTLEMENT.cooldownSteps, `seed ${seed}: arrivals at ${steps.join(', ')}`)
    assert.ok(steps[0] >= DEFAULT_SETTLEMENT.cooldownSteps, 'not before the first cooldown from the world’s start')
    // Unique numbers and names.
    const res = run.sim.game.residents
    assert.equal(new Set(res.map((r) => r.id)).size, res.length)
    assert.equal(new Set(res.map((r) => r.name)).size, res.length)
  }
})

test('a smaller cap is kept, and a longer cooldown spaces them further', () => {
  const sim = new StudioSim(SETTLE)
  sim.setRule('maxPopulation', 5)
  sim.setRule('cooldownSteps', 400)
  sim.growHome(-1)
  const steps: number[] = []
  for (let t = 0; t < 90; t += 0.1) {
    sim.update(0.1)
    for (const r of sim.game.residents) if (r.origin === 'settler' && !steps.includes(r.arrival!.step)) steps.push(r.arrival!.step)
  }
  assert.equal(sim.game.residents.length, 5)
  assert.equal(steps.length, 1)
  assert.ok(steps[0] >= 400)
  assert.ok(sim.population!.settlement!.blockers.includes('cap'))
})

test('no pod on an invalid anchor: each on its home’s wall, open in front, out of every solid, clear of every nest', () => {
  for (const seed of [7, 11]) {
    const run = grownBoth(seed)
    for (const p of run.podChecks) {
      assert.ok(p.holds, `seed ${seed}: #${p.id}'s pod holds`)
      assert.ok(p.spacing >= DEFAULT_SETTLEMENT.minSpacing - 1e-6, `seed ${seed}: #${p.id} ${p.spacing.toFixed(2)} from the nearest nest`)
    }
    for (const r of run.sim.game.residents.filter((x) => x.origin === 'settler')) {
      assert.equal(r.nest.kind, 'pod')
      assert.equal(r.nest.id, `pod-${r.id}`)
      assert.ok(!run.sim.game.town.filled(...toTown([r.nest.pos[0], r.nest.pos[1] + 0.3, r.nest.pos[2]])), `#${r.id}'s seat is open, not in a block`)
    }
  }
})

test('every arrival steps out onto a walkable cell with room for its body, and is then an ordinary inhabitant', () => {
  const run = grownBoth(7)
  const { sim } = run
  const nav = sim.nav
  const settlers = sim.agents.filter((a) => sim.game.residents.find((r) => r.id === a.id)?.origin === 'settler')
  assert.ok(settlers.length >= 2)
  for (const a of settlers) {
    if (a.life === 'arriving') continue
    assert.equal(a.life, 'awake', `#${a.id} is out`)
    assert.ok(a.cell >= 0 && nav.walkable[a.cell] || a.behavior === 'stranded', `#${a.id} on the graph`)
    assert.ok(a.body && Math.abs(a.body.height - bodyFor(a.look!).height) < 1e-9, 'given room for its own body')
    // The same mind as everyone: it has weighed its goals and walked somewhere.
    assert.ok(a.decision !== null, `#${a.id} has decided something`)
  }
  assert.ok(settlers.some((a) => a.walked > 3), `walked: ${settlers.map((a) => a.walked.toFixed(1)).join(', ')}`)
})

test('a tired newcomer rests, and one in the rain seeks shelter: the same needs and goals as every inhabitant', () => {
  const run = grownBoth(11)
  const { sim } = run
  const a = sim.agents.find((x) => x.life === 'awake' && sim.game.residents.find((r) => r.id === x.id)?.origin === 'settler')!
  assert.ok(a, 'a settler is out')
  a.needs.energy = 0.05
  a.recheck = 0
  a.goal = null
  const goals = new Set<string>()
  for (let t = 0; t < 8; t += 0.1) {
    sim.update(0.1)
    if (a.goal) goals.add(a.goal)
  }
  assert.ok(goals.has('rest'), `goals: ${[...goals].join(', ')}`)
  const options = a.decision?.options.map((o) => o.goal) ?? []
  assert.ok(options.includes('shelter'), 'shelter is weighed for it like anyone')
})

test('winter: nobody moves in, and the cold never deletes anyone', () => {
  const sim = grow(7, -1, 30)
  const before = sim.game.residents.length
  sim.setWeather(3, false)
  for (let t = 0; t < 40; t += 0.1) sim.update(0.1)
  sim.game.advance(400)
  for (let t = 0; t < 5; t += 0.1) sim.update(0.1)
  const r = evaluateSettlement(sim.game, sim.nav, sim.agents)
  assert.ok(r.blockers.includes('winter'), r.blockers.join())
  assert.equal(sim.game.residents.length, before, 'still everyone, however much withered')
  assert.equal(sim.agents.length, before)
})

test('more green on one side draws them there: a world planted only by the west building settles the west', () => {
  const sim = grow(7, 0, 80)
  const settlers = sim.game.residents.filter((r) => r.origin === 'settler')
  assert.ok(settlers.length >= 1, `${settlers.length} settled`)
  assert.ok(settlers.every((r) => r.home === 0), `homes ${settlers.map((r) => r.home).join(', ')}`)
})

// --- persistence ---

test('save and load: the population, names, looks, natures, homes, pods and arrivals come back as they were', () => {
  const { sim } = grownBoth(7)
  const game = sim.game
  // A renamed, restyled one: kept.
  const settler = game.residents.find((r) => r.origin === 'settler')!
  editResident(game, sim.agents, settler.id, { name: 'Dandelion', look: { ...settler.look!, crown: 'mushroom' } }, bodyFor)
  const { head, body } = serializeWorld(game)
  const back = new BuildGame()
  back.load(deserializeWorld(head, body))
  assert.deepEqual(back.residents, game.residents)
  assert.deepEqual(back.settlement, game.settlement)
  const d = back.residents.find((r) => r.id === settler.id)!
  assert.equal(d.name, 'Dandelion')
  assert.equal(d.look!.crown, 'mushroom')
  assert.notEqual(d.arrival!.look.crown === 'mushroom' && d.firstLook!.crown === 'mushroom', true, 'its first look is kept apart from the change')
  assert.equal(d.arrival!.generator, GENERATOR_VERSION)
  // Loaded: the same population, nobody regenerated, nobody settling at once.
  const pop = new Population()
  pop.update(back, 0)
  assert.equal(pop.agents.length, back.residents.length)
  assert.deepEqual(pop.agents.map((a) => a.look), back.residents.map((r) => r.look))
  assert.deepEqual(pop.agents.map((a) => a.traits), back.residents.map((r) => r.traits))
})

test('loading never replays a settlement: its event is recorded once, quietly on reopening', () => {
  const { sim } = grownBoth(7)
  const c = new Chronicle('w')
  const events = c.prime(sim.game, sim.agents, sim.nav)
  const settled = events.filter((e) => e.type === 'inhabitant_settled' && e.key !== 'first-settlement')
  const settlers = sim.game.residents.filter((r) => r.origin === 'settler' && r.awakenedAt !== null)
  assert.equal(settled.length, settlers.length)
  assert.ok(settled.every((e) => e.quiet), 'already there: quiet, no notice, no postcard')
  assert.equal(events.filter((e) => e.key === 'first-settlement').length, 1)
  // Observed again and again: nothing new.
  for (let k = 0; k < 3; k++) assert.deepEqual(c.observe(sim.game, sim.agents, sim.nav).filter((e) => e.type === 'inhabitant_settled'), [])
  // Each keyed by number: renaming later doesn't make a new one.
  for (const e of settled) assert.match(e.key, /^inh:\d+:settled$/)
})

test('watched as it happens: each settlement recorded once, not quietly, with its home and pod', () => {
  const sim = new StudioSim(SETTLE)
  sim.growHome(-1)
  const c = new Chronicle('live')
  c.prime(sim.game, sim.agents, sim.nav)
  const events: ReturnType<Chronicle['observe']> = []
  for (let t = 0; t < 45; t += 0.1) {
    sim.update(0.1)
    events.push(...c.observe(sim.game, sim.agents, sim.nav))
  }
  const own = events.filter((e) => e.type === 'inhabitant_settled' && e.key !== 'first-settlement')
  assert.ok(own.length >= 1)
  assert.equal(new Set(own.map((e) => e.key)).size, own.length, 'none twice')
  for (const e of own) {
    const r = sim.game.residents.find((x) => x.id === e.inhabitant)!
    assert.ok(!e.quiet)
    assert.equal(e.nest, r.nest.id)
    assert.equal(e.home, r.home)
    assert.equal(e.name, r.name)
  }
  assert.equal(events.filter((e) => e.type === 'inhabitant_awakened' && sim.game.residents.find((r) => r.id === e.inhabitant)?.origin === 'settler').length, 0, 'a settler never "wakes"')
})

test('an older four-inhabitant world still loads as it was, and nobody arrives the moment it opens', () => {
  const { sim } = grownBoth(7)
  const { head, body } = serializeWorld(sim.game)
  const old = JSON.parse(body)
  delete old.settlement
  old.residents = old.residents.filter((r: ResidentRecord) => r.id <= 4).map((r: Record<string, unknown>) => {
    for (const k of ['name', 'origin', 'traits', 'firstLook', 'arrival']) delete r[k]
    return r
  })
  const g = new BuildGame()
  g.load(deserializeWorld(head, JSON.stringify(old)))
  assert.equal(g.residents.length, 4)
  // Named as they always were, from the world's seed.
  const pop = new Population()
  pop.update(g, 0)
  for (const r of g.residents) assert.equal(r.name, undefined)
  assert.deepEqual(pop.agents.map((a) => a.id), [1, 2, 3, 4])
  assert.equal(nameFor(g.seed, 1).length > 0, true)
  // The cooldown runs from the load: no settler at once, however green the world already is.
  assert.equal(g.settlement.since, g.sim.step)
  for (let k = 0; k < 20; k++) pop.update(g, 0.1)
  assert.equal(g.residents.length, 4)
})

// --- what the player sees ---

test('eight render and nest: a model and a pod each, and customising changes only the one meant', () => {
  const { sim } = grownBoth(7)
  const view = new InhabitantsView()
  view.sync(sim.agents, 0.1)
  for (const a of sim.agents) assert.ok(view.modelOf(a.id), `#${a.id} drawn`)
  const nests = new NestsView()
  nests.sync(sim.game.residents)
  nests.update(sim.agents, sim.population!.habitats, 0.1)
  assert.equal(nests.group.children.length, sim.game.residents.length)
  const before = sim.game.residents.map(copyResident)
  const target = sim.game.residents[sim.game.residents.length - 1]
  editResident(sim.game, sim.agents, target.id, { name: 'Renamed' }, bodyFor)
  sim.game.residents.forEach((r, k) => {
    if (r.id === target.id) assert.equal(r.name, 'Renamed')
    else assert.deepEqual(r, before[k])
  })
  assert.equal(sim.agents.find((a) => a.id === target.id)!.look!.name, 'Renamed')
})

test('a world waiting for someone awake looks again when one wakes — even paused, with no growth steps passing', () => {
  const sim = new StudioSim(SETTLE)
  const pop = sim.population!
  pop.detail = false
  sim.growHome(-1)
  sim.game.advance(1000)
  // Everyone asleep: the sites may be valid, but nobody is awake to join.
  for (const a of pop.agents) a.life = 'dormant'
  pop.recheck()
  pop.update(sim.game, 0.1)
  assert.ok(pop.settlement!.blockers.includes('community') || pop.settlement!.blockers.includes('site'), pop.settlement!.blockers.join())
  sim.game.settlement.since = -1000
  // Paused (no steps); one wakes. The next rebuild looks again rather than waiting 40 steps.
  pop.agents[2].life = 'awake'
  pop.agents[3].life = 'awake'
  let settled = false
  for (let t = 0; t < 3 && !settled; t += 0.1) {
    pop.recheck()
    pop.update(sim.game, 0.1)
    settled = sim.game.residents.length > 4
  }
  assert.ok(settled || !pop.settlement!.blockers.includes('community'), `still: ${pop.settlement!.blockers.join()}`)
})
