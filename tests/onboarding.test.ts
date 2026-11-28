// Wildform's opening: the tutorial's state machine, what is kept for the player, the story's
// honesty about the world, and the first spot it suggests — tried on Play's own world, with
// Play's own growth and population. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BuildGame } from '../src/build/game'
import { deserializeWorld, serializeWorld } from '../src/build/worldState'
import { Population } from '../src/inhabitants/population'
import { GROW_CELLS, LEGACY_TUTORIAL_KEY, PREFS_KEY, STUCK_STEPS, TRIAL_STEPS, advance, card, firstSpot, guidance, loadPrefs, savePrefs, startTutorial, storyScenes, type Signal, type Tutorial } from '../src/game/onboarding'

const run = (t: Tutorial, ...signals: Signal[]) => signals.reduce(advance, t)
const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

test('the tutorial walks look → plant → grow → build → plants → done, each on what the game reports', () => {
  let t = startTutorial()
  assert.equal(t.step, 'look')
  t = run(t, { type: 'growth', cells: 0, step: 0 })
  assert.equal(t.step, 'look', 'growth does nothing while looking around')
  t = run(t, { type: 'next' })
  assert.equal(t.step, 'plant')
  t = run(t, { type: 'next' })
  assert.equal(t.step, 'plant', 'the planting step has no Next: only a planting passes it')
  t = run(t, { type: 'plant_placed', species: 0 })
  assert.equal(t.step, 'grow')
  t = run(t, { type: 'growth', cells: 1, step: 0 }, { type: 'growth', cells: GROW_CELLS, step: 30 })
  assert.equal(t.step, 'grow', `${GROW_CELLS - 1} new cells is not yet growing`)
  t = run(t, { type: 'growth', cells: GROW_CELLS + 1, step: 40 })
  assert.equal(t.step, 'build')
  assert.equal(card(t)!.line, 'Buildings shape where plants can grow. Try adding a block to give them somewhere new to reach.')
  assert.match(card(t, true)!.todo, /glowing block/, 'a suggested block is pointed at')
  assert.doesNotMatch(card(t, false)!.todo, /glowing/, 'no glowing block is promised when there is none')
  t = run(t, { type: 'growth', cells: 400, step: 300 }, { type: 'plant_placed', species: 0 })
  assert.equal(t.step, 'build', 'only a block passes the build step (or Not now)')
  t = run(t, { type: 'block_placed' })
  assert.equal(t.step, 'plants')
  t = run(t, { type: 'plant_placed', species: 0 })
  assert.equal(t.step, 'plants', 'another Climber is not the other plants')
  assert.equal(run(t, { type: 'plant_placed', species: 1 }).step, 'done', 'a Spreader ends it')
  assert.equal(run(t, { type: 'plant_placed', species: 2 }).step, 'done', 'so does a Draper')
  t = run(t, { type: 'next' })
  assert.equal(t.step, 'done')
  assert.equal(run(t, { type: 'skip' }).step, 'done', 'finished stays finished')
})

test('the tutorial accepts what the player already did, and never traps them', () => {
  // A seed planted while looking around passes the planting step too.
  assert.equal(run(startTutorial(), { type: 'plant_placed' }).step, 'grow')
  // A block placed before the build step (while looking around, while it grew): the step is passed, not asked again.
  const built = run(startTutorial(), { type: 'block_placed' }, { type: 'plant_placed' }, { type: 'growth', cells: 5, step: 0 }, { type: 'growth', cells: 5 + GROW_CELLS, step: 9 })
  assert.equal(built.step, 'plants')
  assert.equal(built.built, true)
  // Someone woke along the way: kept, whichever step it is.
  assert.deepEqual(run(startTutorial(), { type: 'inhabitant_awakened', id: 1, name: 'Fern' }).awake, { id: 1, name: 'Fern' })
  // Not ready to build: Not now passes the step.
  const alone = run(startTutorial(), { type: 'plant_placed' }, { type: 'growth', cells: 0, step: 0 }, { type: 'growth', cells: 50, step: 9 })
  assert.equal(alone.step, 'build')
  assert.equal(run(alone, { type: 'next' }).step, 'plants')
  // Skip, from any step.
  for (const s of [startTutorial(), run(startTutorial(), { type: 'next' }), alone]) assert.equal(run(s, { type: 'skip' }).step, 'skipped')
})

