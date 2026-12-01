import * as THREE from 'three'
import { setBody, type Body } from './space'
import { ivyLeaf } from '../green/vegetation'
import type { Behavior, Inhabitant } from './agent'
import { COAT_LOOKS, type CrownType, type Look } from './look'
import { ARRIVE_BEATS } from './homes'

/**
 * An inhabitant, drawn — the one model and set of animations every page
 * shows: Play, the Lab and the Inhabitants studio.
 *
 * A small round creature, about a third of a storey tall (1.1 growth
 * units; a storey is 3) — at first half that, and in the game it was a
 * speck lost among the ivy leaves, which stand further off a wall than it
 * did. A soft egg of a body in its coat colour with a
 * paler belly, two dark eyes with a glint, rosy cheeks, two stubby feet, and
 * a leaf sprouting from its head — the game's own ivy leaf — so it reads as
 * something that belongs to the plants. Built from a handful of spheres, it
 * stays legible at the game's distance, where detail would be lost.
 *
 * Local axes: +y is up (the surface normal it stands on), +z forward.
 *
 * Animations, chosen by behavior: a breathing idle with blinks and glances;
 * a bobbing walk with stepping feet and a swinging leaf; a quicker, perkier
 * walk when discovering; and a puzzled head-tilt with a drooping leaf when
 * it has no route or is stranded.
 */

export type Pose = 'idle' | 'walk' | 'discover' | 'puzzled' | 'plant' | 'sleep' | 'wake'

export const POSES: Pose[] = ['idle', 'walk', 'discover', 'puzzled', 'plant', 'sleep', 'wake']
export const POSE_NAMES: Record<Pose, string> = { idle: 'Idle', walk: 'Walk', discover: 'Discover', puzzled: 'Puzzled', plant: 'Plant', sleep: 'Asleep', wake: 'Waking' }

/** The pose of one in its nest: curled up asleep, or waking (homes.ts' `life`); null when awake. */
export function lifePose(a: Inhabitant): Pose | null {
  // Arriving: waking's last beats once out of the pod (homes.ts' ARRIVE_BEATS; `wake` runs from its perk).
  return a.life === 'dormant' ? 'sleep' : a.life === 'waking' || a.life === 'arriving' ? 'wake' : null
}

/** The pose a behavior shows: moving behaviors walk, the stuck ones puzzle, a planting one bows to the ground. */
export function poseOf(behavior: Behavior, moving: boolean): Pose {
  if (behavior === 'planting') return 'plant'
  if (behavior === 'no-route' || behavior === 'stranded' || behavior === 'recovering') return 'puzzled'
  if (!moving) return 'idle'
  return behavior === 'discovering' ? 'discover' : 'walk'
}

/**
 * The help bubble: a small round badge with a sprout and "!", drawn once to a
 * canvas and shared. Only made in a browser (a sprite needs a texture).
 */
let help: THREE.SpriteMaterial | null = null
function helpMaterial(): THREE.SpriteMaterial {
  if (help) return help
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#fffdf5'
  g.beginPath()
  g.arc(64, 60, 48, 0, Math.PI * 2)
  g.fill()
  g.beginPath()
  g.moveTo(52, 104)
  g.lineTo(64, 124)
  g.lineTo(76, 104)
  g.fill()
  g.strokeStyle = '#6f9a4a'
  g.lineWidth = 7
  g.beginPath()
  g.arc(64, 60, 44, 0, Math.PI * 2)
  g.stroke()
  g.fillStyle = '#4f7d33'
  g.font = 'bold 70px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText('!', 64, 64)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  help = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })
  return help
}

/**
 * The body this model has, for space.ts: measured from its bounds over the poses it spends its
 * time in (idle, walking, discovering) — not from fixed numbers, so a new model, of any shape,
 * brings its own. The brief poses (puzzled, planting) reach further and are left out: a body
 * the size of a bow would keep them a body-width too far apart all the time.
 */
export function measureBody(look: Look = COAT_LOOKS[0]): Body {
  const m = inhabitantModel(look)
  const box = new THREE.Box3()
  for (const pose of ['idle', 'walk', 'discover'] as Pose[])
    for (let t = 0; t < 4; t += 0.05) {
      m.animate(pose, t)
      m.group.updateMatrixWorld(true)
      box.union(new THREE.Box3().setFromObject(m.group))
    }
  const s = box.getSize(new THREE.Vector3())
  return { radius: Math.max(s.x, s.z) / 2, height: box.max.y - Math.min(0, box.min.y), lift: LIFT }
}

