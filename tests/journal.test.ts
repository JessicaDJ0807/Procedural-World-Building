// The World Journal's events: what the Chronicle records, once each, from a
// real world — the studio's scenes, real growth, real navigation. The store
// (IndexedDB) and the postcards (canvas) are browser-only and checked there.
// Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SCENARIOS, StudioSim } from '../src/inhabitants/scenarios'
import { Chronicle, eventCaption, suggestible } from '../src/journal/chronicle'
import { nameFor, temperOf } from '../src/journal/names'
import { formationLine, memoryLine, worldLine } from '../src/journal/wording'
import type { WorldEvent } from '../src/journal/model'

const scene = (id: string) => new StudioSim(SCENARIOS.find((s) => s.id === id)!)
/** Runs a scene, observing a few times a second as Play does; every event, in order. */
const watch = (sim: StudioSim, c: Chronicle, seconds: number): WorldEvent[] => {
  const out: WorldEvent[] = []
  for (let t = 0; t < seconds; t += 0.25) {
    sim.update(0.25)
    out.push(...c.observe(sim.game, sim.agents, sim.nav))
  }
  return out
}

test('opening a world: what is already there is recorded quietly, and nothing is suggested for it', () => {
  const sim = scene('bridged')
  const c = new Chronicle('w')
  const primed = c.prime(sim.game, sim.agents, sim.nav)
  assert.ok(primed.length >= 2, 'a structure and its kind')
  assert.ok(primed.every((e) => e.quiet), 'all quiet')
  assert.ok(primed.every((e) => !suggestible(e)), 'none suggested')
  const bridge = primed.find((e) => e.type === 'structure')!
  // Its own formation step, not the step the journal opened at.
  assert.equal(bridge.step, sim.game.living.find((l) => l.id === bridge.structure)!.born)
  assert.ok(bridge.formation && bridge.formation.combo, 'what met to form it')
})

test('a structure forming while watched: one structure event and one discovery, with what met', () => {
  const sim = scene('forming')
  const c = new Chronicle('w')
  assert.equal(c.prime(sim.game, sim.agents, sim.nav).filter((e) => e.type === 'structure').length, 0, 'nothing grown yet')
  const events = watch(sim, c, 40)
  const structures = events.filter((e) => e.type === 'structure')
  const discoveries = events.filter((e) => e.type === 'discovery')
  assert.ok(structures.length >= 1)
  assert.equal(discoveries.length, new Set(sim.game.living.map((l) => l.kind)).size, 'one discovery per kind')
  // Dated by when it formed, not when it was noticed: the kind's first and its instance agree.
  for (const e of [...structures, ...discoveries]) assert.equal(e.step, sim.game.living.find((l) => l.id === e.structure)!.born)
  for (const d of discoveries) {
    assert.ok(!d.quiet && suggestible(d), 'seen happening: worth suggesting')
    assert.ok(eventCaption(d).title.length > 0)
    assert.match(formationLine(d)!, /^Formed where a .+\.$/)
  }
})

test('every event is recorded once: watching longer, or reopening the world, adds nothing twice', () => {
  const sim = scene('forming')
  const c = new Chronicle('w')
  c.prime(sim.game, sim.agents, sim.nav)
  const first = watch(sim, c, 40)
  const keys = first.map((e) => e.key)
  assert.equal(new Set(keys).size, keys.length, 'no key twice')
  // The same world reopened: a chronicle that knows the keys already there.
  const again = new Chronicle('w', keys)
  const reprimed = again.prime(sim.game, sim.agents, sim.nav)
  assert.deepEqual(reprimed.filter((e) => keys.includes(e.key)), [])
  assert.deepEqual(watch(sim, again, 5).filter((e) => keys.includes(e.key)), [])
})

