// Creature looks (src/inhabitants/look.ts): the game's four coats drawn as they always were, the four defaults,
// any look drawn by the same model, and a look read back from storage or a file made safe.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { inhabitantModel, measureBody } from '../src/inhabitants/inhabitantMesh'
import { COATS } from '../src/inhabitants/agent'
import { COAT_LOOKS, CREATURE_NAMES, CROWN_TYPES, DEFAULT_LOOKS, pickName, RANGES, repairLook, surpriseLook } from '../src/inhabitants/look'
import { freshLook, originalsForGame, designsForGame } from '../src/inhabitants/lookStore'
import { DEFAULT_BODY } from '../src/inhabitants/space'

const near = (a: number, b: number, e = 1e-3) => Math.abs(a - b) < e

test('the four coats are the game’s: colours, feet at 60% of the coat, eyes and cheeks where they were', () => {
  for (const [k, c] of COATS.entries()) {
    const look = COAT_LOOKS[k]
    assert.equal(look.body, c.body)
    assert.equal(look.belly, c.belly)
    const foot = new THREE.Color(c.body).multiplyScalar(0.6)
    assert.equal(look.feet, `#${foot.getHexString()}`, `${c.name} feet`)
  }
  // Before looks, the eyes were placed at (±0.075, 0.34, 0.165) and the cheeks at (±0.12, 0.285, 0.165).
  const m = inhabitantModel(0)
  const torso = m.torso
  const holders = torso.children.filter((o) => o instanceof THREE.Group && o.children.some((c) => c instanceof THREE.Mesh && c.children.length === 1))
  const cheeks = torso.children.filter((o) => o instanceof THREE.Mesh && (o.geometry as THREE.BufferGeometry).type === 'CircleGeometry')
  assert.equal(holders.length, 2)
  assert.equal(cheeks.length, 2)
  for (const h of holders) assert.ok(near(Math.abs(h.position.x), 0.075) && near(h.position.y, 0.34) && near(h.position.z, 0.165, 3e-3), `eye at ${h.position.toArray()}`)
  for (const c of cheeks) assert.ok(near(Math.abs(c.position.x), 0.12) && near(c.position.y, 0.285) && near(c.position.z, 0.165, 3e-3), `cheek at ${c.position.toArray()}`)
})

test('the default look measures the body the game gives room for', () => {
  const b = measureBody()
  assert.ok(near(b.radius, DEFAULT_BODY.radius, 0.02) && near(b.height, DEFAULT_BODY.height, 0.02), `${b.radius.toFixed(3)} × ${b.height.toFixed(3)}`)
})

test('every crown builds and animates, and a model can be re-dressed in any look', () => {
  const m = inhabitantModel(COAT_LOOKS[1])
  for (const crown of CROWN_TYPES) {
    m.setLook({ ...COAT_LOOKS[2], crown, crownSize: RANGES.crownSize.max, eyeSize: RANGES.eyeSize.max })
    for (const pose of ['idle', 'walk', 'puzzled', 'sleep'] as const) m.animate(pose, 1.3)
    const box = new THREE.Box3().setFromObject(m.group)
    assert.ok(Number.isFinite(box.max.y) && box.max.y > 0.9, `${crown}: ${box.max.y}`)
  }
})

test('a look read back is made safe: bad colours, numbers out of range and unknown crowns fall back', () => {
  const base = COAT_LOOKS[0]
  const r = repairLook({ name: '  Fern  ', body: 'red', belly: '#ABCDEF', eyeSize: 99, eyeSpacing: -1, crown: 'antlers', crownSize: NaN }, base)
  assert.equal(r.name, 'Fern')
  assert.equal(r.body, base.body)
  assert.equal(r.belly, '#abcdef')
  assert.equal(r.eyeSize, RANGES.eyeSize.max)
  assert.equal(r.eyeSpacing, RANGES.eyeSpacing.min)
  assert.equal(r.crown, base.crown)
  assert.equal(r.crownSize, base.crownSize)
  assert.deepEqual(repairLook(null, base), base)
})

// --- designs in the game ---

import { BuildGame } from '../src/build/game'
import { deserializeWorld, serializeWorld } from '../src/build/worldState'
import { dress } from '../src/inhabitants/homes'
import { Population } from '../src/inhabitants/population'
import { settle } from '../src/inhabitants/space'
import { bodyFor } from '../src/inhabitants/inhabitantMesh'

