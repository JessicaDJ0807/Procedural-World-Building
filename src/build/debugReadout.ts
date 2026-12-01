import type { BuildGame, Formation } from './game'
import { COMBO_NAMES, KIND_NAMES, MATURE_AT, STAGES, type Living } from './living'
import { SURFACE_NAMES, type SurfaceKind } from './surfaces'
import { livingBounds } from './reviewOverlays'
import { ENTER_CUTOFF, MAX_LAYERS, ROOT, type TipDecision } from '../wildform/growth'
import { WILD_SPECIES } from '../wildform/species'
import { SPECIES_NAMES } from '../wildform/names'
import { BEHAVIOR_NAMES, type Inhabitant } from '../inhabitants/agent'
import { GOAL_NAMES } from '../inhabitants/mind'
import type { NavGraph } from '../inhabitants/nav'
import type { Population } from '../inhabitants/population'
import { currentBody } from '../inhabitants/space'
import { LIFE_NAMES } from '../inhabitants/homes'

/**
 * What the Debug panel's inspectors and history read: a few times a second, from the game, the
 * growth's last decisions (WildGrowth.trace), the formations kept with the game, the inhabitants'
 * own state and history, and the navigation graph. Plain data, built by reading only.
 */

export type DebugEventKind = 'generation' | 'growth' | 'interaction' | 'mutation' | 'architecture' | 'navigation' | 'fsm'
export const EVENT_KINDS: { kind: DebugEventKind; label: string }[] = [
  { kind: 'generation', label: 'Generation' },
  { kind: 'growth', label: 'Growth decision' },
  { kind: 'interaction', label: 'Interaction' },
  { kind: 'mutation', label: 'Mutation' },
  { kind: 'architecture', label: 'Architecture' },
  { kind: 'navigation', label: 'Navigation' },
  { kind: 'fsm', label: 'State change' },
]

/** What an event is about, so the panel can select it. */
export type EntityRef = { kind: 'tip'; cell: number } | { kind: 'structure'; id: number } | { kind: 'inhabitant'; id: number }

export type DebugEvent = { n: number; step: number; kind: DebugEventKind; text: string; ref?: EntityRef }

/** Events kept: enough for a recording's worth of history, small enough to scroll. */
const EVENT_CAP = 120

/** A connectivity summary of the navigation graph: what the "navigation updated" events compare. */
export type NavSummary = {
  walkable: number
  regions: number
  /** Regions big enough to count (≥ 20 cells), largest first: size, buildings reached, structures in it. */
  major: { size: number; masses: number; structures: number[] }[]
  /** The most buildings any one region reaches: 2+ means an inhabitant can walk between buildings. */
  span: number
}

export function navSummary(nav: NavGraph): NavSummary {
  const major = nav.regionSize
    .map((size, r) => ({ size, masses: nav.regionMasses[r].size, structures: [...nav.regionStructures[r]].sort((a, b) => a - b) }))
    .filter((r) => r.size >= 20)
    .sort((a, b) => b.size - a.size)
  return { walkable: nav.walkableCount, regions: nav.regionSize.length, major: major.slice(0, 6), span: major.reduce((m, r) => Math.max(m, r.masses), 0) }
}

/**
 * Watches the world for the events worth a line in the history, by comparing what it reads now
 * with what it read last: a new world (epoch), a node formed (game.formations), a structure
 * matured, a change in navigation connectivity, an inhabitant's state change (its own `last`),
 * the first meeting of the two species, and — only while paused, so stepping doesn't flood it —
 * each step's growth decisions in one line.
 */
export class DebugHistory {
  events: DebugEvent[] = []
  private n = 0
  private epoch = -1
  private formations = new Set<string>()
  private matured = new Set<number>()
  private lastNav: NavSummary | null = null
  private navObject: NavGraph | null = null
  private transitions = new Map<number, number>()
  private shared = 0
  private traceStep = -1
  /** Residents already logged as settled, by number. */
  private settled = new Set<number>()

