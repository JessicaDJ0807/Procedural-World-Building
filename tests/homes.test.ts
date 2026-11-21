// Homes, nests and waking: the world's inhabitants asleep in nests on Play's two
// buildings until the green round a nest is somewhere they can live. Tested on
// Play's own world and Play's own population (population.ts) — real growth,
// real navigation. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BuildGame } from '../src/build/game'
import { deserializeWorld, serializeWorld } from '../src/build/worldState'
import { audit } from '../src/inhabitants/agent'
import { InhabitantsView } from '../src/inhabitants/inhabitantMesh'
import { NestsView } from '../src/inhabitants/nestMesh'
import { MIN_REGION, PER_HOME, WAKE_GAP, WAKE_SECONDS, habitat, homesOf, nestHolds } from '../src/inhabitants/homes'
import { Population } from '../src/inhabitants/population'
import { HOMES, StudioSim } from '../src/inhabitants/scenarios'
import { DEFAULT_BODY } from '../src/inhabitants/space'
import { Chronicle } from '../src/journal/chronicle'
import { nameFor } from '../src/journal/names'
import type { V3 } from '../src/build/living'

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const homes = () => new StudioSim(HOMES)
/** Runs a homes scene for `seconds`, calling `each` after every tick. */
const run = (sim: StudioSim, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.1) {
    sim.update(0.1)
    each?.()
  }
}
/** Until someone is awake (or `seconds` pass): the seconds it took. */
const untilAwake = (sim: StudioSim, ids: number[], seconds = 60) => {
  let t = 0
  while (t < seconds && !ids.every((id) => sim.agents.find((a) => a.id === id)!.life === 'awake')) {
    sim.update(0.1)
    t += 0.1
  }
  return t
}

test('1. a new world has its four inhabitants, two to a building, each in its own nest', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = new BuildGame()
    g.newWorld(seed)
    assert.equal(g.residents.length, 2 * PER_HOME, `seed ${seed}`)
    assert.deepEqual(g.residents.map((r) => r.id), [1, 2, 3, 4])
    assert.equal(new Set(g.residents.map((r) => r.nest.id)).size, 4, 'four nests')
    for (const r of g.residents) assert.equal(r.awakenedAt, null, 'all asleep')
    // Never two pods touching.
    for (const a of g.residents) for (const b of g.residents) if (a !== b) assert.ok(dist(a.nest.pos, b.nest.pos) >= 2.4)
  }
})

test('2. each is at home on its own building: the nest’s wall is that building’s, west then east', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = new BuildGame()
    g.newWorld(seed)
    const hs = homesOf(g.town)
    assert.equal(hs.length, 2)
    assert.ok(hs[0].centre[0] < 0 && hs[1].centre[0] > 0, 'home 0 is the west building')
    assert.deepEqual(g.residents.map((r) => r.home), [0, 0, 1, 1])
    for (const r of g.residents) {
      assert.equal(r.nest.home, r.home)
      assert.ok(nestHolds(g, r.nest, hs), `seed ${seed}: #${r.id}'s nest is on its building, open in front`)
    }
  }
  // A block built against a building's wall doesn't change which building is home.
  const g = new BuildGame()
  const before = homesOf(g.town).map((h) => [...h.blocks].sort((a, b) => a - b).join())
  g.edit(3, 0, 6, 3)
  assert.deepEqual(homesOf(g.town).map((h) => [...h.blocks].sort((a, b) => a - b).join()), before)
})

test('3. before waking, they are there to see: drawn curled in their nests, the nests drawn', () => {
  const g = new BuildGame()
  const pop = new Population()
  pop.update(g, 0.1)
  assert.equal(pop.agents.length, 4)
  const view = new InhabitantsView()
  view.sync(pop.agents, 0.1)
  const nests = new NestsView()
  nests.sync(g.residents)
  assert.equal(nests.group.children.length, 4, 'four pods')
  for (const a of pop.agents) {
    assert.equal(a.life, 'dormant')
    assert.equal(a.cell, -1, 'off the graph')
    const m = view.modelOf(a.id)!
    assert.ok(m.group.visible, `#${a.id} is drawn`)
    assert.ok(dist([m.group.position.x, m.group.position.y, m.group.position.z], a.nest!.pos) < 0.05, 'in its nest')
  }
})

