import type { Building } from '../green/building'
import { WildSim } from '../wildform/sim'
import { SPECIES_NAMES } from '../wildform/names'
import { Town } from './town'
import { Drapers, type Draper, type DraperEvent, type Edge } from './draper'
import type { GrowthState } from '../wildform/growth'
import { SURFACE, appendSurfaces, livingPatches, roofPatches, surfaceOverlay, type SurfaceInfo } from './surfaces'
import { townToBuilding } from './townBuilding'
import { COMBOS, COMBO_NAMES, KIND_TITLES, MATURE_AT, connects, findNode, livingSupport, livingVolumes, nodeCandidates, nodeEvidence, planLiving, type Combo, type Kind, type Living, type NodeCandidate, type NodeSurfaces } from './living'
import { findDraperLiving, type CurtainReading } from './draperLiving'
import type { Density, LandscapeSettings, PathSettings, StreamSettings } from './landscape'
import { GUIDE, groundKey, groundPatch, progress, type RescueRecord } from './rescue'
import { carryResidents, copyResident, homesOf, residentsFor, type ResidentRecord } from '../inhabitants/homes'
import { freshSettlement, type SettlementState } from '../inhabitants/settlement'
import { DEFAULT_LOOKS } from '../inhabitants/look'
import type { Look } from '../inhabitants/look'

/**
 * The Build page's game: the town the player builds, the plants growing on
 * it, and the living architecture their meetings make — one state, carried
 * through every edit.
 *
 *   build → plant → grow → plants meet → living architecture → build again
 *
 * The player controls the starting conditions — where rigid blocks go, from
 * a budget, and where seeds go — but not the final form: that is the plants'
 * and the grammar's (living.ts). Editing the town never resets the growth:
 * the town becomes a new building, the plants are carried onto it
 * (WildGrowth.restoreFrom), and living structures persist and keep shading.
 *
 * The goal: join the two existing buildings through living architecture,
 * within the budget. They stand eight columns apart and a living bridge
 * reaches five, so the plants cannot do it alone: blocks have to bring them
 * within reach — a wing pushed out, or a stepping-stone tower between them
 * and two living links. A rigid bridge of blocks makes them one building, and
 * the goal asks that they stay two: spending blocks on the connection itself
 * undoes the point of it.
 */
/** Steps between looks for a mutation node. */
const NODE_EVERY = 10
/** Events kept: the sidebar shows the last few, and the rest as history. */
const EVENT_LOG = 40
/**
 * Balconies at most. A Climber + Spreader node with no building in reach
 * becomes one, and they are by far the commonest outcome: uncapped, they
 * took every structure there was room for before a layered node formed.
 */
const MAX_BALCONIES = 3

export type GameEvent = { step: number; text: string }

/**
 * Why a structure formed (or, for a balcony past the cap, didn't): the rule that fired and the
 * numbers it fired on, read at the moment the node formed. Kept for the Debug layer's mutation
 * history only — never saved, never read by the simulation — and bounded (FORMATIONS).
 */
export type Formation = {
  step: number
  /** The structure's id, or null for a node declined (a balcony past MAX_BALCONIES). */
  id: number | null
  combo: Combo
  kind: Kind
  /** A wall node's cell, or the Draper whose curtain made it. */
  cell?: number
  draper?: number
  wall?: ReturnType<typeof nodeEvidence>
  curtain?: Omit<CurtainReading, 'landed' | 'cells'> & { landed: number; strands: number; edge: string; height: number }
  /** Whether it reached another building (a bridge, an arm across, a walkway's far end). */
  reaches: boolean
  /** Surface cells it added to the building when it matured: set at maturity. */
  surfaceCells?: number
  maturedAt?: number
}
/** Formations kept for the history: the last few are what a recording needs. */
const FORMATIONS = 16

/** The game's own bookkeeping a saved world carries. */
export type Counters = {
  goalMet: boolean
  connected: number
  wasJoined: boolean
  lastNodeCheck: number
  declined: number[]
  /** Seeds the player planted — Climber, Spreader, Draper. Absent in worlds saved before they were counted. */
  seeds?: [number, number, number]
  /** The seeds count only plantings since an older world was opened: kept through later saves, so it never turns into a full history. */
  seedsPartial?: boolean
}