test('a world’s first save renames its chronicle: what it saw stays seen, and new events carry the new key', () => {
  const sim = scene('forming')
  const c = new Chronicle('local:abc')
  c.prime(sim.game, sim.agents, sim.nav)
  const before = watch(sim, c, 20)
  assert.ok(before.length && before.every((e) => e.world === 'local:abc' && e.id === `local:abc|${e.key}`))
  c.rename('world:xyz')
  const after = watch(sim, c, 30)
  assert.deepEqual(after.filter((e) => before.some((b) => b.key === e.key)), [], 'nothing again')
  assert.ok(after.every((e) => e.world === 'world:xyz' && e.id === `world:xyz|${e.key}`))
})

test('inhabitants’ firsts: onto the bridge, across it, to the other building — by name, once each', () => {
  const sim = scene('bridged')
  const c = new Chronicle('w')
  c.prime(sim.game, sim.agents, sim.nav)
  const events = watch(sim, c, 120)
  const visits = events.filter((e) => e.type === 'visit')
  assert.ok(visits.length >= 1, `some visit in 120 s (events: ${events.map((e) => e.key).join(', ')})`)
  for (const v of visits) {
    assert.equal(v.name, nameFor(sim.game.seed, v.inhabitant!))
    assert.equal(v.key, `inh:${v.inhabitant}:visit:${v.kind}`)
    for (const temper of ['curious', 'cautious', 'easygoing'] as const) assert.match(memoryLine(v, temper), new RegExp(`^${v.name} .+\\.$`))
  }
  // Over the bridge to the other building (at 31 s and 38 s when measured): a crossing each, by
  // someone who walked onto the bridge first, and the world's first crossing once.
  const crossings = events.filter((e) => e.type === 'crossing' && e.key !== 'first-crossing')
  assert.ok(crossings.length >= 1, 'someone crossed')
  for (const x of crossings) {
    assert.ok(visits.some((v) => v.inhabitant === x.inhabitant && v.step <= x.step), 'walked onto it first')
    assert.ok(events.some((e) => e.key === `inh:${x.inhabitant}:reach`), 'and reached the other building')
  }
  assert.equal(events.filter((e) => e.key === 'first-crossing').length, 1)
})

test('names: the same in a reloaded world, never two alike in one, different between worlds', () => {
  for (const seed of [1, 5, 77, 2024]) {
    const names = [1, 2, 3, 4, 5, 6].map((id) => nameFor(seed, id))
    assert.equal(new Set(names).size, 6)
    assert.deepEqual(names, [1, 2, 3, 4, 5, 6].map((id) => nameFor(seed, id)))
  }
  assert.notDeepEqual([1, 2, 3].map((id) => nameFor(1, id)), [1, 2, 3].map((id) => nameFor(2, id)))
})

test('temper: from the two traits the mind uses, and only when one leans far enough', () => {
  assert.equal(temperOf({ curiosity: 0.8, caution: 0.4, sociability: 0.5 }), 'curious')
  assert.equal(temperOf({ curiosity: 0.4, caution: 0.75, sociability: 0.5 }), 'cautious')
  assert.equal(temperOf({ curiosity: 0.6, caution: 0.55, sociability: 0.5 }), 'easygoing')
})

test('world lines: every milestone kind has words', () => {
  const base = { id: 'w|k', world: 'w', key: 'k', step: 10, season: 'Autumn', year: 1, at: 0, postcards: [], v: 1 } as const
  assert.equal(worldLine({ ...base, type: 'connection' }), 'The two buildings were joined by living architecture.')
  assert.equal(worldLine({ ...base, type: 'season' }), 'The world’s first autumn.')
  assert.match(worldLine({ ...base, type: 'discovery', kind: 'bridge' }), /^The first bridge grew\.$/)
  assert.equal(worldLine({ ...base, type: 'structure', kind: 'balcony' }), 'A balcony formed.')
  // A kind this version doesn't know (a journal from a later one) reads as a structure, not an error.
  assert.equal(worldLine({ ...base, type: 'structure', kind: 'archway' as never }), 'A structure formed.')
})
