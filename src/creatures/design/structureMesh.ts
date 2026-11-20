import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../../noise'
import type { Structure } from './life'
import { paletteSet, type ColourSet } from './palettes'

/**
 * What grows where two creatures meet (life.ts), drawn and grown.
 *
 * Four forms, each grown its own way, all "drawn by nature" — the geometry is
 * revealed along its curves, never popped in:
 *
 * - **Living bridge** (after a chase, on open ground): two root legs at each
 *   end, a deck and two rails, all growing **from both ends** to meet in the
 *   middle — each creature's side reaching for the other's.
 * - **Root arch** (after a chase, in the moss or flowers): three strands from
 *   each end twisting up to meet at the top, from both ends.
 * - **Hanging pod** (a quiet meeting, by the wall, a planter or the flowers):
 *   a stalk grows up from the ground and over in a crook; the pod unfolds at
 *   its tip and hangs, then swings to rest.
 * - **Root column** (a quiet meeting, in the meadow or moss): three strands
 *   spiral up, and a canopy unfolds on top.
 *
 * Buds and leaves come last, and the buds are the two creatures' accent
 * colours, half each: what they grew together carries both.
 *
 * A tube's index is in sections along it, so drawing a prefix of it draws it
 * out from its root; reordering the sections (0, n−1, 1, n−2, …) draws it
 * from both ends at once.
 */

const ROOT = new THREE.Color('#6f5a45')
const ROOT_TIP = new THREE.Color('#7f8f52')
const DECK = new THREE.Color('#a99c7c')
const MOSS = new THREE.Color('#87915a')
const LEAVES = ['#5f8a55', '#7d9046', '#6b7f4c', '#8a9a52'].map((c) => new THREE.Color(c))
const POD = new THREE.Color('#d9d2bd')

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))
const span = (u: number, a: number, b: number) => ease((u - a) / (b - a))
/** Overshoots a little before settling: an opening, not a slide. */
const outBack = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2))

