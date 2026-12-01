import type { BuildGame } from '../build/game'
import { toTown, type V3 } from '../build/living'
import { SURFACE } from '../build/surfaces'
import { D, H, LOCK, Town, W } from '../build/town'
import { TOWN_SCALE } from '../build/townBuilding'
import { GLASS, LEDGE } from '../green/building'
import { seeded, spawn, type Inhabitant } from './agent'
import type { Look } from './look'
import { traitsFor, type Traits } from './mind'
import type { NavGraph } from './nav'
import { currentBody, fits, type Body } from './space'

/**
 * Homes, nests and waking: where a world's inhabitants come from.
 *
 * They don't appear out of the green any more. Each of the scenario's
 * existing buildings — the locked blocks the world starts with — is **home**
 * to `PER_HOME` inhabitants, asleep from the start in **nests** on its walls.
 * The player's planting is what wakes them: a dormant inhabitant **wakes**
 * when the growth round its nest makes a place it can actually live — mature
 * leaves near the nest, and a walkable cell within a step of it, with room for
 * its body, on a region big enough to explore (`habitat`). Nothing is faked:
 * it is the same walkable graph (nav.ts) every inhabitant walks.
 *
 * Three stages of a life, kept apart from the state machine's states
 * (agent.ts' `TRANSITIONS`): **dormant** (never woken), **waking** (the short
 * animation, a few seconds), **awake** (handed to the mind and the state
 * machine for good). The stages only go forward: winter withering the green
 * round a nest strands an awake inhabitant (the state machine's business), and
 * never puts it back to sleep.
 *
 * What a world keeps of them (game.ts' `residents`, saved with it): each one's
 * number, home and nest, the step it woke, the look it wears, its name and its
 * nature. A world saved before names and natures were kept has neither, and they
 * come from the world's seed and its number (journal/names.ts, mind.ts), as they
 * always did — the same every load.
 *
 * Two ways to join a world, kept apart:
 * - **Waking** (here): one of the four originals, asleep in its nest since the
 *   world began, becomes active. `origin: 'original'`.
 * - **Settlement** (settlement.ts): a new resident arrives from elsewhere, in a
 *   pod of its own, when a habitat has developed for it. `origin: 'settler'`. A
 *   new record, never an existing one changing state.
 */

/** Inhabitants per home building. Two homes in the lawn scenario: four in all. */
export const PER_HOME = 2
/** Growth this old, in steps, is mature: established leaves, not a passing tip. */
export const MATURE_STEPS = 40
/** "Near the nest": growth units from its seat. */
export const NEAR = 2.5
/** How many mature cells near the nest make it green enough to wake to. */
export const MATURE_NEAR = 6
/** How far from its seat it can step out: a walkable cell within this, units. */
export const EXIT_REACH = 1.6
/** A region at least this big is somewhere to explore — the size Play's arrivals used to need. */
export const MIN_REGION = 30
/** Seconds of the waking animation, and its beats (see `WAKE_BEATS`). */
export const WAKE_SECONDS = 3.4
/** Seconds between two inhabitants starting to wake: never two stepping out at once. */
export const WAKE_GAP = 1.5

/**
 * The beats of waking, in seconds from its start: the nest stirring with the
 * green, a stretch, the crown perking up, a peek out, the step onto the green,
 * a look round. Drawn by inhabitantMesh.ts' `wake` pose; walked here.
 */
export const WAKE_BEATS = { stir: 0, stretch: 0.8, perk: 1.2, peek: 1.6, step: 2.0, look: 2.8, done: WAKE_SECONDS }

/** `arriving`: a settler's pod coming down and opening (settlement.ts) — never an original. */
export type Life = 'dormant' | 'waking' | 'arriving' | 'awake'
export const LIFE_NAMES: Record<Life, string> = { dormant: 'Asleep in its nest', waking: 'Waking up', arriving: 'Arriving', awake: 'Awake' }

/**
 * A nest: where it is, on which building, and which way the wall it hangs on faces. `kind`: an
 * original's nest, or the pod a settler arrived in (absent: a nest); `seed`: what shapes a pod.
 */
