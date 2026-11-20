// Topic 11: Creatures — the Design Lab's habitat: readable palettes, camouflage,
// playful chase, and what grows where two meet. Run with `npm test creatureLife`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gallery, starterSet } from '../src/creatures/design/generate'
import type { Design } from '../src/creatures/design/params'
import { RADIUS, free, habitat, wallDistance } from '../src/creatures/design/habitat'
import { KINDS, LIFE_DEFAULTS, Life, PHASE_SECONDS, TRANSITIONS, LIFE_STATES, parseLife, willing, appetite, type LifeSettings } from '../src/creatures/design/life'
import { ORIGINAL_PALETTES, READABLE_PALETTES } from '../src/creatures/design/palettes'
import { structureObject } from '../src/creatures/design/structureMesh'
import { creatureSpec, defaultCreatureSettings } from '../src/config/creatureConfig'
import * as THREE from 'three'

const run = (life: Life, seconds: number, s: LifeSettings = LIFE_DEFAULTS, each?: () => void) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    life.update(1 / 60, s)
    each?.()
  }
}

test('the starter six keep everything but their bodies: crowns, palettes, names, traits, proportions', () => {
  // A fingerprint of the six starter creatures and a rolled gallery — crowns, palettes, names, the
  // first four traits and every body number — leaving out what was meant to change: the body shape
  // (six morphologies now), the new body controls, Momo's cap (1.1 → 1.35, to overhang its new body)
  // and the gallery's sixth body (once a repeat of the first shape, now the new root). The same
  // value came out of the code before and after the redesign.
  const strip = (d: Design, i: number) => {
    const { shape: _s, depth: _d, lean: _l, asymmetry: _a, ...body } = d.body
    void _s
    void _d
    void _l
    void _a
    const crown = d.name === 'Momo' ? { ...d.crown, size: 1.1 } : d.crown
    return { ...d, crown, body: i === 11 ? null : body, traits: { curiosity: d.traits.curiosity, caution: d.traits.caution, energy: d.traits.energy, comfort: d.traits.comfort } }
  }
  const s = JSON.stringify([...starterSet(), ...gallery(7, 6)].map(strip))
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0
  assert.equal(h, 2275023609)
  assert.deepEqual(starterSet().map((d) => d.name), ['Pip', 'Momo', 'Twig', 'Nori', 'Lumi', 'Tavi'])
  assert.deepEqual(starterSet().map((d) => d.body.shape), ['sprout', 'stalk', 'trunk', 'teardrop', 'root', 'pod'])
})

test('readable palettes: one large part of every figure contrasts with every ground, as measured', () => {
  // Wildform's ground tones: ivy, Spreader and Draper leaves at each age, stone, structure moss, the lawn.
  const grounds = ['#3f6a45', '#93b06b', '#6a7148', '#7d8f45', '#bcc884', '#2d6450', '#5e9c74', '#b9ab92', '#cbbda2', '#87915a', '#87a35c']
  const Y = (hex: string) => {
    const c = new THREE.Color(hex)
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
  }
  const ratio = (a: string, b: string) => (Math.max(Y(a), Y(b)) + 0.05) / (Math.min(Y(a), Y(b)) + 0.05)
  const worst = (p: { body: string; limb: string }) => Math.min(...grounds.map((g) => Math.max(ratio(p.body, g), ratio(p.limb, g))))
  const readable = READABLE_PALETTES.map(worst)
  const original = ORIGINAL_PALETTES.map(worst)
  assert.ok(Math.min(...readable) >= 2.49 && Math.max(...readable) <= 2.79, readable.map((x) => x.toFixed(2)).join(' '))
  assert.ok(Math.min(...original) >= 1.35 && Math.max(...original) <= 1.67, original.map((x) => x.toFixed(2)).join(' '))
})

test('five minutes in three gardens: they play, tag and grow things, every change in the table, never off the ground', () => {
  for (const seed of [1, 2, 3]) {
    const life = new Life(habitat(seed), starterSet(), seed)
    let off = 0
    let most = 0
    run(life, 300, LIFE_DEFAULTS, () => {
      for (const a of life.agents) if (!free(life.habitat, a.x, a.z, 0)) off++
      most = Math.max(most, life.structures.filter((s) => !s.fading).length)
    })
    const st = life.stats
    assert.equal(st.invalid, 0, `seed ${seed}`)
    assert.equal(off, 0, `seed ${seed}: someone stood in the wall or a planter`)
    assert.ok(st.played >= 3 && st.tags >= 3, `seed ${seed}: ${JSON.stringify(st)}`)
    assert.ok(st.grown >= 3, `seed ${seed}: ${JSON.stringify(st)}`)
    assert.ok(most <= 6)
  }
})

test('switched off, nobody plays, hides or grows anything', () => {
  const life = new Life(habitat(1), starterSet(), 1)
  let hid = false
  run(life, 120, { ...LIFE_DEFAULTS, chase: false, camouflage: false, growth: false }, () => {
    hid ||= life.agents.some((a) => a.guise.state !== 'normal')
  })
  assert.equal(life.stats.noticed, 0)
  assert.equal(life.stats.grown, 0)
  assert.ok(!hid)
  assert.ok(life.agents.some((a) => a.state === 'wander' || a.state === 'rest' || a.state === 'idle'))
})

