import type { BuildGame } from '../build/game'
import type { V3 } from '../build/living'
import { seasonAt } from '../game/seasons'
import type { Inhabitant } from './agent'
import { cellIndex, habitat, homesOf, isSettler, natureOf, nestSites, seatOf, type Habitat, type Home, type ResidentRecord } from './homes'
import { DEFAULT_LOOKS } from './look'
import type { NavGraph } from './nav'
import { GENERATOR_VERSION, newcomer, type Newcomer } from './newcomers'
import { nameFor } from '../journal/names'

/**
 * Settlement: new residents arriving in a world, because a habitat has developed for them.
 *
 * The player never makes an inhabitant. A world starts with its four originals asleep in their
 * nests (homes.ts); waking is one of them becoming active. **Settlement** is someone new coming
 * to live there: a new record, with its own pod on a home's wall, its own look, name and nature
 * (newcomers.ts), and its own arrival. It happens only where the world has room for another life:
 *
 *     vegetation grows → habitat suitability → settlement eligibility → habitat allocation
 *       → creature generation → arrival → autonomous behaviour
 *
 * **Suitability, per site.** A site is a wall cell on a home where a nest could hang — the same
 * rule that placed the originals' nests (homes.ts' `nestSites`: the storey line's ledge, not glass,
 * off the corners, open in front, headroom for a body), and the foot of the walls. Each is checked
 * with waking's own habitat rule (homes.ts' `habitat`: growth near it, mature leaves, a walkable
 * cell to step onto with room for a body, on a region worth exploring, nobody there) and four
 * more of its own:
 * - **Mature** — `matureNear` mature cells near it: an established patch, twice what waking asks.
 * - **Spacing** — `minSpacing` from every nest and pod.
 * - **Capacity** — the region its exit is on has room for one more: `cellsPerResident` walkable
 *   cells each, counting everyone who lives on it (awake there, or nesting with an exit there).
 *   A big, joined-up green holds many; a small patch, few — however developed.
 * - **Crowd** — fewer than `maxCrowd` nests already within `crowdRadius` of it.
 *
 * **Eligibility, per world.** Room under the population cap; the cooldown since the last
 * arrival (or since the world began, or was opened, for one saved before settlement) has passed;
 * nobody else arriving; not winter (warmth under `minWarmth`: nobody moves house in the cold);
 * and a valid site on a home that already has someone awake on it — newcomers join a community.
 *
 * Looked at only when the walkable graph is rebuilt (population.ts: every 10 growth steps or an
 * edit, at most twice a second) — never every frame. Deterministic: the same world, the same
 * settler, in the same place.
 */

export type SettlementConfig = {
  /** Most inhabitants a world holds, originals and settlers together. */
  maxPopulation: number
  /** Growth steps between two arrivals (8 a second at Play's 1× speed; a season is 500). */
  cooldownSteps: number
  /** Walkable cells a region needs per resident: the size of patch one inhabitant lives on. */
  cellsPerResident: number
  /** Mature cells (homes.ts' MATURE_STEPS old) within NEAR of a site. */
  matureNear: number
  /** Distance a new pod keeps from every nest and pod, units. */
  minSpacing: number
  /** Nests already within `crowdRadius` of a site: fewer than `maxCrowd`. */
  crowdRadius: number
  maxCrowd: number
  /** The world's warmth below which nobody settles (seasons.ts: winter is 0.15, autumn 0.8). */
  minWarmth: number
}

/**
 * Play's settings. Cap 8 (the brief's first design; a world's own is saved with it, so another
 * cap is a setting, not a rewrite). The rest, chosen by measurement (docs/project/settlement.md):
 * - cooldown 240 steps: 30 s at 1×, half a season — arrivals come one at a time, never in a burst;
 * - 120 cells per resident: the rule Play's first inhabitants arrived by (one per 120 walkable
 *   cells), so the four originals already need 480 to live together;
 * - 12 mature cells: twice the 6 that wake an original — a habitat that has developed;
 * - spacing 3.0: the nests' 2.4 and a body's width more, so two pods never read as one;
 * - fewer than 2 nests within 6 units: never a third pod beside an original pair on one wall.
 */
export const DEFAULT_SETTLEMENT: SettlementConfig = {
  maxPopulation: 8,
  cooldownSteps: 240,
  cellsPerResident: 120,
  matureNear: 12,
  minSpacing: 3,
  crowdRadius: 6,
  maxCrowd: 2,
  minWarmth: 0.5,
}

