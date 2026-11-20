import * as THREE from 'three'
import { buildCrown, SLOT, SLOT_COUNT, type PartDyn } from './crowns'
import { ellipsoid, lathe, triangles, tube } from './geometry'
import { EYE, paletteSet, type ColourSet } from './palettes'
import { contactShadow, newLook, withLook, type Look } from './look'
import type { Attach, BodyShape, Design } from './params'

/**
 * A design, built: the meshes and the joints the animation moves.
 *
 * The species is in this file. Whatever the sliders say, every creature is
 * a torso and a head that overlap (no neck), a pale face and belly, two bead
 * eyes and a small mouth, twig limbs a shade darker than the body, and a
 * crown growing from a collar on the head. Those shared rules are what make
 * eight different silhouettes read as one family.
 *
 * Joint hierarchy:
 *   root ─ legs (hip pivots, lowered when sitting)
 *        └ torso (pivot at the hips: bob, lean, roll, squash)
 *            ├ arms (shoulder pivots)
 *            └ neck (head turn, nod, tilt)
 *                ├ head, eyes, mouth
 *                └ crown (at the socket) ─ parts (each bends on its own)
 *
 * Local axes: +y up, +z forward (the face), +x the creature's left.
 */

const SHAPES: Record<BodyShape, { torso: number; bulge: number; fullness: number; depth: number; headAspect: number; bend: number }> = {
  //            torso half-width / H, height of the widest point, end roundness, front-to-back, head width / height, forward bend
  round: { torso: 0.36, bulge: 0.5, fullness: 0.55, depth: 0.92, headAspect: 1.12, bend: 0 },
  pear: { torso: 0.33, bulge: 0.36, fullness: 0.6, depth: 0.86, headAspect: 1.0, bend: 0 },
  slender: { torso: 0.22, bulge: 0.46, fullness: 0.5, depth: 0.86, headAspect: 0.94, bend: 0 },
  squat: { torso: 0.43, bulge: 0.45, fullness: 0.38, depth: 0.8, headAspect: 1.3, bend: 0 },
  bean: { torso: 0.29, bulge: 0.5, fullness: 0.55, depth: 1.0, headAspect: 1.04, bend: 0.38 },
}

const ATTACH_DIR: Record<Attach, THREE.Vector3> = {
  top: new THREE.Vector3(0, 1, 0),
  back: new THREE.Vector3(0, Math.cos(0.9), -Math.sin(0.9)),
  brow: new THREE.Vector3(0, Math.cos(0.55), Math.sin(0.55)),
  side: new THREE.Vector3(Math.sin(0.75), Math.cos(0.75), 0),
}

/** The shared height: 1.1 units, as Wildform's inhabitants stand (src/inhabitants/inhabitantMesh.ts). */
export const NORM_HEIGHT = 1.1

export type Dims = {
  H: number
  hipY: number
  legLen: number
  hipX: number
  torsoBottom: number
  torsoTop: number
  shoulder: THREE.Vector3
  armLen: number
  neck: THREE.Vector3
  head: THREE.Vector3
  headR: THREE.Vector3
  /** Widest the creature gets, crown excluded: for spacing a gallery. */
  halfWidth: number
  /** How far the arms hang out from the body at rest, radians: enough to clear the torso below the shoulder. */
  armSplay: number
}

export type BendPart = {
  mesh: THREE.Mesh
  pivot: THREE.Group
  base: Float32Array
  baseNormal: Float32Array
  w: Float32Array
  length: number
  dyn: PartDyn
  pitch: number
  /** Spring state: rotation about the part's x (droop, +) and z (sideways). */
  ax: number
  az: number
  vx: number
  vz: number
}

export type CreatureModel = {
  design: Design
  dims: Dims
  root: THREE.Group
  torso: THREE.Group
  neck: THREE.Group
  legs: THREE.Group[]
  arms: THREE.Group[]
  eyes: THREE.Object3D[]
  mouth: THREE.Mesh
  crown: THREE.Group
  parts: BendPart[]
  /** Every mesh, for picking, shadows and the silhouette swap. */
  meshes: THREE.Mesh[]
  triangles: number
  /** Rim light and camouflage, shared by its materials (look.ts). */
  look: Look
  /** The contact shadow under its feet: not one of `meshes`, so picking, bounds and ink ignore it. */
  shadow: THREE.Mesh
  /** Colour or ink: ink draws every mesh with one flat material. */
  setInk: (ink: THREE.Material | null) => void
  dispose: () => void
}

/** Torso half-width at fraction v of its height. The widest point moves with `bulge`; `fullness` squares the ends off. */
function torsoProfile(v: number, s: (typeof SHAPES)[BodyShape]) {
  const gamma = Math.log(0.5) / Math.log(s.bulge)
  const u = Math.pow(Math.min(Math.max(v, 0), 1), gamma)
  return Math.pow(Math.sin(Math.PI * u), s.fullness)
}