  private add(step: number, kind: DebugEventKind, text: string, ref?: EntityRef) {
    this.events.push({ n: this.n++, step, kind, text, ref })
    if (this.events.length > EVENT_CAP) this.events.shift()
  }

  clear() {
    this.events = []
  }

  observe(game: BuildGame, population: Population | null, paused: boolean) {
    const step = game.sim.step
    if (game.epoch !== this.epoch) {
      const first = this.epoch < 0
      this.epoch = game.epoch
      this.formations.clear()
      this.matured = new Set(game.living.filter((l) => l.matured).map((l) => l.id))
      this.transitions.clear()
      this.lastNav = null
      this.shared = game.sim.growth.shared
      this.settled = new Set(game.residents.filter((r) => r.origin === 'settler').map((r) => r.id))
      const s = game.start
      const start = s.kind === 'guided' ? `Guided Start, layout seed ${s.layoutSeed}${s.fallback ? ' (fallback)' : `, candidate ${s.candidate + 1}`}` : 'Minimal Start'
      this.add(step, 'generation', `${first ? 'World' : 'New world'} · seed ${game.seed} · land ${game.landscape.seed} (${game.landscape.density}) · ${start}`)
      for (const f of game.formations) this.formations.add(`${f.step}:${f.id}`)
    }
    for (const f of game.formations) {
      const key = `${f.step}:${f.id}`
      if (this.formations.has(key)) continue
      this.formations.add(key)
      if (f.id === null) this.add(f.step, 'mutation', `${COMBO_NAMES[f.combo]} node declined: a balcony past the cap of 3`)
      else this.add(f.step, 'mutation', `${COMBO_NAMES[f.combo]} → ${KIND_NAMES[f.kind]} #${f.id}${f.reaches ? ', reaching another building' : ''}`, { kind: 'structure', id: f.id })
    }
    for (const l of game.living) {
      if (!l.matured || this.matured.has(l.id)) continue
      this.matured.add(l.id)
      const f = game.formations.find((x) => x.id === l.id)
      this.add(step, 'architecture', `${KIND_NAMES[l.kind]} #${l.id} matured${f?.surfaceCells !== undefined ? ` · ${f.surfaceCells} new surface cells` : ''}`, { kind: 'structure', id: l.id })
    }
    const g = game.sim.growth
    if (this.shared === 0 && g.shared > 0) this.add(step, 'interaction', `Climber and Spreader meet: ${g.shared} shared cell${g.shared === 1 ? '' : 's'}`)
    this.shared = g.shared
    // Growth: one line a step, only while paused (stepping) — running, it would be eight a second.
    const trace = g.trace
    if (paused && trace && trace.length && trace[0].step !== this.traceStep) {
      this.traceStep = trace[0].step
      const by = new Map<string, number>()
      for (const d of trace) by.set(d.outcome, (by.get(d.outcome) ?? 0) + 1)
      this.add(trace[0].step, 'growth', `${trace.length} tips decided: ${[...by].map(([k, v]) => `${v} ${k}`).join(', ')}`, { kind: 'tip', cell: trace[0].cell })
    }
    const nav = population?.nav ?? null
    if (nav && nav !== this.navObject && nav.building.count) {
      this.navObject = nav
      const s = navSummary(nav)
      const was = this.lastNav
      if (was && (s.span !== was.span || s.major.length !== was.major.length)) {
        const joined = s.major.find((r) => r.masses >= 2)
        const reach = s.span !== was.span ? `one region reaches ${was.span} → ${s.span} building${s.span === 1 ? '' : 's'}` : `regions of 20+ cells ${was.major.length} → ${s.major.length}`
        this.add(step, 'navigation', `Navigation rebuilt: ${reach}${joined?.structures.length ? `, through structure ${joined.structures.map((i) => `#${i}`).join(', ')}` : ''}`, joined?.structures.length ? { kind: 'structure', id: joined.structures[0] } : undefined)
      }
      this.lastNav = s
    }
    // Settlement: each newcomer once, as its pod is placed — where, and on what score (settlement.ts).
    for (const r of game.residents) {
      if (r.origin !== 'settler' || this.settled.has(r.id)) continue
      this.settled.add(r.id)
      const best = population?.settlement?.best
      this.add(step, 'fsm', `#${r.id} ${r.name ?? ''} settles on ${r.home === 0 ? 'the west' : r.home === 1 ? 'the east' : 'its'} building · ${r.arrival?.via === 'design' ? 'a player’s design' : 'generated look'}${best ? ` · site score ${best.score.toFixed(2)}, ${best.habitat.mature} mature cells` : ''}`, { kind: 'inhabitant', id: r.id })
    }
    for (const a of population?.agents ?? []) {
      if (!a.last) continue
      if (this.transitions.get(a.id) === a.last.at) continue
      const seen = this.transitions.has(a.id)
      this.transitions.set(a.id, a.last.at)
      if (seen || a.last.at > 0) this.add(step, 'fsm', `#${a.id} ${BEHAVIOR_NAMES[a.last.from]} → ${BEHAVIOR_NAMES[a.last.to]} · ${a.why}`, { kind: 'inhabitant', id: a.id })
    }
  }
}

