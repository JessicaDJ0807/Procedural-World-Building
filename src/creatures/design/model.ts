import * as THREE from 'three'
import { buildCrown, SLOT, SLOT_COUNT, type PartDyn } from './crowns'
import { ellipsoid, triangles, tube } from './geometry'
import { BodySurface, MORPHS, bodyGeometry } from './morphology'
import { EYE, paletteSet, type ColourSet } from './palettes'
import { contactShadow, newLook, withLook, type Look } from './look'
import type { Attach, Design } from './params'

/**
 * A design, built: the meshes and the joints the animation moves.
 *
 * The species is in this file. Whatever the sliders say, every creature is
 * one continuous body (morphology.ts) with its face on the body's surface, a
 * pale front from belly to brow, two bead eyes and a small mouth, twig limbs a
 * shade darker than the body, and a crown growing from a collar on the body's
 * top, back, brow or side. There is no head: the stacked head-on-a-belly read
 * as a snowman whatever the overlap.
 *
 * Joint hierarchy — the two body joints are bones, and the body is skinned to
 * them, so a look or a nod bends the upper body rather than turning a head:
 *
 *   root ─ legs (hip pivots, lowered when sitting)
 *        ├ body (a skinned mesh)
 *        └ torso bone (at the hips: bob, lean, roll, squash)
 *            ├ arms (shoulder pivots, on the body's surface)
 *            └ neck bone (at the species' neck line: the upper body turns, nods, tilts)
 *                ├ eyes, mouth (on the surface, above the neck line)
 *                └ crown (at the socket) ─ parts (each bends on its own)
 *
 * Local axes: +y up, +z forward (the face), +x the creature's left.
 */

/** Where on the body each attachment grows from: a height up the body (v) and an angle round it. */
const ATTACH_AT: Record<Attach, { v: number; theta: number }> = {
  top: { v: 1, theta: Math.PI / 2 },
  back: { v: 0.84, theta: -Math.PI / 2 },
  brow: { v: 0.9, theta: Math.PI / 2 },
  side: { v: 0.8, theta: 0 },
}

/** The shared height: 1.1 units, as Wildform's inhabitants stand (src/inhabitants/inhabitantMesh.ts). A species' stature scales it. */
export const NORM_HEIGHT = 1.1

