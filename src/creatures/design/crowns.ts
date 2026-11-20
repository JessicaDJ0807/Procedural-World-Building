import * as THREE from 'three'
import { mulberry32 } from '../../noise'
import { CROWN_TYPES, type Crown } from './params'
import { atTip, curve, ellipsoid, lathe, mergeParts, ribbon, tube, withWeight, type V3 } from './geometry'

/**
 * The botanical crown: six generators, one per type, each returning a few
 * parts. A part is one mesh that bends as a unit — a leaf, a tendril, a pod on
 * its stalk, a branch with its forks — and carries the constants of its own
 * secondary motion, because a twig and a willow strand should not swing alike.
 *
 * Crown space: the origin is the socket on the head, +y points out of the
 * head, +z points back (away from the face). A part is placed by a yaw about
 * +y and a pitch away from it, so a part at yaw 0 leans backward.
 *
 * The six are meant to differ in silhouette before anything else, so each
 * owns a different shape class: broad flat blades (leaf), thin spirals
 * (tendril), beads on stalks (pods), one wide dome (cap), a curtain that
 * falls below its root (droop) and a forked outline (twig).
 */

/** Material slots, shared by every part: the rig makes one material per slot per palette. */
export const SLOT = { leaf: 0, stem: 1, accent: 2, cap: 3, gill: 4, bark: 5 } as const
export const SLOT_COUNT = 6

export type PartDyn = {
  /** Natural frequency, Hz: how quickly the part swings back. */
  freq: number
  /** Damping ratio: 1 settles without overshoot, 0.1 rings. */
  damping: number
  /** How strongly the head's acceleration drives it. */
  gain: number
  /** How much of the personality's perk or droop it takes. */
  droop: number
}

export type CrownPart = {
  geo: THREE.BufferGeometry
  position: V3
  yaw: number
  pitch: number
  length: number
  dyn: PartDyn
}

type Piece = { geo: THREE.BufferGeometry; slot: number }

export type CrownBuild = { parts: CrownPart[]; collar: THREE.BufferGeometry }

const DYN: Record<Crown['type'], PartDyn> = {
  leaf: { freq: 2.2, damping: 0.2, gain: 1, droop: 1 },
  tendril: { freq: 1.5, damping: 0.12, gain: 1.3, droop: 0.8 },
  pods: { freq: 2.8, damping: 0.25, gain: 0.9, droop: 0.7 },
  cap: { freq: 3.2, damping: 0.35, gain: 0.55, droop: 0.35 },
  droop: { freq: 0.9, damping: 0.3, gain: 1.4, droop: 0.6 },
  twig: { freq: 3.8, damping: 0.3, gain: 0.6, droop: 0.4 },
}

/** n values spread evenly over [−total/2, total/2]; one value sits at 0. */
function fan(n: number, total: number): number[] {
  if (n === 1) return [0]
  return Array.from({ length: n }, (_, i) => -total / 2 + (i * total) / (n - 1))
}

/**
 * Build a crown. `U` is the crown's unit length — 0.42 of the body's height,
 * times the crown's size — so every type scales with the creature. It was a
 * third at first, and in the silhouette view from Wildform's camera four of
 * the six crowns shrank to a bump on the head; thin parts (tendrils, stalks,
 * strands) were thickened at the same time, for the same reason.
 */
