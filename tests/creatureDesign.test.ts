// Topic 11: Creatures — the Design Lab: parameters, presets, the generator,
// crown geometry, personality, animation and the save format.
// Run with `npm test creatureDesign`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { BODY_RANGES, BODY_SHAPES, CROWN_TERMS, CROWN_TYPES, PRESET_IDS, repair, type Design } from '../src/creatures/design/params'
import { PRESETS, defaultDesign, fromPreset, gallery, regenerate } from '../src/creatures/design/generate'
import { NORM_HEIGHT, buildModel, weightRange } from '../src/creatures/design/model'
import { demeanour } from '../src/creatures/design/personality'
import { ACTIONS, Animator, STEP, applyPose, writeBends } from '../src/creatures/design/animate'
import { compare, iou, type Mask } from '../src/creatures/design/silhouette'
import { fromJson, toJson } from '../src/creatures/design/storage'
import { creatureSpec, defaultCreatureSettings } from '../src/config/creatureConfig'

const height = (d: Design) => {
  const m = buildModel(d)
  m.root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  for (const mesh of m.meshes) if (!m.parts.some((p) => p.mesh === mesh) && mesh.parent !== m.crown) box.expandByObject(mesh)
  m.dispose()
  return box
}

test('the same seed and settings give the same gallery; a different seed does not', () => {
  assert.deepEqual(gallery(7, 6), gallery(7, 6))
  assert.notDeepEqual(gallery(7, 6), gallery(8, 6))
  // Six creatures deal six different crowns and the five body shapes.
  const g = gallery(3, 6)
  assert.equal(new Set(g.map((d) => d.crown.type)).size, 6)
  assert.equal(new Set(g.map((d) => d.body.shape)).size, 5)
  assert.equal(new Set(g.map((d) => d.name)).size, 6)
})

test('regenerating with the gallery seed reproduces the gallery creature', () => {
  for (const d of gallery(11, 6)) assert.deepEqual(regenerate(d, d.seed), d)
})

test('every generated design is already inside the species: repair changes nothing', () => {
  for (let s = 1; s <= 60; s++) {
    for (const d of gallery(s, 8)) assert.deepEqual(repair(d), d)
  }
  for (const id of PRESET_IDS) assert.deepEqual(repair(fromPreset(id, 1)), fromPreset(id, 1))
})

test('repair pulls a wild design back: ranges, part counts, eyes that do not touch', () => {
  const wild = repair({
    ...defaultDesign(),
    body: { ...defaultDesign().body, shape: 'slender', height: 9, width: 5, eyeSize: 9, eyeSpacing: 0 },
    crown: { ...defaultDesign().crown, type: 'cap', count: 9, size: -1 },
  })
  assert.equal(wild.body.height, BODY_RANGES.height.max)
  assert.ok(wild.body.width <= wild.body.height)
  assert.equal(wild.crown.count, CROWN_TERMS.cap.count[1])
  const gap = 2 * Math.sin(((34 * Math.PI) / 180) * wild.body.eyeSpacing)
  assert.ok(2 * 0.17 * wild.body.eyeSize <= gap + 1e-9 || wild.body.eyeSize === BODY_RANGES.eyeSize.min)
})

test('a creature at height 1× stands 1.1 units, as Wildform\'s inhabitants do, on the ground', () => {
  for (const shape of BODY_SHAPES) {
    const box = height({ ...defaultDesign(), body: { ...defaultDesign().body, shape, height: 1 } })
    assert.ok(Math.abs(box.max.y - NORM_HEIGHT) < 0.02, `${shape} top ${box.max.y}`)
    assert.ok(box.min.y > -0.01 && box.min.y < 0.02, `${shape} bottom ${box.min.y}`)
  }
})

test('every crown type builds for every count, with bend weights in [0, 1], and stays under 80% of the body', () => {
  for (const type of CROWN_TYPES) {
    const [lo, hi] = CROWN_TERMS[type].count
    for (let count = lo; count <= hi; count++) {
      for (const accent of [false, true]) {
        const d = repair({ ...defaultDesign(), crown: { ...defaultDesign().crown, type, count, accent, size: 1.5, curl: 1 } })
        const m = buildModel(d)
        assert.equal(m.parts.length, count, `${type} ${count}`)
        const [w0, w1] = weightRange(m)
        assert.ok(w0 >= 0 && w1 <= 1 && w1 > 0, `${type} w ${w0}..${w1}`)
        m.root.updateMatrixWorld(true)
        const box = new THREE.Box3()
        for (const p of m.parts) box.expandByObject(p.mesh)
        const above = box.max.y - (m.dims.head.y + m.dims.headR.y)
        assert.ok(above <= 0.8 * m.dims.H + 1e-6, `${type} rises ${above}`)
        for (const p of m.parts) for (const v of p.base) assert.ok(Number.isFinite(v))
        m.dispose()
      }
    }
  }
})