test('4. nothing wakes without green by its nest — however much grows elsewhere', () => {
  // Nothing planted: a minute later, all asleep.
  const sim = homes()
  run(sim, 60)
  assert.ok(sim.agents.every((a) => a.life === 'dormant'))
  // Green on the far sides of both buildings, grown far — more walkable cells than the old
  // arrival rule needed for four (120 each) — but none near a nest.
  const g = new BuildGame()
  g.newWorld(HOMES.homes!.seed)
  const b = g.building
  const nestFaces = new Set(g.residents.map((r) => `${r.home}:${r.nest.normal.join()}`))
  const away = [...b.ground].filter((c) => {
    const home = b.px[c] < 0 ? 0 : 1
    return !nestFaces.has(`${home}:${Math.round(b.nx[c])},0,${Math.round(b.nz[c])}`)
  })
  for (const c of [away[0], away[3], away[Math.floor(away.length / 2)], away[away.length - 4]]) {
    g.plant(0, c)
    g.plant(1, c)
  }
  g.advance(700)
  const pop = new Population()
  for (let t = 0; t < 20; t += 0.1) pop.update(g, 0.1)
  assert.ok(pop.nav!.walkableCount > 4 * 120, `${pop.nav!.walkableCount} walkable cells`)
  for (const a of pop.agents) {
    const h = habitat(g, pop.nav!, a.nest!)
    if (h.green === 0) assert.equal(a.life, 'dormant', `#${a.id}: no green by its nest, still asleep`)
    if (!h.ready) assert.equal(a.life, 'dormant')
  }
})

test('5. green by its nest wakes it — once the habitat is real: mature leaves, a cell to step onto, room, a region', () => {
  const sim = homes()
  const a = sim.agents.find((x) => x.id === 3)!
  assert.ok(sim.growBy(a))
  let readyAt = -1
  let wakingAt = -1
  run(sim, 40, () => {
    const h = sim.population!.habitats.get(3)
    if (readyAt < 0 && h?.ready) readyAt = sim.game.sim.step
    if (wakingAt < 0 && a.life === 'waking') {
      wakingAt = sim.game.sim.step
      // Every check, real, at the moment it started.
      assert.ok(h && h.ready && h.mature >= 6 && h.exit >= 0 && sim.nav.walkable[h.exit] && sim.nav.fits(h.exit) && sim.nav.regionSize[sim.nav.region[h.exit]] >= MIN_REGION)
    }
  })
  assert.ok(wakingAt >= 0, 'it woke')
  assert.equal(a.life, 'awake')
  const r = sim.game.residents.find((x) => x.id === 3)!
  assert.ok(r.awakenedAt !== null && r.awakenedAt >= wakingAt, 'dated when it finished waking')
})

test('6. waking puts it on a walkable cell with room, out of every solid — never into the building', () => {
  const sim = homes()
  for (const id of [1, 2, 3, 4]) sim.growBy(sim.agents.find((x) => x.id === id)!)
  const inside = (poly: [number, number][], x: number, z: number) => {
    let h = false
    for (let p = 0, q = poly.length - 1; p < poly.length; q = p++) {
      const [xa, za] = poly[p]
      const [xc, zc] = poly[q]
      if (za > z !== zc > z && x < ((xc - xa) * (z - za)) / (zc - za) + xa) h = !h
    }
    return h
  }
  let n = 0
  let hidden = 0
  run(sim, 60, () => {
    for (const a of sim.agents) {
      if (a.life === 'dormant') continue
      n++
      const c = [0, 1, 2].map((i) => a.pos[i] + a.offset[i] + a.exit[i] + a.up[i] * (DEFAULT_BODY.lift + DEFAULT_BODY.height / 2))
      if (sim.nav.solids.some((v) => c[1] > v.y0 && c[1] < v.y1 && inside(v.polygon, c[0], c[2]))) hidden++
    }
  })
  const awake = sim.agents.filter((a) => a.life === 'awake')
  assert.ok(awake.length >= 2, `${awake.length} awake`)
  for (const a of awake) if (a.cell >= 0) assert.ok(sim.nav.walkable[a.cell])
  assert.ok(n > 0 && hidden / n < 0.01, `inside a solid ${hidden} of ${n} samples`)
})