/** A look's body, measured once per look (1.2 ms each): the room a creature in it is given. */
const bodies = new Map<string, Body>()
export function bodyFor(look: Look): Body {
  const key = JSON.stringify({ ...look, name: '' })
  let b = bodies.get(key)
  if (!b) {
    b = measureBody(look)
    bodies.set(key, b)
  }
  return b
}

const add3 = (p: number[], q: number[]) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]]

/** Drawn at this scale: modelled at 0.55 units, shown at 1.1. */
export const SIZE = 2
export const HEIGHT = 0.55 * SIZE
/**
 * How far off the surface it stands, for the body's measure (space.ts): a typical leaf mat's top.
 * Where it is drawn, it stands on what is actually under it (agent.ts' `stand`) — at a fixed 0.3
 * its feet were 0.33 over a bridge's bare deck, 0.19 over its leaves.
 */
const LIFT = 0.07
/** A hair between feet and what they stand on, so soles don't flicker into leaves. */
const FOOT = 0.01

/** Geometry shared by every inhabitant; materials are per look. */
const shared = (() => {
  const leaf = ivyLeaf()
  leaf.scale(0.26, 0.26, 0.26)
  return {
    eye: new THREE.SphereGeometry(0.045, 12, 8),
    glint: new THREE.SphereGeometry(0.014, 8, 6),
    cheek: new THREE.CircleGeometry(0.03, 12),
    foot: new THREE.SphereGeometry(0.055, 12, 8),
    stem: new THREE.CylinderGeometry(0.012, 0.016, 0.1, 6),
    leaf,
    ball: new THREE.SphereGeometry(1, 14, 10),
    cap: new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    blade: new THREE.ConeGeometry(0.014, 0.16, 5),
  }
})()

const white = new THREE.MeshBasicMaterial({ color: '#ffffff' })

/** The body as drawn: a sphere of radius 0.2, scaled (1, 1.18, 0.95), its centre 0.27 up. */
const BODY_R = 0.2
const BODY_Y = 0.27
const BODY_SCALE = [1, 1.18, 0.95] as const
/** How far forward the body's surface is at (x, y): where a face part sits. */
function frontAt(x: number, y: number): number {
  const u = 1 - (x / BODY_R) ** 2 - ((y - BODY_Y) / (BODY_R * BODY_SCALE[1])) ** 2
  return BODY_R * BODY_SCALE[2] * Math.sqrt(Math.max(0, u))
}

/**
 * The body in one coat: its paler belly painted on, a soft patch low on its front, not a second
 * sphere. The belly was one, tucked into the body so the seam wouldn't show — so far in that only
 * its lower edge broke the surface, a jagged grey line under the face that read as teeth.
 */