export type NestRecord = { id: string; home: number; pos: V3; normal: V3; kind?: 'nest' | 'pod'; seed?: number }

/** How a settler came (settlement.ts): kept with it, so the same record draws the same creature. */
export type Arrival = {
  /** The step it settled, and that step's season and year. */
  step: number
  season: string
  year: number
  /** The seed its look, name and nature were generated from, and the generator's version. */
  seed: number
  generator: number
  /** The look it arrived with: what "Restore" puts back, whatever the player changed since. */
  look: Look
  /** Generated from the design grammar, or one of the player's designs marked In the game. */
  via: 'generated' | 'design'
}

/** An inhabitant as a world keeps it. `awakenedAt`: the step it finished waking (or emerging), or null while asleep. */
export type ResidentRecord = {
  id: number
  home: number
  nest: NestRecord
  awakenedAt: number | null
  /** The look it wears, saved with the world, the player's changes included; none in older worlds: its coat. */
  look?: Look
  /** The look it began this world with — its design, or a settler's generated one: what Restore puts back. */
  firstLook?: Look
  /** Its name, as the player may have changed it; none in older worlds: journal/names.ts' seeded one. */
  name?: string
  /** One of the four the world began with, or a settler. Absent (older worlds): an original. */
  origin?: 'original' | 'settler'
  /** Its nature, kept; none in older worlds: from the world's seed and its number (`natureOf`). */
  traits?: Traits
  /** A settler's arrival. */
  arrival?: Arrival
}

export const isSettler = (r: ResidentRecord) => r.origin === 'settler'

/**
 * A resident renamed or restyled by the player (the Journal's inhabitant book): its record — saved
 * with the world — and its agent, re-dressed (a new look object, which the view re-dresses by) and
 * given the room its new look measures (`body`, from `measure`). The player's own change.
 */
export function editResident(game: BuildGame, agents: readonly Inhabitant[], id: number, patch: { name?: string; look?: Look }, measure?: (look: Look) => Body) {
  const r = game.residents.find((x) => x.id === id)
  if (!r) return
  if (patch.name !== undefined) {
    r.name = patch.name.slice(0, 32)
    if (r.look) r.look = { ...r.look, name: r.name }
  }
  if (patch.look) r.look = { ...patch.look, name: r.name ?? patch.look.name }
  const a = agents.find((x) => x.id === id)
  if (a && r.look) {
    a.look = r.look
    if (measure) a.body = measure(r.look)
  }
  game.changes++
}

/** A resident's record copied through, nothing shared: how a world saves and loads one. */
export function copyResident(r: ResidentRecord): ResidentRecord {
  return {
    ...r,
    nest: { ...r.nest, pos: [...r.nest.pos], normal: [...r.nest.normal] },
    ...(r.look ? { look: { ...r.look } } : {}),
    ...(r.firstLook ? { firstLook: { ...r.firstLook } } : {}),
    ...(r.traits ? { traits: { ...r.traits } } : {}),
    ...(r.arrival ? { arrival: { ...r.arrival, look: { ...r.arrival.look } } } : {}),
  }
}

/** A home building: the scenario's locked blocks joined face to face, by town index. */
export type Home = { id: number; name: string; blocks: Set<number>; centre: V3 }

const S = TOWN_SCALE
const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** A block's centre in growth units. */
export function blockCentre(i: number): V3 {
  const x = i % W
  const z = Math.floor(i / W) % D
  const y = Math.floor(i / (W * D))
  return [(x - W / 2 + 0.5) * S, (y + 0.5) * S, (z - D / 2 + 0.5) * S]
}

/**
 * The home buildings: the locked blocks that are a home's (LOCK.home — not a Guided Start's
 * intermediate volumes, which are nobody's home), in connected groups. Not the town's
 * masses — the player's blocks can join two buildings into one mass, and a
 * home must stay the same building whatever is built against it. West to east
 * (then north to south), so the first home is always the same one.
 */