test('7. awake, the mind and the state machine take over: it chooses, it goes, nothing off the table', () => {
  const invalid = audit.invalid
  const sim = homes()
  const a = sim.agents.find((x) => x.id === 3)!
  sim.growBy(a)
  untilAwake(sim, [3])
  assert.equal(a.life, 'awake')
  assert.equal(a.behavior, 'idle')
  const states = new Set<string>()
  run(sim, 30, () => states.add(a.behavior))
  assert.ok(a.goal !== null || a.decision !== null, 'it has chosen')
  assert.ok([...states].some((s) => s !== 'idle'), `it went about something: ${[...states].join(', ')}`)
  assert.equal(audit.invalid, invalid, 'every change was in TRANSITIONS')
})

test('8. waking is remembered once: one event each, one first, and none again on reopening', () => {
  const sim = homes()
  sim.growBy(sim.agents.find((x) => x.id === 3)!)
  sim.growBy(sim.agents.find((x) => x.id === 4)!)
  const c = new Chronicle('w')
  c.prime(sim.game, [], null)
  const events: { key: string; type: string; step: number; quiet?: boolean }[] = []
  run(sim, 50, () => events.push(...c.observe(sim.game, sim.agents, sim.nav)))
  const own = events.filter((e) => e.type === 'inhabitant_awakened' && e.key !== 'first-awakening')
  assert.deepEqual(own.map((e) => e.key).sort(), ['inh:3:awakened', 'inh:4:awakened'])
  assert.equal(events.filter((e) => e.key === 'first-awakening').length, 1)
  for (const e of own) assert.equal(e.step, sim.game.residents.find((r) => `inh:${r.id}:awakened` === e.key)!.awakenedAt)
  // The same world reopened (its keys known): nothing again, and a fresh chronicle records them quietly.
  const again = new Chronicle('w', events.map((e) => e.key))
  assert.deepEqual(again.prime(sim.game, [], null).filter((e) => e.type === 'inhabitant_awakened'), [])
  const fresh = new Chronicle('w2').prime(sim.game, [], null).filter((e) => e.type === 'inhabitant_awakened')
  assert.equal(fresh.length, 3)
  assert.ok(fresh.every((e) => e.quiet))
})

test('9. the green by its nest dying back never puts it back to sleep: awake for good, stranded if need be', () => {
  const sim = homes()
  const a = sim.agents.find((x) => x.id === 3)!
  sim.growBy(a)
  untilAwake(sim, [3])
  const woke = sim.game.residents.find((r) => r.id === 3)!.awakenedAt
  // Winter alone took the world from 525 grown cells to 368 and left the nest's green alone
  // (measured): so winter, a drought, and the sun round the other side — almost everything withers.
  sim.setWeather(3, false)
  sim.game.setEnvironment({ rain: 0, sunAzimuth: sim.game.env.sunAzimuth + 180 }, false)
  const lives = new Set<string>()
  for (const n of [200, 400]) {
    sim.game.advance(n)
    run(sim, 2, () => lives.add(a.life))
  }
  assert.equal(habitat(sim.game, sim.nav, a.nest!).green, 0, 'nothing left by its nest')
  assert.deepEqual([...lives], ['awake'])
  assert.equal(a.behavior, 'stranded', 'the state machine’s business: stranded, not asleep')
  assert.equal(sim.game.residents.find((r) => r.id === 3)!.awakenedAt, woke, 'its waking is history')
})

test('10. save and load: names, natures, homes, nests and who is awake come back as they were', () => {
  const sim = homes()
  sim.growBy(sim.agents.find((x) => x.id === 3)!)
  untilAwake(sim, [3])
  const { head, body } = serializeWorld(sim.game)
  const g = new BuildGame()
  g.load(deserializeWorld(head, body))
  assert.deepEqual(g.residents, sim.game.residents)
  assert.equal(g.residentsInferred, false)
  const pop = new Population()
  pop.update(g, 0.1)
  for (const a of pop.agents) {
    const before = sim.agents.find((x) => x.id === a.id)!
    assert.equal(nameFor(g.seed, a.id), nameFor(sim.game.seed, a.id))
    assert.deepEqual(a.traits, before.traits, 'the same nature')
    assert.equal(a.coat, before.coat)
    assert.equal(a.home, before.home)
    // Awake if it was; the rest not — asleep, or (its nest green from #3's planting, on the same
    // wall) just starting to wake, as it would have in the world saved.
    if (a.id === 3) assert.equal(a.life, 'awake')
    else assert.notEqual(a.life, 'awake')
  }
  // Awake, it is back on the green by its nest — not asleep, not somewhere else.
  const three = pop.agents.find((a) => a.id === 3)!
  assert.ok(three.cell >= 0 && dist(three.pos, three.nest!.pos) < 4)
  // Saved and loaded again: still one waking each.
  const twice = new BuildGame()
  twice.load(deserializeWorld(...(Object.values(serializeWorld(g)) as [unknown, string])))
  assert.deepEqual(twice.residents, g.residents)
})