/** What a world keeps of settlement: its settings and the step the cooldown runs from. */
export type SettlementState = { config: SettlementConfig; since: number }
export const freshSettlement = (since = 0): SettlementState => ({ config: { ...DEFAULT_SETTLEMENT }, since })

export type SiteCheck = 'greenery' | 'mature' | 'surface' | 'clearance' | 'region' | 'room' | 'spacing' | 'capacity' | 'crowd'
export const SITE_CHECKS: SiteCheck[] = ['spacing', 'crowd', 'greenery', 'mature', 'surface', 'clearance', 'region', 'room', 'capacity']
export const SITE_CHECK_NAMES: Record<SiteCheck, string> = {
  spacing: 'Clear of other nests',
  crowd: 'Not crowded',
  greenery: 'Growth near it',
  mature: 'Established green',
  surface: 'A walkable cell to step onto',
  clearance: 'Room for a body there',
  region: 'Somewhere to explore',
  room: 'Nobody stepping out there',
  capacity: 'Room on that green for one more',
}

export type Site = {
  /** The wall cell, its home, and the seat a pod would sit on. */
  cell: number
  home: number
  seat: V3
  normal: V3
  checks: Record<SiteCheck, boolean>
  /** The first check that fails, in `SITE_CHECKS` order, or null: a valid site. */
  missing: SiteCheck | null
  habitat: Habitat
  /** Nearest nest or pod, units; nests within the crowd radius. */
  nearest: number
  crowd: number
  /** The exit's region: its size, how many it holds, and how many live on it. */
  regionSize: number
  regionCap: number
  regionResidents: number
  /** Valid sites only: higher is better; and what it is made of. */
  score: number
  parts: { label: string; value: number }[]
}

export type Blocker = 'cap' | 'cooldown' | 'arriving' | 'winter' | 'community' | 'site'
export const BLOCKER_TEXT: Record<Blocker, string> = {
  cap: 'The world is full',
  cooldown: 'Someone arrived recently',
  arriving: 'Someone is arriving now',
  winter: 'Too cold to move house',
  community: 'No valid site by anyone awake',
  site: 'No valid site',
}