export function dimensions(d: Design): Dims {
  const b = d.body
  const s = SHAPES[b.shape]
  const H = NORM_HEIGHT * b.height
  const legLen = b.legs * 0.2 * H
  const footH = 0.045 * H
  const hipY = footH + legLen + 0.02 * H
  const torsoBottom = hipY - 0.05 * H
  const Hb = H - torsoBottom
  const ry = 0.5 * b.head * Hb * 1.18
  const rx = ry * s.headAspect * (1 + (b.width - 1) * 0.5)
  const head = new THREE.Vector3(0, H - ry, s.bend * 0.55 * s.torso * H)
  const torsoTop = head.y + ry * 0.15
  const Rt = s.torso * H * b.width
  const torsoH = torsoTop - torsoBottom
  const vShoulder = 0.72
  const shoulderY = torsoBottom + vShoulder * torsoH
  const shoulderR = Rt * torsoProfile(vShoulder, s)
  const armLen = Math.max(0.03 * H, Math.min((0.06 + 0.3 * b.arms) * H, shoulderY - hipY * 0.6 - 0.06 * H))
  // An arm hanging straight down from the shoulder would pass inside any
  // body that widens below it (pear, round, bean). Find the widest the torso
  // gets over the arm's reach and splay the arm just past it.
  let splay = 0.12
  for (let k = 1; k <= 8; k++) {
    const drop = (armLen * k) / 8
    const v = (shoulderY - drop - torsoBottom) / torsoH
    if (v <= 0) break
    const need = Rt * torsoProfile(v, s) + 0.035 * H - shoulderR * 0.9
    if (need > 0) splay = Math.max(splay, Math.atan2(need, drop))
  }
  return {
    H,
    hipY,
    legLen,
    hipX: Rt * 0.45 * Math.max(0.7, torsoProfile(0.15, s)),
    torsoBottom,
    torsoTop,
    shoulder: new THREE.Vector3(shoulderR * 0.9, shoulderY, 0),
    armLen,
    armSplay: Math.min(0.9, splay),
    neck: new THREE.Vector3(0, head.y - ry * 0.55, head.z * 0.6),
    head,
    headR: new THREE.Vector3(rx, ry, rx * 0.95),
    halfWidth: Math.max(Rt, rx) + 0.06 * H,
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function paint(geo: THREE.BufferGeometry, base: THREE.Color, pale: THREE.Color, weight: (p: THREE.Vector3, n: THREE.Vector3) => number) {
  const pos = geo.getAttribute('position')
  const nor = geo.getAttribute('normal')
  const col = new Float32Array(pos.count * 3)
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  const c = new THREE.Color()
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i)
    n.fromBufferAttribute(nor, i)
    c.copy(base).lerp(pale, weight(p, n))
    col[i * 3] = c.r
    col[i * 3 + 1] = c.g
    col[i * 3 + 2] = c.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
}

export function buildModel(d: Design, colours: ColourSet = 'readable'): CreatureModel {
  const dims = dimensions(d)
  const { H } = dims
  const shape = SHAPES[d.body.shape]
  const set = paletteSet(colours)
  const pal = set[d.palette] ?? set[0]
  const look = newLook()
  const disposables: { dispose: () => void }[] = []
  const meshes: THREE.Mesh[] = []
  const own = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x)
    return x
  }
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[]) => {
    const m = new THREE.Mesh(own(geo), mat)
    m.castShadow = true
    meshes.push(m)
    return m
  }

  const skinMat = own(withLook(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), look))
  const limbMat = own(withLook(new THREE.MeshStandardMaterial({ color: pal.limb, roughness: 0.85 }), look))
  const eyeMat = own(new THREE.MeshStandardMaterial({ color: EYE, roughness: 0.3 }))
  const glintMat = own(new THREE.MeshBasicMaterial({ color: 0xffffff }))
  const slotColours = [pal.crown, pal.stem, pal.accent, pal.accent, pal.face, pal.limb]
  const crownMats = slotColours.map((c, i) => own(withLook(new THREE.MeshStandardMaterial({ color: c, roughness: i === SLOT.leaf ? 0.65 : 0.8, side: THREE.DoubleSide }), look)))
  if (crownMats.length !== SLOT_COUNT) throw new Error('crown material slots out of step')
  const body = new THREE.Color(pal.body)
  const face = new THREE.Color(pal.face)

  const root = new THREE.Group()
  const torso = new THREE.Group()
  torso.position.set(0, dims.hipY, 0)
  root.add(torso)

  // Torso: a lathe of the shape's profile, bent forward for a bean, pale down the front.
  const Rt = shape.torso * H * d.body.width
  const torsoH = dims.torsoTop - dims.torsoBottom
  const profile: [number, number][] = []
  for (let k = 0; k <= 24; k++) {
    const v = k / 24
    profile.push([Rt * torsoProfile(v, shape), dims.torsoBottom + v * torsoH - dims.hipY])
  }
  const torsoGeo = lathe(profile, 28, shape.depth)
  if (shape.bend) {
    const p = torsoGeo.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const v = (p.getY(i) + dims.hipY - dims.torsoBottom) / torsoH
      p.setZ(i, p.getZ(i) - shape.bend * Rt * Math.sin(Math.PI * v) + shape.bend * Rt * 0.5)
    }
    torsoGeo.computeVertexNormals()
  }
  paint(torsoGeo, body, face, (p, n) => {
    const v = (p.y + dims.hipY - dims.torsoBottom) / torsoH
    return 0.8 * smooth(0.55, 0.92, n.z) * smooth(0.1, 0.3, v) * (1 - smooth(0.62, 0.85, v))
  })
  torso.add(mesh(torsoGeo, skinMat))

  // Head: an ellipsoid on the neck pivot, a pale face mask on the front.
  const neck = new THREE.Group()
  neck.position.copy(dims.neck).sub(new THREE.Vector3(0, dims.hipY, 0))
  torso.add(neck)
  const headOff = dims.head.clone().sub(dims.neck)
  const R = dims.headR
  const headGeo = ellipsoid(R.x, R.y, R.z, 28, 20)
  headGeo.translate(headOff.x, headOff.y, headOff.z)
  paint(headGeo, body, face, (_p, n) => smooth(0.45, 0.85, n.z) * (1 - smooth(0.3, 0.7, n.y)) * 0.92)
  neck.add(mesh(headGeo, skinMat))

  // Eyes: dark beads on the face, with a glint. Squashed in y to blink.
  const eyes: THREE.Object3D[] = []
  const eyeR = 0.17 * Math.min(R.x, R.y) * d.body.eyeSize
  const az = (34 * Math.PI) / 180 * d.body.eyeSpacing
  const el = -0.06
  const eyeGeo = own(new THREE.SphereGeometry(eyeR, 14, 10))
  const glintGeo = own(new THREE.SphereGeometry(eyeR * 0.28, 8, 6))
  for (const sgn of [1, -1]) {
    const dir = new THREE.Vector3(Math.sin(az * sgn) * Math.cos(el), Math.sin(el), Math.cos(az * sgn) * Math.cos(el))
    const p = new THREE.Vector3(dir.x * R.x, dir.y * R.y, dir.z * R.z).add(headOff)
    const nrm = new THREE.Vector3(dir.x / R.x, dir.y / R.y, dir.z / R.z).normalize()
    const pivot = new THREE.Group()
    pivot.position.copy(p).addScaledVector(nrm, -eyeR * 0.35)
    pivot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), nrm)
    const eye = new THREE.Mesh(eyeGeo, eyeMat)
    eye.scale.set(1, 1.12, 0.6)
    const glint = new THREE.Mesh(glintGeo, glintMat)
    glint.position.set(eyeR * 0.32 * sgn, eyeR * 0.38, eyeR * 0.5)
    pivot.add(eye, glint)
    meshes.push(eye, glint)
    eye.castShadow = true
    neck.add(pivot)
    eyes.push(pivot)
  }

  // Mouth: a short dark arc under the eyes.
  const mouthGeo = own(new THREE.TorusGeometry(R.x * 0.11, R.x * 0.022, 4, 10, Math.PI * 0.8))
  mouthGeo.rotateZ(Math.PI * 1.1)
  const mouth = new THREE.Mesh(mouthGeo, eyeMat)
  const mdir = new THREE.Vector3(0, Math.sin(-0.42), Math.cos(-0.42))
  mouth.position.set(0, mdir.y * R.y, mdir.z * R.z).add(headOff)
  mouth.lookAt(mouth.position.clone().add(new THREE.Vector3(0, mdir.y / R.y, mdir.z / R.z)))
  neck.add(mouth)
  meshes.push(mouth)

  // Legs: tapered twigs from the hips, each ending in a rounded foot.
  const legs: THREE.Group[] = []
  const footGeo = own(ellipsoid(0.07 * H, 0.045 * H, 0.095 * H, 12, 8))
  const legDrop = dims.hipY - 0.045 * H
  const legGeo = legDrop > 0.03 ? own(tube([new THREE.Vector3(0, 0.02 * H, 0), new THREE.Vector3(0, -legDrop, 0)], (f) => H * (0.042 - 0.012 * f), 8)) : null
  for (const sgn of [1, -1]) {
    const pivot = new THREE.Group()
    pivot.position.set(dims.hipX * sgn, dims.hipY, 0)
    if (legGeo) {
      const l = new THREE.Mesh(legGeo, limbMat)
      l.castShadow = true
      meshes.push(l)
      pivot.add(l)
    }
    const foot = new THREE.Mesh(footGeo, limbMat)
    foot.position.set(sgn * 0.01 * H, -legDrop, 0.03 * H)
    foot.castShadow = true
    meshes.push(foot)
    pivot.add(foot)
    root.add(pivot)
    legs.push(pivot)
  }

  // Arms: thinner twigs from the shoulders, a nub of a hand.
  const arms: THREE.Group[] = []
  const armGeo = own(tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -dims.armLen, 0)], (f) => H * (0.03 - 0.012 * f), 6))
  const handGeo = own(new THREE.SphereGeometry(0.034 * H, 10, 8))
  for (const sgn of [1, -1]) {
    const pivot = new THREE.Group()
    pivot.position.set(dims.shoulder.x * sgn, dims.shoulder.y - dims.hipY, dims.shoulder.z)
    const a = new THREE.Mesh(armGeo, limbMat)
    const hand = new THREE.Mesh(handGeo, limbMat)
    hand.position.y = -dims.armLen
    a.castShadow = hand.castShadow = true
    meshes.push(a, hand)
    pivot.add(a, hand)
    torso.add(pivot)
    arms.push(pivot)
  }

  // Crown: a collar at the socket, and the parts growing from it.
  const U = H * 0.42 * d.crown.size
  const built = buildCrown(d.crown, U, d.seed)
  const dir = ATTACH_DIR[d.crown.attach]
  const sock = new THREE.Vector3(dir.x * R.x, dir.y * R.y, dir.z * R.z).add(headOff)
  const sockN = new THREE.Vector3(dir.x / R.x, dir.y / R.y, dir.z / R.z).normalize()
  const crown = new THREE.Group()
  crown.position.copy(sock).addScaledVector(sockN, -0.02 * H)
  // Crown +y along the socket normal, crown +z toward the back of the head, then the tilt.
  const up = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sockN)
  const back = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI)
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), d.crown.tilt)
  crown.quaternion.copy(up).multiply(back).multiply(tilt)
  neck.add(crown)
  crown.add(mesh(built.collar, crownMats[SLOT.bark]))

  const parts: BendPart[] = []
  for (const p of built.parts) {
    const pivot = new THREE.Group()
    pivot.position.copy(p.position)
    pivot.rotation.set(p.pitch, p.yaw, 0, 'YXZ')
    const m = mesh(p.geo, crownMats)
    pivot.add(m)
    crown.add(pivot)
    const pos = p.geo.getAttribute('position') as THREE.BufferAttribute
    const nor = p.geo.getAttribute('normal') as THREE.BufferAttribute
    pos.setUsage(THREE.DynamicDrawUsage)
    nor.setUsage(THREE.DynamicDrawUsage)
    parts.push({
      mesh: m,
      pivot,
      base: new Float32Array(pos.array as Float32Array),
      baseNormal: new Float32Array(nor.array as Float32Array),
      w: p.geo.getAttribute('w').array as Float32Array,
      length: p.length,
      dyn: p.dyn,
      pitch: p.pitch,
      ax: 0,
      az: 0,
      vx: 0,
      vz: 0,
    })
  }

  // Species rule: the crown stands no taller than 80% of the body. Measured in
  // the rest pose, in the creature's frame, and scaled back if it does.
  root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  for (const p of parts) box.expandByObject(p.mesh)
  const above = box.max.y - (dims.head.y + R.y)
  if (above > 0.8 * H) crown.scale.setScalar((0.8 * H) / above)

  let tris = 0
  for (const m of meshes) tris += triangles(m.geometry)

  // The contact shadow, as wide as the body's footprint.
  const shadow = contactShadow(Math.max(0.5, 2.2 * Rt))
  own(shadow.geometry)
  own(shadow.material as THREE.Material)
  root.add(shadow)

  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  for (const m of meshes) originals.set(m, m.material)

  return {
    design: d,
    dims,
    root,
    torso,
    neck,
    legs,
    arms,
    eyes,
    mouth,
    crown,
    parts,
    meshes,
    triangles: tris,
    look,
    shadow,
    setInk: (ink) => {
      for (const m of meshes) m.material = ink ?? originals.get(m)!
      shadow.visible = !ink
    },
    dispose: () => {
      for (const x of disposables) x.dispose()
    },
  }
}

/** Exported for tests: the shared rule that every crown part carries a bend weight in [0, 1]. */
export function weightRange(m: CreatureModel): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const p of m.parts) for (const w of p.w) {
    lo = Math.min(lo, w)
    hi = Math.max(hi, w)
  }
  return [lo, hi]
}

