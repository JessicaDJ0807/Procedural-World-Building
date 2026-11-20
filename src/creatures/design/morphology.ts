import * as THREE from 'three'
import { mulberry32 } from '../../noise'
import type { Body, BodyShape } from './params'

/**
 * Body morphology: one continuous body per creature, the face on its surface.
 *
 * The first bodies were a lathe torso with an ellipsoid head sunk into its
 * top. However deep the overlap, two rounds read as two rounds: a snowman, a
 * caterpillar. Here the body is one surface swept through cross-sections —
 * at each height an ellipse with its own half-width, its own depth, and its
 * own centre (forward for a lean, sideways for a crook) — closed with rounded
 * ends, so there is nothing to join and nothing to hide.
 *
 * A species is a **morphology**: seven control points up the body (v = 0 at
 * the bottom, 1 at the top) for each of width, depth, lean and sideways
 * offset, interpolated smoothly (Catmull–Rom), plus how round the ends are,
 * how lumpy the outline, how lopsided, where the face sits, where the upper
 * body starts to turn, how much of a head-turn it takes, and how much leg
 * shows. The six differ in the distribution of volume, not in scale:
 *
 * | Shape | Who | Silhouette |
 * | --- | --- | --- |
 * | sprout | Pip | tall, slender, fuller near the top, leaning forward |
 * | stalk | Momo | short and stout, tapered foot, rounded top under the cap |
 * | trunk | Twig | narrow, crooked, knotted, a delicate tall stick |
 * | teardrop | Nori | wide low belly up to a narrow top, leaning to one side |
 * | root | Lumi | wide shoulders tapering down to a root tip, lopsided |
 * | pod | Tavi | wider than tall, flattened, low, almost no legs |
 *
 * The design record's body sliders act on the species profile, not instead
 * of it: height and width scale it, `head` moves volume up or down (the upper
 * and lower distribution), `depth`, `lean` and `asymmetry` adjust those
 * terms. Each individual also gets a small seeded jitter of the control
 * points — a few per cent — so two of a species are never quite the same.
 */

/**
 * One of two soft rounds a body is blended from: its share of the body's height (it spans twice
 * that), its half-width (× nominal height), its depth ratio, and how far forward and sideways its
 * centre sits (× nominal height).
 */
export type Bulb = { share: number; w: number; d: number; z: number; x: number }

export type Morph = {
  label: string
  /**
   * A head and a belly, blended: the half-width at each height is a smooth maximum of the two
   * rounds' widths, so where they meet there is a soft waist — a dip, not a crease — and the face
   * sits on a head that is still a head. `blend` (× nominal height) is how soft the waist is.
   * When set, the control-point arrays below are unused.
   */
  bulbs?: { belly: Bulb; head: Bulb; blend: number }
  /** Body top as a fraction of the nominal height (1.1 units at 1×). Tavi is low. */
  stature: number
  /** Control points at v = 0, 1/6 … 1, bottom to top. Half-width × nominal height. */
  width: number[]
  /** Front-to-back over side-to-side. */
  depth: number[]
  /** Forward offset of the section's centre, × nominal height. */
  lean: number[]
  /** Sideways offset of the section's centre (a crook, a lean to one side), × nominal height. */
  side: number[]
  /** How far up the bottom, and down the top, the rounding of the ends reaches (fractions of the body's height). */
  round: [number, number]
  /** Thickness ripples along the height: knots in a trunk. */
  knots: number
  /** How much one side bulges more than the other (the side and the place from the seed). */
  asym: number
  /** Where the eyes sit (v). */
  face: number
  /** Where the upper body starts to turn with a look or a nod (v). */
  neck: number
  /** The share of a head-turn the upper body takes: a slender sprout turns, a heavy pod barely does. */
  mobility: number
  /** × leg length: a pod's feet barely show. */
  legs: number
  /** Where the arms hang from (v). */
  shoulder: number
}