export type SettlementReport = {
  step: number
  population: number
  max: number
  byHome: { home: number; name: string; residents: number; awake: number; sites: number; valid: number }[]
  cooldownLeft: number
  /** Every reason it can't happen now; empty: it can. */
  blockers: Blocker[]
  eligible: boolean
  sites: Site[]
  best: Site | null
  /** Sites failing each check, as the first to fail. */
  failing: Partial<Record<SiteCheck, number>>
  /** Whether the sites were scored: not when a world-wide rule already says no and nobody asked to see them. */
  scored: boolean
  /** How long the look took, ms. */
  ms: number
}

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** A small hash of the world's seed and a cell, 0–1: the tie-break between equal sites. */
function hash01(seed: number, i: number): number {
  let h = Math.imul(seed ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(i + 7, 0x85ebca77)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae3d)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

type RawSite = { cell: number; seat: V3; normal: V3 }
/**
 * The sites, by home, for the building they were found on: they change with the town (a block, a
 * structure maturing), not with the growth — 4 ms of the look on a grown world (measured), saved.
 */
const siteCache = new WeakMap<object, { revision: number; byHome: Map<number, RawSite[]> }>()
function cachedSites(game: BuildGame, home: Home): RawSite[] {
  let c = siteCache.get(game.building)
  if (!c || c.revision !== game.revision) siteCache.set(game.building, (c = { revision: game.revision, byHome: new Map() }))
  let list = c.byHome.get(home.id)
  if (!list) c.byHome.set(home.id, (list = sitesOf(game, home)))
  return list
}

/** A habitat not looked at: a site already too close or too crowded doesn't need the green round it read. */
const UNREAD: Habitat = { ready: false, green: 0, mature: 0, exit: -1, region: 0, checks: { greenery: false, mature: false, surface: false, clearance: false, region: false, room: false }, missing: 'greenery' }

/** Every place on a home where a pod could hang: the nest rule's ledge cells, and the foot of its walls. */
export function sitesOf(game: BuildGame, home: Home): { cell: number; seat: V3; normal: V3 }[] {
  const b = game.building
  const out: { cell: number; seat: V3; normal: V3 }[] = []
  for (const ledge of [true, false]) {
    for (const i of nestSites(game, home, ledge)) {
      const normal: V3 = [b.nx[i], 0, b.nz[i]]
      const seat = seatOf([b.px[i], b.py[i], b.pz[i]], normal, ledge)
      // Thinned to one a unit: neighbouring cells give the same seat, near enough.
      if (out.some((o) => dist(o.seat, seat) < 1)) continue
      out.push({ cell: i, seat, normal })
    }
  }
  return out
}

/**
 * The world as settlement sees it now: every site scored, and whether someone can settle.
 * `agents`: the population's (where the awake ones are; who is arriving).
 */
export function evaluateSettlement(game: BuildGame, nav: NavGraph, agents: readonly Inhabitant[], config: SettlementConfig = game.settlement.config, detail = true): SettlementReport {
  const t0 = performance.now()
  const homes = homesOf(game.town)
  const cooldownLeft = Math.max(0, game.settlement.since + config.cooldownSteps - game.sim.step)
  const worldBlockers: Blocker[] = []
  if (game.residents.length >= config.maxPopulation) worldBlockers.push('cap')
  if (cooldownLeft > 0) worldBlockers.push('cooldown')
  if (agents.some((a) => a.life === 'arriving')) worldBlockers.push('arriving')
  if (game.warmth < config.minWarmth) worldBlockers.push('winter')
  // Nobody can settle now whatever the sites: they aren't scored, unless someone is looking (the
  // debug layer, the studio). Scoring them all is ~10 ms on a grown world — kept off the frame.
  if (worldBlockers.length && !detail) {
    const awake = (home: number) => agents.filter((a) => a.life === 'awake' && a.home === home).length
    return {
      step: game.sim.step,
      population: game.residents.length,
      max: config.maxPopulation,
      byHome: homes.map((h) => ({ home: h.id, name: h.name, residents: game.residents.filter((r) => r.home === h.id).length, awake: awake(h.id), sites: 0, valid: 0 })),
      cooldownLeft,
      blockers: worldBlockers,
      eligible: false,
      sites: [],
      best: null,
      failing: {},
      scored: false,
      ms: performance.now() - t0,
    }
  }
  const index = cellIndex(game)
  const nests = game.residents.map((r) => r.nest.pos)
  // Where everyone is, or is stepping out to: an exit that close to someone isn't free (waking's rule).
  const others = agents.filter((a) => a.life !== 'dormant').map((a) => ((a.life === 'waking' || a.life === 'arriving') && a.exitCell >= 0 ? nav.pos(a.exitCell) : a.pos))
  // Who lives on each region: awake ones where they stand; the rest by the exit their nest has.
  const living = new Map<number, number>()
  for (const r of game.residents) {
    const a = agents.find((x) => x.id === r.id)
    let cell = a && a.life === 'awake' ? a.cell : -1
    if (cell < 0) cell = habitat(game, nav, r.nest, [], index).exit
    const region = cell >= 0 ? nav.region[cell] : -1
    if (region >= 0) living.set(region, (living.get(region) ?? 0) + 1)
  }
  const sites: Site[] = []
  for (const home of homes) {
    for (const s of cachedSites(game, home)) {
      const nearest = nests.reduce((m, p) => Math.min(m, dist(p, s.seat)), Infinity)
      const crowd = nests.filter((p) => dist(p, s.seat) <= config.crowdRadius).length
      // Spacing and crowding come first and cost nothing; a site that fails one isn't read further.
      const h = nearest >= config.minSpacing && crowd < config.maxCrowd ? habitat(game, nav, { id: 'site', home: home.id, pos: s.seat, normal: s.normal }, others, index) : UNREAD
      const region = h.exit >= 0 ? nav.region[h.exit] : -1
      const regionSize = region >= 0 ? (nav.regionSize[region] ?? 0) : 0
      const regionCap = Math.floor(regionSize / config.cellsPerResident)
      const regionResidents = region >= 0 ? (living.get(region) ?? 0) : 0
      const checks: Record<SiteCheck, boolean> = {
        spacing: nearest >= config.minSpacing,
        crowd: crowd < config.maxCrowd,
        greenery: h.checks.greenery,
        mature: h.mature >= config.matureNear && h.checks.mature,
        surface: h.checks.surface,
        clearance: h.checks.clearance,
        region: h.checks.region,
        room: h.checks.room,
        capacity: region >= 0 && regionResidents < regionCap,
      }
      const missing = SITE_CHECKS.find((k) => !checks[k]) ?? null
      const storey = Math.max(0, Math.round(s.seat[1] / 3))
      const spare = regionCap - regionResidents
      const parts = [
        { label: 'Established green', value: Math.min(1, h.mature / 30) },
        { label: 'Room on its green', value: 0.6 * Math.min(1, Math.max(0, spare) / 4) },
        { label: 'Space round it', value: 0.6 * Math.min(1, (Number.isFinite(nearest) ? nearest : 12) / 12) },
        { label: 'Height', value: -0.1 * storey },
        { label: 'This world’s own', value: 0.15 * hash01(game.seed, s.cell) },
      ]
      sites.push({ ...s, home: home.id, checks, missing, habitat: h, nearest, crowd, regionSize, regionCap, regionResidents, score: parts.reduce((a, p) => a + p.value, 0), parts })
    }
  }
  const population = game.residents.length
  const awakeOn = (home: number) => agents.filter((a) => a.life === 'awake' && a.home === home).length
  const valid = sites.filter((s) => s.missing === null)
  const joinable = valid.filter((s) => awakeOn(s.home) > 0)
  const best = joinable.reduce<Site | null>((b, s) => (!b || s.score > b.score || (s.score === b.score && s.cell < b.cell) ? s : b), null)
  const blockers: Blocker[] = [...worldBlockers]
  if (!valid.length) blockers.push('site')
  else if (!best) blockers.push('community')
  const failing: Partial<Record<SiteCheck, number>> = {}
  for (const s of sites) if (s.missing) failing[s.missing] = (failing[s.missing] ?? 0) + 1
  return {
    step: game.sim.step,
    population,
    max: config.maxPopulation,
    byHome: homes.map((h) => ({ home: h.id, name: h.name, residents: game.residents.filter((r) => r.home === h.id).length, awake: awakeOn(h.id), sites: sites.filter((s) => s.home === h.id).length, valid: valid.filter((s) => s.home === h.id).length })),
    cooldownLeft,
    blockers,
    eligible: blockers.length === 0,
    sites,
    best,
    failing,
    scored: true,
    ms: performance.now() - t0,
  }
}

/** The seed a settler is generated from: the world's, its number, and the step it settles. */
export const settlerSeed = (worldSeed: number, id: number, step: number) => (Math.imul(worldSeed + 1, 2654435761) ^ Math.imul(id, 40503) ^ Math.imul(step + 1, 2246822519)) >>> 0

/** A resident's name: kept, or (a world saved before names) its seeded one. */
export const nameOf = (game: BuildGame, r: ResidentRecord) => r.name ?? nameFor(game.seed, r.id)

/**
 * Someone settles at `site`: their record — a new number, a pod of their own, a look, name and
 * nature (newcomers.ts) — added to the world, asleep in the pod until the population brings them
 * out (population.ts' arrival). The cooldown runs from now.
 */
export function settle(game: BuildGame, site: Site): { record: ResidentRecord; who: Newcomer } {
  const id = game.residents.reduce((m, r) => Math.max(m, r.id), 0) + 1
  const step = game.sim.step
  const seed = settlerSeed(game.seed, id, step)
  const residents = game.residents.map((r) => ({ look: r.look, name: nameOf(game, r), traits: r.traits ?? natureOf(game.seed, r.id) }))
  const who = newcomer(seed, residents, game.designs(), DEFAULT_LOOKS[id % DEFAULT_LOOKS.length])
  const s = seasonAt(step)
  const record: ResidentRecord = {
    id,
    home: site.home,
    nest: { id: `pod-${id}`, home: site.home, pos: [...site.seat], normal: [...site.normal], kind: 'pod', seed },
    awakenedAt: null,
    look: { ...who.look },
    firstLook: { ...who.look },
    name: who.name,
    origin: 'settler',
    traits: { ...who.traits },
    arrival: { step, season: s.season.name, year: s.year, seed, generator: GENERATOR_VERSION, look: { ...who.look }, via: who.via },
  }
  game.residents.push(record)
  game.settlement.since = step
  return { record, who }
}

export const settlers = (game: BuildGame) => game.residents.filter(isSettler)
