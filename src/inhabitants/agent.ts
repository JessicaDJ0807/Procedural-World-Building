import type { V3 } from '../build/living'
import type { NavGraph } from './nav'
import { DEFAULT_CONDITIONS, GOAL_NAMES, coldLevel, comfortAt, decide, exposedComfort, smooth, traitsFor, type Conditions, type Decision, type Goal, type Needs, type Traits } from './mind'
import { currentBody, type Body } from './space'
import type { Look } from './look'
import type { Life, NestRecord } from './homes'

/**
 * An inhabitant: a small creature that lives on the green, and the one state
 * machine every page runs it with — Play, the Lab and the Inhabitants studio.
 *
 * Two layers. **What it wants** — a goal, chosen by `decide` (mind.ts) from its
 * needs, its nature and the conditions, over places it can actually reach. And
 * **how it goes about it** — the states below, which carry a goal out over the
 * navigation graph (nav.ts). A goal is chosen when it is idle (and looked at
 * again every 1.5 s while it rests or walks); a state changes several times
 * while one goal is carried out.
 *
 * Every state change goes through `enter`, which checks it against
 * `TRANSITIONS`: the table is the machine. The Inhabitants page draws its graph
 * from the same table, so the diagram can't say one thing while the agents do
 * another — and a change the table doesn't list is counted
 * (`invalidTransitions`), which the tests require to stay at zero.
 *
 * Everything runs in real seconds, not growth steps, and nothing here changes
 * the world: an inhabitant reads a NavGraph and moves itself. Not saved — a
 * loaded world gets new inhabitants, with the same natures (seeded by the
 * world and their number) and fresh needs.
 */

export type Behavior = 'idle' | 'exploring' | 'discovering' | 'travelling' | 'resting' | 'observing' | 'no-route' | 'stranded' | 'recovering' | 'planting' | 'waiting'
export const BEHAVIORS: Behavior[] = ['idle', 'exploring', 'discovering', 'travelling', 'resting', 'observing', 'no-route', 'stranded', 'recovering', 'planting', 'waiting']

export const BEHAVIOR_NAMES: Record<Behavior, string> = {
  idle: 'Idle',
  exploring: 'Exploring',
  discovering: 'Discovering',
  travelling: 'Travelling',
  resting: 'Resting',
  observing: 'Observing',
  'no-route': 'No route',
  stranded: 'Stranded',
  recovering: 'Recovering',
  planting: 'Planting',
  waiting: 'Waiting for growth',
}

/** What each state means, in a line. */
export const BEHAVIOR_TEXT: Record<Behavior, string> = {
  idle: 'Standing still, deciding what to do next. Every goal starts here.',
  exploring: 'Walking somewhere unfamiliar in its region.',
  discovering: 'Walking to a living structure it hasn’t seen yet.',
  travelling: 'Walking to a chosen place — to rest, to shelter, to look out — or where it was sent.',
  resting: 'Staying put while its energy, or its comfort, comes back.',
  observing: 'Standing at a lookout, looking round.',
  'no-route': 'Sent somewhere it can’t reach — another region, or bare wall.',
  stranded: 'Nothing walkable underfoot or near: the growth under it withered, or it fell onto bare lawn. Fallen, it can be given a plant.',
  recovering: 'Getting up after landing on the lawn, and seeing whether any growth is in reach.',
  planting: 'Putting the plant it was given into the lawn.',
  waiting: 'Staying by its plant while it grows toward the building, watching it.',
}

/** One transition the machine allows, and when it happens. `*`: from any state. */
export type Transition = { from: Behavior | '*'; to: Behavior; when: string; goals?: Goal[]; command?: boolean }