function coatBody(body: string, belly: string) {
  const g = new THREE.SphereGeometry(0.2, 32, 24)
  const coat = new THREE.Color(body)
  const pale = new THREE.Color(belly)
  const p = g.attributes.position
  const colours = new Float32Array(p.count * 3)
  const k = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / 0.2
    const y = p.getY(i) / 0.2
    const z = p.getZ(i) / 0.2
    // An oval on the front, from below the cheeks to near the feet, its edge blended over a band.
    const d = Math.hypot(x / 0.62, (y + 0.55) / 0.5)
    const w = (1 - THREE.MathUtils.smoothstep(d, 0.7, 1)) * THREE.MathUtils.smoothstep(z, 0.1, 0.45)
    k.copy(coat).lerp(pale, w)
    colours.set([k.r, k.g, k.b], i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  return g
}

/** Shared by every model wearing the same look: a crowd of one look costs one set. */
type LookParts = {
  bodyGeometry: THREE.BufferGeometry
  body: THREE.Material
  foot: THREE.Material
  eye: THREE.Material
  cheek: THREE.MeshBasicMaterial
  crown: THREE.Material
  stem: THREE.Material
  accent: THREE.Material
}
const partsCache = new Map<string, LookParts>()
function partsOf(look: Look): LookParts {
  const key = [look.body, look.belly, look.feet, look.eyes, look.cheeks, look.cheekOpacity, look.crownColor, look.stemColor, look.crownAccent].join('|')
  let p = partsCache.get(key)
  if (p) return p
  // A designer dragging a colour makes a new set per step: kept to the last few dozen.
  if (partsCache.size > 48) {
    const [old, o] = partsCache.entries().next().value!
    partsCache.delete(old)
    o.bodyGeometry.dispose()
    for (const m of [o.body, o.foot, o.eye, o.cheek, o.crown, o.stem, o.accent]) m.dispose()
  }
  p = {
    bodyGeometry: coatBody(look.body, look.belly),
    body: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.78 }),
    foot: new THREE.MeshStandardMaterial({ color: look.feet, roughness: 0.8 }),
    eye: new THREE.MeshStandardMaterial({ color: look.eyes, roughness: 0.4 }),
    cheek: new THREE.MeshBasicMaterial({ color: look.cheeks, transparent: true, opacity: look.cheekOpacity }),
    crown: new THREE.MeshStandardMaterial({ color: look.crownColor, roughness: 0.7, side: THREE.DoubleSide }),
    stem: new THREE.MeshStandardMaterial({ color: look.stemColor, roughness: 0.8 }),
    accent: new THREE.MeshStandardMaterial({ color: look.crownAccent, roughness: 0.55 }),
  }
  partsCache.set(key, p)
  return p
}

/** A sphere squashed to (x, y, z) radii at a point: the petals, caps and berries are all these. */
function blob(mat: THREE.Material, r: [number, number, number], at: [number, number, number], rot: [number, number, number] = [0, 0, 0]) {
  const m = new THREE.Mesh(shared.ball, mat)
  m.scale.set(...r)
  m.position.set(...at)
  m.rotation.set(...rot)
  return m
}

/**
 * A crown, its base at the top of the head (the sprout group's origin), sized like the game's
 * ivy leaf so each swings, perks and droops with the same animation.
 */
function crownOf(type: CrownType, p: LookParts): THREE.Object3D[] {
  const stem = (h = 1) => {
    const m = new THREE.Mesh(shared.stem, p.stem)
    m.scale.y = h
    m.position.y = 0.04 * h
    return m
  }
  switch (type) {
    case 'ivy': {
      const leaf = new THREE.Mesh(shared.leaf, p.crown)
      leaf.position.y = 0.08
      leaf.rotation.set(-0.5, 0, 0.25)
      return [stem(), leaf]
    }
    case 'seedling':
      // Two round seed leaves, the first a seedling puts out, opening either side.
      return [stem(), ...[-1, 1].map((s) => blob(p.crown, [0.07, 0.018, 0.048], [s * 0.062, 0.115, 0.01], [-0.25, 0, s * 0.5]))]
    case 'flower': {
      // Its face turned forward and up, toward whoever is looking, not flat to the sky.
      const head = new THREE.Group()
      head.position.y = 0.12
      head.rotation.x = 0.75
      for (let i = 0; i < 5; i++) {
        const g = new THREE.Group()
        g.rotation.set(0, (i / 5) * Math.PI * 2, 0.22, 'YZX')
        g.add(blob(p.crown, [0.034, 0.012, 0.058], [0, 0, 0.05], [0.15, 0, 0]))
        head.add(g)
      }
      head.add(blob(p.accent, [0.032, 0.022, 0.032], [0, 0.012, 0]))
      return [stem(1.3), head]
    }
    case 'clover':
      // Three leaflets, each a heart of two lobes.
      return [
        stem(),
        ...[0, 1, 2].flatMap((i) => {
          const g = new THREE.Group()
          g.position.y = 0.11
          g.rotation.set(0, (i / 3) * Math.PI * 2 + 0.5, 1.05, 'YZX')
          for (const s of [-1, 1]) g.add(blob(p.crown, [0.032, 0.011, 0.042], [s * 0.028, 0.06, 0], [0, 0, s * 0.4]))
          return [g]
        }),
      ]
    case 'mushroom': {
      const cap = new THREE.Mesh(shared.cap, p.crown)
      cap.scale.set(0.11, 0.08, 0.11)
      cap.position.y = 0.06
      // On the cap's surface: unit directions over its dome, scaled out to it.
      const spots = [[0.45, 0.6, 0.65], [-0.6, 0.55, 0.55], [0.1, 0.95, -0.3], [-0.3, 0.5, -0.8], [0.75, 0.45, -0.45], [-0.05, 0.75, 0.65]].map((d) => {
        const l = Math.hypot(d[0], d[1], d[2])
        return blob(p.accent, [0.014, 0.008, 0.014], [(d[0] / l) * 0.11, 0.06 + (d[1] / l) * 0.08, (d[2] / l) * 0.11], [Math.atan2(d[2], d[1]), 0, -Math.atan2(d[0], d[1])])
      })
      const s = stem(0.7)
      s.scale.set(1.8, 0.7, 1.8)
      return [s, cap, ...spots]
    }
    case 'berries': {
      const leaf = new THREE.Mesh(shared.leaf, p.crown)
      leaf.scale.setScalar(0.6)
      leaf.position.set(0, 0.07, 0)
      leaf.rotation.set(-0.3, 0.8, 0.6)
      const berries = [[0.03, 0.11, 0.015], [-0.027, 0.105, 0.022], [0, 0.135, -0.012]].map((q) => blob(p.accent, [0.028, 0.028, 0.028], q as [number, number, number]))
      return [stem(1.1), leaf, ...berries]
    }
    case 'tuft':
      // Grass blades fanned from one point, their tips in the accent.
      return [-2, -1, 0, 1, 2].flatMap((i) => {
        const g = new THREE.Group()
        g.rotation.set(0.15 * (i % 2), 0, i * 0.28)
        const h = 0.2 - Math.abs(i) * 0.025
        const blade = new THREE.Mesh(shared.blade, p.crown)
        blade.scale.y = h / 0.16
        blade.position.y = h / 2
        const tip = blob(p.accent, [0.009, 0.018, 0.009], [0, h * 0.92, 0])
        g.add(blade, tip)
        return [g]
      })
    case 'none':
      return []
  }
}