export const MORPHS: Record<BodyShape, Morph> = {
  sprout: {
    label: 'Sprout',
    stature: 1,
    width: [0.13, 0.15, 0.165, 0.185, 0.215, 0.23, 0.205],
    depth: [0.92, 0.92, 0.9, 0.9, 0.92, 0.95, 0.95],
    lean: [0, 0.005, 0.015, 0.03, 0.05, 0.07, 0.085],
    side: [0, 0, 0, 0, 0, 0, 0],
    round: [0.16, 0.34],
    knots: 0,
    asym: 0.03,
    face: 0.72,
    neck: 0.5,
    mobility: 0.7,
    legs: 1,
    shoulder: 0.55,
  },
  stalk: {
    label: 'Stalk',
    stature: 0.86,
    width: [0.245, 0.24, 0.255, 0.285, 0.32, 0.335, 0.31],
    depth: [0.88, 0.88, 0.88, 0.88, 0.9, 0.92, 0.92],
    lean: [0, 0, 0, 0.005, 0.01, 0.01, 0.005],
    side: [0, 0, 0, 0, 0, 0, 0],
    round: [0.1, 0.3],
    knots: 0.015,
    asym: 0.04,
    // Just under the cap's brim.
    face: 0.7,
    neck: 0.45,
    mobility: 0.4,
    legs: 0.5,
    shoulder: 0.5,
  },
  trunk: {
    label: 'Trunk',
    stature: 1,
    width: [0.13, 0.115, 0.12, 0.108, 0.118, 0.112, 0.1],
    depth: [0.88, 0.86, 0.86, 0.86, 0.86, 0.88, 0.9],
    lean: [0, 0.008, 0.02, 0.022, 0.015, 0.002, -0.012],
    side: [0, 0.012, 0.03, 0.04, 0.032, 0.012, -0.012],
    round: [0.09, 0.2],
    knots: 0.07,
    asym: 0.07,
    face: 0.74,
    neck: 0.55,
    mobility: 0.45,
    legs: 1,
    shoulder: 0.6,
  },
  teardrop: {
    label: 'Teardrop',
    stature: 0.94,
    width: [0.28, 0.315, 0.305, 0.265, 0.21, 0.155, 0.11],
    depth: [0.9, 0.9, 0.9, 0.9, 0.92, 0.95, 0.95],
    lean: [0, 0, 0.005, 0.01, 0.015, 0.02, 0.02],
    side: [0, 0, 0.006, 0.016, 0.03, 0.045, 0.06],
    round: [0.22, 0.3],
    knots: 0,
    asym: 0.05,
    face: 0.64,
    neck: 0.46,
    mobility: 0.55,
    legs: 0.8,
    shoulder: 0.46,
  },
  root: {
    label: 'Root',
    stature: 0.97,
    width: [0.1, 0.19, 0.275, 0.315, 0.315, 0.28, 0.2],
    depth: [0.9, 0.9, 0.84, 0.8, 0.84, 0.9, 0.92],
    lean: [0.03, 0.02, 0, -0.012, -0.018, -0.012, 0],
    side: [-0.025, -0.018, -0.006, 0, 0.012, 0.022, 0.024],
    round: [0.18, 0.28],
    knots: 0.02,
    asym: 0.09,
    face: 0.66,
    neck: 0.48,
    mobility: 0.6,
    legs: 0.85,
    shoulder: 0.66,
  },
  pod: {
    label: 'Pod',
    stature: 0.6,
    width: [0.4, 0.49, 0.53, 0.53, 0.5, 0.43, 0.32],
    depth: [0.7, 0.68, 0.66, 0.66, 0.68, 0.72, 0.76],
    lean: [0, 0, 0, 0.005, 0.01, 0.015, 0.015],
    side: [0, 0, 0, 0.004, 0.008, 0.01, 0.01],
    round: [0.26, 0.46],
    knots: 0.01,
    asym: 0.05,
    face: 0.62,
    neck: 0.38,
    mobility: 0.3,
    legs: 0.15,
    shoulder: 0.45,
  },
  // Three studies for Nori, back toward the first, rounder creatures: a head and a belly, blended.
  // Blends at first 0.10 and 0.07: the waist read as a crease, and Pear-belly as a snowman.
  peanut: blended('Peanut', { share: 0.3, w: 0.3, d: 0.92, z: 0, x: 0 }, { share: 0.27, w: 0.3, d: 0.95, z: 0.025, x: 0 }, 0.17),
  mochi: blended('Mochi', { share: 0.32, w: 0.27, d: 0.92, z: 0, x: 0 }, { share: 0.32, w: 0.335, d: 0.95, z: 0.02, x: 0.008 }, 0.14),
  // The face at the head's middle: lower, on a smaller head, the eyes sat where it curves into the
  // waist and looked skewed.
  pearbelly: blended('Pear-belly', { share: 0.31, w: 0.34, d: 0.9, z: 0, x: 0 }, { share: 0.28, w: 0.285, d: 0.96, z: 0.03, x: 0.006 }, 0.16, 0.05),
}

/**
 * A morphology from a belly and a head: the neck line where they overlap, the face a little below
 * the head's middle (low-set eyes read young), the shoulders just under the waist, a head that turns
 * freely (mobility 0.8: it is a head).
 */
function blended(label: string, belly: Bulb, head: Bulb, blend: number, faceDrop = 0.2): Morph {
  const waist = (2 * belly.share + 1 - 2 * head.share) / 2
  const flat = [0.3, 0.3, 0.3, 0.3, 0.3, 0.3, 0.3]
  return {
    label,
    stature: 1,
    bulbs: { belly, head, blend },
    width: flat,
    depth: flat,
    lean: flat.map(() => 0),
    side: flat.map(() => 0),
    round: [0.2, 0.2],
    knots: 0,
    asym: 0.04,
    face: 1 - head.share - faceDrop * head.share,
    neck: waist,
    mobility: 0.8,
    legs: 1,
    shoulder: waist - 0.08,
  }
}