export const TRANSITIONS: Transition[] = [
  { from: 'idle', to: 'exploring', when: 'It chose to explore: somewhere unfamiliar', goals: ['explore'] },
  { from: 'idle', to: 'discovering', when: 'It chose to explore, and a structure it hasn’t seen is in reach', goals: ['explore'] },
  { from: 'idle', to: 'travelling', when: 'It chose to rest, shelter or look out somewhere else', goals: ['rest', 'shelter', 'observe'] },
  { from: 'idle', to: 'resting', when: 'It chose to rest or shelter, and where it stands will do', goals: ['rest', 'shelter'] },
  { from: 'idle', to: 'observing', when: 'It chose to look out, and it is standing at the lookout', goals: ['observe'] },
  { from: 'exploring', to: 'idle', when: 'Got there; or too tired, or too uncomfortable, to go on; or the way is gone' },
  { from: 'discovering', to: 'idle', when: 'Reached the new structure; or too uncomfortable to go on; or the way is gone' },
  { from: 'travelling', to: 'resting', when: 'Reached its resting or sheltering place', goals: ['rest', 'shelter'] },
  { from: 'travelling', to: 'observing', when: 'Reached its lookout', goals: ['observe'] },
  { from: 'travelling', to: 'idle', when: 'Got where it was sent; or wants shelter now; or the way is gone' },
  { from: 'travelling', to: 'no-route', when: 'Sent somewhere, and the way there is gone' },
  { from: 'resting', to: 'idle', when: 'Rested, or the weather has cleared; or something has become more urgent (sheltering palls after a while)' },
  { from: 'observing', to: 'idle', when: 'Done looking round' },
  { from: 'no-route', to: 'idle', when: 'Gave up on that destination' },
  { from: 'stranded', to: 'idle', when: 'Found walkable ground again' },
  { from: '*', to: 'stranded', when: 'The growth under it withered' },
  { from: '*', to: 'recovering', when: 'It fell and landed on the lawn (the studio places it: falling isn’t simulated yet)', command: true },
  { from: 'recovering', to: 'travelling', when: 'Got up with walkable growth within a step: connected, it walks back', goals: ['return'] },
  { from: 'recovering', to: 'stranded', when: 'Got up on bare lawn, nothing walkable within a step' },
  { from: 'stranded', to: 'planting', when: 'The player gave it a plant (Give Plant)', command: true },
  { from: 'planting', to: 'waiting', when: 'Planted' },
  { from: 'waiting', to: 'travelling', when: 'Its plant became a walkable way to the building', goals: ['return'] },
  { from: 'waiting', to: 'stranded', when: 'Its plant stopped short of the building, or died back' },
  { from: 'stranded', to: 'travelling', when: 'Someone else’s plant became a walkable way to the building under it', goals: ['return'] },
  { from: '*', to: 'travelling', when: 'Sent somewhere it can reach (the studio)', command: true },
  { from: '*', to: 'no-route', when: 'Sent somewhere it can’t reach (the studio)', command: true },
]

/** Whether the machine allows a change of state. */
export function allowed(from: Behavior, to: Behavior): boolean {
  return TRANSITIONS.some((t) => t.to === to && (t.from === from || t.from === '*'))
}

/** A state in words, from the same table: how it's entered and left, and which goals lead to it. */
export function stateStory(b: Behavior) {
  const into = TRANSITIONS.filter((t) => t.to === b)
  const out = TRANSITIONS.filter((t) => t.from === b)
  const goals = [...new Set(into.flatMap((t) => t.goals ?? []))]
  return { into, out, goals }
}

/** Changes the table doesn't list: a bug. The tests require none. */
export const audit = { invalid: 0 }

/** Coats: one per inhabitant, so they can be told apart. Not species — all behave alike but for their nature. */
export const COATS = [
  { name: 'Moss', body: '#7fa35a', belly: '#d9e3b0' },
  { name: 'Lichen', body: '#c9b25e', belly: '#f1e7bf' },
  { name: 'Blossom', body: '#d98fa0', belly: '#f7dce2' },
  { name: 'Bark', body: '#a27b57', belly: '#e6d2b8' },
]

/** Walking speed, growth units a second: a block (3 units) in about four seconds. */
export const WALK_SPEED = 0.75
/** How far a stranded inhabitant will step to reach walkable ground, units. */
export const STEP_OFF = 1.0
/** Getting up after a landing; putting a plant in, seconds. */
export const RECOVER_SECONDS = 1.6
const PLANT_SECONDS = 1.8
const NO_ROUTE_SECONDS = 2.5
/** While resting or walking, it looks again at what it wants this often, seconds. */
const RECHECK_SECONDS = 1.5
/** Resting at least this long before something else may call it away. */
const MIN_REST = 4
/** How much a rival goal must beat the current one by to interrupt it. */
const URGENT = 0.25

/** Needs per second. Walking tires it in about a minute; resting brings it back in about twenty seconds. */
// Looking round satisfies curiosity only a little (−0.01): at −0.03 it kept curiosity from ever
// building to the point of exploring.
export const RATES = { walk: -0.011, still: -0.0015, rest: 0.045, comfort: 0.2, curiosity: 0.006, observeCuriosity: -0.01 }

export type LogEntry = { at: number; kind: 'state' | 'goal'; text: string }