test('11. a world saved before homes still loads: its residents are made, and those already living in a habitat are awake at once', () => {
  const sim = homes()
  for (const id of [3, 4]) sim.growBy(sim.agents.find((x) => x.id === id)!)
  untilAwake(sim, [3, 4], 90)
  const { head, body } = serializeWorld(sim.game)
  const legacy = JSON.parse(body)
  delete legacy.residents
  const g = new BuildGame()
  g.load(deserializeWorld(head, JSON.stringify(legacy)))
  assert.equal(g.residentsInferred, true)
  assert.equal(g.residents.length, 4)
  assert.ok(g.residents.every((r) => r.awakenedAt === null), 'nobody marked awake before anyone has looked')
  // Saved again before the population looked: still to be inferred, not saved all asleep.
  assert.equal(JSON.parse(serializeWorld(g).body).residents, undefined)
  const pop = new Population()
  pop.update(g, 0.1)
  assert.equal(g.residentsInferred, false)
  const awake = pop.agents.filter((a) => a.life === 'awake').map((a) => a.id)
  assert.ok(awake.includes(3) && awake.includes(4), `already living by their nests: ${awake}`)
  assert.ok(pop.agents.every((a) => a.life !== 'waking'), 'no animation: they were already up')
  assert.ok(pop.agents.filter((a) => !awake.includes(a.id)).every((a) => a.life === 'dormant'))
  // A garbled residents list counts as none: inferred again, never an empty world.
  const bad = JSON.parse(body)
  bad.residents = [{ id: 'x' }, null]
  const h = new BuildGame()
  h.load(deserializeWorld(head, JSON.stringify(bad)))
  assert.equal(h.residents.length, 4)
  assert.equal(h.residentsInferred, true)
})

test('12. two waking at once step out one after another, onto different cells, and keep apart', () => {
  const sim = homes()
  // Both sleepers of the east building, grown for at the same moment.
  for (const id of [3, 4]) sim.growBy(sim.agents.find((x) => x.id === id)!)
  const started = new Map<number, number>()
  const exits = new Map<number, number>()
  let clock = 0
  let closest = Infinity
  const R = DEFAULT_BODY.radius
  run(sim, 90, () => {
    clock += 0.1
    for (const a of sim.agents) {
      if (a.life === 'waking' && !started.has(a.id)) {
        started.set(a.id, clock)
        exits.set(a.id, a.exitCell)
      }
    }
    const [p, q] = [3, 4].map((id) => sim.agents.find((x) => x.id === id)!)
    if (p.life === 'awake' && q.life === 'awake') {
      const at = (a: typeof p) => [0, 1, 2].map((i) => a.pos[i] + a.offset[i] + a.exit[i]) as V3
      closest = Math.min(closest, dist(at(p), at(q)))
    }
  })
  assert.ok(started.has(3) && started.has(4), 'both woke')
  const gap = Math.abs(started.get(3)! - started.get(4)!)
  assert.ok(gap >= WAKE_GAP - 0.11, `started ${gap.toFixed(1)} s apart`)
  assert.notEqual(exits.get(3), exits.get(4))
  const e3 = sim.nav.pos(exits.get(3)!)
  const e4 = sim.nav.pos(exits.get(4)!)
  assert.ok(dist(e3, e4) >= 2 * R - 1e-6 || gap >= WAKE_SECONDS, 'onto cells a body apart, or one long gone')
  assert.ok(closest > 1.6 * R, `closest ${closest.toFixed(2)} (bodies ${(2 * R).toFixed(2)} across)`)
})