test('nature decides who plays and who hides', () => {
  const mid = { curiosity: 0.5, caution: 0.5, energy: 0.5, comfort: 0.5, playfulness: 0.5, sociability: 0.5 }
  assert.ok(appetite({ ...mid, playfulness: 1 }) > appetite(mid))
  assert.ok(appetite({ ...mid, caution: 1 }) < appetite(mid))
  assert.equal(willing({ ...mid, playfulness: 0, sociability: 0, caution: 1 }), 0)
  // A shy one, approached by a playful one, refuses every time — and hides at least once.
  const designs = starterSet().slice(0, 2)
  designs[0] = { ...designs[0], traits: { ...mid, playfulness: 1, curiosity: 1, caution: 0, sociability: 1 } }
  designs[1] = { ...designs[1], traits: { ...mid, playfulness: 0, caution: 1, sociability: 0 } }
  const life = new Life(habitat(1), designs, 1)
  let hid = false
  run(life, 240, { ...LIFE_DEFAULTS, frequency: 3, growth: false }, () => {
    hid ||= life.agents[1].guise.state !== 'normal'
  })
  assert.equal(life.stats.played, 0)
  assert.ok(life.stats.declined >= 1, JSON.stringify(life.stats))
  assert.ok(hid)
})

test('camouflage is partial, playful ones hold it briefly, moving reveals it', () => {
  const life = new Life(habitat(1), starterSet(), 1)
  const a = life.agents[0]
  const hold = (play: number) => {
    let sum = 0
    for (let k = 0; k < 40; k++) {
      a.guise.state = 'normal'
      a.traits.playfulness = play
      life.hide(a)
      sum += a.guise.hold
    }
    return sum / 40
  }
  assert.ok(hold(0.9) < hold(0.1) / 2)
  a.guise.state = 'camouflaged'
  a.guise.level = 1
  a.guise.hold = 999
  a.state = 'wander'
  a.target = { x: a.x + 1, z: a.z }
  run(life, 0.2)
  assert.equal(a.guise.state, 'revealing')
  assert.equal(a.cue.kind, 'pop')
})

test('a meeting runs anticipation → contact → emergence → aftermath, and the trigger grows what it is asked to', () => {
  for (const kind of KINDS) {
    const life = new Life(habitat(4), starterSet(), 4)
    run(life, 2, { ...LIFE_DEFAULTS, chase: false, growth: false })
    assert.ok(life.trigger(kind), kind)
    const e = life.events[0]
    assert.equal(e.structure.kind, kind)
    const seen: string[] = []
    run(life, 12, { ...LIFE_DEFAULTS, chase: false, growth: false }, () => {
      if (seen[seen.length - 1] !== e.phase && life.events.includes(e)) seen.push(e.phase)
    })
    assert.deepEqual(seen, ['anticipation', 'contact', 'emergence', 'aftermath'])
    assert.equal(e.structure.grown, 1)
    // Clear of the wall, the planters and the rim.
    assert.ok(free(life.habitat, e.structure.mid.x, e.structure.mid.z, 0.3))
    assert.ok(Math.hypot(e.structure.mid.x, e.structure.mid.z) < RADIUS)
    assert.ok(wallDistance(life.habitat, e.structure.mid.x, e.structure.mid.z) > 0.3)
  }
  assert.equal(PHASE_SECONDS.anticipation + PHASE_SECONDS.contact + PHASE_SECONDS.emergence + PHASE_SECONDS.aftermath, 8.9)
})

test('a bridge grows from both ends: halfway, its tips are at both ends, not one', () => {
  const o = structureObject({ id: 1, kind: 'bridge', a: { x: -1, z: 0 }, b: { x: 1, z: 0 }, mid: { x: 0, z: 0 }, seed: 3, palettes: [0, 3], grown: 0, settled: -1, fading: false }, 'readable')
  const tips = Array.from({ length: 16 }, () => new THREE.Vector3())
  const n = o.tips(0.45, tips)
  const xs = tips.slice(0, n).map((t) => t.x)
  assert.ok(xs.some((x) => x < -0.2) && xs.some((x) => x > 0.2), xs.map((x) => x.toFixed(2)).join(' '))
  o.dispose()
})

test('every state is reachable and leaves; settings and the saved lab carry the habitat', () => {
  for (const s of LIFE_STATES) {
    if (s !== 'idle') assert.ok(TRANSITIONS.some((t) => t.to === s), `into ${s}`)
    assert.ok(TRANSITIONS.some((t) => t.from === s), `out of ${s}`)
  }
  const p = parseLife({ frequency: 99, radius: -1, readability: 'neon', particles: 'yes' })
  assert.equal(p.frequency, 3)
  assert.equal(p.radius, 1)
  assert.equal(p.readability, 'normal')
  assert.equal(p.particles, true)
  const s = defaultCreatureSettings()
  const saved = { ...s, mode: 'design' as const, design: { ...s.design, view: 'habitat' as const, colours: 'original' as const, habitatSeed: 7, life: { ...s.design.life, chase: false, effects: 0.5 } } }
  const back = creatureSpec.parse(JSON.parse(JSON.stringify(saved))).settings
  assert.deepEqual(back.design, saved.design)
  // A lab saved before the habitat existed opens with its defaults.
  const old = creatureSpec.parse({ mode: 'design', design: { view: 'all' } }).settings.design
  assert.equal(old.colours, 'readable')
  assert.deepEqual(old.life, LIFE_DEFAULTS)
})