/** Catmull–Rom through seven evenly spaced values, at v in [0, 1]. */
function spline(p: number[], v: number): number {
  const x = Math.min(0.99999, Math.max(0, v)) * (p.length - 1)
  const i = Math.floor(x)
  const t = x - i
  const p0 = p[Math.max(0, i - 1)]
  const p1 = p[i]
  const p2 = p[Math.min(p.length - 1, i + 1)]
  const p3 = p[Math.min(p.length - 1, i + 2)]
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
}

/** The rounded ends: 1 in the middle, falling to 0 at the bottom and top as a quarter-ellipse. */
function endCap(v: number, bottom: number, top: number): number {
  if (v < bottom) return Math.sqrt(Math.max(0, 1 - (1 - v / bottom) ** 2))
  if (v > 1 - top) return Math.sqrt(Math.max(0, 1 - ((v - (1 - top)) / top) ** 2))
  return 1
}

/**
 * A creature's body surface: where a point at height v (0–1) and angle θ round the body lies, in
 * the creature's frame (+y up, +z the front: θ = π/2 is the middle of the face).
 */
export class BodySurface {
  readonly morph: Morph
  readonly bottom: number
  readonly top: number
  private w: number[]
  private dp: number[]
  private ln: number[]
  private sd: number[]
  private asymPhase: number
  private knotPhase: number
  private asymK: number
  private upper: number
  private H: number
  private bw = 0
  private hw = 0
  private hx = 0
  private depthMul: number

  constructor(body: Body, H: number, bottom: number, seed: number) {
    this.H = H
    this.depthMul = body.depth
    const m = MORPHS[body.shape]
    this.morph = m
    this.bottom = bottom
    this.top = H * m.stature
    const r = mulberry32(seed * 977 + 41)
    // A few per cent of jitter per individual, so two of a species are never quite the same.
    const jit = (a: number) => 1 + (r() * 2 - 1) * a
    this.w = m.width.map((x) => x * H * body.width * jit(0.04))
    this.dp = m.depth.map((x) => x * body.depth)
    // Curvature: `lean` bends the whole body forward (+) or back, most at the top.
    this.ln = m.lean.map((x, i) => (x + body.lean * 0.05 * (i / 6) ** 2) * H + (r() * 2 - 1) * 0.004 * H)
    this.sd = m.side.map((x) => x * H * jit(0.2))
    this.asymPhase = r() * Math.PI * 2
    this.knotPhase = r() * 10
    this.asymK = m.asym * body.asymmetry * 2
    // Upper/lower volume: `head` above its middle (0.45) moves girth up the body, below it down.
    this.upper = (body.head - 0.45) / 0.17
    if (m.bulbs) {
      // Upper volume trades girth between the head and the belly; the seed nudges both, and the
      // head a little to one side.
      this.bw = m.bulbs.belly.w * H * body.width * jit(0.04) * (1 - 0.12 * this.upper)
      this.hw = m.bulbs.head.w * H * body.width * jit(0.04) * (1 + 0.12 * this.upper)
      this.hx = (m.bulbs.head.x + (r() * 2 - 1) * 0.008 * body.asymmetry * 2) * H
    }
  }

  /** For a blended body: the belly's and the head's half-widths at v, and the softened maximum. */
  private blend(v: number) {
    const B = this.morph.bulbs!
    const ell = (c: number, h: number) => Math.sqrt(Math.max(0, 1 - ((v - c) / h) ** 2))
    const a = this.bw * ell(B.belly.share, B.belly.share)
    const b = this.hw * ell(1 - B.head.share, B.head.share)
    // A smooth maximum: where the two are close — the waist — it rounds up by up to k/4; where one
    // is zero (the ends) it adds nothing, so the poles still close.
    const k = B.blend * this.H
    const h = Math.max(k - Math.abs(a - b), 0) / k
    const fade = Math.min(1, Math.min(a, b) / (0.5 * k))
    const r = Math.max(a, b) + h * h * k * 0.25 * fade
    return { r, t: a + b > 1e-9 ? b / (a + b) : v > 0.5 ? 1 : 0 }
  }

  /** How much of a blended body at v is head (0 belly … 1 head); for any other body, 0. */
  headShare(v: number): number {
    return this.morph.bulbs ? this.blend(v).t : 0
  }