// --- inspectors ---

export type TipReadout = {
  decision: TipDecision
  index: number
  of: number
  species: string
  surface: string
  suitability: number
  sun: number
  moisture: number
  params: { vertical: number; lateral: number; straightness: number; ledge: number; crowding: number; branch: number }
  plant: { root: number; layers: number; rootCell: number } | null
  /** Cells within 2 of the tip holding both species: where it meets the other plant. */
  sharedNear: number
  cutoff: number
}

/** The plant a cell's layer of `species` belongs to: its root entry, and how many layers grew from it. */
function plantOf(game: BuildGame, cell: number, sp: number): TipReadout['plant'] {
  const g = game.sim.growth
  let e = -1
  for (let k = g.depth[cell] - 1; k >= 0; k--) {
    const x = g.stack[cell * MAX_LAYERS + k]
    if (g.entrySpecies[x] === sp) {
      e = x
      break
    }
  }
  if (e < 0) return null
  const rootOf = (x: number) => {
    let guard = 0
    while (g.entryParent[x] >= 0 && guard++ < 100000) x = g.entryParent[x]
    // ORPHAN (−2): its parent withered; the plant it belonged to can't be named any more.
    return g.entryParent[x] === ROOT ? x : -1
  }
  const root = rootOf(e)
  if (root < 0) return null
  // Count the layers whose root is this one: a walk over parent links, memoised.
  const memo = new Map<number, number>()
  let layers = 0
  for (let k = 0; k < g.grown; k++) {
    const x = g.order[k]
    const path: number[] = []
    let y = x
    let r = -1
    for (let guard = 0; guard < 100000; guard++) {
      const m = memo.get(y)
      if (m !== undefined) {
        r = m
        break
      }
      path.push(y)
      const p = g.entryParent[y]
      if (p === ROOT) {
        r = y
        break
      }
      if (p < 0) break
      y = p
    }
    for (const q of path) memo.set(q, r)
    if (r === root) layers++
  }
  return { root, layers, rootCell: g.entryCell[root] }
}

export function tipReadout(game: BuildGame, trace: readonly TipDecision[], index: number): TipReadout | null {
  const d = trace[index]
  if (!d) return null
  const b = game.building
  const world = game.sim.world
  const s = WILD_SPECIES[d.species]
  let sharedNear = 0
  for (let i = 0; i < b.count; i++) {
    if (game.sim.growth.mask[i] !== 3) continue
    if (Math.abs(b.px[i] - b.px[d.cell]) + Math.abs(b.py[i] - b.py[d.cell]) + Math.abs(b.pz[i] - b.pz[d.cell]) < 2) sharedNear++
  }
  return {
    decision: d,
    index,
    of: trace.length,
    species: SPECIES_NAMES[d.species],
    surface: SURFACE_NAMES[game.surface.kind[d.cell] as SurfaceKind] ?? '?',
    suitability: world.suitability[d.species][d.cell],
    sun: world.sun[d.cell],
    moisture: world.moisture[d.cell],
    params: { vertical: s.vertical, lateral: s.lateral, straightness: s.straightness, ledge: s.ledge, crowding: s.crowding, branch: s.branch },
    plant: plantOf(game, d.cell, d.species),
    sharedNear,
    cutoff: ENTER_CUTOFF,
  }
}