/** The species index of the Draper in seed counts: Climber 0 and Spreader 1 are Wildform's. */
export const DRAPER_SEED = 2

/** A saved world, decoded (worldState.ts): what `load` puts back. */
export type LoadableWorld = {
  seed: number
  env: Environment
  cells: Uint8Array
  locked: Uint8Array
  living: Living[]
  drapers: { nextId: number; list: Draper[] }
  growth: GrowthState
  counters: Counters
  events: GameEvent[]
  simEvents: GameEvent[]
  /** The land round the town (landscape.ts). Absent in worlds saved before it existed. */
  landscape?: LandscapeSettings
  /** How its starting architecture was made. Absent in worlds saved before Guided Start: the lawn's. */
  start?: StartRecord
  /** Rescues given to stranded inhabitants (rescue.ts). Absent in worlds saved before rescues existed: none. */
  rescues?: RescueRecord[]
  /** The inhabitants' homes, nests and waking (inhabitants/homes.ts). Absent in worlds saved before homes: inferred on load. */
  residents?: ResidentRecord[]
  /** Settlement's settings and cooldown (inhabitants/settlement.ts). Absent in worlds saved before it: Play's, the cooldown from the load. */
  settlement?: SettlementState
}

const TITLE = KIND_TITLES

export type Environment = { rain: number; sunAzimuth: number }

/**
 * How a world's starting architecture was made: the lawn scenario's two blocks (Minimal Start, and
 * every world saved before Guided Start), or the generator (layout.ts, guidedStart.ts) — its seed,
 * its version, which candidate it chose and whether that was the fallback. A record, not the
 * blocks: those are the town's locked cells, saved with it, so a world never regenerates.
 */
export type StartRecord =
  | { kind: 'minimal' }
  | { kind: 'guided'; layoutSeed: number; version: number; candidate: number; fallback: boolean; variant?: 'row' | 'pair' }

/**
 * A start to make a world from: the record, and for Guided Start the blocks it chose and each
 * block's role (town.ts' LOCK: home, or an intermediate volume that is nobody's home).
 */
export type Start = { record: StartRecord; cells?: Uint8Array; roles?: Uint8Array }

/** Why a block was refused: said where the player clicked. */
export const JOIN_REFUSAL = 'Not with blocks — the homes have to be joined by something living. Build toward each other; let the plants close the gap.'

export const MINIMAL: Start = { record: { kind: 'minimal' } }

export const DEFAULT_ENV: Environment = { rain: 0.55, sunAzimuth: -58 }