export type Inhabitant = {
  id: number
  coat: number
  /** A designed look (Creature Design), worn instead of the coat; none in older worlds and the studio's scenes. */
  look?: Look
  /** The room its look measures (space.ts); none: the default body. */
  body?: Body
  /** The cell it last reached, or −1 if it isn't on the graph (stranded on a cell that was rebuilt away). */
  cell: number
  /** The cell it is stepping toward, −1 when still; and how far along, 0–1. */
  next: number
  t: number
  /** Where it is and which way is up (the surface normal) and forward, in growth units. */
  pos: V3
  up: V3
  heading: V3
  /**
   * Which way it stands out from its cell, and from the cell it is stepping to: the surface's
   * normal, or its reverse (`facing`). Thin parts of a structure have two sides, and its cells are
   * laid on both — a bridge's support has cells on its back, against the wall — so a step can be to
   * a cell facing the opposite way. Taken as it comes, the up swung through half a turn in one step
   * (its blend passing through nearly nothing) and the body turned over through the bridge.
   */
  side: V3
  nextSide: V3
  /** How far off the surface its feet rest here: what grows under it (nav.stand), blended between cells as it walks. */
  stand: number
  behavior: Behavior
  /** Seconds since the behavior began. */
  age: number
  /** Why it is in this state, in a few words. */
  why: string
  /** Where it is going: the cell, and its position (to find it again when the building is rebuilt). */
  destination: number
  destinationPos: V3 | null
  /** The cells still to step through. */
  path: number[]
  /** The structure it is walking to discover, or −1. */
  target: number
  /** Structures it already knows of: reaching or crossing one adds it. */
  known: Set<number>
  /** Seconds to wait before choosing again, when idle; how long to look round, when observing. */
  wait: number
  /** Off: it makes no choices of its own and stays idle unless sent somewhere. */
  autoExplore: boolean
  /** Walked distance, units, and the number of times it has replanned. */
  walked: number
  replans: number
  rng: () => number

  // --- the mind ---
  needs: Needs
  traits: Traits
  /** What it is trying to do, and why it chose it; null before its first choice, or when sent. */
  goal: Goal | null
  reason: string
  /** Its latest scoring of every goal — the real one it acted on, or checked its plans against — and when. */
  decision: Decision | null
  decidedAt: number
  /** It was sent (the studio), not choosing for itself. */
  sent: boolean
  /** How often it has stood near a spot (3-unit buckets): familiarity. */
  visits: Map<string, number>
  /** The last change of state, and a short history of states and goals. */
  last: { from: Behavior; to: Behavior; at: number } | null
  log: LogEntry[]
  /** Seconds it has lived; and until its next look at what it wants, while busy. */
  clock: number
  recheck: number

  // --- a fall (rescue.ts) ---
  /** Set while it is on the lawn after a fall: where it had been (the region it wants back to). */
  fallen: { home: V3 | null } | null
  /** The rescue it was given, while that plant is its way home; −1 otherwise. */
  rescue: number

  // --- room for its body (space.ts) ---
  /** Where its body is shifted from its point on the surface, so it isn't inside another or the building. Drawn, not walked. */
  offset: V3
  /** And how far it is moved out of a solid it would otherwise be inside (a structure's root in a wall): not along its surface. */
  exit: V3
  /** The others it shares a world with, set by whoever runs them: for not choosing a spot another is at, or going to. */
  crowd: Inhabitant[] | null

  // --- its home (homes.ts) ---
  /**
   * Where it is in its life — apart from the states above, which only an awake one has: asleep in
   * its nest since the world began, waking (a few seconds), or awake for good. Spawned straight onto
   * the green (the studio's scenes), it is awake from the start.
   */
  life: Life
  /** Its home building, and its nest there; −1 and null for one without (the studio's scenes). */
  home: number
  nest: NestRecord | null
  /** Seconds into waking, −1 otherwise; and the cell it is stepping out onto. */
  wake: number
  exitCell: number
  /** A settler: seconds into its arrival (settlement.ts' ARRIVE_BEATS), −1 otherwise. */
  arrive: number
}

/** A small seeded random stream (mulberry32): the same seed, the same wandering. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
const norm = (a: V3): V3 => {
  const l = len(a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
const bucket = (p: V3) => `${Math.floor(p[0] / 3)},${Math.floor(p[1] / 3)},${Math.floor(p[2] / 3)}`

/** How familiar it is with a spot: four visits to its 3-unit neighbourhood and it knows it. */
export function familiarity(a: Inhabitant, p: V3): number {
  return Math.min(1, (a.visits.get(bucket(p)) ?? 0) / 4)
}

/**
 * A new inhabitant standing on a walkable cell. It knows the structures already
 * in its region: it discovers what joins later. Its nature comes from
 * `natureSeed` — in Play, the world's seed and its number, so the same world's
 * inhabitants have the same natures after a reload — and its first needs from
 * the same stream.
 */