export function homesOf(town: Town): Home[] {
  const seen = new Uint8Array(W * H * D)
  const homes: Home[] = []
  for (let start = 0; start < seen.length; start++) {
    if (town.locked[start] !== LOCK.home || !town.cells[start] || seen[start]) continue
    const blocks = new Set<number>()
    const stack = [start]
    seen[start] = 1
    while (stack.length) {
      const i = stack.pop()!
      blocks.add(i)
      const x = i % W
      const z = Math.floor(i / W) % D
      const y = Math.floor(i / (W * D))
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        if (!town.inBounds(x + dx, y + dy, z + dz)) continue
        const j = Town.index(x + dx, y + dy, z + dz)
        if (town.locked[j] === LOCK.home && town.cells[j] && !seen[j]) {
          seen[j] = 1
          stack.push(j)
        }
      }
    }
    const c: V3 = [0, 0, 0]
    for (const i of blocks) {
      const p = blockCentre(i)
      c[0] += p[0] / blocks.size
      c[1] += p[1] / blocks.size
      c[2] += p[2] / blocks.size
    }
    homes.push({ id: 0, name: '', blocks, centre: c })
  }
  homes.sort((a, b) => a.centre[0] - b.centre[0] || a.centre[2] - b.centre[2])
  homes.forEach((h, k) => {
    h.id = k
    h.name = homes.length === 2 ? (k === 0 ? 'the west building' : 'the east building') : homes.length === 3 ? ['the west building', 'the middle building', 'the east building'][k] : `building ${k + 1}`
  })
  return homes
}

/** A small hash of the world's seed and a cell, 0–1: the tie-breaker that makes each world's nests its own. */
function hash01(seed: number, i: number): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 1, 0xc2b2ae35)
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return (h >>> 0) / 4294967296
}

/** Whether the town cell a point is in holds a block. */
const solidAt = (town: Town, p: V3) => {
  const [x, y, z] = toTown(p)
  return town.filled(x, y, z)
}

/**
 * Where a nest can go on a home, as wall cells: the ledge row at a storey line
 * (green/building.ts' LEDGE — the string course the Spreader follows), not
 * glass, on the home's own locked blocks, open in front for a pod and its
 * sleeper, with headroom for a body (space.ts' `fits`), and off the corners.
 * If a home has no ledge (one storey), the foot of its walls; the caller has
 * a last fallback after that.
 */
export function nestSites(game: BuildGame, home: Home, ledge: boolean): number[] {
  const b = game.building
  const out: number[] = []
  const N = ledge ? game.surface.baseCount : 0
  const pool = ledge ? Array.from({ length: N }, (_, i) => i) : [...b.ground]
  for (const i of pool) {
    if (game.surface.kind[i] !== SURFACE.wall) continue
    if (b.flags[i] & GLASS) continue
    if (ledge && !(b.flags[i] & LEDGE)) continue
    if (b.cornerDist[i] < 0.7) continue
    const p: V3 = [b.px[i], b.py[i], b.pz[i]]
    const n: V3 = [b.nx[i], b.ny[i], b.nz[i]]
    const behind = toTown([p[0] - n[0] * 0.3, p[1] - n[1] * 0.3 + 0.1, p[2] - n[2] * 0.3])
    if (!home.blocks.has(Town.index(...behind))) continue
    // The pod's room: the column in front, from the ledge up a body's height.
    const seat = seatOf(p, n, ledge)
    if (solidAt(game.town, [seat[0], seat[1] + 0.2, seat[2]]) || solidAt(game.town, [seat[0] + n[0] * 0.5, seat[1] + 1.2, seat[2] + n[2] * 0.5])) continue
    if (!fits(b, i)) continue
    out.push(i)
  }
  return out
}

/** A nest's seat for a wall cell: on the storey line (or the lawn), out from the wall by the pod's depth. */
export function seatOf(p: V3, n: V3, ledge: boolean): V3 {
  const y = ledge ? Math.round(p[1] / S) * S : 0
  return [p[0] + n[0] * 0.45, y, p[2] + n[2] * 0.45]
}