  /** Half-width at v, before the ends are rounded. */
  halfWidth(v: number): number {
    const m = this.morph
    if (m.bulbs) return Math.max(0.005, this.blend(v).r)
    let w = spline(this.w, v)
    w *= 1 + 0.16 * this.upper * (2 * v - 1)
    if (m.knots) w *= 1 + m.knots * Math.sin(v * 19 + this.knotPhase) * Math.sin(v * 7.3 + 1.3 * this.knotPhase)
    return Math.max(0.005, w)
  }

  /** The point at (v, θ), written to `out`. */
  point(v: number, theta: number, out = new THREE.Vector3()): THREE.Vector3 {
    const m = this.morph
    if (m.bulbs) {
      const B = m.bulbs
      const { r, t } = this.blend(v)
      const vv = Math.min(1, Math.max(0, v))
      const bulge = 1 + this.asymK * Math.cos(theta - this.asymPhase) * Math.sin(Math.PI * vv)
      const d = (B.belly.d + (B.head.d - B.belly.d) * t) * this.depthMul
      const z = (B.belly.z + (B.head.z - B.belly.z) * t) * this.H + spline(this.ln, v)
      const x = B.belly.x * this.H * (1 - t) + this.hx * t
      return out.set(x + r * Math.cos(theta) * bulge, this.bottom + v * (this.top - this.bottom), z + r * d * Math.sin(theta) * bulge)
    }
    const r = this.halfWidth(v) * endCap(v, m.round[0], m.round[1])
    const bulge = 1 + this.asymK * Math.cos(theta - this.asymPhase) * Math.sin(Math.PI * Math.min(1, Math.max(0, v)))
    const c = Math.cos(theta)
    const s = Math.sin(theta)
    return out.set(spline(this.sd, v) + r * c * bulge, this.bottom + v * (this.top - this.bottom), spline(this.ln, v) + r * spline(this.dp, v) * s * bulge)
  }

  /** The outward normal at (v, θ), by finite differences. */
  normal(v: number, theta: number, out = new THREE.Vector3()): THREE.Vector3 {
    const e = 1e-3
    const vv = Math.min(1 - 2 * e, Math.max(2 * e, v))
    const pv = this.point(vv + e, theta).sub(this.point(vv - e, theta))
    const pt = this.point(vv, theta + e).sub(this.point(vv, theta - e))
    // Up the body × round it points out (checked: every sample faces away from the body's axis).
    return out.crossVectors(pv, pt).normalize()
  }

  /** The point at the top pole, and the bottom one. */
  pole(top: boolean): THREE.Vector3 {
    const v = top ? 1 : 0
    if (this.morph.bulbs) return this.point(v, 0)
    return new THREE.Vector3(spline(this.sd, v), top ? this.top : this.bottom, spline(this.ln, v))
  }

  /** Height in the creature's frame at v. */
  y(v: number) {
    return this.bottom + v * (this.top - this.bottom)
  }

  /** The v of a height. */
  v(y: number) {
    return (y - this.bottom) / (this.top - this.bottom)
  }
}

/**
 * The body mesh: rings up the surface (denser toward the ends, where it curves most), each ring
 * closed on itself with no duplicated seam vertex, a single vertex at each pole — so smooth
 * normals come out everywhere, and there is no seam to see. With each vertex's height (v), for the
 * skinning weights and the pale front.
 */
export function bodyGeometry(s: BodySurface, rings = 30, around = 34): { geo: THREE.BufferGeometry; v: Float32Array } {
  const pos: number[] = []
  const vs: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const bottom = s.pole(false)
  pos.push(bottom.x, bottom.y, bottom.z)
  vs.push(0)
  for (let j = 1; j < rings; j++) {
    const v = (1 - Math.cos((Math.PI * j) / rings)) / 2
    for (let k = 0; k < around; k++) {
      // Start the ring at the back (θ = −π/2), away from the face.
      s.point(v, -Math.PI / 2 + (k / around) * Math.PI * 2, p)
      pos.push(p.x, p.y, p.z)
      vs.push(v)
    }
  }
  const topPole = s.pole(true)
  pos.push(topPole.x, topPole.y, topPole.z)
  vs.push(1)
  const ring = (j: number, k: number) => 1 + (j - 1) * around + (((k % around) + around) % around)
  const last = pos.length / 3 - 1
  for (let k = 0; k < around; k++) idx.push(0, ring(1, k), ring(1, k + 1))
  for (let j = 1; j < rings - 1; j++)
    for (let k = 0; k < around; k++) {
      const a = ring(j, k)
      const b = ring(j, k + 1)
      const c = ring(j + 1, k)
      const d = ring(j + 1, k + 1)
      idx.push(a, c, b, b, c, d)
    }
  for (let k = 0; k < around; k++) idx.push(last, ring(rings - 1, k + 1), ring(rings - 1, k))
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return { geo, v: new Float32Array(vs) }
}