export function spawn(id: number, nav: NavGraph, cell: number, seed: number, natureSeed = seed): Inhabitant {
  const r = nav.region[cell]
  const nature = seeded(natureSeed * 31 + 7)
  const traits = traitsFor(nature)
  const a: Inhabitant = {
    id,
    coat: id % COATS.length,
    cell,
    next: -1,
    t: 0,
    pos: nav.pos(cell),
    up: nav.normal(cell),
    heading: [1, 0, 0],
    side: nav.normal(cell),
    nextSide: nav.normal(cell),
    stand: nav.stand[cell] ?? 0,
    behavior: 'idle',
    age: 0,
    why: 'Just arrived',
    destination: -1,
    destinationPos: null,
    path: [],
    target: -1,
    known: new Set(r >= 0 ? nav.regionStructures[r] : []),
    wait: 1 + (seed % 7) * 0.3,
    autoExplore: true,
    walked: 0,
    replans: 0,
    rng: seeded(seed),
    needs: { energy: 0.55 + 0.35 * nature(), comfort: 0.75, curiosity: 0.35 + 0.3 * nature() },
    traits,
    goal: null,
    reason: '',
    decision: null,
    decidedAt: 0,
    sent: false,
    visits: new Map(),
    last: null,
    log: [],
    clock: 0,
    recheck: RECHECK_SECONDS,
    fallen: null,
    rescue: -1,
    offset: [0, 0, 0],
    exit: [0, 0, 0],
    crowd: null,
    life: 'awake',
    home: -1,
    nest: null,
    wake: -1,
    exitCell: -1,
    arrive: -1,
  }
  a.visits.set(bucket(a.pos), 4)
  return a
}

function note(a: Inhabitant, kind: LogEntry['kind'], text: string) {
  // The same entry twice in a row says nothing new.
  const prev = a.log[a.log.length - 1]
  if (prev && prev.text === text) return
  a.log.push({ at: a.clock, kind, text })
  if (a.log.length > 40) a.log.shift()
}

function enter(a: Inhabitant, behavior: Behavior, why: string) {
  if (behavior !== a.behavior) {
    if (!allowed(a.behavior, behavior)) {
      audit.invalid++
      if (import.meta.env?.DEV) console.warn(`inhabitant ${a.id}: ${a.behavior} → ${behavior} isn't in TRANSITIONS`)
    }
    a.last = { from: a.behavior, to: behavior, at: a.clock }
    note(a, 'state', `${BEHAVIOR_NAMES[a.behavior]} → ${BEHAVIOR_NAMES[behavior]}: ${why.charAt(0).toLowerCase()}${why.slice(1)}`)
  }
  a.behavior = behavior
  a.age = 0
  a.why = why
}

function stop(a: Inhabitant) {
  a.path = []
  a.destination = -1
  a.destinationPos = null
  a.target = -1
}

/**
 * Its feet on what is under it: the top of the leaves, or the bare surface — blended from the cell
 * it left to the one it is stepping to, so it steps up onto a mat and down off it. Eased, so new
 * growth under a resting one lifts it rather than pops it.
 */
function standOn(a: Inhabitant, nav: NavGraph) {
  if (a.cell < 0) return
  const here = nav.stand[a.cell] ?? 0
  const want = a.next >= 0 ? here + ((nav.stand[a.next] ?? 0) - here) * a.t : here
  a.stand += (want - a.stand) * 0.35
}

/**
 * Which way a body stands out from a cell, coming with `up`: its normal — or the reverse, if that
 * would turn it over more than TURN (a two-sided thin part, stepped onto from its other side).
 * Measured in "Joined by a bridge": the step from a wall onto a support's back was 180°, its up
 * blended through 0.09, and the body swung through the bridge. A corner — a wall to a deck's top,
 * a deck's top over its rim — is 90°, and turns as before.
 */
const TURN = -0.5
export function facing(nav: NavGraph, cell: number, up: V3): V3 {
  const n = nav.normal(cell)
  return n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < TURN ? [-n[0], -n[1], -n[2]] : n
}

/** Starts a walk to a cell: true if there is a route. */
function walkTo(a: Inhabitant, nav: NavGraph, to: number): boolean {
  const from = a.next >= 0 ? a.next : a.cell
  const path = nav.path(from, to)
  if (!path) return false
  a.path = path
  a.destination = to
  a.destinationPos = nav.pos(to)
  return true
}

