import { mulberry32 } from '../../noise'

/**
 * The habitat: a small patch of Wildform for the Design Lab's creatures to
 * live in — a test garden, not the game. Plain data, seeded; habitatMesh.ts
 * draws it, life.ts moves the creatures over it.
 *
 * Five kinds of ground, each one of the places camouflage blends toward:
 *
 * | Zone | What | Tone |
 * | --- | --- | --- |
 * | wall vines | the foot of a low stone wall grown over with ivy | ivy, between lush and young |
 * | planter | round raised beds, a cluster of Spreader-like growth on each — the rooftop clusters | young Spreader |
 * | moss | a low, damp, dark patch | moss |
 * | flowers | a patch of flowers and seed heads | straw and seed |
 * | meadow | everything else: the lawn | the lawn |
 *
 * The tones are Wildform's own colours (`wildform/species.ts`, the lawn),
 * mixed a step toward the gaps between leaves: a surface's overall tone, not
 * one leaf's.
 */

export type Zone = 'wall' | 'planter' | 'moss' | 'flowers' | 'meadow'
export const ZONES: Zone[] = ['wall', 'planter', 'moss', 'flowers', 'meadow']
export const ZONE_NAMES: Record<Zone, string> = { wall: 'wall vines', planter: 'planter clusters', moss: 'low moss', flowers: 'flowers and seed heads', meadow: 'meadow' }
export const ZONE_TONES: Record<Zone, string> = { wall: '#6f8f58', planter: '#9aa65c', moss: '#5e7046', flowers: '#b3a660', meadow: '#87a35c' }

export type Circle = { x: number; z: number; r: number }
export type Habitat = {
  seed: number
  /** The ground's radius: creatures stay inside RADIUS − 0.4. */
  radius: number
  /** The wall: a segment from a to b, `thick` deep, `tall` high. */
  wall: { ax: number; az: number; bx: number; bz: number; thick: number; tall: number }
  planters: (Circle & { tall: number })[]
  moss: Circle[]
  flowers: Circle[]
}

export const RADIUS = 5.6

export function habitat(seed: number): Habitat {
  const r = mulberry32(seed * 9973 + 5)
  const jitter = (a: number) => (r() * 2 - 1) * a
  // The wall across the back, a little turned.
  const turn = jitter(0.25)
  const half = 2.3 + r() * 0.6
  const wz = -3.3 + jitter(0.2)
  const wall = { ax: -half * Math.cos(turn), az: wz - half * Math.sin(turn), bx: half * Math.cos(turn), bz: wz + half * Math.sin(turn), thick: 0.35, tall: 1.5 + r() * 0.3 }
  // Two planters, one each side, toward the front.
  const planters = [-1, 1].map((s) => ({ x: s * (2.4 + r() * 0.8), z: -0.6 + jitter(1.1), r: 0.5 + r() * 0.15, tall: 0.35 + r() * 0.15 }))
  // The moss: three overlapping blobs in one place; the flowers: three in another, opposite.
  const side = r() < 0.5 ? -1 : 1
  const mossAt = { x: side * (1.2 + r() * 1), z: 2 + jitter(0.6) }
  const flowerAt = { x: -side * (1 + r() * 1.2), z: 2.1 + jitter(0.6) }
  const blobs = (c: { x: number; z: number }, size: number) => Array.from({ length: 3 }, () => ({ x: c.x + jitter(0.7), z: c.z + jitter(0.5), r: size * (0.7 + r() * 0.5) }))
  return { seed, radius: RADIUS, wall, planters, moss: blobs(mossAt, 0.9), flowers: blobs(flowerAt, 0.85) }
}

/** Distance from a point to the wall's centreline segment. */
export function wallDistance(h: Habitat, x: number, z: number): number {
  const { ax, az, bx, bz } = h.wall
  const dx = bx - ax
  const dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - (ax + dx * t), z - (az + dz * t))
}

const inside = (cs: Circle[], x: number, z: number, pad = 0) => cs.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + pad)

/** What ground a point is on: the camouflage's zone. */
export function zoneAt(h: Habitat, x: number, z: number): Zone {
  if (wallDistance(h, x, z) < h.wall.thick / 2 + 0.9) return 'wall'
  if (inside(h.planters, x, z, 0.55)) return 'planter'
  if (inside(h.moss, x, z)) return 'moss'
  if (inside(h.flowers, x, z)) return 'flowers'
  return 'meadow'
}

/** Whether a creature of radius `pad` can stand at a point: inside the ground, clear of the wall and planters. */
export function free(h: Habitat, x: number, z: number, pad = 0.3): boolean {
  if (Math.hypot(x, z) > h.radius - 0.4 - pad) return false
  if (wallDistance(h, x, z) < h.wall.thick / 2 + pad) return false
  return !inside(h.planters, x, z, pad)
}