export class BuildGame {
  readonly town = new Town()
  sim!: WildSim
  building!: Building
  /** What every cell is: wall, roof slope, ridge, deck top, support… (surfaces.ts). */
  surface!: SurfaceInfo
  /** Pitched roofs and living architecture as places a node can form. */
  private nodeSurfaces!: NodeSurfaces
  living: Living[] = []
  /** The hanging plants: their own model (draper.ts), reading the same world. */
  readonly drapers = new Drapers()
  /** Draper events with a place, for the scene to label; the renderer empties it. */
  notes: DraperEvent[] = []
  events: GameEvent[] = []
  env: Environment = { ...DEFAULT_ENV }
  /**
   * The world's seed: the growth's random numbers start from it, and from it
   * and the step after every rebuild. 1 for the page's own first world — the
   * runs in docs/project/build.md — and a new one for each New World.
   */
  seed = 1
  /**
   * The land round the town: its seed and how densely it is decorated. Pure
   * scenery — nothing in the simulation reads it — but saved with the world
   * so it comes back as it was. A new world's land takes the world's seed.
   */
  landscape: LandscapeSettings = { seed: 1, density: 'medium' }
  /** 0–1, kept on the growth across rebuilds: the game's seasons set it; 1 elsewhere. */
  warmth = 1
  /** Incremented when the whole world is replaced (restart, New World, load): a renderer drops everything it drew. */
  epoch = 0
  /**
   * Incremented by the player's own changes — blocks, plantings, weather, a
   * new or loaded world. Growth is not counted here: it is measured by the
   * step (WorldMenu), so a world saved while growing isn't unsaved a frame later.
   */
  changes = 0
  /** Incremented whenever the building is rebuilt or growth removed, so a renderer rebuilds rather than appends. */
  revision = 0
  convertMs = 0
  /**
   * Seeds the player has planted: Climber, Spreader, Draper. Counted at the
   * planting action — `plant` and `plantDraper` succeeding — and nowhere
   * else, so growth, branching, regrowth after winter, a Draper spreading onto
   * living architecture, and mutations never add to it. Planting can't be
   * undone (Undo takes back blocks), so the count only rises, until a
   * restart or a new world.
   */
  seeds: [number, number, number] = [0, 0, 0]
  /**
   * False for a world saved before seeds were counted: its counts are only
   * what was planted since it was opened. Not reconstructed from the save —
   * withered seedlings and fallen Drapers leave no trace, so any history
   * read back would undercount without saying so.
   */
  seedsComplete = true
  /**
   * Rescues the player has given (rescue.ts): each is one Spreader seed, planted on the lawn for a
   * stranded inhabitant. Counted here and not in `seeds` — those are the player's own plantings,
   * and the win card's count — so a rescue is never counted twice, or as a planting.
   */
  rescues: RescueRecord[] = []
  /**
   * The world's inhabitants as it keeps them (inhabitants/homes.ts): each one's number, home
   * building and nest, and the step it woke — null while it sleeps. Made with the world, two to a
   * home; carried onto every rebuild (a nest built into moves to the next place that holds); saved.
   * Nothing in the growth reads them.
   */
  residents: ResidentRecord[] = []
  /**
   * The four originals' designs (Creature Design: Moss, Lichen, Blossom and Bark as the player
   * has them), read when a world's residents are made. Play and the Lab set it from the browser's
   * designs; the four defaults here, for the tests and the studio.
   */
  originals: () => Look[] = () => DEFAULT_LOOKS
  /** The player's other designs marked In the game: worn by settlers first (settlement.ts). None here. */
  designs: () => Look[] = () => []
  /** Settlement's settings and the step its cooldown runs from (inhabitants/settlement.ts); saved. */
  settlement: SettlementState = freshSettlement()
  /**
   * True for a world saved before homes existed, until its inhabitants have been placed: those
   * whose nest already has a habitat round it are awake at once (its inhabitants were already out
   * and about), the rest asleep — read by the population on its first look (population.ts).
   */
  residentsInferred = false
  /** The ground cells of the rescues' patch, by lattice key: for the studio's overlays and the rescue's own checks. */
  groundCells = new Map<string, number>()
  /** Each rescue's own ground cells (its footprint), by rescue id. */
  rescueCells = new Map<number, number[]>()
  /** How this world's starting architecture was made (its blocks are the town's locked ones). */
  start: StartRecord = { kind: 'minimal' }
  private goalMet = false
  private connected = 0
  private wasJoined = false
  private lastNodeCheck = 0
  /** Cells whose node was declined (another balcony past the cap), not asked again. */
  private declined = new Set<number>()
  /** Why each recent structure formed (Formation): bookkeeping for the Debug layer, not saved. */
  formations: Formation[] = []
  private noteFormation(f: Formation) {
    this.formations.push(f)
    if (this.formations.length > FORMATIONS) this.formations.shift()
  }

  /** The lawn scenario's world, or one made from a start (Guided Start's blocks), seed 1 unless `seed`. */
  constructor(start: Start = MINIMAL, seed = 1) {
    this.seed = seed
    this.landscape = { seed, density: 'medium' }
    this.setTown(start)
    this.rebuild(false)
    this.residents = residentsFor(this)
  }

  private setTown(start: Start) {
    this.start = { ...start.record }
    if (start.record.kind === 'guided' && start.cells) this.town.build(start.cells, start.roles)
    else {
      this.start = { kind: 'minimal' }
      this.town.lawn()
    }
  }

  /**
   * Nothing has happened in this world yet: no step, no seed, no block, nothing grown or given.
   * Only then may its starting architecture be replaced (`setStart`) — a world with history keeps
   * the buildings it has.
   */
  get pristine(): boolean {
    return this.sim.step === 0 && this.seedsPlanted === 0 && this.town.placed() === 0 && this.living.length === 0 && this.drapers.list.length === 0 && this.rescues.length === 0
  }