test('a seed that does not grow is noticed by growth steps, not a clock — and the card says what to do', () => {
  let t = run(startTutorial(), { type: 'plant_placed' }, { type: 'growth', cells: 1, step: 0 })
  t = run(t, { type: 'growth', cells: 2, step: STUCK_STEPS - 1 })
  assert.equal(t.stuck, false, 'not yet')
  t = run(t, { type: 'growth', cells: 2, step: STUCK_STEPS })
  assert.equal(t.stuck, true)
  assert.match(card(t)!.todo, /another wall/)
  assert.match(card(t, false)!.todo, /sunnier/, 'no ring is promised when there is no spot')
  // A second seed that does grow carries on as normal.
  t = run(t, { type: 'growth', cells: 1 + GROW_CELLS, step: STUCK_STEPS + 40 })
  assert.equal(t.step, 'build')
})

test('what is kept: the player’s, read back; unreadable or old storage handled', () => {
  const s = memory()
  assert.deepEqual(loadPrefs(s), { v: 1, story: 'unseen', tutorial: 'unseen', hints: [] })
  assert.deepEqual(guidance(loadPrefs(s)), { story: true, tutorial: true })
  savePrefs(s, { v: 1, story: 'skipped', tutorial: 'done', hints: ['build', 'season'] })
  assert.deepEqual(loadPrefs(s), { v: 1, story: 'skipped', tutorial: 'done', hints: ['build', 'season'] })
  assert.deepEqual(guidance(loadPrefs(s)), { story: false, tutorial: false })
  // Someone who finished the first opening (before this one) is a returning player.
  assert.deepEqual(guidance(loadPrefs(memory({ [LEGACY_TUTORIAL_KEY]: '1' }))), { story: false, tutorial: false })
  // Garbage, an unknown hint, a blocked store: a first visit, never a crash.
  assert.equal(loadPrefs(memory({ [PREFS_KEY]: '{not json' })).tutorial, 'unseen')
  assert.deepEqual(loadPrefs(memory({ [PREFS_KEY]: JSON.stringify({ v: 1, story: 'seen', tutorial: 'nope', hints: ['build', 'bogus'] }) })), { v: 1, story: 'seen', tutorial: 'unseen', hints: ['build'] })
  const blocked = {
    getItem: () => {
      throw new Error('blocked')
    },
    setItem: () => {
      throw new Error('blocked')
    },
  }
  assert.equal(loadPrefs(blocked).story, 'unseen')
  savePrefs(blocked, loadPrefs(blocked))
  // A story already seen but a tutorial skipped... the story isn't shown again, the tutorial isn't either.
  assert.deepEqual(guidance({ v: 1, story: 'seen', tutorial: 'skipped', hints: [] }), { story: false, tutorial: false })
})

test('the story says only what is true of the world: sleepers, or none', () => {
  const asleep = storyScenes(4, true)
  assert.equal(asleep.length, 4)
  assert.match(asleep[1].text, /sleeping/)
  assert.equal(asleep[2].view, 'spot')
  const awake = storyScenes(0, false)
  assert.ok(awake.every((s) => !/sleep/.test(s.text)), 'no sleepers, no sleeping')
  assert.ok(awake.every((s) => s.view !== 'nest' && s.view !== 'spot'), 'no nest or spot to look at')
})

/** A twin of a world, as the game makes one: serialized and loaded. */
const twinOf = (g: BuildGame) => () => {
  const w = serializeWorld(g)
  const t = new BuildGame()
  t.load(deserializeWorld(w.head, w.body))
  return t
}

test('the first spot, on Play’s world: below a sleeper’s nest, and it grows as its trial did — then wakes that sleeper', () => {
  const g = new BuildGame()
  const spot = firstSpot(g, twinOf(g))
  assert.ok(spot, 'Play’s world has a spot')
  const r = g.residents.find((x) => x.id === spot.resident)!
  assert.equal(r.awakenedAt, null, 'its resident is asleep')
  const b = g.building
  assert.ok(Math.hypot(b.px[spot.cell] - r.nest.pos[0], b.pz[spot.cell] - r.nest.pos[2]) <= 4, 'below its nest')
  // The world itself, planted there: grows what the trial grew.
  assert.ok(g.plant(0, spot.cell))
  const from = g.sim.growth.grownBy[0]
  g.advance(TRIAL_STEPS)
  assert.ok(g.sim.growth.grownBy[0] - from >= GROW_CELLS, `grew ${g.sim.growth.grownBy[0] - from}`)
  // And on with Play's population, at 4× (32 steps a second, 30 frames): its sleeper wakes, within 30 s.
  const pop = new Population()
  let carry = 0
  for (let f = 0; f < 30 * 30 && r.awakenedAt === null; f++) {
    carry += 32 / 30
    const n = Math.floor(carry)
    carry -= n
    if (n) g.advance(n)
    pop.update(g, 1 / 30)
  }
  assert.notEqual(r.awakenedAt, null, 'its sleeper woke')
})

test('no spot is offered where nobody sleeps', () => {
  const g = new BuildGame()
  for (const r of g.residents) r.awakenedAt = 0
  assert.equal(firstSpot(g, twinOf(g)), null)
})