/**
 * The nests of every home, `perHome` each: on the face toward the nearest
 * other home where there is one (the community it may one day reach), then any
 * face, the lowest ledge a little preferred, ties broken by the world's seed; at least 2.4 units apart, so two
 * pods and their sleepers never touch. Deterministic: the same town and seed,
 * the same nests.
 */
export function placeNests(game: BuildGame, homes: Home[], perHome = PER_HOME, avoid: NestRecord[] = []): NestRecord[] {
  const b = game.building
  const out: NestRecord[] = []
  for (const home of homes) {
    const others = homes.filter((h) => h !== home)
    const toward = (n: V3) => {
      if (!others.length) return 0
      const o = others.reduce((best, h) => (dist(h.centre, home.centre) < dist(best.centre, home.centre) ? h : best))
      const d: V3 = [o.centre[0] - home.centre[0], 0, o.centre[2] - home.centre[2]]
      const l = Math.hypot(d[0], d[2]) || 1
      return (n[0] * d[0] + n[2] * d[2]) / l
    }
    const taken = [...avoid.map((x) => x.pos), ...out.map((x) => x.pos)]
    let ledge = true
    let pool = nestSites(game, home, true)
    if (!pool.length) {
      ledge = false
      pool = nestSites(game, home, false)
    }
    const scored = pool
      // Lower storeys a little preferred: the green climbs from the lawn, so it reaches them first.
      .map((i) => ({ i, s: toward([b.nx[i], 0, b.nz[i]]) + 0.4 * hash01(game.seed, i) - 0.25 * Math.max(0, Math.round(b.py[i] / S) - 1) }))
      .sort((p, q) => q.s - p.s || p.i - q.i)
    let k = out.filter((x) => x.home === home.id).length + avoid.filter((x) => x.home === home.id).length
    for (const { i } of scored) {
      if (k >= perHome) break
      const n: V3 = [b.nx[i], 0, b.nz[i]]
      const seat = seatOf([b.px[i], b.py[i], b.pz[i]], n, ledge)
      if (taken.some((t) => dist(t, seat) < 2.4)) continue
      out.push({ id: `nest-${home.id}-${k}`, home: home.id, pos: seat, normal: n })
      taken.push(seat)
      k++
    }
    // The last fallback: against the home's lowest, first block, on its first open side, on the lawn —
    // still attached to the home, never floating, never inside a block.
    while (k < perHome) {
      const first = [...home.blocks].sort((p, q) => p - q)[0]
      const c = blockCentre(first)
      let placed = false
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const seat: V3 = [c[0] + dx * (S / 2 + 0.45), 0, c[2] + dz * (S / 2 + 0.45) + (k % 2 ? 1.2 : -1.2) * Math.abs(dx)]
        if (solidAt(game.town, [seat[0], 0.2, seat[2]]) || taken.some((t) => dist(t, seat) < 2.4)) continue
        out.push({ id: `nest-${home.id}-${k}`, home: home.id, pos: seat, normal: [dx, 0, dz] })
        taken.push(seat)
        placed = true
        break
      }
      if (!placed) break
      k++
    }
  }
  return out
}

/** Whether a nest still holds: its pod's room is open, and its home's wall is still behind it. */
export function nestHolds(game: BuildGame, nest: NestRecord, homes: Home[]): boolean {
  const home = homes[nest.home]
  if (!home) return false
  const s = nest.pos
  const n = nest.normal
  if (solidAt(game.town, [s[0], s[1] + 0.2, s[2]]) || solidAt(game.town, [s[0] + n[0] * 0.5, s[1] + 1.2, s[2] + n[2] * 0.5])) return false
  const wall = toTown([s[0] - n[0] * 0.8, s[1] + 0.5, s[2] - n[2] * 0.8])
  return town3(wall) && home.blocks.has(Town.index(...wall))
}
const town3 = ([x, y, z]: [number, number, number]) => x >= 0 && x < W && y >= 0 && y < H && z >= 0 && z < D

/**
 * A new world's residents: `PER_HOME` per home, numbered home by home, each in its own nest — the
 * originals, in the original designs (`game.originals`: Moss, Lichen, Blossom and Bark as the
 * player has them on Creature Design), each named for its design, its nature kept.
 */