  /**
   * Another starting architecture for this world, during a new world's setup (Regenerate
   * Buildings, or Guided ↔ Minimal): the same seed and land, new blocks, its residents placed
   * again. Refused (false) once anything has happened in the world.
   */
  setStart(start: Start): boolean {
    if (!this.pristine) return false
    // One untouched world for another is not an unsaved change: nothing the player did is lost.
    const changes = this.changes
    this.setTown(start)
    this.restart()
    this.changes = changes
    return true
  }

  /** Back to the scenario's start: the world's starting buildings, no plants, nothing grown. */
  restart() {
    this.changes++
    this.epoch++
    this.town.resetToStart()
    this.living = []
    this.drapers.clear()
    this.notes = []
    this.events = []
    this.goalMet = false
    this.connected = 0
    this.wasJoined = false
    this.lastNodeCheck = 0
    this.declined = new Set()
    this.formations = []
    this.seeds = [0, 0, 0]
    this.seedsComplete = true
    this.rescues = []
    this.residentsInferred = false
    this.settlement = { config: { ...this.settlement.config }, since: 0 }
    this.rebuild(false)
    this.residents = residentsFor(this)
  }

  private log(text: string) {
    this.events.push({ step: this.sim?.step ?? 0, text })
    if (this.events.length > EVENT_LOG) this.events.shift()
  }

  /**
   * The town changed: make its building, carry the plants onto it, and lay
   * the mature living structures back into the world.
   */
  rebuild(carry = true) {
    const started = performance.now()
    const old = carry ? this.sim : null
    const { building: blocks, ms } = townToBuilding(this.town)
    // Pitched roofs, and every mature structure, become surfaces too: grown
    // on, and so grown into more architecture.
    const mature = this.living.filter((l) => l.matured)
    // The rescues' lawn, last: kept clear of the blocks and of the structures standing on the
    // ground. None without a rescue, so a world without one builds exactly as it always did.
    const ground = groundPatch(this.rescues, [...blocks.volumes, ...mature.flatMap(livingVolumes)])
    const { building, info } = appendSurfaces(blocks, [...roofPatches(this.town), ...mature.flatMap(livingPatches), ...(ground ? [ground.patch] : [])])
    this.groundCells = new Map()
    this.rescueCells = new Map()
    if (ground) {
      for (let i = info.baseCount; i < building.count; i++) if (info.kind[i] === SURFACE.ground) this.groundCells.set(groundKey(building.px[i], building.pz[i]), i)
      for (const [id, keys] of ground.footprints) this.rescueCells.set(id, [...keys].map((k) => this.groundCells.get(k)).filter((c): c is number => c !== undefined))
    }
    this.convertMs = ms
    this.building = building
    this.surface = info
    this.nodeSurfaces = {
      site: (i) => i >= info.baseCount && (info.planX[i] !== 0 || info.planZ[i] !== 0),
      facing: (i) => [info.planX[i], 0, info.planZ[i]],
    }
    const sim = new WildSim(building, [])
    sim.world.overlay = surfaceOverlay(info)
    sim.reset({ preset: 'random', seed: this.seed, rain: this.env.rain, sunAzimuth: this.env.sunAzimuth, mutations: false })
    if (mature.length) sim.world.addLiving(mature.flatMap(livingVolumes), mature.flatMap((l) => livingSupport(l, building)))
    if (old) {
      sim.growth.restoreFrom(old.growth, sim.world, this.seed)
      sim.growth.markStress(sim.world)
      sim.events = old.events
    }
    sim.growth.warmth = this.warmth
    if (this.groundCells.size) {
      const mask = new Uint8Array(building.count)
      for (const cell of this.groundCells.values()) mask[cell] = 1
      sim.growth.ground = mask
      // How far along toward its target each ground cell is: what leans the mat's shoots.
      const pull = new Float32Array(building.count)
      for (const [cell, p] of progress(this.rescues, this.groundCells)) pull[cell] = p
      sim.growth.groundPull = pull
      sim.growth.groundPick = GUIDE.pick
    }
    this.sim = sim
    this.revision++
    // Drapers find their edges again on the new town; one whose edge is gone falls.
    this.draperEvents(this.drapers.relayout(this.town, building, sim.world, sim.growth, this.living))
    this.updateConnections()
    // The nests, on the new town: kept where they hold, moved where a block took their room.
    this.residents = carryResidents(this, this.residents)
    this.rebuildMs = performance.now() - started
  }