/**
 * Sends an inhabitant somewhere — the studio's "send here". It goes if it
 * can; if not, it says why: nothing grows there, or no route of growth or
 * architecture joins that place to where it stands. Sent, it has no goal of
 * its own until it gets there.
 */
export function sendTo(a: Inhabitant, nav: NavGraph, cell: number) {
  a.target = -1
  a.sent = true
  a.goal = null
  a.reason = 'Sent there'
  if (cell < 0 || !nav.walkable[cell]) {
    stop(a)
    enter(a, 'no-route', 'Nothing grows there to walk on')
    return
  }
  if (a.cell < 0 || !nav.reachable(a.next >= 0 ? a.next : a.cell, cell)) {
    stop(a)
    a.destination = cell
    a.destinationPos = nav.pos(cell)
    enter(a, 'no-route', 'No route of growth or architecture joins it to where it stands')
    return
  }
  if (walkTo(a, nav, cell)) enter(a, 'travelling', 'Sent there')
}

// --- falling, and being rescued (rescue.ts drives these) ---

/**
 * It has landed on the lawn at `p` (growth units, on the ground), having been
 * at `home`. Falling itself isn't simulated: the studio puts it here. It is
 * off the graph — bare lawn has no cells — until it gets up.
 */
export function land(a: Inhabitant, p: V3, home: V3 | null) {
  stop(a)
  a.cell = -1
  a.next = -1
  a.t = 0
  a.pos = [...p]
  a.up = [0, 1, 0]
  a.goal = null
  a.sent = false
  a.fallen = { home }
  a.rescue = -1
  enter(a, 'recovering', 'Landed on the lawn')
}

/** A walkable cell within a step of where it stands that joins the building's network (more than a patch of lawn), or −1. */
export function footing(a: Inhabitant, nav: NavGraph, joined: (cell: number) => boolean): number {
  const here = nav.nearest(a.pos, STEP_OFF)
  return here >= 0 && joined(here) ? here : -1
}

/** The player gave it a plant: rescue.ts has planted it. */
export function startPlanting(a: Inhabitant, rescue: number, toward: V3) {
  a.rescue = rescue
  const d: V3 = [toward[0] - a.pos[0], 0, toward[2] - a.pos[2]]
  if (len(d) > 1e-3) a.heading = norm(d)
  enter(a, 'planting', 'Given a Spreader seed')
}

/** Its plant can't get it home (stopped short, died back, its target gone): stranded again, and can be helped again. */
export function rescueFailed(a: Inhabitant, why: string) {
  a.rescue = -1
  enter(a, 'stranded', why)
}

/**
 * A walkable way home now runs under it: it steps onto it and walks back to
 * where it had been (or, if that's gone, onto the building it joins).
 */
export function returnHome(a: Inhabitant, nav: NavGraph, at: number, why: string): boolean {
  const home = a.fallen?.home ?? null
  a.cell = at
  a.next = -1
  a.t = 0
  a.pos = nav.pos(at)
  a.up = nav.normal(at)
  a.side = a.nextSide = a.up
  let to = home ? nav.nearest(home, 1.5, nav.region[at]) : -1
  if (to < 0 || to === at) to = -1
  a.fallen = null
  a.goal = 'return'
  a.reason = why
  a.sent = false
  note(a, 'goal', `Goal: Return — ${why.charAt(0).toLowerCase()}${why.slice(1)}`)
  if (to >= 0 && walkTo(a, nav, to)) {
    enter(a, 'travelling', why)
    return true
  }
  // Nowhere to go back to: it is on the network, and that's home enough.
  enter(a, 'travelling', why)
  return false
}

/**
 * The graph was rebuilt — growth spread or withered, a block was placed, a
 * structure matured: find its cells again by position, and check the route.
 */
export function rehome(a: Inhabitant, nav: NavGraph) {
  // Fallen, it is off the graph on purpose: rescue.ts looks for its way home.
  if (a.fallen) return
  const here = nav.nearest(a.pos, STEP_OFF)
  a.next = -1
  a.t = 0
  if (here < 0) {
    a.cell = -1
    stop(a)
    // On the lawn — its way home, a rescue's mat, died back under it — it is fallen again, and can be helped again.
    if (a.pos[1] < 0.5) a.fallen = { home: a.destinationPos ?? null }
    if (a.behavior !== 'stranded') enter(a, 'stranded', a.fallen ? 'The growth under it on the lawn withered' : 'The growth under it withered')
    return
  }
  a.cell = here
  // Its footing again, on the side it was standing on.
  a.side = a.nextSide = facing(nav, here, a.up)
  if (a.behavior === 'stranded') enter(a, 'idle', 'Found its footing again')
  if (a.destinationPos && (a.behavior === 'exploring' || a.behavior === 'discovering' || a.behavior === 'travelling')) {
    const to = nav.nearest(a.destinationPos, 0.6)
    a.replans++
    if (to < 0 || !walkTo(a, nav, to)) {
      const wasSent = a.sent && a.behavior === 'travelling'
      stop(a)
      if (wasSent) enter(a, 'no-route', 'The way there is gone')
      else {
        enter(a, 'idle', 'The way it was going is gone')
        a.wait = 0.5
      }
    }
  }
}

