import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/**
 * Geometry primitives for the Design Lab: a tapered tube, a ribbon (every
 * leaf, strand and petal), a lathe and an ellipsoid. Each carries a `w`
 * attribute — 0 at the base of the part it belongs to, 1 at its tip — which
 * is what the crown's secondary motion bends by (see BendablePart). Each also
 * drops its uv, so any of them can be merged with any other.
 *
 * Everything is built in a part's own frame: base at the origin, growing
 * along +y, with +z the side it leans or curls toward ("outward").
 */

export type V3 = THREE.Vector3

/** Tag every vertex with one bend weight, or with weights from a function of its position. */
export function withWeight(geo: THREE.BufferGeometry, w: number | ((p: V3) => number)): THREE.BufferGeometry {
  geo.deleteAttribute('uv')
  const pos = geo.getAttribute('position')
  const arr = new Float32Array(pos.count)
  const p = new THREE.Vector3()
  for (let i = 0; i < pos.count; i++) arr[i] = typeof w === 'number' ? w : w(p.fromBufferAttribute(pos, i))
  geo.setAttribute('w', new THREE.BufferAttribute(arr, 1))
  return geo
}

/** Parallel-transport frames along a polyline: a tangent and a normal per point that do not twist. */
function frames(path: V3[]): { t: V3[]; n: V3[]; b: V3[] } {
  const t: V3[] = []
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)]
    const c = path[Math.min(path.length - 1, i + 1)]
    t.push(c.clone().sub(a).normalize())
  }
  const n: V3[] = []
  const b: V3[] = []
  // Start with the normal closest to +z, so a ribbon curling in the y–z plane faces outward.
  let n0 = new THREE.Vector3(0, 0, 1).projectOnPlane(t[0])
  if (n0.lengthSq() < 1e-6) n0 = new THREE.Vector3(1, 0, 0).projectOnPlane(t[0])
  n0.normalize()
  n.push(n0)
  b.push(new THREE.Vector3().crossVectors(t[0], n0).normalize())
  for (let i = 1; i < path.length; i++) {
    const q = new THREE.Quaternion().setFromUnitVectors(t[i - 1], t[i])
    const ni = n[i - 1].clone().applyQuaternion(q).normalize()
    n.push(ni)
    b.push(new THREE.Vector3().crossVectors(t[i], ni).normalize())
  }
  return { t, n, b }
}

/** Arc-length fraction of each point along a path: the bend weight. */
function arcFractions(path: V3[]): number[] {
  const out = [0]
  let total = 0
  for (let i = 1; i < path.length; i++) {
    total += path[i].distanceTo(path[i - 1])
    out.push(total)
  }
  return out.map((d) => (total > 0 ? d / total : 0))
}

/**
 * A tube along a path whose radius follows `radius(f)` for arc fraction f.
 * A radius of 0 at the end closes the tip to a point. `w0`/`w1` map the arc
 * fraction to the bend weight, so a branch that forks off partway up its
 * parent can carry on from the parent's weight.
 */
export function tube(path: V3[], radius: (f: number) => number, radial = 6, w0 = 0, w1 = 1): THREE.BufferGeometry {
  const { n, b } = frames(path)
  const f = arcFractions(path)
  const pos: number[] = []
  const nor: number[] = []
  const w: number[] = []
  const idx: number[] = []
  const tmp = new THREE.Vector3()
  for (let i = 0; i < path.length; i++) {
    const r = radius(f[i])
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2
      tmp.copy(n[i]).multiplyScalar(Math.cos(a)).addScaledVector(b[i], Math.sin(a))
      pos.push(path[i].x + tmp.x * r, path[i].y + tmp.y * r, path[i].z + tmp.z * r)
      nor.push(tmp.x, tmp.y, tmp.z)
      w.push(w0 + (w1 - w0) * f[i])
    }
  }
  for (let i = 0; i < path.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j
      const c = a + radial + 1
      idx.push(a, c, a + 1, c, c + 1, a + 1)
    }
  }
  return finish(pos, nor, w, idx)
}

/**
 * A ribbon: a strip along a centre line, `width(f)` either side of it along
 * the binormal. `cup` lifts the edges along the normal (a leaf cupping), so a
 * flat blade still reads as curved when lit. Two-sided by material, not by
 * geometry, so it stays one strip.
 */