export type InhabitantModel = {
  group: THREE.Group
  /** Everything above the feet: what bobs, tilts and breathes. */
  torso: THREE.Group
  /** Advances its animation: a pose, real seconds, and how fast it walks (for the step rate). */
  animate: (pose: Pose, time: number) => void
  setCoat: (coat: number) => void
  /** Wears a look: its colours, eyes and crown. The same model, re-dressed. */
  setLook: (look: Look) => void
}

/** One of the game's four coats by number, or any look. */
export function inhabitantModel(coat: number | Look): InhabitantModel {
  const group = new THREE.Group()
  const figure = new THREE.Group()
  figure.scale.setScalar(SIZE)
  group.add(figure)
  const torso = new THREE.Group()
  figure.add(torso)

  const body = new THREE.Mesh()
  body.scale.set(...BODY_SCALE)
  body.position.y = BODY_Y
  torso.add(body)

  // Each eye in a holder: the holder takes the look's size and place, the eye its blink.
  const eyes: THREE.Mesh[] = []
  const holders: THREE.Group[] = []
  const cheeks: THREE.Mesh[] = []
  for (const s of [-1, 1]) {
    const holder = new THREE.Group()
    const eye = new THREE.Mesh(shared.eye)
    eye.scale.set(1, 1.15, 0.7)
    const glint = new THREE.Mesh(shared.glint, white)
    glint.position.set(0.015, 0.018, 0.03)
    eye.add(glint)
    holder.add(eye)
    const cheek = new THREE.Mesh(shared.cheek)
    cheek.rotation.y = s * 0.55
    torso.add(holder, cheek)
    eyes.push(eye)
    holders.push(holder)
    cheeks.push(cheek)
  }

  // The crown: from the top of the head, swinging with the step.
  const sprout = new THREE.Group()
  sprout.position.set(0, 0.5, 0)
  torso.add(sprout)

  const feet: THREE.Mesh[] = []
  for (const s of [-1, 1]) {
    const foot = new THREE.Mesh(shared.foot)
    foot.scale.set(1, 0.6, 1.3)
    foot.position.set(s * 0.085, 0.03, 0.02)
    figure.add(foot)
    feet.push(foot)
  }

  let crownKey = ''
  const setLook = (look: Look) => {
    const p = partsOf(look)
    body.geometry = p.bodyGeometry
    body.material = p.body
    for (const f of feet) f.material = p.foot
    for (const e of eyes) e.material = p.eye
    holders.forEach((h, k) => {
      const s = k === 0 ? -1 : 1
      const x = s * look.eyeSpacing
      // On the body's front, a hair under its surface — at the game's own place, 0.165.
      h.position.set(x, look.eyeHeight, frontAt(x, look.eyeHeight) - 0.002)
      h.scale.setScalar(look.eyeSize)
    })
    cheeks.forEach((c, k) => {
      const s = k === 0 ? -1 : 1
      const x = s * (look.eyeSpacing + 0.045)
      const y = look.eyeHeight - 0.055
      c.material = p.cheek
      c.visible = look.cheekOpacity > 0
      // Just proud of the surface, so it never sinks in where the body curves away.
      c.position.set(x, y, frontAt(x, y) + 0.014)
    })
    sprout.scale.setScalar(look.crownSize)
    const key = `${look.crown}|${look.crownColor}|${look.stemColor}|${look.crownAccent}`
    if (key !== crownKey) {
      crownKey = key
      sprout.clear()
      const parts = crownOf(look.crown, p)
      if (parts.length) sprout.add(...parts)
      sprout.traverse((x) => (x.castShadow = true))
    }
    for (const o of [...torso.children, ...feet]) {
      o.castShadow = true
      o.traverse((x) => (x.castShadow = true))
    }
  }
  setLook(typeof coat === 'number' ? COAT_LOOKS[coat % COAT_LOOKS.length] : coat)

  /**
   * Asleep, curled down into itself: sunk a little, head bowed, eyes shut, its crown drooped and
   * barely swaying, breathing slow and deep — the same creature, its own coat, at rest.
   */
  const sleep = (t: number, k = 1) => {
    torso.position.y = -0.07 * k
    torso.rotation.set(0.28 * k, 0, 0)
    const breathe = 1 + Math.sin(t * 1.3) * 0.045
    body.scale.set(1.04 / Math.sqrt(breathe), 1.18 * breathe * (1 - 0.1 * k), 0.95 / Math.sqrt(breathe))
    for (const e of eyes) e.scale.y = 0.12 + (1.15 - 0.12) * (1 - k)
    sprout.rotation.set(0.75 * k + Math.sin(t * 0.8) * 0.05, 0, 0.15 * k)
    for (const f of feet) f.position.set(f.position.x, 0.03, -0.02 * k)
  }
  const mix = (a: number, b: number, u: number) => a + (b - a) * Math.min(1, Math.max(0, u))

  /**
   * Waking, `t` seconds in (homes.ts' WAKE_BEATS): a stir and a wriggle; a stretch up; the crown
   * perking up past upright and settling, eyes opening; a peek out and up; then the walk out onto
   * the green, and a quick look round.
   */
  const wake = (t: number) => {
    if (t < 0.8) {
      sleep(t)
      torso.rotation.z = Math.sin(t * 16) * 0.07 * (1 - t / 0.8)
      return
    }
    if (t < 2.0) {
      const u = (t - 0.8) / 1.2
      sleep(t, Math.max(0, 1 - u * 1.6))
      // The stretch: taller for a moment.
      const st = Math.sin(Math.min(1, (t - 0.8) / 0.4) * Math.PI)
      body.scale.y *= 1 + 0.12 * st
      torso.position.y += 0.03 * st
      // The crown: from drooped to upright, a little past, and back.
      const p = (t - 1.2) / 0.4
      sprout.rotation.x = t < 1.2 ? 0.75 : mix(0.75, -0.45, p) + (p > 1 ? Math.sin((t - 1.6) * 12) * 0.12 * Math.max(0, 1 - (t - 1.6) / 0.4) : 0)
      // The peek: up and out.
      torso.rotation.x = t < 1.6 ? torso.rotation.x : mix(0.1, -0.18, (t - 1.6) / 0.4)
      return
    }
    if (t < 2.8) {
      walkPose(t * 9)
      return
    }
    idleBase(t)
    torso.rotation.y = Math.sin((t - 2.8) * 7) * 0.45
  }
  const idleBase = (t: number) => {
    torso.position.y = 0
    torso.rotation.set(0, 0, 0)
    const breathe = 1 + Math.sin(t * 2.2) * 0.025
    body.scale.set(1 / Math.sqrt(breathe), 1.18 * breathe, 0.95 / Math.sqrt(breathe))
    for (const e of eyes) e.scale.y = 1.15
    sprout.rotation.set(Math.sin(t * 1.3) * 0.08, 0, 0)
    for (const f of feet) f.position.set(f.position.x, 0.03, 0.02)
  }
  const walkPose = (ph: number) => {
    torso.position.y = Math.abs(Math.sin(ph)) * 0.035
    torso.rotation.set(0, 0, Math.sin(ph) * 0.09)
    body.scale.set(1, 1.18, 0.95)
    for (const e of eyes) e.scale.y = 1.15
    sprout.rotation.set(Math.sin(ph * 0.5) * 0.25, 0, Math.cos(ph * 0.5) * 0.2)
    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? 1 : -1
      feet[k].position.z = 0.02 + Math.sin(ph) * 0.07 * s
      feet[k].position.y = 0.03 + Math.max(0, Math.sin(ph) * s) * 0.04
    }
  }

  const animate = (pose: Pose, t: number) => {
    if (pose === 'sleep') return sleep(t)
    if (pose === 'wake') return wake(t)
    const walking = pose === 'walk' || pose === 'discover'
    const rate = pose === 'discover' ? 13 : 9
    const ph = t * rate
    // Bob and waddle when walking; breathe when not.
    const planting = pose === 'plant'
    torso.position.y = walking ? Math.abs(Math.sin(ph)) * (pose === 'discover' ? 0.06 : 0.035) : planting ? -0.04 : 0
    torso.rotation.z = walking ? Math.sin(ph) * 0.09 : pose === 'puzzled' ? 0.28 + Math.sin(t * 5) * 0.04 : 0
    // Planting: a bow forward to the ground and back, twice a second — pressing the seed in.
    torso.rotation.x = planting ? 0.35 + 0.25 * Math.max(0, Math.sin(t * 12)) : 0
    const breathe = walking ? 1 : 1 + Math.sin(t * 2.2) * 0.025
    body.scale.set(1 / Math.sqrt(breathe), 1.18 * breathe, 0.95 / Math.sqrt(breathe))
    // Glance about when idle; shake the head, puzzled.
    torso.rotation.y = pose === 'idle' ? Math.sin(t * 0.6) * 0.35 * Math.max(0, Math.sin(t * 0.23)) : pose === 'puzzled' ? Math.sin(t * 7) * 0.18 : 0
    for (let k = 0; k < 2; k++) {
      const s = k === 0 ? 1 : -1
      feet[k].position.z = 0.02 + (walking ? Math.sin(ph) * 0.07 * s : 0)
      feet[k].position.y = 0.03 + (walking ? Math.max(0, Math.sin(ph) * s) * 0.04 : 0)
    }
    // Blink every few seconds.
    const blink = (t % 3.7) < 0.12 ? 0.15 : 1.15
    for (const e of eyes) e.scale.y = blink
    // The leaf swings with the step, perks up discovering, droops puzzled.
    sprout.rotation.x = planting ? -0.5 : pose === 'puzzled' ? 0.9 : pose === 'discover' ? -0.25 + Math.sin(ph) * 0.15 : walking ? Math.sin(ph * 0.5) * 0.25 : Math.sin(t * 1.3) * 0.08
    sprout.rotation.z = walking ? Math.cos(ph * 0.5) * 0.2 : 0
  }
  animate('idle', 0)

  return {
    group,
    torso,
    animate,
    setCoat: (c: number) => setLook(COAT_LOOKS[c % COAT_LOOKS.length]),
    setLook,
  }
}