/** Carries out a goal it has chosen: picks the state, and routes to the place. */
function pursue(a: Inhabitant, nav: NavGraph, d: Decision): boolean {
  const o = d.options.find((x) => x.goal === d.chosen)
  if (!o) return false
  const standing = a.next >= 0 ? a.next : a.cell
  if (a.goal !== o.goal) note(a, 'goal', `Goal: ${GOAL_NAMES[o.goal]} — ${d.reason.charAt(0).toLowerCase()}${d.reason.slice(1)}`)
  a.goal = o.goal
  a.reason = d.reason
  a.sent = false
  // Stays only if the chosen place is where it stands: "near enough" once left one resting a step
  // short of the canopy, in the rain.
  if (o.goal !== 'explore' && o.dest === standing) {
    stop(a)
    if (o.goal === 'observe') {
      enter(a, 'observing', `Looking out from ${o.place}`)
      a.wait = 4 + a.rng() * 3
    } else {
      enter(a, 'resting', o.goal === 'shelter' ? `Sheltering on ${o.place}` : 'Resting where it stands')
      a.recheck = RECHECK_SECONDS
    }
    return true
  }
  // Route to the best place; if the graph has no way there after all, the next best.
  for (const to of [o.dest, ...o.fallbacks]) {
    if (to < 0 || to === standing || !walkTo(a, nav, to)) continue
    const s = nav.placeOf(to).structure
    if (o.goal === 'explore') {
      if (s >= 0 && !a.known.has(s)) {
        a.target = s
        enter(a, 'discovering', `Going to see ${o.place}`)
      } else enter(a, 'exploring', 'Heading somewhere unfamiliar')
    } else enter(a, 'travelling', o.goal === 'rest' ? `Going to rest on ${o.place}` : o.goal === 'shelter' ? `Going to shelter on ${o.place}` : `Going to look out from ${o.place}`)
    a.recheck = RECHECK_SECONDS
    return true
  }
  return false
}

/** Its needs, over `dt` seconds of what it's doing. */
function live(a: Inhabitant, nav: NavGraph, c: Conditions, dt: number) {
  const n = a.needs
  const here = a.next >= 0 ? a.next : a.cell
  const moving = a.behavior === 'exploring' || a.behavior === 'discovering' || a.behavior === 'travelling'
  const comfortHere = here >= 0 ? comfortAt(nav, here, c) : 0.3
  n.comfort += (comfortHere - n.comfort) * Math.min(1, RATES.comfort * dt)
  // Walking in the cold tires it faster.
  if (moving) n.energy += RATES.walk * (1 + 0.5 * coldLevel(c)) * dt
  else if (a.behavior === 'resting') n.energy += RATES.rest * (0.6 + 0.4 * n.comfort) * dt
  else n.energy += RATES.still * dt
  if (a.behavior === 'observing') n.curiosity += RATES.observeCuriosity * dt
  else if (a.behavior !== 'exploring' && a.behavior !== 'discovering') n.curiosity += RATES.curiosity * (0.5 + a.traits.curiosity) * dt
  n.energy = clamp01(n.energy)
  n.curiosity = clamp01(n.curiosity)
  n.comfort = clamp01(n.comfort)
}

/**
 * What staying put is worth to it while resting. Resting, it's the rest option's score. Sheltering,
 * "seek shelter" scores nothing — it is comfortable where it is — so staying is worth how much worse
 * it would be out in the open: measured against nothing, any goal looked urgent enough to walk back
 * out into the rain.
 */
function stayScore(a: Inhabitant, now: Decision['options'][number] | undefined, c: Conditions): number {
  if (a.goal !== 'shelter') return now?.available ? now.score : 0
  const out = exposedComfort(c)
  // And less the longer it has sat there: after half a minute or so a curious one goes out
  // anyway. Without it, they hid through a whole winter.
  return (0.8 * Math.max(0, a.needs.comfort - out) + 0.4 * (1 - out)) * (1 - 0.6 * smooth(25, 80, a.age))
}