  /**
   * How long the last rebuild took, ms. Every edit rebuilds the town's growth surfaces and carries
   * the plants onto them, and with no block budget that grows with the town: on a Guided Start,
   * 115 ms with one of the player's blocks, 191 with 30, 465 with 100, 771 with 400 (Node). Play
   * says so when it gets slow, rather than capping the blocks.
   */
  rebuildMs = 0

  private draperEvents(events: DraperEvent[]) {
    for (const e of events) {
      this.log(e.text)
      if (e.at) this.notes.push(e)
    }
  }

  /** Plants a Draper on an edge (draper.ts finds it from the click); false if refused. */
  plantDraper(edge: Edge, s: number): boolean {
    const d = this.drapers.plant(edge, s, this.sim.step)
    if (!d) return false
    this.changes++
    this.seeds[DRAPER_SEED]++
    this.drapers.relayout(this.town, this.building, this.sim.world, this.sim.growth, this.living)
    this.drapers.advance(0, this.sim.step, this.town, this.building, this.sim.world, this.sim.growth, this.living)
    this.log(edge.kind === 'living' ? 'Draper planted on living architecture' : `Draper planted on a ${edge.kind === 'roof' ? 'roof edge' : edge.kind}`)
    return true
  }

  /**
   * A fresh world: default weather, a new seed, nothing built or planted — on the lawn scenario's
   * two blocks, or on a start's (Guided Start plans one for the seed: guidedStart.ts).
   */
  newWorld(seed: number, start: Start = MINIMAL) {
    this.seed = seed
    this.env = { ...DEFAULT_ENV }
    // The density and the stream's and paths' parameters carry over, like a preference; the land is new.
    this.landscape = { ...this.landscape, seed }
    this.setTown(start)
    this.restart()
  }

  /**
   * Puts a saved world back (build/worldState.ts): the town, the weather, the
   * living architecture, then the building rebuilt from them — so every
   * surface a plant was on exists again — then the growth laid onto it, and
   * the Drapers' strands laid out. The same path an edit takes, which is what
   * makes a loaded world a continuing simulation rather than a picture of one.
   */
  load(w: LoadableWorld) {
    this.town.restore(w.cells, w.locked)
    this.start = w.start ? { ...w.start } : { kind: 'minimal' }
    this.seed = w.seed
    // Older worlds have no landscape: the world's own seed gives them one, the same every time they load.
    this.landscape = w.landscape ? { ...w.landscape } : { seed: w.seed, density: 'medium' }
    this.env = { ...w.env }
    this.living = w.living
    this.drapers.restoreState(w.drapers)
    this.notes = []
    this.events = w.events
    // Set before the rebuild, so recounting connections doesn't log them as new.
    this.goalMet = w.counters.goalMet
    this.connected = w.counters.connected
    this.wasJoined = w.counters.wasJoined
    this.lastNodeCheck = w.counters.lastNodeCheck
    this.declined = new Set(w.counters.declined)
    this.formations = []
    this.seeds = w.counters.seeds ? [...w.counters.seeds] : [0, 0, 0]
    // Before the rebuild: the rescues' ground has to be there for the growth on it to be put back.
    this.rescues = w.rescues ? w.rescues.map((r) => ({ ...r })) : []
    this.seedsComplete = !!w.counters.seeds && !w.counters.seedsPartial
    // Its inhabitants as saved; or, saved before homes, made now — asleep, until the population
    // has looked at their nests (residentsInferred). Before the rebuild, which carries them over.
    this.residents = w.residents ? w.residents.map(copyResident) : []
    // A world saved before settlement: Play's settings, the cooldown running from now — opening it
    // never brings anyone at once.
    this.settlement = w.settlement ? { config: { ...w.settlement.config }, since: w.settlement.since } : freshSettlement(w.growth.step)
    this.residentsInferred = !w.residents
    this.rebuild(false)
    if (!w.residents) this.residents = residentsFor(this)
    this.sim.growth.restoreState(w.growth, this.sim.world, this.seed)
    this.sim.growth.markStress(this.sim.world)
    this.sim.events = w.simEvents
    this.sim.revision++
    // Again, now the growth is there: a Draper's veil reads the Climber under it.
    this.drapers.relayout(this.town, this.building, this.sim.world, this.sim.growth, this.living)
    this.epoch++
    this.revision++
  }