function colourAlong(geo: THREE.BufferGeometry, per: number, from: THREE.Color, to: THREE.Color) {
  const n = geo.getAttribute('position').count
  const col = new Float32Array(n * 3)
  const c = new THREE.Color()
  const rings = n / per
  for (let i = 0; i < n; i++) {
    const t = Math.floor(i / per) / Math.max(1, rings - 1)
    c.copy(from).lerp(to, t * 0.8).toArray(col, i * 3)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
}

/** Reorders a geometry's index chunks — one per section along a curve — to draw from both ends inward. */
function fromBothEnds(geo: THREE.BufferGeometry, perSection: number) {
  const index = geo.index
  if (!index) return
  const src = index.array
  const sections = Math.floor(src.length / perSection)
  const out = new (src.constructor as Uint16ArrayConstructor | Uint32ArrayConstructor)(src.length)
  let w = 0
  for (let k = 0; k < sections; k++) {
    const s = k % 2 === 0 ? k / 2 : sections - 1 - (k - 1) / 2
    for (let j = 0; j < perSection; j++) out[w++] = src[s * perSection + j]
  }
  for (let j = sections * perSection; j < src.length; j++) out[w++] = src[j]
  geo.setIndex(new THREE.BufferAttribute(out, 1))
}

const RADIAL = 6

type Strand = { curve: THREE.CatmullRomCurve3; mesh: THREE.Mesh; both: boolean; from: number; to: number }

export type StructureObject = {
  group: THREE.Group
  /** Grown 0–1 (its event's emergence); and the settle, seconds since grown (−1 before). */
  grow: (u: number, settle: number) => void
  /** Where it is growing now: the tips, for the effects. */
  tips: (u: number, out: THREE.Vector3[]) => number
  /** Its curves, for the debug view. */
  curves: THREE.Vector3[][]
  dispose: () => void
}

export function structureObject(s: Structure, colours: ColourSet): StructureObject {
  const r = mulberry32(s.seed + 7)
  const group = new THREE.Group()
  const disposables: { dispose: () => void }[] = []
  const own = <T extends { dispose: () => void }>(x: T) => {
    disposables.push(x)
    return x
  }
  const rootMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }))
  const deckMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }))
  const leafMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }))
  const pal = paletteSet(colours)
  const buds = [new THREE.Color(pal[s.palettes[0]]?.accent ?? '#d8b44a'), new THREE.Color(pal[s.palettes[1]]?.accent ?? '#d8b44a')]

  const A = new THREE.Vector3(s.a.x, 0, s.a.z)
  const B = new THREE.Vector3(s.b.x, 0, s.b.z)
  const M = new THREE.Vector3(s.mid.x, 0, s.mid.z)
  const along = B.clone().sub(A)
  const len = Math.max(0.01, along.length())
  const dir = len > 0.02 ? along.clone().normalize() : new THREE.Vector3(1, 0, 0)
  const side = new THREE.Vector3(-dir.z, 0, dir.x)

  const strands: Strand[] = []
  const curves: THREE.Vector3[][] = []
  /** A tube along points, drawn over [from, to] of the growth, from its root or from both ends. */
  const strand = (pts: THREE.Vector3[], radius: number, both: boolean, from: number, to: number) => {
    const curve = new THREE.CatmullRomCurve3(pts)
    const segs = Math.max(10, Math.round(curve.getLength() * 16))
    const geo = new THREE.TubeGeometry(curve, segs, radius, RADIAL, false)
    colourAlong(geo, RADIAL + 1, ROOT, ROOT_TIP)
    if (both) fromBothEnds(geo, RADIAL * 6)
    const mesh = new THREE.Mesh(own(geo), rootMat)
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
    strands.push({ curve, mesh, both, from, to })
    curves.push(pts)
    return curve
  }

  // Leaves and buds: one merged mesh, ordered so a prefix opens where growth reached first.
  const leafParts: { geo: THREE.BufferGeometry; order: number }[] = []
  const leafShape = new THREE.Shape()
  leafShape.moveTo(0, 0)
  leafShape.quadraticCurveTo(0.55, 0.45, 0, 1)
  leafShape.quadraticCurveTo(-0.55, 0.45, 0, 0)
  const leafBase = new THREE.ShapeGeometry(leafShape, 2)
  const budBase = new THREE.IcosahedronGeometry(1, 0)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const sprinkle = (curve: THREE.CatmullRomCurve3, n: number, budShare: number, orderOf: (t: number) => number) => {
    for (let k = 0; k < n; k++) {
      const t = 0.08 + r() * 0.84
      const p = curve.getPointAt(t)
      const bud = r() < budShare
      const g = (bud ? budBase : leafBase).clone()
      const size = bud ? 0.035 + r() * 0.02 : 0.09 + r() * 0.06
      e.set((r() - 0.5) * 2.4, r() * 6.3, (r() - 0.5) * 2.4)
      q.setFromEuler(e)
      m4.compose(p.add(new THREE.Vector3((r() - 0.5) * 0.08, 0.02, (r() - 0.5) * 0.08)), q, new THREE.Vector3(size, size, size))
      g.applyMatrix4(m4)
      const c = bud ? buds[t < 0.5 ? 0 : 1] : LEAVES[Math.floor(r() * LEAVES.length)]
      const col = new Float32Array(g.getAttribute('position').count * 3)
      for (let i = 0; i < col.length; i += 3) c.toArray(col, i)
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      leafParts.push({ geo: g.index ? g.toNonIndexed() : g, order: orderOf(t) })
    }
  }

  // Parts that settle or unfold, posed in grow().
  const settleGroup = new THREE.Group()
  group.add(settleGroup)
  let deck: THREE.Mesh | null = null
  let pod: THREE.Group | null = null
  let cap: THREE.Group | null = null
  let hook = new THREE.Vector3()

  if (s.kind === 'bridge') {
    // Low and wide enough to read as a walkway: at first 0.5–0.62 high and 0.42 wide, and from a
    // three-quarter view the deck vanished behind its own rails.
    const H = 0.3 + r() * 0.08
    const arc = (k: number, lift: number, off: number) => {
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 12; i++) {
        const t = i / 12
        pts.push(A.clone().addScaledVector(dir, len * t).addScaledVector(side, off).setY(0.12 + (H + lift) * Math.sin(Math.PI * t) + k))
      }
      return pts
    }
    // Root legs at each end: from a flare on the ground up to the deck's end.
    for (const [end, out] of [
      [A, -1],
      [B, 1],
    ] as [THREE.Vector3, number][]) {
      for (const sd of [-1, 1]) {
        const foot = end.clone().addScaledVector(dir, out * 0.18).addScaledVector(side, sd * 0.14)
        strand([foot, foot.clone().lerp(end, 0.5).setY(0.08), end.clone().addScaledVector(side, sd * 0.14).setY(0.14)], 0.045, false, 0, 0.3)
      }
    }
    // The deck: a flattened sweep along the arc, both ends first.
    const deckCurve = new THREE.CatmullRomCurve3(arc(0, 0, 0))
    const N = 40
    const K = 10
    const pos: number[] = []
    const col: number[] = []
    const idx: number[] = []
    const c = new THREE.Color()
    for (let i = 0; i <= N; i++) {
      const t = i / N
      const p = deckCurve.getPointAt(t)
      const tan = deckCurve.getTangentAt(t)
      const up = new THREE.Vector3().crossVectors(side, tan).normalize()
      const w = 0.3 * (1 + 0.12 * Math.sin(t * 9 + s.seed))
      for (let k = 0; k < K; k++) {
        const a = (k / K) * Math.PI * 2
        const x = Math.cos(a) * w
        const y = Math.sin(a) * (Math.sin(a) > 0 ? 0.035 : 0.09)
        pos.push(p.x + side.x * x + up.x * y, p.y + side.y * x + up.y * y, p.z + side.z * x + up.z * y)
        c.copy(DECK).lerp(Math.sin(a) > 0.3 ? MOSS : ROOT, Math.sin(a) > 0.3 ? 0.35 + 0.3 * r() : 0.5)
        col.push(c.r, c.g, c.b)
      }
    }
    for (let i = 0; i < N; i++)
      for (let k = 0; k < K; k++) {
        const a = i * K + k
        const b = i * K + ((k + 1) % K)
        idx.push(a, a + K, b, b, a + K, b + K)
      }
    const dg = new THREE.BufferGeometry()
    dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    dg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    dg.setIndex(idx)
    dg.computeVertexNormals()
    fromBothEnds(dg, K * 6)
    deck = new THREE.Mesh(own(dg), deckMat)
    deck.castShadow = deck.receiveShadow = true
    settleGroup.add(deck)
    curves.push(arc(0, 0, 0))
    // Rails, both sides, a little above the deck.
    for (const sd of [-1, 1]) {
      const rail = strand(arc(0.02, 0.24 + 0.04 * sd, sd * 0.28), 0.024, true, 0.2, 0.85)
      sprinkle(rail, 16, 0.3, (t) => Math.min(t, 1 - t))
    }
    sprinkle(deckCurve, 10, 0.2, (t) => Math.min(t, 1 - t))
  } else if (s.kind === 'arch') {
    const H = 1.3 + r() * 0.35
    for (let k = 0; k < 3; k++) {
      const ph = (k / 3) * Math.PI * 2 + r()
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 14; i++) {
        const t = i / 14
        const wob = 0.07 * Math.sin(t * Math.PI * 3 + ph)
        pts.push(A.clone().addScaledVector(dir, len * t).addScaledVector(side, wob + 0.06 * Math.cos(ph)).setY(H * Math.sin(Math.PI * t) + 0.07 * Math.sin(t * Math.PI * 4 + ph) * Math.sin(Math.PI * t)))
      }
      const c = strand(pts, 0.05 - k * 0.008, true, 0, 0.9)
      sprinkle(c, 12, 0.25, (t) => Math.min(t, 1 - t))
    }
  } else if (s.kind === 'pod') {
    // A crook: up from the ground, over, and a little down; the pod hangs from its tip.
    const H = 1.55 + r() * 0.3
    const lean = side.clone().multiplyScalar(r() < 0.5 ? 1 : -1)
    const pts = [M.clone(), M.clone().setY(H * 0.45).addScaledVector(lean, 0.05), M.clone().setY(H * 0.85).addScaledVector(lean, 0.08), M.clone().setY(H).addScaledVector(lean, 0.28), M.clone().setY(H - 0.06).addScaledVector(lean, 0.5)]
    const c = strand(pts, 0.05, false, 0, 0.6)
    hook = pts[pts.length - 1].clone()
    sprinkle(c, 10, 0.15, (t) => t)
    pod = new THREE.Group()
    pod.position.copy(hook)
    const podGeo = own(new THREE.LatheGeometry(Array.from({ length: 13 }, (_, i) => {
      const t = i / 12
      return new THREE.Vector2(0.2 * Math.sin(Math.PI * t) * (1 - 0.25 * t) + 0.004, -0.5 * t)
    }), 16))
    const pc = new Float32Array(podGeo.getAttribute('position').count * 3)
    const tint = POD.clone().lerp(buds[0].clone().lerp(buds[1], 0.5), 0.35)
    const pp = podGeo.getAttribute('position')
    const cc = new THREE.Color()
    for (let i = 0; i < pp.count; i++) {
      // Ribs: darker every few degrees round.
      const a = Math.atan2(pp.getZ(i), pp.getX(i))
      cc.copy(tint).multiplyScalar(0.82 + 0.18 * Math.abs(Math.cos(a * 4))).toArray(pc, i * 3)
    }
    podGeo.setAttribute('color', new THREE.BufferAttribute(pc, 3))
    const podMesh = new THREE.Mesh(podGeo, deckMat)
    podMesh.castShadow = true
    pod.add(podMesh)
    settleGroup.add(pod)
  } else {
    // A column: three strands spiralling up, a canopy on top.
    const H = 1.45 + r() * 0.3
    for (let k = 0; k < 3; k++) {
      const ph = (k / 3) * Math.PI * 2
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 14; i++) {
        const t = i / 14
        const rad = 0.16 * (1 - 0.55 * t) + (t < 0.1 ? 0.12 * (0.1 - t) * 10 : 0)
        const a = ph + t * Math.PI * 2.2
        pts.push(M.clone().add(new THREE.Vector3(Math.cos(a) * rad, H * t, Math.sin(a) * rad)))
      }
      const c = strand(pts, 0.045, false, 0, 0.65)
      sprinkle(c, 6, 0.1, (t) => t)
    }
    cap = new THREE.Group()
    cap.position.set(M.x, H, M.z)
    const capGeo = own(new THREE.SphereGeometry(0.42, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2))
    capGeo.scale(1, 0.42, 1)
    const capCol = new Float32Array(capGeo.getAttribute('position').count * 3)
    for (let i = 0; i < capCol.length; i += 3) LEAVES[(i / 3) % LEAVES.length].toArray(capCol, i)
    capGeo.setAttribute('color', new THREE.BufferAttribute(capCol, 3))
    const capMesh = new THREE.Mesh(capGeo, leafMat)
    capMesh.castShadow = true
    cap.add(capMesh)
    // Buds round the canopy's rim, in both creatures' colours.
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2
      const b = new THREE.Mesh(own(new THREE.IcosahedronGeometry(0.045, 0)), own(new THREE.MeshStandardMaterial({ color: buds[k % 2], roughness: 0.6 })))
      b.position.set(Math.cos(a) * 0.38, 0.03, Math.sin(a) * 0.38)
      cap.add(b)
    }
    settleGroup.add(cap)
  }

  leafParts.sort((a, b) => a.order - b.order)
  const leafGeo = leafParts.length ? mergeGeometries(leafParts.map((p) => p.geo)) : new THREE.BufferGeometry()
  for (const p of leafParts) p.geo.dispose()
  leafBase.dispose()
  budBase.dispose()
  const leaves = new THREE.Mesh(own(leafGeo), leafMat)
  leaves.castShadow = true
  settleGroup.add(leaves)
  const leafCount = leafGeo.getAttribute('position')?.count ?? 0

  for (const o of [group, settleGroup]) o.traverse((x) => ((x as THREE.Mesh).raycast = () => {}))

  const draw = (mesh: THREE.Mesh, f: number) => {
    const g = mesh.geometry
    const total = g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)
    const n = Math.floor((total * Math.max(0, Math.min(1, f))) / 3) * 3
    g.setDrawRange(0, n)
    mesh.visible = n > 0
  }

  const grow = (u: number, settle: number) => {
    for (const st of strands) draw(st.mesh, span(u, st.from, st.to))
    if (deck) draw(deck, span(u, 0.3, 0.9))
    leaves.geometry.setDrawRange(0, Math.floor((leafCount * span(u, 0.7, 1)) / 3) * 3)
    leaves.visible = u > 0.7
    if (pod) {
      const k = outBack(span(u, 0.55, 0.95))
      pod.scale.set(0.3 + 0.7 * k, Math.max(0.001, k), 0.3 + 0.7 * k)
      pod.visible = k > 0.001
    }
    if (cap) {
      const k = outBack(span(u, 0.6, 1))
      cap.scale.set(Math.max(0.001, k), Math.max(0.001, k * (0.6 + 0.4 * k)), Math.max(0.001, k))
      cap.visible = k > 0.001
    }
    // The settle: damped, then still.
    const t = settle >= 0 ? settle : -1
    const d = t >= 0 ? Math.exp(-2.4 * t) * Math.sin(9 * t) : 0
    settleGroup.position.y = s.kind === 'bridge' ? -0.05 * d : 0
    if (pod) pod.rotation.set(0.35 * d * side.x, 0, 0.35 * d * side.z)
    if (cap) cap.rotation.z = 0.08 * d
    if (s.kind === 'arch') group.scale.set(1, 1 - 0.03 * d, 1)
  }
  grow(0, -1)

  const tips = (u: number, out: THREE.Vector3[]) => {
    let n = 0
    for (const st of strands) {
      const f = span(u, st.from, st.to)
      if (f <= 0 || f >= 1 || n >= out.length - 1) continue
      if (st.both) {
        out[n++].copy(st.curve.getPointAt(f / 2))
        out[n++].copy(st.curve.getPointAt(1 - f / 2))
      } else out[n++].copy(st.curve.getPointAt(f))
    }
    if (pod && u > 0.55 && u < 0.95 && n < out.length) out[n++].copy(hook)
    return n
  }

  return {
    group,
    grow,
    tips,
    curves,
    dispose: () => {
      for (const d of disposables) d.dispose()
      group.clear()
    },
  }
}