export function buildCrown(crown: Crown, U: number, seed: number): CrownBuild {
  const r = mulberry32(seed * 31 + CROWN_TYPES.indexOf(crown.type) * 977 + 5)
  const asym = crown.asymmetry
  const side = r() < 0.5 ? -1 : 1
  /** A per-part jitter in [1 − k·asym, 1 + k·asym]. */
  const jit = (k: number) => 1 + (r() * 2 - 1) * k * asym
  const lean = side * asym * 0.35
  const n = Math.round(crown.count)
  const parts: CrownPart[] = []
  const dyn = DYN[crown.type]
  const add = (geo: THREE.BufferGeometry, yaw: number, pitch: number, length: number, position = new THREE.Vector3()) =>
    parts.push({ geo, position, yaw: yaw + lean, pitch: pitch + (r() * 2 - 1) * 0.2 * asym, length, dyn })

  switch (crown.type) {
    case 'leaf': {
      // Broad blades with no stalk to speak of: they grow from the head like
      // a sprout's first leaves, which is what keeps them from reading as a
      // flower on a stem.
      const angles = fan(n, n === 1 ? 0 : 0.9 + 2.0 * crown.spread)
      angles.forEach((phi) => {
        const rel = n === 1 ? 0 : Math.abs(phi) / Math.max(1e-3, Math.abs(angles[0]))
        const L = U * (0.92 - 0.12 * rel) * jit(0.35)
        const W = L * (0.38 + 0.12 * r())
        const path = curve(L, (s) => crown.curl * 1.3 * Math.pow(s, 1.5), 14)
        const width = (f: number) => (W / 2) * (f < 0.07 ? 0.15 : Math.pow(Math.sin(Math.PI * ((f - 0.07) / 0.93)), 0.75) * (1 - 0.25 * f))
        const pieces: Piece[] = [{ geo: ribbon(path, width, 4, 0.25 + 0.4 * crown.curl), slot: SLOT.leaf }]
        if (crown.accent) {
          pieces.push({ geo: tube(path.slice(0, -1), (f) => U * 0.013 * (1 - 0.7 * f), 4), slot: SLOT.stem })
        }
        add(mergeParts(pieces), phi, 0.2 + 0.12 * (n > 1 ? 1 : 0) + 0.3 * rel, L)
      })
      break
    }
    case 'tendril': {
      const turns = 0.3 + 1.2 * crown.curl
      const angles = fan(n, n === 1 ? 0 : 0.5 + 2.1 * crown.spread)
      angles.forEach((phi) => {
        const L = U * 1.35 * jit(0.35)
        const wob = r() * Math.PI * 2
        const path = curve(L, (s) => 0.1 + turns * Math.PI * 2 * Math.pow(s, 2.4), 30, (s) => 0.04 * Math.sin(3 * s + wob) * s)
        const pieces: Piece[] = [{ geo: tube(path, (f) => U * 0.046 * (1 - 0.65 * f), 6), slot: SLOT.stem }]
        if (crown.accent) pieces.push({ geo: withWeight(atTip(ellipsoid(U * 0.07, U * 0.09, U * 0.07, 10, 8), path), 1), slot: SLOT.accent })
        add(mergeParts(pieces), phi, 0.15 + 0.35 * crown.spread * (n > 1 ? 1 : 0), L)
      })
      break
    }
    case 'pods': {
      // Arrangement by spread: a tight cluster, a fan across the head, or a ring.
      const mode = crown.spread < 1 / 3 ? 'cluster' : crown.spread < 2 / 3 ? 'fan' : 'ring'
      for (let i = 0; i < n; i++) {
        const rel = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
        let phi: number
        let pitch: number
        let stalk = U * 0.42 * (0.85 + 0.3 * r()) * jit(0.3)
        if (mode === 'cluster') {
          phi = r() * Math.PI * 2
          pitch = 0.12 + 0.25 * r()
          stalk *= 0.7
        } else if (mode === 'fan') {
          phi = rel < 0 ? -Math.PI / 2 : Math.PI / 2
          pitch = Math.abs(rel) * 1.15
        } else {
          phi = (i / n) * Math.PI * 2
          pitch = 0.65
        }
        const path = curve(stalk, (s) => crown.curl * 0.9 * s, 8)
        const Lp = U * 0.4 * jit(0.3)
        const Rp = U * 0.16 * jit(0.2)
        const profile: [number, number][] = []
        for (let k = 0; k <= 10; k++) {
          const t = k / 10
          profile.push([Rp * Math.pow(Math.sin(Math.PI * t), 0.8) * (1 - 0.3 * t), t * Lp])
        }
        const pod = lathe(profile, 14)
        if (crown.accent) {
          // Ribbed: the radius rises and falls six times round the pod.
          const p = pod.getAttribute('position')
          for (let k = 0; k < p.count; k++) {
            const x = p.getX(k)
            const z = p.getZ(k)
            const m = 1 + 0.14 * Math.cos(6 * Math.atan2(z, x))
            p.setXYZ(k, x * m, p.getY(k), z * m)
          }
          pod.computeVertexNormals()
        }
        const pieces = [
          { geo: tube(path, (f) => U * 0.03 * (1 - 0.3 * f), 5), slot: SLOT.stem },
          { geo: withWeight(atTip(pod, path), 1), slot: SLOT.accent },
        ]
        add(mergeParts(pieces), phi, pitch, stalk + Lp)
      }
      break
    }
    case 'cap': {
      for (let i = 0; i < n; i++) {
        const k = i === 0 ? 1 : (i === 1 ? 0.56 : 0.42) * jit(0.2)
        const R = U * 0.82 * k
        const h = R * (0.22 + 0.8 * crown.curl)
        const stemL = U * (i === 0 ? 0.2 : 0.42) * jit(0.2)
        const stemR = U * 0.075 * Math.sqrt(k)
        const stemPath = curve(stemL, () => 0, 4)
        const top: [number, number][] = [[R * 0.97, -0.07 * R]]
        for (let j = 0; j <= 12; j++) {
          const a = (1 - j / 12) * (Math.PI / 2)
          top.push([R * Math.sin(a), h * Math.cos(a)])
        }
        const under: [number, number][] = []
        for (let j = 0; j <= 6; j++) {
          const t = j / 6
          under.push([R * 0.97 - (R * 0.97 - stemR) * t, -0.07 * R + 0.07 * R * t])
        }
        const capTop = lathe(top, 24)
        const capUnder = lathe(under, 24)
        capTop.translate(0, stemL, 0)
        capUnder.translate(0, stemL, 0)
        const pieces = [
          { geo: tube(stemPath, () => stemR, 8), slot: SLOT.gill },
          { geo: withWeight(capTop, 1), slot: SLOT.cap },
          { geo: withWeight(capUnder, 1), slot: SLOT.gill },
        ]
        if (crown.accent) {
          const spots = 5 + Math.floor(r() * 4 * k)
          for (let s = 0; s < spots; s++) {
            const a = (0.2 + 0.6 * r()) * (Math.PI / 2)
            const phi = r() * Math.PI * 2
            const p = new THREE.Vector3(R * Math.sin(a) * Math.cos(phi), stemL + h * Math.cos(a), R * Math.sin(a) * Math.sin(phi))
            const nrm = new THREE.Vector3((Math.sin(a) / R) * Math.cos(phi), Math.cos(a) / h, (Math.sin(a) / R) * Math.sin(phi)).normalize()
            const sr = R * (0.1 + 0.06 * r())
            const spot = ellipsoid(sr, sr * 0.3, sr, 8, 4)
            spot.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm))
            spot.translate(p.x, p.y, p.z)
            pieces.push({ geo: withWeight(spot, 1), slot: SLOT.gill })
          }
        }
        const phi = i === 0 ? 0 : (i === 1 ? 1 : -1) * (0.9 + 1.2 * crown.spread)
        const pitch = i === 0 ? 0.1 * side * asym : 0.35 + 0.5 * crown.spread
        add(mergeParts(pieces), phi, pitch, stemL + h, i === 0 ? new THREE.Vector3() : new THREE.Vector3(0, -U * 0.04, 0))
      }
      break
    }
    case 'droop': {
      // Strands that rise and then fall under their own weight, from a ring
      // round the socket. The heading turns past horizontal, so they hang
      // below where they started: the one crown that falls, not rises.
      const ring = U * (0.04 + 0.2 * crown.spread)
      for (let i = 0; i < n; i++) {
        const phi = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.4
        const L = U * (0.9 + 0.6 * crown.curl) * jit(0.35)
        const fall = Math.PI * 0.62 + 0.6 * crown.curl
        const path = curve(L, (s) => 0.3 + fall * Math.pow(s, 0.9), 18)
        const width = (f: number) => U * (0.05 * (1 - 0.4 * f) + (f > 0.55 ? 0.1 * Math.sin((Math.PI * (f - 0.55)) / 0.45) : 0))
        const pieces: Piece[] = [{ geo: ribbon(path, width, 2, 0.2), slot: SLOT.leaf }]
        if (crown.accent) {
          for (const at of [0.3, 0.48]) {
            const k = Math.round(at * (path.length - 1))
            const leaf = ribbon(curve(U * 0.2, (s) => 0.6 + 0.6 * s, 6), (f) => U * 0.045 * Math.sin(Math.PI * f), 2, 0.2, at, at)
            leaf.rotateY((r() < 0.5 ? -1 : 1) * 1.2)
            leaf.translate(path[k].x, path[k].y, path[k].z)
            pieces.push({ geo: leaf, slot: SLOT.leaf })
          }
        }
        const pos = new THREE.Vector3(Math.sin(phi) * ring, 0, Math.cos(phi) * ring)
        add(mergeParts(pieces), phi, 0, L, pos)
      }
      break
    }
    case 'twig': {
      for (let i = 0; i < n; i++) {
        const phi = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.6 + (n === 2 ? Math.PI / 2 : 0)
        const L = U * 0.8 * jit(0.4)
        const bend = (crown.curl - 0.3) * 0.9
        const path = curve(L, (s) => bend * s, 10)
        const pieces: Piece[] = [{ geo: tube(path, (f) => U * (0.036 - 0.018 * f), 6), slot: SLOT.bark }]
        const fork = (base: V3[], at: number, len: number, rad: number, depth: number, w0: number) => {
          const k = Math.round(at * (base.length - 1))
          const p = base[k]
          const tangent = base[Math.min(base.length - 1, k + 1)].clone().sub(base[Math.max(0, k - 1)]).normalize()
          const roll = r() * Math.PI * 2
          for (const sgn of [-1, 1]) {
            const ang = sgn * (0.45 + 0.25 * r())
            const local = curve(len * jit(0.4), (s) => ang + bend * 0.6 * s, 6)
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent)
            const spin = new THREE.Quaternion().setFromAxisAngle(tangent, roll)
            const pts = local.map((v) => v.clone().applyQuaternion(q).applyQuaternion(spin).add(p))
            pieces.push({ geo: tube(pts, (f) => rad * (1 - 0.8 * f), 4, w0, 1), slot: SLOT.bark })
            if (depth > 1 && r() < 0.7) fork(pts, 0.6, len * 0.6, rad * 0.6, depth - 1, w0 + (1 - w0) * 0.6)
            else if (crown.accent) {
              const leaf = ribbon(curve(U * 0.16, (s) => 0.3 * s, 5), (f) => U * 0.05 * Math.pow(Math.sin(Math.PI * f), 0.8), 2, 0.3, 1, 1)
              const dir = pts[pts.length - 1].clone().sub(pts[pts.length - 2]).normalize()
              leaf.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir))
              const tip = pts[pts.length - 1]
              leaf.translate(tip.x, tip.y, tip.z)
              pieces.push({ geo: leaf, slot: SLOT.leaf })
            }
          }
        }
        fork(path, 0.55, L * 0.55, U * 0.022, 2, 0.55)
        add(mergeParts(pieces), phi, 0.15 + 0.6 * crown.spread, L)
      }
      break
    }
  }

  const collar = withWeight(new THREE.TorusGeometry(U * 0.07, U * 0.025, 6, 16).rotateX(Math.PI / 2), 0)
  return { parts, collar }
}