export function residentsFor(game: BuildGame, perHome = PER_HOME): ResidentRecord[] {
  const homes = homesOf(game.town)
  const nests = placeNests(game, homes, perHome)
  const out: ResidentRecord[] = []
  for (const home of homes) {
    nests
      .filter((n) => n.home === home.id)
      .forEach((nest, k) => {
        const id = home.id * perHome + k + 1
        out.push({ id, home: home.id, nest: { ...nest, kind: 'nest' }, awakenedAt: null, origin: 'original', traits: natureOf(game.seed, id) })
      })
  }
  return dress(out, game.originals(), game.seed)
}

/**
 * The originals in their designs: shuffled by the world's seed, so one world's residents are the
 * same every time it is made, and which two live on which building differs from world to world;
 * dealt in turn. Each takes its design's name. No designs (an Architecture specimen, a test that
 * asks for none): no look and no name, and each wears its coat and its seeded name as always.
 */
export function dress(residents: ResidentRecord[], cast: Look[], worldSeed: number): ResidentRecord[] {
  if (!cast.length) return residents
  const rng = seeded(worldSeed * 131 + 17)
  const order = cast.map((_, k) => k)
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rng() * (k + 1))
    ;[order[k], order[j]] = [order[j], order[k]]
  }
  return residents.map((r, k) => {
    const look = { ...cast[order[k % order.length]] }
    return { ...r, look, firstLook: { ...look }, name: look.name }
  })
}

/** The nature an original has always had: seeded by the world and its number, as `spawn` makes it. */
export const natureOf = (worldSeed: number, id: number): Traits => traitsFor(seeded(natureSeedOf(worldSeed, id) * 31 + 7))

/**
 * The residents carried onto a changed town. A home that is gone (no locked
 * blocks — an Architecture specimen, a world without the scenario's
 * buildings) takes its residents with it; a nest whose room was built into,
 * or whose wall is gone, moves to the next place that holds — the same rule
 * that placed it. Awake residents keep their record and simply have a new
 * landmark; nobody is moved who is walking about.
 */
export function carryResidents(game: BuildGame, residents: ResidentRecord[]): ResidentRecord[] {
  if (!residents.length) return residents
  const homes = homesOf(game.town)
  const kept = residents.filter((r) => homes[r.home])
  const holding = kept.filter((r) => nestHolds(game, r.nest, homes)).map((r) => r.nest)
  return kept.map((r) => {
    if (holding.includes(r.nest)) return r
    // The home's next place that holds, clear of the nests still there: placed by the same rule.
    const mine = holding.filter((n) => n.home === r.home)
    const [nest] = placeNests(game, [homes[r.home]], mine.length + 1, mine)
    if (!nest) return r
    const moved = { ...r, nest: { ...nest, id: r.nest.id, kind: r.nest.kind, seed: r.nest.seed } }
    holding.push(moved.nest)
    return moved
  })
}

// --- the habitat: whether a nest's surroundings are somewhere to wake to ---

export type HabitatCheck = 'greenery' | 'mature' | 'surface' | 'clearance' | 'region' | 'room'
export const CHECK_NAMES: Record<HabitatCheck, string> = {
  greenery: 'Growth near the nest',
  mature: `Mature leaves near it (${MATURE_NEAR}+ cells, ${MATURE_STEPS}+ steps old)`,
  surface: `A walkable cell within ${EXIT_REACH} units`,
  clearance: 'Room for its body there',
  region: `Somewhere to explore (${MIN_REGION}+ connected cells)`,
  room: 'Nobody else stepping out there',
}

export type Habitat = {
  ready: boolean
  /** Cells near the nest with growth on them, and with mature growth. */
  green: number
  mature: number
  /** The cell it would step out onto, or −1; and the size of the region that cell is on. */
  exit: number
  region: number
  checks: Record<HabitatCheck, boolean>
  /** The first check that fails, if any. */
  missing: HabitatCheck | null
}