export type Dims = {
  /** The nominal height (1.1 at 1×): limbs, crowns and motion are scaled by it. */
  H: number
  hipY: number
  legLen: number
  hipX: number
  torsoBottom: number
  /** The top of the body, crown excluded: H × the species' stature. */
  top: number
  shoulder: THREE.Vector3
  armLen: number
  /** The neck bone: where the upper body starts to turn. */
  neck: THREE.Vector3
  /** The middle of the face, on the surface. */
  face: THREE.Vector3
  /** Widest the creature gets, crown excluded: for spacing a gallery. */
  halfWidth: number
  /** How far the arms hang out from the body at rest, radians: enough to clear the body below the shoulder. */
  armSplay: number
  /** The share of a head-turn the upper body takes. */
  mobility: number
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
  /** The body's surface, for placing anything on it. */
  surface: BodySurface
  root: THREE.Group
  torso: THREE.Object3D
  neck: THREE.Object3D
  /** The one body mesh, skinned to torso and neck. */
  body: THREE.SkinnedMesh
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

export function dimensions(d: Design): { dims: Dims; surface: BodySurface } {
  const b = d.body
  const H = NORM_HEIGHT * b.height
  const m = MORPHS[b.shape]
  const legLen = b.legs * 0.2 * H * m.legs
  const footH = 0.045 * H
  const hipY = footH + legLen + 0.02 * H
  const torsoBottom = hipY - 0.05 * H
  const surface = new BodySurface(b, H, torsoBottom, d.seed)
  const shoulderP = surface.point(m.shoulder, 0)
  const shoulderY = shoulderP.y
  const armLen = Math.max(0.03 * H, Math.min((0.06 + 0.3 * b.arms) * H, shoulderY - hipY * 0.6 - 0.06 * H))
  // An arm hanging straight down from the shoulder would pass inside any body that widens below
  // it (a teardrop, a pod, a root's shoulders). Find the widest the body gets over the arm's reach
  // on that side and splay the arm just past it.
  let splay = 0.12
  for (let k = 1; k <= 8; k++) {
    const drop = (armLen * k) / 8
    const v = surface.v(shoulderY - drop)
    if (v <= 0.02) break
    const need = surface.point(v, 0).x + 0.035 * H - shoulderP.x * 0.95
    if (need > 0) splay = Math.max(splay, Math.atan2(need, drop))
  }
  let widest = 0
  for (let k = 0; k <= 20; k++) for (const t of [0, Math.PI]) widest = Math.max(widest, Math.abs(surface.point(k / 20, t).x))
  const neckV = m.neck
  const neck = new THREE.Vector3(0, surface.y(neckV), surface.point(neckV, Math.PI / 2).z - surface.halfWidth(neckV) * 0.6)
  return {
    surface,
    dims: {
      H,
      hipY,
      legLen,
      hipX: Math.min(surface.halfWidth(0.12) * 0.55, 0.16 * H),
      torsoBottom,
      top: surface.top,
      shoulder: new THREE.Vector3(shoulderP.x * 0.95, shoulderY, shoulderP.z),
      armLen,
      armSplay: Math.min(0.9, splay),
      neck,
      face: surface.point(m.face, Math.PI / 2),
      halfWidth: widest + 0.06 * H,
      mobility: m.mobility,
    },
  }
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function buildModel(d: Design, colours: ColourSet = 'readable'): CreatureModel {
  const { dims, surface } = dimensions(d)
  const { H } = dims
  const morph = MORPHS[d.body.shape]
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
  const bodyColour = new THREE.Color(pal.body)
  const faceColour = new THREE.Color(pal.face)

  const root = new THREE.Group()
  const torso = new THREE.Bone()
  torso.position.set(0, dims.hipY, 0)
  root.add(torso)
  const neck = new THREE.Bone()
  neck.position.copy(dims.neck).sub(torso.position)
  torso.add(neck)
  /** A point in the creature's frame, as a position under the neck bone (at rest). */
  const onNeck = (p: THREE.Vector3) => p.clone().sub(dims.neck)

  // The body: one surface, skinned — below the neck line to the torso, above it to the neck, with a
  // soft band between, so a look or a nod bends the upper body and the face goes with it.
  const { geo: bodyGeo, v: vs } = bodyGeometry(surface)
  const n = vs.length
  const skinIndex = new Uint16Array(n * 4)
  const skinWeight = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const w = smooth(morph.neck - 0.12, morph.neck + 0.1, vs[i])
    skinIndex[i * 4] = 0
    skinIndex[i * 4 + 1] = 1
    skinWeight[i * 4] = 1 - w
    skinWeight[i * 4 + 1] = w
  }
  bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4))
  bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4))
  // The pale front: belly up to just over the eyes, facing forward.
  const nor = bodyGeo.getAttribute('normal')
  const col = new Float32Array(n * 3)
  const c = new THREE.Color()
  const B = morph.bulbs
  for (let i = 0; i < n; i++) {
    const nz = nor.getZ(i)
    let w: number
    if (B) {
      // A head and a belly: one pale front, the face mask on the head running down into the belly
      // patch and narrowing at the waist rather than breaking there. With body colour between the
      // two (the first creatures' way) the band at the waist read as the join of two balls.
      const t = surface.headShare(vs[i])
      const face = smooth(0.45, 0.85, nz) * (1 - smooth(0.3, 0.7, nor.getY(i))) * 0.92 * smooth(0.4, 0.75, t)
      const u = vs[i] / (2 * B.belly.share)
      const belly = 0.8 * smooth(0.55, 0.92, nz) * smooth(0.1, 0.3, u) * (1 - smooth(0.75, 1.05, u))
      const waist = 0.75 * smooth(0.6, 0.95, nz) * smooth(0.25, 0.4, t) * (1 - smooth(0.6, 0.8, t))
      w = Math.max(face, belly, waist)
    } else w = 0.85 * smooth(0.42, 0.88, nz) * smooth(0.06, 0.24, vs[i]) * (1 - smooth(morph.face + 0.08, morph.face + 0.2, vs[i]))
    c.copy(bodyColour).lerp(faceColour, w).toArray(col, i * 3)
  }
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const body = new THREE.SkinnedMesh(own(bodyGeo), skinMat)
  body.castShadow = true
  // Its bounds move with the bones; never culled by a stale sphere.
  body.frustumCulled = false
  meshes.push(body)
  root.add(body)

  // Eyes: dark beads on the surface, either side of the face's middle, sized to the face — the
  // body's girth there, within limits, so a trunk's eyes don't vanish and a pod's don't swamp it.
  const eyes: THREE.Object3D[] = []
  const faceR = Math.min(0.3 * H, Math.max(0.17 * H, surface.halfWidth(morph.face)))
  const eyeR = 0.17 * faceR * d.body.eyeSize
  // On a head the eyes sit as they first did, 34° × spacing either side; on a narrower or wider
  // body the angle is scaled so they stay as far apart.
  const az = ((34 * Math.PI) / 180) * d.body.eyeSpacing * (B ? 1 : Math.min(1.25, (0.22 * H) / surface.halfWidth(morph.face)))
  const eyeGeo = own(new THREE.SphereGeometry(eyeR, 14, 10))
  const glintGeo = own(new THREE.SphereGeometry(eyeR * 0.28, 8, 6))
  for (const sgn of [1, -1]) {
    const theta = Math.PI / 2 - sgn * az
    const p = surface.point(morph.face, theta)
    const nrm = surface.normal(morph.face, theta)
    const pivot = new THREE.Group()
    pivot.position.copy(onNeck(p)).addScaledVector(nrm, -eyeR * 0.35)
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

  // Mouth: a short dark arc under the eyes, on the surface.
  // Close under the eyes; on a head-and-belly body, lower fell into the waist and vanished.
  const mouthV = morph.face - ((B ? 0.06 : 0.085) * H) / (surface.top - surface.bottom)
  const mouthGeo = own(new THREE.TorusGeometry(faceR * 0.11, faceR * 0.022, 4, 10, Math.PI * 0.8))
  mouthGeo.rotateZ(Math.PI * 1.1)
  const mouth = new THREE.Mesh(mouthGeo, eyeMat)
  const mp = surface.point(mouthV, Math.PI / 2)
  const mn = surface.normal(mouthV, Math.PI / 2)
  mouth.position.copy(onNeck(mp)).addScaledVector(mn, 0.004 * H)
  mouth.lookAt(mouth.position.clone().add(mn))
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
  const at = ATTACH_AT[d.crown.attach]
  const sock = at.v >= 1 ? surface.pole(true) : surface.point(at.v, at.theta)
  const sockN = at.v >= 1 ? new THREE.Vector3(0, 1, 0) : surface.normal(at.v, at.theta)
  sock.copy(onNeck(sock))
  const crown = new THREE.Group()
  // A cap is grown from the body, not set on it: sunk by its own stalk and a little more, so the
  // body's rounded top fills the cap from inside and the brim comes down over it. Set on top, the
  // stalk showed as a gap and the cap read as a lid.
  crown.position.copy(sock).addScaledVector(sockN, d.crown.type === 'cap' ? -(0.2 * U + 0.07 * H) : -0.02 * H)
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
  const above = box.max.y - dims.top
  if (above > 0.8 * H) crown.scale.setScalar((0.8 * H) / above)

  let tris = 0
  for (const m of meshes) tris += triangles(m.geometry)

  // The contact shadow, as wide as the body's footprint.
  const shadow = contactShadow(Math.max(0.5, 2 * (dims.halfWidth - 0.06 * H)))
  own(shadow.geometry)
  own(shadow.material as THREE.Material)
  root.add(shadow)

  const originals = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>()
  for (const m of meshes) originals.set(m, m.material)

  // Bind the body to its two bones in the rest pose.
  root.updateMatrixWorld(true)
  body.bind(new THREE.Skeleton([torso, neck]))

  return {
    design: d,
    dims,
    surface,
    root,
    torso,
    neck,
    body,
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