const basis = new THREE.Matrix4()
const vUp = new THREE.Vector3()
const vFwd = new THREE.Vector3()
const vRight = new THREE.Vector3()

/**
 * The inhabitants of a scene, drawn: one model each, placed on its surface
 * and animated by its behavior. `sync` is called each frame; models come and
 * go with the agents. Hiding hides the models only — the agents carry on.
 */
export class InhabitantsView {
  readonly group = new THREE.Group()
  private models = new Map<number, InhabitantModel>()
  /** What each model is wearing: the look object (or coat) it was last dressed in. */
  private dressed = new Map<number, Look | number>()

  constructor() {
    // The room a body takes is the model's own, measured once — so a new model needs nothing else.
    setBody(measureBody())
  }
  /** The help bubble over each one stranded on the lawn (a fallen one that can be given a plant). */
  private helps = new Map<number, THREE.Sprite>()
  private time = 0

  set visible(v: boolean) {
    this.group.visible = v
  }
  get visible() {
    return this.group.visible
  }

  sync(agents: Inhabitant[], dt: number) {
    this.time += dt
    const seen = new Set<number>()
    for (const a of agents) {
      seen.add(a.id)
      let m = this.models.get(a.id)
      if (!m) {
        m = inhabitantModel(a.look ?? a.coat)
        this.models.set(a.id, m)
        this.group.add(m.group)
        this.dressed.set(a.id, a.look ?? a.coat)
      } else if (this.dressed.get(a.id) !== (a.look ?? a.coat)) {
        // Another world, the same number: its own look (or coat) this time.
        const look = a.look ?? a.coat
        if (typeof look === 'number') m.setCoat(look)
        else m.setLook(look)
        this.dressed.set(a.id, look)
      }
      // Fallen ones are off the graph on purpose — on the lawn, getting up, planting, waiting.
      // Asleep or waking, it is in its nest, off the graph: drawn there.
      // Arriving, it is inside its closed pod until the pod opens: not drawn till it comes out.
      m.group.visible = (a.cell >= 0 || a.behavior === 'stranded' || !!a.fallen || a.life !== 'awake') && !(a.life === 'arriving' && a.arrive < ARRIVE_BEATS.emerge)
      const needsHelp = !!a.fallen && a.behavior === 'stranded'
      let help = this.helps.get(a.id)
      if (needsHelp && !help) {
        help = new THREE.Sprite(helpMaterial())
        help.scale.setScalar(0.55)
        this.helps.set(a.id, help)
        m.group.add(help)
      }
      if (help) {
        help.visible = needsHelp
        // A gentle bob above its head, in its own up.
        help.position.set(0, HEIGHT * 1.55 + Math.sin(this.time * 3 + a.id) * 0.06, 0)
      }
      vUp.set(a.up[0], a.up[1], a.up[2]).normalize()
      vFwd.set(a.heading[0], a.heading[1], a.heading[2])
      vFwd.addScaledVector(vUp, -vFwd.dot(vUp))
      if (vFwd.lengthSq() < 1e-6) vFwd.set(0, 0, 1).addScaledVector(vUp, -vUp.z)
      vFwd.normalize()
      vRight.crossVectors(vUp, vFwd).normalize()
      basis.makeBasis(vRight, vUp, vFwd)
      m.group.quaternion.setFromRotationMatrix(basis)
      // Stand off the surface, clear of the leaves — but on bare lawn (fallen, off the graph) on it —
      // shifted by the room its body needs (space.ts' `settle`).
      // On what is under it (agent.ts' `stand`): the leaves' top, or the bare surface.
      const lift = (a.fallen && a.cell < 0 ? 0.04 : a.stand) + FOOT
      const o = add3(a.offset, a.exit)
      m.group.position.set(a.pos[0] + o[0] + vUp.x * lift, a.pos[1] + o[1] + vUp.y * lift, a.pos[2] + o[2] + vUp.z * lift)
      const life = lifePose(a)
      m.animate(life ?? poseOf(a.behavior, a.next >= 0), life === 'wake' ? a.wake : this.time + a.id * 1.7)
    }
    for (const [id, m] of this.models) {
      if (seen.has(id)) continue
      this.group.remove(m.group)
      this.models.delete(id)
      this.dressed.delete(id)
      this.helps.delete(id)
    }
  }

  /** Whether one's help bubble is showing: it is stranded on the lawn and can be given a plant. */
  hasHelp(id: number): boolean {
    return !!this.helps.get(id)?.visible
  }

  /** The model of one agent, for the studio's labels and camera. */
  modelOf(id: number): InhabitantModel | undefined {
    return this.models.get(id)
  }

  dispose() {
    // Geometry and materials are shared across every view, for the page's lifetime.
    this.group.clear()
    this.models.clear()
  }
}