const designs = ['Fern', 'Poppy', 'Tuft', 'Cap', 'Burr', 'Sage'].map((name, k) => ({ ...COAT_LOOKS[k % 4], name, crown: CROWN_TYPES[k] }))

test('no designs (a game that asks for none): residents wear their coats — no look on them, none saved', () => {
  const g = new BuildGame()
  g.originals = () => []
  g.newWorld(7)
  assert.ok(g.residents.length === 4 && g.residents.every((r) => r.look === undefined))
  assert.ok(!serializeWorld(g).body.includes('"look"'))
})

test('the originals’ designs dress a new world’s residents: the same world the same way, each named for its design', () => {
  const g = new BuildGame()
  g.originals = () => designs.slice(0, 2)
  g.newWorld(7)
  assert.deepEqual(new Set(g.residents.map((r) => r.look!.name)), new Set(['Fern', 'Poppy']))
  assert.ok(g.residents.every((r) => r.name === r.look!.name && r.firstLook && r.firstLook.name === r.name))
  const again = new BuildGame()
  again.originals = () => designs.slice(0, 2)
  again.newWorld(7)
  assert.deepEqual(again.residents.map((r) => r.look!.name), g.residents.map((r) => r.look!.name))
  // Six designs, four residents: which four depends on the world.
  const seen = new Set<string>()
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) dress(g.residents, designs, seed).forEach((r) => seen.add(r.look!.name))
  assert.equal(seen.size, 6)
  // A look is the resident's own copy: changing the design afterwards changes no world.
  designs[0].body = '#000000'
  assert.notEqual(g.residents.find((r) => r.look!.name === 'Fern')!.look!.body, '#000000')
  designs[0].body = COAT_LOOKS[0].body
})