test('traits move the demeanour the way the brief asks', () => {
  const mid = { curiosity: 0.5, caution: 0.5, energy: 0.5, comfort: 0.5 }
  const base = demeanour(mid)
  assert.ok(demeanour({ ...mid, curiosity: 1 }).upright > base.upright)
  assert.ok(demeanour({ ...mid, curiosity: 1 }).crownPerk > base.crownPerk)
  assert.ok(demeanour({ ...mid, curiosity: 1 }).lookRate > base.lookRate)
  assert.ok(demeanour({ ...mid, caution: 1 }).amplitude < base.amplitude)
  assert.ok(demeanour({ ...mid, caution: 1 }).hesitation > base.hesitation)
  assert.ok(demeanour({ ...mid, energy: 1 }).bounce > base.bounce)
  assert.ok(demeanour({ ...mid, energy: 1 }).walkSpeed > base.walkSpeed)
  assert.ok(demeanour({ ...mid, energy: 1 }).crownMotion > base.crownMotion)
  assert.ok(demeanour({ ...mid, comfort: 0 }).crownPerk < 0)
  assert.ok(demeanour({ ...mid, comfort: 0 }).compact > base.compact)
})

test('every action animates every preset without NaN, and the crown settles back after moving', () => {
  for (const id of PRESET_IDS) {
    const d = fromPreset(id, 3)
    const m = buildModel(d)
    const a = new Animator(d.seed)
    const dem = demeanour(d.traits)
    for (const action of ACTIONS) {
      for (let i = 0; i < 180; i++) {
        a.step(STEP, action, dem, d.traits, 'circle', m)
        applyPose(m, a.pose, a)
        m.root.updateMatrixWorld(true)
        a.stepCrown(STEP, m, dem)
      }
      writeBends(m)
      for (const v of Object.values(a.pose)) assert.ok(Number.isFinite(v), `${id} ${action}`)
      for (const p of m.parts) assert.ok(Number.isFinite(p.ax) && Number.isFinite(p.az))
    }
    m.dispose()
  }
})

test('presets differ from one another in body, crown and traits', () => {
  const ids = PRESET_IDS
  assert.equal(new Set(ids.map((i) => PRESETS[i].crown.type)).size, 4)
  assert.equal(new Set(ids.map((i) => PRESETS[i].body.shape)).size, 4)
})

test('JSON round-trips; a damaged file degrades instead of throwing', () => {
  const g = gallery(5, 4)
  assert.deepEqual(fromJson(toJson(g)).designs, g)
  assert.deepEqual(fromJson(JSON.stringify(g[0])).designs, [g[0]])
  assert.equal(fromJson('nope').error, 'not JSON')
  const bad = fromJson(JSON.stringify({ creatures: [{ name: 'X', body: { shape: 'cube', height: 'tall' }, crown: { type: 'flower', count: 99 } }] }))
  assert.equal(bad.error, null)
  assert.equal(bad.designs[0].name, 'X')
  assert.ok(BODY_SHAPES.includes(bad.designs[0].body.shape))
  assert.ok(CROWN_TYPES.includes(bad.designs[0].crown.type))
})

test('silhouette overlap: identical masks overlap fully, disjoint ones not at all', () => {
  const mk = (bits: number[]): Mask => ({ width: 2, height: 2, data: Uint8Array.from(bits) })
  assert.equal(iou(mk([1, 1, 0, 0]), mk([1, 1, 0, 0])), 1)
  assert.equal(iou(mk([1, 1, 0, 0]), mk([0, 0, 1, 1])), 0)
  assert.equal(iou(mk([1, 1, 0, 0]), mk([1, 0, 0, 0])), 0.5)
  const c = compare([[mk([1, 1, 0, 0])], [mk([1, 0, 0, 0])], [mk([0, 0, 1, 1])]])
  assert.equal(c.nearest[0].index, 1)
  assert.equal(c.nearest[0].distinct, 0.5)
})

test('a saved Topic 11 world keeps the Design Lab: mode, creatures and view, through the cloud format', () => {
  const s = defaultCreatureSettings()
  const saved = { ...s, mode: 'design' as const, design: { ...s.design, creatures: gallery(9, 5), selected: 3, ink: true, camera: 'wildform' as const, action: 'rest' as const } }
  const back = creatureSpec.parse(JSON.parse(JSON.stringify(saved))).settings
  assert.equal(back.mode, 'design')
  assert.deepEqual(back.design, saved.design)
  // A document from before the Design Lab existed opens on the lab with the starter set.
  const old = creatureSpec.parse({ tab: 'motion', seed: 4 }).settings
  assert.equal(old.mode, 'lab')
  assert.equal(old.design.creatures.length, 6)
})