/** How long a cell has had growth on it, in steps, or −1 if bare. */
function ageOf(game: BuildGame, cell: number): number {
  const g = game.sim.growth
  if (!g.depth[cell]) return -1
  let first = Infinity
  for (let sp = 0; sp < 3; sp++) {
    const b = g.bornAt(sp, cell)
    if (b >= 0 && b < first) first = b
  }
  return first === Infinity ? -1 : game.sim.step - first
}

/**
 * The cells near a point, and every cell's age, worked out once for many habitat checks at a
 * time (settlement.ts scores a few hundred places at once). The checks are `habitat`'s own; only
 * the looking-up is faster — 0.22 ms a check scanning every cell, measured on a grown Play world.
 */
export type CellIndex = { near: (p: V3) => readonly number[]; age: Int32Array }

export function cellIndex(game: BuildGame): CellIndex {
  const b = game.building
  const age = new Int32Array(b.count)
  const buckets = new Map<string, number[]>()
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`
  for (let i = 0; i < b.count; i++) {
    age[i] = ageOf(game, i)
    const k = key(Math.floor(b.px[i] / NEAR), Math.floor(b.py[i] / NEAR), Math.floor(b.pz[i] / NEAR))
    let list = buckets.get(k)
    if (!list) buckets.set(k, (list = []))
    list.push(i)
  }
  return {
    age,
    near: (p) => {
      const out: number[] = []
      const cx = Math.floor(p[0] / NEAR)
      const cy = Math.floor(p[1] / NEAR)
      const cz = Math.floor(p[2] / NEAR)
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const list = buckets.get(key(cx + dx, cy + dy, cz + dz))
        if (list) out.push(...list)
      }
      // In cell order, as the full scan visits them: the nearest exit's tie-break is the same.
      return out.sort((a, b) => a - b)
    },
  }
}

/**
 * Whether a dormant inhabitant can wake: read off the growth and the walkable
 * graph as they are, never a picture of coverage. `others`: where everyone
 * else is, or is stepping out to — a cell that close to someone is not free.
 * `index`: the same answer, looked up faster (`cellIndex`).
 */
export function habitat(game: BuildGame, nav: NavGraph, nest: NestRecord, others: V3[] = [], index?: CellIndex): Habitat {
  const b = game.building
  const seat = nest.pos
  const r = currentBody().radius
  let green = 0
  let mature = 0
  let surface = false
  let clearance = false
  let region = false
  let exit = -1
  let exitD = Infinity
  let size = 0
  const cells = index ? index.near(seat) : null
  const n = cells ? cells.length : b.count
  for (let k = 0; k < n; k++) {
    const i = cells ? cells[k] : k
    const p: V3 = [b.px[i], b.py[i], b.pz[i]]
    const d = dist(p, seat)
    if (d > NEAR) continue
    const age = index ? index.age[i] : ageOf(game, i)
    if (age >= 0) green++
    if (age >= MATURE_STEPS) mature++
    if (d > EXIT_REACH || !nav.walkable[i]) continue
    surface = true
    if (!nav.fits(i)) continue
    clearance = true
    const rs = nav.regionSize[nav.region[i]] ?? 0
    if (rs < MIN_REGION) continue
    region = true
    if (others.some((o) => dist(o, p) < 2 * r)) continue
    if (d < exitD) {
      exitD = d
      exit = i
      size = rs
    }
  }
  const checks: Record<HabitatCheck, boolean> = { greenery: green > 0, mature: mature >= MATURE_NEAR, surface, clearance, region, room: exit >= 0 }
  const order: HabitatCheck[] = ['greenery', 'mature', 'surface', 'clearance', 'region', 'room']
  const missing = order.find((k) => !checks[k]) ?? null
  return { ready: missing === null, green, mature, exit, region: size, checks, missing }
}

/** What a player is told about a nest: who is in it, and — asleep — what it is waiting for. */
export function nestWords(name: string, life: Life, h: Habitat | null): { title: string; detail: string | null } {
  if (life === 'awake') return { title: `${name}’s nest`, detail: 'Where it first woke up.' }
  if (life === 'waking') return { title: `${name} is waking up!`, detail: null }
  const detail = !h || h.missing === 'greenery' || h.missing === 'mature' ? 'They need a little greenery before they can explore.' : h.missing === 'room' ? 'Almost — someone else is stepping out there.' : 'The green is close — it needs to reach the nest, with room to step out.'
  return { title: 'Someone’s sleeping in here…', detail }
}

// --- the agents: asleep, waking, awake ---

/** The seed of an inhabitant's own random stream and its nature: the world's seed and its number, as Play has always used. */
export const natureSeedOf = (worldSeed: number, id: number) => worldSeed * 7919 + id * 104729

/**
 * A resident asleep in its nest, as an agent: its own coat, nature and needs,
 * curled on the seat, facing out. Off the graph (`cell` −1) and out of the
 * state machine until it wakes; nothing runs it but `advanceWaking`.
 */
export function dormantAgent(r: ResidentRecord, worldSeed: number, epoch: number): Inhabitant {
  const seed = natureSeedOf(worldSeed, r.id)
  const a = spawn(r.id, OFF_GRAPH, 0, seed + epoch, seed)
  a.cell = -1
  a.pos = [...r.nest.pos]
  a.up = [0, 1, 0]
  a.side = [0, 1, 0]
  a.nextSide = [0, 1, 0]
  a.heading = [...r.nest.normal]
  a.stand = 0
  a.why = r.nest.kind === 'pod' ? 'Asleep in its pod' : 'Asleep in its nest'
  a.life = 'dormant'
  a.home = r.home
  a.nest = r.nest
  a.look = r.look
  // Its kept nature (every resident of a world made since natures were kept); else the seeded one, as before.
  if (r.traits) a.traits = { ...r.traits }
  a.visits.clear()
  return a
}

/**
 * The one cell `spawn` reads, for an agent that isn't on any graph: a sleeper.
 * Its nature, needs and wandering stream come from its seeds, exactly as for
 * one spawned on the green; only its footing is filled in afterwards.
 */
const OFF_GRAPH = { region: [-1], regionStructures: [], pos: () => [0, 0, 0], normal: () => [0, 1, 0], stand: [0] } as unknown as NavGraph

/** Starts waking: it will step out onto `exit`. */
export function beginWaking(a: Inhabitant, exit: number) {
  a.life = 'waking'
  a.wake = 0
  a.exitCell = exit
  a.why = 'Waking up: the green has reached its nest'
}

const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

/**
 * One frame of waking. Until it steps it stays on its seat (the pose does the
 * stirring); then it walks to the cell it is stepping out onto, turning to
 * that surface's up — a nest on a ledge, a step onto the wall above — and
 * looks round. True when it is done: then `finishWaking` hands it over.
 */
export function advanceWaking(a: Inhabitant, nav: NavGraph, dt: number): boolean {
  a.wake += dt
  const exit = a.exitCell
  if (exit < 0 || exit >= nav.building.count || !nav.walkable[exit]) {
    // The green under its step withered mid-wake: it settles back down, and waits for a better moment.
    a.life = 'dormant'
    a.wake = -1
    a.exitCell = -1
    a.pos = [...a.nest!.pos]
    a.up = [0, 1, 0]
    a.heading = [...a.nest!.normal]
    a.stand = 0
    a.why = 'Asleep in its nest'
    return false
  }
  const t = ease((a.wake - WAKE_BEATS.step) / (WAKE_BEATS.look - WAKE_BEATS.step))
  const to = nav.pos(exit)
  const n = nav.normal(exit)
  a.pos = lerp(a.nest!.pos, to, t)
  a.up = lerp([0, 1, 0], n, t)
  a.stand = (nav.stand[exit] ?? 0) * t
  // Facing out of the nest, then along its new surface, away from the nest.
  const away: V3 = [to[0] - a.nest!.pos[0], to[1] - a.nest!.pos[1], to[2] - a.nest!.pos[2]]
  const along: V3 = (() => {
    const d = away[0] * n[0] + away[1] * n[1] + away[2] * n[2]
    const v: V3 = [away[0] - n[0] * d, away[1] - n[1] * d, away[2] - n[2] * d]
    return Math.hypot(...v) > 1e-3 ? v : [...a.nest!.normal]
  })()
  a.heading = lerp(a.nest!.normal, along, t)
  return a.wake >= WAKE_SECONDS
}

/**
 * A settler's arrival, in seconds: its pod drifting down from the forest's edge onto its seat,
 * landing, opening, then the newcomer coming out — waking's last beats (`WAKE_BEATS` from
 * `perk`: a peek, the step onto the green, a look round), so it moves exactly as a waker does.
 * Drawn by nestMesh.ts (the pod) and inhabitantMesh.ts (the newcomer, hidden until `emerge`).
 */
export const ARRIVE_BEATS = { fall: 0, land: 1.6, open: 2.1, emerge: 2.6, done: 2.6 + WAKE_SECONDS - WAKE_BEATS.perk }

/** Starts a settler's arrival: it will step out of its pod onto `exit` (a cell its habitat check found). */
export function beginArriving(a: Inhabitant, exit: number) {
  a.life = 'arriving'
  a.arrive = 0
  a.wake = WAKE_BEATS.perk
  a.exitCell = exit
  a.why = 'Arriving: its pod is coming down'
}

/**
 * One frame of an arrival. The pod's part is only drawn; the newcomer is in it, off the graph.
 * From `emerge` it is waking's motion exactly (`advanceWaking`), stepping out onto a cell the
 * graph has — and if that cell is gone (withered, built over), it settles into its pod asleep,
 * and the ordinary waking rule brings it out when there is green to step onto: never a creature
 * put somewhere it can't stand. True when it is out: `finishWaking` hands it over.
 */
export function advanceArriving(a: Inhabitant, nav: NavGraph, dt: number): boolean {
  a.arrive += dt
  if (a.arrive < ARRIVE_BEATS.emerge) {
    const exit = a.exitCell
    if (exit < 0 || exit >= nav.building.count || !nav.walkable[exit]) {
      a.arrive = -1
      a.wake = WAKE_BEATS.perk
      return advanceWaking(a, nav, 0)
    }
    a.wake = WAKE_BEATS.perk
    return false
  }
  const done = advanceWaking(a, nav, dt)
  if (a.life === 'dormant') a.arrive = -1
  return done
}

/** Done waking: on the graph, knowing its region, idle — the mind and the state machine take it from here. */
export function finishWaking(a: Inhabitant, nav: NavGraph) {
  const exit = a.exitCell
  a.cell = exit
  a.next = -1
  a.t = 0
  a.pos = nav.pos(exit)
  a.up = nav.normal(exit)
  a.side = nav.normal(exit)
  a.nextSide = nav.normal(exit)
  a.stand = nav.stand[exit] ?? 0
  const r = nav.region[exit]
  a.known = new Set(r >= 0 ? nav.regionStructures[r] : [])
  a.visits.set(`${Math.floor(a.pos[0] / 3)},${Math.floor(a.pos[1] / 3)},${Math.floor(a.pos[2] / 3)}`, 4)
  a.life = 'awake'
  a.wake = -1
  a.exitCell = -1
  a.arrive = -1
  a.behavior = 'idle'
  a.age = 0
  a.wait = 0.8
  a.why = 'Just woke up, and looking round'
}

/** An awake resident in a world being opened: on the green by its nest if it can be, else the nearest green to it — never off somewhere else. */
export function placeAwake(a: Inhabitant, nav: NavGraph, game: BuildGame, others: V3[]): boolean {
  const h = habitat(game, nav, a.nest!, others)
  const cell = h.exit >= 0 ? h.exit : nav.nearest(a.nest!.pos, 4)
  a.life = 'awake'
  if (cell < 0) {
    // Nothing walkable near its nest (winter took it): it stays by the nest, stranded, as any inhabitant would.
    a.cell = -1
    a.pos = [...a.nest!.pos]
    a.behavior = 'stranded'
    a.why = 'Nothing walkable by its nest'
    return false
  }
  a.exitCell = cell
  finishWaking(a, nav)
  a.why = 'Back where it lives'
  return true
}