test('a world keeps its residents’ looks through a save and a load; one saved before looks keeps none', () => {
  const g = new BuildGame()
  g.originals = () => designs.slice(2, 5)
  g.newWorld(11)
  const { head, body } = serializeWorld(g)
  const back = new BuildGame()
  back.load(deserializeWorld(head, body))
  assert.deepEqual(back.residents.map((r) => r.look), g.residents.map((r) => r.look))
  // A damaged look is repaired, never a broken model.
  const hurt = JSON.parse(body)
  hurt.residents[0].look.crown = 'antlers'
  hurt.residents[0].look.body = 'green'
  const fixed = new BuildGame()
  fixed.load(deserializeWorld(head, JSON.stringify(hurt)))
  assert.equal(fixed.residents[0].look!.crown, COAT_LOOKS[0].crown)
  assert.match(fixed.residents[0].look!.body, /^#[0-9a-f]{6}$/)
  // Saved before looks: the same body, its residents' looks taken away.
  for (const r of hurt.residents) {
    delete r.look
    delete r.firstLook
  }
  const old = new BuildGame()
  old.load(deserializeWorld(head, JSON.stringify(hurt)))
  assert.ok(old.residents.every((r) => r.look === undefined))
})

test('each creature is given room for its own body: tall crowns get a taller body, and big ones stand further apart', () => {
  const tall = { ...COAT_LOOKS[0], crown: 'ivy' as const, crownSize: 1.8 }
  assert.ok(bodyFor(tall).height > DEFAULT_BODY.height + 0.4, `${bodyFor(tall).height}`)
  const g = new BuildGame()
  g.originals = () => [tall]
  g.newWorld(7)
  const pop = new Population()
  pop.update(g, 0)
  assert.ok(pop.agents.every((a) => a.look && a.body && near(a.body.height, bodyFor(tall).height)))
  // Two on one spot, in the default body and then in the wide one: they part by their own radii.
  const wide = bodyFor(tall)
  for (const r of g.residents) r.awakenedAt = 0
  ;[...g.building.ground].filter((_, i) => i % 3 === 0).forEach((c, k) => g.plant(k % 2, c))
  g.advance(600)
  const p2 = new Population()
  p2.update(g, 0)
  for (let k = 0; k < 30; k++) p2.update(g, 0.25)
  const nav = p2.nav!
  const cell = [...Array(nav.building.count).keys()].find((c) => nav.walkable[c] && nav.building.ny[c] > 0.9 && nav.placeOf(c).structure < 0)!
  const apart = (body?: typeof wide) => {
    const [p, q] = p2.agents
    for (const a of [p, q]) Object.assign(a, { cell, next: -1, pos: nav.pos(cell), up: [0, 1, 0], offset: [0, 0, 0], exit: [0, 0, 0], body, fallen: false })
    p.heading = [1, 0, 0]
    for (let k = 0; k < 60; k++) settle([p, q], nav, 0.1)
    return Math.hypot(...[0, 1, 2].map((i) => p.pos[i] + p.offset[i] - q.pos[i] - q.offset[i]))
  }
  const plain = apart(undefined)
  const big = apart(wide)
  assert.ok(big > plain + 0.2, `default ${plain.toFixed(2)} apart, the wide crown ${big.toFixed(2)}`)
})

test('the four defaults keep the coats’ colours and differ in eyes, crown and blush', () => {
  assert.equal(DEFAULT_LOOKS.length, COAT_LOOKS.length)
  for (const [k, d] of DEFAULT_LOOKS.entries()) {
    const c = COAT_LOOKS[k]
    assert.equal(d.name, c.name)
    for (const f of ['body', 'belly', 'feet'] as const) assert.equal(d[f], c[f], `${d.name} ${f}`)
    assert.deepEqual(repairLook(d), d, `${d.name} is in every range`)
  }
  const sig = (l: (typeof DEFAULT_LOOKS)[number]) => ({ eyes: `${l.eyeSize}/${l.eyeSpacing}/${l.eyeHeight}`, crown: l.crown, blush: `${l.cheeks}/${l.cheekOpacity}` })
  for (const key of ['eyes', 'crown', 'blush'] as const) {
    const seen = new Set([...DEFAULT_LOOKS, COAT_LOOKS[0]].map((l) => sig(l)[key]))
    assert.equal(seen.size, DEFAULT_LOOKS.length + 1, `${key}: each default its own, none the original`)
  }
  // No browser storage here, as in a browser that never opened the page: new worlds wear the defaults,
  // and settlers have no designs of the player's to wear.
  assert.deepEqual(originalsForGame(), DEFAULT_LOOKS)
  assert.deepEqual(designsForGame(), [])
})

test('a new creature’s name comes from the list and is never one already taken', () => {
  assert.equal(new Set(CREATURE_NAMES).size, CREATURE_NAMES.length)
  for (const coat of COAT_LOOKS) assert.ok(!CREATURE_NAMES.includes(coat.name), `${coat.name} is a default, not a new name`)
  const taken: string[] = COAT_LOOKS.map((l) => l.name)
  for (let k = 0; k < CREATURE_NAMES.length; k++) {
    const n = pickName(taken)
    assert.ok(CREATURE_NAMES.includes(n) && !taken.includes(n), n)
    taken.push(n)
  }
  const extra = pickName(taken)
  assert.match(extra, / \d+$/)
  assert.ok(!taken.includes(extra))
  assert.ok(CREATURE_NAMES.includes(pickName(['fern', ' CLOVER '])), 'case and spaces ignored')
})

test('a new creature is made the way Surprise me makes one: its own colours, never a default’s coat', () => {
  const coats = new Set(DEFAULT_LOOKS.map((l) => l.body))
  const bodies = new Set<string>()
  for (let k = 0; k < 200; k++) {
    const l = freshLook(k, ['Moss'])
    assert.ok(!coats.has(l.body), l.body)
    assert.ok(CREATURE_NAMES.includes(l.name))
    assert.notEqual(l.crown, 'none')
    const fixed = repairLook(l)
    for (const key of Object.keys(RANGES) as (keyof typeof RANGES)[]) assert.ok(Math.abs(fixed[key] - l[key]) < 1e-9, `${key} ${l[key]} in range`)
    bodies.add(l.body)
  }
  assert.ok(bodies.size > 150, `${bodies.size} different coats in 200`)
  // Seeded, it is repeatable: the same draws, the same look.
  const seq = () => { let a = 7; return () => ((a = (a * 16807) % 2147483647) / 2147483647) }
  assert.deepEqual(surpriseLook(DEFAULT_LOOKS[0], seq()), surpriseLook(DEFAULT_LOOKS[0], seq()))
})