export type StructureReadout = {
  living: Living
  index: number
  of: number
  title: string
  combo: string
  age: number
  stage: string
  formation: Formation | null
  bounds: { size: [number, number, number] }
  members: { decks: number; deckSamples: number; frame: number; roots: number; cables: number }
  /** Walkable cells on it now, and whether the region they're in reaches two buildings or more. */
  walkable: number
  joins: number
}

export function structureReadout(game: BuildGame, nav: NavGraph | null, id: number): StructureReadout | null {
  const index = game.living.findIndex((l) => l.id === id)
  const l = game.living[index]
  if (!l) return null
  const age = game.sim.step - l.born
  const stage = (Object.entries(STAGES) as [string, readonly [number, number]][]).filter(([, [a]]) => age >= a).pop()?.[0] ?? 'node'
  const { min, max } = livingBounds(l)
  let walkable = 0
  let joins = 0
  if (nav && nav.building === game.building) {
    const cells = nav.cellsOf(l.id)
    walkable = cells.length
    for (const c of cells) joins = Math.max(joins, nav.regionMasses[nav.region[c]]?.size ?? 0)
  }
  return {
    living: l,
    index,
    of: game.living.length,
    title: KIND_NAMES[l.kind],
    combo: COMBO_NAMES[l.combo],
    age,
    stage: l.matured ? 'mature (architecture)' : age < MATURE_AT ? `${stage} · ${Math.round((100 * age) / MATURE_AT)}% to mature` : stage,
    formation: game.formations.find((f) => f.id === l.id) ?? null,
    bounds: { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]].map((v) => Math.round(v * 10) / 10) as [number, number, number] },
    members: { decks: l.decks.length, deckSamples: l.decks.reduce((n, d) => n + d.centre.length, 0), frame: l.frame.length, roots: l.roots.length + (l.trunks?.length ?? 0), cables: l.cables?.length ?? 0 },
    walkable,
    joins,
  }
}

export type InhabitantReadout = {
  agent: Inhabitant
  index: number
  of: number
  life: string
  state: string
  previous: string | null
  why: string
  goal: string | null
  reason: string
  pathCells: number
  region: { id: number; size: number; masses: number } | null
  fits: boolean | null
  body: { radius: number; height: number }
  log: { at: number; kind: string; text: string }[]
  options: { goal: string; score: number }[]
}

export function inhabitantReadout(population: Population | null, id: number): InhabitantReadout | null {
  const agents = population?.agents ?? []
  const index = agents.findIndex((a) => a.id === id)
  const a = agents[index]
  if (!a) return null
  const nav = population?.nav ?? null
  const r = nav && a.cell >= 0 ? nav.region[a.cell] : -1
  const body = a.body ?? currentBody()
  return {
    agent: a,
    index,
    of: agents.length,
    life: LIFE_NAMES[a.life],
    state: BEHAVIOR_NAMES[a.behavior],
    previous: a.last ? BEHAVIOR_NAMES[a.last.from] : null,
    why: a.why,
    goal: a.goal ? GOAL_NAMES[a.goal] : null,
    reason: a.reason,
    pathCells: a.path.length,
    region: nav && r >= 0 ? { id: r, size: nav.regionSize[r], masses: nav.regionMasses[r].size } : null,
    fits: nav && a.cell >= 0 ? nav.fits(a.cell) : null,
    body: { radius: body.radius, height: body.height },
    log: a.log.slice(-8).reverse(),
    options: (a.decision?.options ?? []).filter((o) => o.available).map((o) => ({ goal: GOAL_NAMES[o.goal], score: o.score })).sort((p, q) => q.score - p.score),
  }
}