export function ribbon(path: V3[], width: (f: number) => number, across = 4, cup = 0, w0 = 0, w1 = 1): THREE.BufferGeometry {
  const { n, b } = frames(path)
  const f = arcFractions(path)
  const pos: number[] = []
  const nor: number[] = []
  const w: number[] = []
  const idx: number[] = []
  for (let i = 0; i < path.length; i++) {
    const hw = width(f[i])
    for (let j = 0; j <= across; j++) {
      const s = (j / across) * 2 - 1
      const lift = cup * s * s * hw
      const p = path[i].clone().addScaledVector(b[i], s * hw).addScaledVector(n[i], lift)
      pos.push(p.x, p.y, p.z)
      // The cupped surface's normal tips toward the edges.
      const nn = n[i].clone().addScaledVector(b[i], -2 * cup * s).normalize()
      nor.push(nn.x, nn.y, nn.z)
      w.push(w0 + (w1 - w0) * f[i])
    }
  }
  for (let i = 0; i < path.length - 1; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * (across + 1) + j
      const c = a + across + 1
      idx.push(a, a + 1, c, c, a + 1, c + 1)
    }
  }
  return finish(pos, nor, w, idx)
}

function finish(pos: number[], nor: number[], w: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('w', new THREE.Float32BufferAttribute(w, 1))
  g.setIndex(idx)
  return g
}

/** A curve in the y–z plane from a heading function: θ(s) from +y toward +z, integrated over length L. */
export function curve(L: number, theta: (s: number) => number, steps = 16, sideways: (s: number) => number = () => 0): V3[] {
  const out = [new THREE.Vector3()]
  let y = 0
  let z = 0
  const ds = 1 / steps
  for (let i = 1; i <= steps; i++) {
    const s = (i - 0.5) * ds
    const th = theta(s)
    y += Math.cos(th) * ds * L
    z += Math.sin(th) * ds * L
    out.push(new THREE.Vector3(sideways(i * ds) * L, y, z))
  }
  return out
}

/** A surface of revolution about +y from a profile of [radius, y] pairs, squashed in z by `depth`. */
export function lathe(profile: [number, number][], segments = 20, depth = 1): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), segments)
  // A lathe's seam — where its first and last columns meet, with normals that
  // do not agree — starts at +z, which is the face. Turned to the back, it
  // was a visible line down every creature's belly.
  g.rotateY(Math.PI)
  if (depth !== 1) g.scale(1, 1, depth)
  g.computeVertexNormals()
  return g
}

export function ellipsoid(rx: number, ry: number, rz: number, ws = 16, hs = 12): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, ws, hs)
  g.scale(rx, ry, rz)
  g.computeVertexNormals()
  return g
}

/** Place a geometry at the end of a path, its +y along the path's last tangent. */
export function atTip(geo: THREE.BufferGeometry, path: V3[]): THREE.BufferGeometry {
  const a = path[path.length - 2]
  const b = path[path.length - 1]
  const dir = b.clone().sub(a).normalize()
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
  geo.translate(b.x, b.y, b.z)
  return geo
}

/**
 * Merge pieces into one geometry with a group per material slot, so one part
 * is one mesh and one draw per material. Pieces must all carry position,
 * normal and w.
 */
export function mergeParts(pieces: { geo: THREE.BufferGeometry; slot: number }[]): THREE.BufferGeometry {
  const sorted = [...pieces].sort((a, b) => a.slot - b.slot)
  for (const p of sorted) {
    if (p.geo.getAttribute('uv')) p.geo.deleteAttribute('uv')
    if (!p.geo.index) throw new Error('mergeParts: every piece must be indexed')
  }
  const merged = mergeGeometries(
    sorted.map((p) => p.geo),
    true,
  )
  if (!merged) throw new Error('mergeParts: incompatible pieces')
  // mergeGeometries numbers groups by piece; renumber them by slot, and fold
  // neighbouring groups of the same slot together.
  const groups: { start: number; count: number; materialIndex: number }[] = []
  merged.groups.forEach((g, i) => {
    const slot = sorted[i].slot
    const last = groups[groups.length - 1]
    if (last && last.materialIndex === slot && last.start + last.count === g.start) last.count += g.count
    else groups.push({ start: g.start, count: g.count, materialIndex: slot })
  })
  merged.clearGroups()
  for (const g of groups) merged.addGroup(g.start, g.count, g.materialIndex)
  for (const p of sorted) p.geo.dispose()
  return merged
}

/** Triangles in a geometry. */
export function triangles(geo: THREE.BufferGeometry): number {
  return (geo.index ? geo.index.count : geo.getAttribute('position').count) / 3
}