function record(a: Inhabitant, d: Decision) {
  a.decision = d
  a.decidedAt = a.clock
}

/** What it knows of itself, for `decide`. */
function self(a: Inhabitant) {
  // Idle, it is choosing afresh: no goal to favour, only the one it just finished.
  const idle = a.behavior === 'idle'
  // Spots another is at or going to: taken. Without it both chose the same lookout and stood inside each other.
  const others = (a.crowd ?? []).filter((o) => o !== a && o.cell >= 0)
  const room = 2 * currentBody().radius
  const taken = (p: V3) => others.some((o) => Math.hypot(o.pos[0] - p[0], o.pos[1] - p[1], o.pos[2] - p[2]) < room || (!!o.destinationPos && Math.hypot(o.destinationPos[0] - p[0], o.destinationPos[1] - p[1], o.destinationPos[2] - p[2]) < room))
  return { cell: a.next >= 0 ? a.next : a.cell, pos: a.pos, needs: a.needs, traits: a.traits, known: a.known, familiar: (p: V3) => familiarity(a, p), goal: idle ? null : a.goal, recent: idle ? a.goal : null, rng: a.rng, taken }
}

/**
 * Scores its goals now without acting on them — for tests and experiments. Uses its own random
 * stream, not the inhabitant's, so asking doesn't change what it goes on to do.
 */
export function consider(a: Inhabitant, nav: NavGraph, c: Conditions = DEFAULT_CONDITIONS): Decision | null {
  if (a.cell < 0) return null
  return decide({ ...self(a), rng: seeded(a.id * 7919 + 1) }, nav, c)
}

/** Advances an inhabitant by `dt` seconds on a graph, under the given conditions. */
export function step(a: Inhabitant, nav: NavGraph, dt: number, c: Conditions = DEFAULT_CONDITIONS) {
  a.age += dt
  a.clock += dt
  standOn(a, nav)
  if (a.fallen) {
    // On the lawn: getting up, planting, waiting. Whether it is connected — and when its plant
    // fails or brings it home — is rescue.ts's to say (`tendRescues`): it reads the game.
    if (a.behavior === 'planting' && a.age > PLANT_SECONDS) enter(a, 'waiting', 'Planted: waiting for it to grow')
    return
  }
  if (a.cell < 0) {
    // Stranded: look again now and then for walkable ground underfoot.
    if (a.age > 1) rehome(a, nav)
    return
  }
  live(a, nav, c, dt)
  const thinking = a.autoExplore && !a.sent

  switch (a.behavior) {
    case 'idle':
      a.wait -= dt
      if (a.wait <= 0 && thinking) {
        const d = decide(self(a), nav, c)
        record(a, d)
        if (!d.chosen || !pursue(a, nav, d)) {
          // Nothing it can do, or no way to where it wanted to go: wait, and look again.
          a.reason = d.chosen ? 'No way to where it wanted to go' : d.reason
          a.wait = 1.5
        }
      }
      break
    case 'resting': {
      a.recheck -= dt
      if (a.recheck > 0 || !thinking) break
      a.recheck = RECHECK_SECONDS
      const d = decide(self(a), nav, c)
      record(a, d)
      const now = d.options.find((o) => o.goal === a.goal)
      const best = d.options.find((o) => o.goal === d.chosen)
      if (a.goal === 'rest' && a.needs.energy >= 0.92) {
        enter(a, 'idle', 'Rested')
        a.wait = 0.5
      } else if (a.goal === 'shelter' && exposedComfort(c) > 0.7 && a.age > MIN_REST) {
        // Sheltering lasts until the weather clears, not until it feels comfortable under cover —
        // which it does at once, and it walked straight back out into the rain.
        enter(a, 'idle', 'The weather has cleared')
        a.wait = 0.5
      } else if (a.age > MIN_REST && best && best.goal !== a.goal && best.score > stayScore(a, now, c) + URGENT) {
        enter(a, 'idle', `${GOAL_NAMES[best.goal]} has become more urgent`)
        a.wait = 0
      }
      break
    }
    case 'observing':
      a.wait -= dt
      if (a.wait <= 0) {
        enter(a, 'idle', 'Done looking round')
        a.wait = 0.8 + a.rng() * 1.2
      }
      break
    case 'no-route':
    case 'stranded':
      if (a.age > NO_ROUTE_SECONDS) {
        stop(a)
        a.sent = false
        enter(a, 'idle', a.behavior === 'no-route' ? 'Gave up on that destination' : 'Waiting')
        a.wait = 1.5
      }
      break
    default: {
      // On the way: now and then, check it still wants to be going.
      a.recheck -= dt
      if (thinking && a.recheck <= 0) {
        a.recheck = RECHECK_SECONDS
        if (a.needs.energy < 0.1 && a.goal === 'explore') {
          stop(a)
          enter(a, 'idle', 'Too tired to go on')
          a.wait = 0
          break
        }
        {
          const d = decide(self(a), nav, c)
          record(a, d)
          const sh = d.options.find((o) => o.goal === 'shelter')!
          const now = d.options.find((o) => o.goal === a.goal)
          if (a.goal !== 'shelter' && sh.available && sh.score > (now?.score ?? 0) + URGENT) {
            stop(a)
            enter(a, 'idle', 'Conditions changed: it wants shelter')
            a.wait = 0
            break
          }
        }
      }
      move(a, nav, dt)
    }
  }
}