  /** What a saved world needs from the game, beyond what it can rebuild (worldState.ts). */
  get counters(): Counters {
    return { goalMet: this.goalMet, connected: this.connected, wasJoined: this.wasJoined, lastNodeCheck: this.lastNodeCheck, declined: [...this.declined], seeds: [...this.seeds], ...(this.seedsComplete ? {} : { seedsPartial: true }) }
  }

  /**
   * A new land (a new seed), a new density, or new stream or path parameters (merged into
   * the current ones). Saved with the world, so it is a change; growth and the town are untouched.
   */
  setLandscape(next: { seed?: number; density?: Density; stream?: Partial<StreamSettings>; paths?: Partial<PathSettings> }) {
    const { stream, paths, ...rest } = next
    this.landscape = {
      ...this.landscape,
      ...rest,
      ...(stream ? { stream: { ...this.landscape.stream, ...stream } } : {}),
      ...(paths ? { paths: { ...this.landscape.paths, ...paths } } : {}),
    }
    this.changes++
  }

  /** The stream's and paths' parameters back to the land's tuned defaults. */
  resetLandscapeLines() {
    this.landscape = { seed: this.landscape.seed, density: this.landscape.density }
    this.changes++
  }

  /** Seasons (game/seasons.ts): how warm it is, carried onto the growth. */
  setWarmth(w: number) {
    this.warmth = w
    this.sim.growth.warmth = w
  }

  /** `byPlayer` false for the seasons: weather that follows from the step isn't an unsaved change. */
  setEnvironment(env: Partial<Environment>, byPlayer = true) {
    if (byPlayer) this.changes++
    this.env = { ...this.env, ...env }
    this.sim.setEnvironment(this.env.rain, this.env.sunAzimuth)
  }

  /** Places or removes a block; false if the budget or an existing building refuses it. */
  /**
   * Places or removes a block; false if refused, with the reason in `refusal`. No budget: any
   * empty cell of the grid takes a block. One rule: no block may make two homes one building —
   * the goal is a living connection, and a wall of blocks across the gap would be a shortcut
   * the game can't tell from one (it once let them, and only hid the win; now the block isn't
   * placed). Extending a home toward the other, or onto an intermediate volume, is fine.
   */
  edit(x: number, y: number, z: number, value: number): boolean {
    this.refusal = null
    if (value && this.wouldJoinHomes(x, y, z)) {
      this.refusal = JOIN_REFUSAL
      return false
    }
    if (!this.town.set(x, y, z, value)) return false
    this.changes++
    this.rebuild()
    return true
  }

  /** Why the last edit was refused, if it was for a reason worth saying (null otherwise). */
  refusal: string | null = null

  /**
   * Whether a block at this empty cell would make two homes, separate now, one building. Read on
   * the town's masses with the block in and out again, so the ghost can show it before a click.
   */
  wouldJoinHomes(x: number, y: number, z: number): boolean {
    if (!this.town.inBounds(x, y, z) || this.town.filled(x, y, z)) return false
    const before = this.goalEnds()
    if (!before || new Set(before).size < before.length) return false
    const i = Town.index(x, y, z)
    this.town.cells[i] = 1
    const after = this.goalEnds()
    this.town.cells[i] = 0
    return !!after && new Set(after).size < after.length
  }

  undo(): boolean {
    if (!this.town.undo()) return false
    this.changes++
    this.rebuild()
    return true
  }

  clearBlocks() {
    this.changes++
    this.town.clear()
    this.rebuild()
  }

  /**
   * A rescue (inhabitants/rescue.ts plans it): its ground joins the building, and a Spreader
   * seed goes in at its seed point. One record, one seed, whatever happens after; false — and
   * nothing kept — if the seed can't go in (its ground was taken).
   */
  giveRescue(r: Omit<RescueRecord, 'id' | 'plantedAt'>): RescueRecord | null {
    const record: RescueRecord = { ...r, id: (this.rescues[this.rescues.length - 1]?.id ?? 0) + 1, plantedAt: this.sim.step }
    this.rescues = [...this.rescues, record]
    this.rebuild()
    const cell = this.groundCells.get(groundKey(record.seed[0], record.seed[2])) ?? -1
    if (cell < 0 || !this.sim.plant(1, cell)) {
      this.rescues = this.rescues.filter((x) => x !== record)
      this.rebuild()
      return null
    }
    this.changes++
    this.log('A Spreader planted on the lawn, for a stranded inhabitant')
    return record
  }