function arrive(a: Inhabitant) {
  const goal = a.goal
  if (a.behavior === 'discovering' && a.target >= 0) {
    a.known.add(a.target)
    a.needs.curiosity = clamp01(a.needs.curiosity - 0.35)
  }
  if (a.behavior === 'exploring') a.needs.curiosity = clamp01(a.needs.curiosity - 0.12)
  const was = a.behavior
  const sent = a.sent
  stop(a)
  if (was === 'travelling' && !sent && (goal === 'rest' || goal === 'shelter')) {
    enter(a, 'resting', goal === 'shelter' ? 'Reached shelter' : 'Reached its resting place')
    a.recheck = RECHECK_SECONDS
    return
  }
  if (was === 'travelling' && !sent && goal === 'observe') {
    enter(a, 'observing', 'Reached its lookout')
    a.wait = 4 + a.rng() * 3
    return
  }
  a.sent = false
  enter(a, 'idle', was === 'discovering' ? 'Found the new structure' : was === 'travelling' ? 'Arrived' : 'Got there')
  a.wait = 1.5 + a.rng() * 2.5
}

function move(a: Inhabitant, nav: NavGraph, dt: number) {
  let budget = WALK_SPEED * dt
  while (budget > 0) {
    if (a.next < 0) {
      if (!a.path.length) {
        arrive(a)
        return
      }
      const n = a.path.shift()!
      if (!nav.walkable[n]) {
        // The way ahead stopped being walkable between rebuilds: plan again from here.
        a.replans++
        const to = a.destination
        if (to < 0 || !walkTo(a, nav, to)) {
          const wasSent = a.sent && a.behavior === 'travelling'
          stop(a)
          if (wasSent) enter(a, 'no-route', 'The way ahead is gone')
          else {
            enter(a, 'idle', 'The way ahead is gone')
            a.wait = 0.5
          }
          return
        }
        continue
      }
      a.next = n
      a.t = 0
      a.nextSide = facing(nav, n, a.side)
    }
    const from = nav.pos(a.cell)
    const to = nav.pos(a.next)
    const d = Math.max(1e-3, len(sub(to, from)))
    const dtT = Math.min(1 - a.t, budget / d)
    a.t += dtT
    budget -= dtT * d
    a.walked += dtT * d
    a.pos = add(from, scale(sub(to, from), a.t))
    a.up = norm(add(scale(a.side, 1 - a.t), scale(a.nextSide, a.t)))
    // Forward: the direction of travel, laid flat on the surface.
    const dir = norm(sub(to, from))
    const along = sub(dir, scale(a.up, dir[0] * a.up[0] + dir[1] * a.up[1] + dir[2] * a.up[2]))
    if (len(along) > 1e-3) a.heading = norm(along)
    if (a.t >= 1 - 1e-6) {
      a.cell = a.next
      a.side = a.nextSide
      a.next = -1
      a.t = 0
      // Learning the ground: a new neighbourhood satisfies a little curiosity.
      const k = bucket(a.pos)
      const v = a.visits.get(k) ?? 0
      if (v === 0) a.needs.curiosity = clamp01(a.needs.curiosity - 0.03)
      a.visits.set(k, v + 1)
      // Walking onto a structure is seeing it.
      const s = nav.placeOf(a.cell).structure
      if (s >= 0) a.known.add(s)
    }
  }
}

/** Where it stands, read off the graph: the building, or the structure it is crossing. */
export function standingOn(a: Inhabitant, nav: NavGraph) {
  const c = a.next >= 0 && a.t > 0.5 ? a.next : a.cell
  if (c < 0) return { mass: -1, structure: -1, region: -1 }
  const p = nav.placeOf(c)
  return { ...p, region: nav.region[c] }
}