  plant(species: number, cell: number): boolean {
    const ok = this.sim.plant(species, cell)
    if (ok) this.changes++
    if (ok) this.seeds[species]++
    if (ok) this.log(`${SPECIES_NAMES[species]} planted`)
    return ok
  }

  /**
   * Advances the growth, forming nodes and maturing structures as it goes —
   * in stretches of at most NODE_EVERY steps, so a long advance looks for
   * nodes as often as a frame-by-frame one. Returns new structures.
   */
  advance(steps: number): Living[] {
    const added: Living[] = []
    let left = steps
    while (left > 0) {
      const n = Math.min(left, NODE_EVERY - (this.sim.step % NODE_EVERY) || NODE_EVERY)
      added.push(...this.advanceStretch(n))
      left -= n
    }
    return added
  }

  /**
   * What the node rules find now — the same cells, skip list and surfaces as the next look —
   * for the debug view. A reading: nothing forms. (A Draper's meetings are read from its
   * curtain by other rules, draperLiving.ts, and aren't listed.)
   */
  nodeCandidates(): NodeCandidate[] {
    return nodeCandidates(this.sim.growth, this.building, this.living, this.declined, this.nodeSurfaces)
  }

  /** The step of the next look for a node. */
  get nextNodeCheck(): number {
    return this.lastNodeCheck + NODE_EVERY
  }

  private advanceStretch(steps: number): Living[] {
    const added: Living[] = []
    // Withering is already counted in the simulation's own revision, which a renderer reads.
    this.sim.advance(steps)
    const step = this.sim.step
    this.draperEvents(this.drapers.advance(steps, step, this.town, this.building, this.sim.world, this.sim.growth, this.living))
    // A node, at most one per look.
    if (step - this.lastNodeCheck >= NODE_EVERY) {
      this.lastNodeCheck = step
      // The Draper's meetings first: rarer, and each Draper makes one at most (draperLiving.ts).
      const hung = findDraperLiving(this.drapers.list, this.sim.growth, this.building, this.town, this.living, step)
      const node = hung ? null : findNode(this.sim.growth, this.building, this.living, this.declined, this.nodeSurfaces)
      const l = node ? planLiving(this.sim.growth, this.building, this.town, node, this.living.length + 1, this.nodeSurfaces) : null
      // The evidence, read before the structure joins the list (its own node isn't "the nearest structure").
      const evidence = node && l ? nodeEvidence(this.sim.growth, this.building, this.living, node.cell, node.combo, this.declined, this.nodeSurfaces) : undefined
      if (hung) {
        const r = hung.reading
        const d = hung.draper
        this.noteFormation({ step, id: hung.living.id, combo: hung.living.combo, kind: hung.living.kind, draper: d.id, curtain: { climber: r.climber, spreader: r.spreader, layered: r.layered, spreaderAbove: r.spreaderAbove, landed: r.landed.length, strands: d.strands.length, edge: d.edge.kind, height: d.anchor[1] }, reaches: !!hung.living.ends.to })
        hung.draper.formed = hung.living.id
        this.living.push(hung.living)
        added.push(hung.living)
        const l = hung.living
        this.log(`Mutation node: ${COMBO_NAMES[l.combo]}, floor ${Math.floor(l.node[1] / 3) + 1}`)
        this.log(l.ends.to && l.kind !== 'column' ? `${TITLE[l.kind]} growing toward another building` : `${TITLE[l.kind]} begins to grow`)
      } else if (node && l && l.kind === 'balcony' && this.living.filter((o) => o.kind === 'balcony').length >= MAX_BALCONIES) {
        this.noteFormation({ step, id: null, combo: node.combo, kind: l.kind, cell: node.cell, wall: evidence, reaches: false })
        this.declined.add(node.cell)
      } else if (node && l) {
        this.noteFormation({ step, id: l.id, combo: node.combo, kind: l.kind, cell: node.cell, wall: evidence, reaches: !!l.ends.to })
        this.living.push(l)
        added.push(l)
        const floor = Math.floor(l.node[1] / 3) + 1
        this.log(`Mutation node: ${COMBO_NAMES[node.combo]}, floor ${floor}`)
        this.log(l.ends.to ? `${TITLE[l.kind]} growing toward another building` : `${TITLE[l.kind]} begins to grow`)
      }
    }
    // Maturity: a structure becomes architecture — it shades, and supports climbers.
    for (const l of this.living) {
      if (l.matured || step - l.born < MATURE_AT) continue
      l.matured = true
      const shaded = this.sim.world.addLiving(livingVolumes(l), livingSupport(l, this.building))
      // Its surfaces join the building — deck top, underside, rims, supports —
      // so the plants carry on onto it rather than stopping at its roots.
      const before = this.building.count
      this.rebuild()
      const f = this.formations.find((x) => x.id === l.id)
      if (f) {
        f.surfaceCells = this.building.count - before
        f.maturedAt = step
      }
      this.log(`${TITLE[l.kind]} matured · shades ${shaded} cells · ${this.building.count - before} new surface cells`)
    }
    return added
  }

  /**
   * Counts living connections — mature structures joining two separate
   * buildings — and whether they join the west and east buildings, directly
   * or through buildings between. Reports changes, and the goal.
   */
  private updateConnections() {
    const masses = this.town.masses()
    const links = this.living.filter((l) => l.matured && connects(l, this.town, masses))
    const n = links.length
    if (n > this.connected) this.log(`Living connection made (${n})`)
    if (n < this.connected) this.log(`A living connection was lost`)
    this.connected = n
    // Union the masses the links join; are west and east in one group?
    const parent = new Map<number, number>()
    const find = (a: number): number => {
      while (parent.has(a) && parent.get(a) !== a) a = parent.get(a)!
      return a
    }
    for (const l of links) {
      const a = find(masses[Town.index(...l.ends.from)])
      const b = find(masses[Town.index(...l.ends.to!)])
      if (a !== b) parent.set(a, b)
    }
    // Every starting building, each its own mass, all in one group of living connections.
    const ends = this.goalEnds(masses)
    const joined = !!ends && new Set(ends).size === ends.length && ends.every((m) => find(m) === find(ends[0]))
    if (joined && !this.wasJoined) this.log(ends!.length === 2 ? 'West ↔ East joined' : `All ${ends!.length} buildings joined`)
    this.wasJoined = joined
    if (joined && !this.goalMet) {
      this.goalMet = true
      this.log(`Goal complete · ${this.town.placed()} blocks placed`)
    }
  }

  /**
   * The masses of the buildings the goal joins: the world's homes — its starting buildings (the
   * lawn's west and east blocks, or a Guided Start's two or three groups), whatever the player has
   * built against them. Null if a world has fewer than two (an Architecture specimen). With two,
   * exactly what the goal always read.
   */
  private goalEnds(masses = this.town.masses()): number[] | null {
    const homes = homesOf(this.town)
    if (homes.length < 2) return null
    return homes.map((h) => masses[Math.min(...h.blocks)])
  }

  /** How many starting buildings the goal joins. */
  get buildingCount(): number {
    return homesOf(this.town).length
  }

  get connections() {
    return this.connected
  }

  /** Whether the starting buildings are all joined by living architecture now. */
  get joined() {
    return this.wasJoined
  }

  /** Whether blocks have made two starting buildings one — which the goal forbids. */
  get mergedByBlocks() {
    const ends = this.goalEnds()
    return !!ends && new Set(ends).size < ends.length
  }

  get goalComplete() {
    return this.goalMet
  }

  byCombo(): Record<Combo, number> {
    const out = Object.fromEntries(COMBOS.map((c) => [c, 0])) as Record<Combo, number>
    for (const l of this.living) out[l.combo]++
    return out
  }

  /** Every seed planted, of all three. */
  get seedsPlanted(): number {
    return this.seeds[0] + this.seeds[1] + this.seeds[2]
  }

  /** The last events, the game's and the simulation's, in step order. */
  recentEvents(n = EVENT_LOG): GameEvent[] {
    return [...this.sim.events, ...this.events].sort((a, b) => a.step - b.step).slice(-n)
  }
}
