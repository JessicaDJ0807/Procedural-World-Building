import { mulberry32 } from '../../noise'
import type { Action } from './animate'
import { free, zoneAt, type Habitat, type Zone } from './habitat'
import type { Design, Traits } from './params'
import { demeanour, type Demeanour } from './personality'

/**
 * Life in the habitat: the Design Lab's creatures wandering, resting,
 * noticing each other, playing chase, hiding, and — where two meet — growing
 * something together.
 *
 * Plain logic, no three.js: the viewport reads positions, states and the
 * growth events and draws them; the tests run it headless.
 *
 * **The behavior machine** (`TRANSITIONS`, every change checked against it):
 *
 *   idle ↔ wander, idle ↔ rest — on their own
 *   idle/wander → approach (noticed another) ; idle/wander/rest → inspect (being approached)
 *   approach → chase (the other ran off) | inspect (it wouldn't play) | idle
 *   inspect → flee (answered by running off) | idle
 *   chase ↔ flee (tag) ; chase/flee → meet (they met: something may grow) | idle
 *   meet → celebrate → idle
 *
 * **Camouflage** runs beside it (`Guise`): only while still, by nature, and
 * never the whole way (55% of the ground's tone at most, 30% with contrast
 * assist) — the eyes stay.
 *
 * **Play** is a pursuit with a motive (`MOTIVES`). Only play exists; a
 * territorial, resource or defensive motive would set a different pace, end
 * and manner of running, on the same pursuit. None is built.
 *
 * **A meeting** — a chase ending, an approach, two passing close — may become
 * a growth event: anticipation (they step apart to face each other, crowns
 * twitch), contact (a burst), emergence (the structure grows between them),
 * aftermath (it settles; they celebrate). What grows, and how, depends on
 * where they are and how they came together.
 */

// --- settings ---

export type Readability = 'normal' | 'values' | 'spotlight'
export const READABILITY: Readability[] = ['normal', 'values', 'spotlight']
export const READABILITY_NAMES: Record<Readability, string> = { normal: 'Normal', values: 'Values', spotlight: 'Spotlight' }

export type LifeSettings = {
  camouflage: boolean
  chase: boolean
  /** × the base chance of noticing another and going over. */
  frequency: number
  /** A chase's length, seconds. */
  duration: number
  /** Chase speed, × its walk. */
  pace: number
  /** How far one notices another, units (a creature is 1.1 tall). */
  radius: number
  /** Meetings can grow structures. */
  growth: boolean
  /** The growth events' effects: 0 none … 1.5. */
  effects: number
  particles: boolean
  /** A stronger rim and contact shadow; camouflage lighter. */
  contrast: boolean
  readability: Readability
  /** Debug: each one's state and camouflage; its detection ring; growth paths and contact points. */
  labels: boolean
  detection: boolean
  growthDebug: boolean
}

export const LIFE_DEFAULTS: LifeSettings = { camouflage: true, chase: true, frequency: 1, duration: 9, pace: 1.7, radius: 3, growth: true, effects: 1, particles: true, contrast: false, readability: 'normal', labels: false, detection: false, growthDebug: false }

export const LIFE_RANGES = {
  frequency: { min: 0, max: 3, step: 0.25 },
  duration: { min: 3, max: 20, step: 1 },
  pace: { min: 1, max: 2.5, step: 0.1 },
  radius: { min: 1, max: 8, step: 0.25 },
  effects: { min: 0, max: 1.5, step: 0.25 },
}

const num = (v: unknown, r: { min: number; max: number }, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(r.max, Math.max(r.min, v)) : d)
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)

export function parseLife(raw: unknown): LifeSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const d = LIFE_DEFAULTS
  return {
    camouflage: bool(r.camouflage, d.camouflage),
    chase: bool(r.chase, d.chase),
    frequency: num(r.frequency, LIFE_RANGES.frequency, d.frequency),
    duration: num(r.duration, LIFE_RANGES.duration, d.duration),
    pace: num(r.pace, LIFE_RANGES.pace, d.pace),
    radius: num(r.radius, LIFE_RANGES.radius, d.radius),
    growth: bool(r.growth, d.growth),
    effects: num(r.effects, LIFE_RANGES.effects, d.effects),
    particles: bool(r.particles, d.particles),
    contrast: bool(r.contrast, d.contrast),
    readability: READABILITY.includes(r.readability as Readability) ? (r.readability as Readability) : d.readability,
    labels: bool(r.labels, d.labels),
    detection: bool(r.detection, d.detection),
    growthDebug: bool(r.growthDebug, d.growthDebug),
  }
}

// --- the machine ---

export type LifeState = 'idle' | 'wander' | 'rest' | 'approach' | 'chase' | 'flee' | 'inspect' | 'meet' | 'celebrate'
export const LIFE_STATES: LifeState[] = ['idle', 'wander', 'rest', 'approach', 'chase', 'flee', 'inspect', 'meet', 'celebrate']
export const LIFE_NAMES: Record<LifeState, string> = {
  idle: 'Idle',
  wander: 'Wander',
  rest: 'Rest',
  approach: 'Curious approach',
  chase: 'Playful chase',
  flee: 'Flee (playing)',
  inspect: 'Inspect',
  meet: 'Meeting',
  celebrate: 'Celebrate',
}

export type Transition = { from: LifeState; to: LifeState; when: string }
export const TRANSITIONS: Transition[] = [
  { from: 'idle', to: 'wander', when: 'Somewhere to go' },
  { from: 'idle', to: 'rest', when: 'Tired, or comfortable' },
  { from: 'wander', to: 'idle', when: 'Got there' },
  { from: 'rest', to: 'idle', when: 'Rested' },
  { from: 'idle', to: 'approach', when: 'Noticed another and went over' },
  { from: 'wander', to: 'approach', when: 'Noticed another and went over' },
  { from: 'idle', to: 'inspect', when: 'Another is coming over' },
  { from: 'wander', to: 'inspect', when: 'Another is coming over' },
  { from: 'rest', to: 'inspect', when: 'Another is coming over' },
  { from: 'approach', to: 'chase', when: 'The other ran off: an invitation' },
  { from: 'approach', to: 'inspect', when: 'The other wouldn’t play: a look instead' },
  { from: 'approach', to: 'idle', when: 'Lost it, or took too long' },
  { from: 'approach', to: 'meet', when: 'Met it, and something began to grow' },
  { from: 'inspect', to: 'flee', when: 'Answered by running off, playfully' },
  { from: 'inspect', to: 'idle', when: 'Done looking' },
  { from: 'inspect', to: 'meet', when: 'Met it, and something began to grow' },
  { from: 'chase', to: 'flee', when: 'Tag: now it runs' },
  { from: 'flee', to: 'chase', when: 'Tag: now it chases' },
  { from: 'chase', to: 'meet', when: 'The chase ended where they met: something grows' },
  { from: 'flee', to: 'meet', when: 'The chase ended where they met: something grows' },
  { from: 'chase', to: 'idle', when: 'Played enough' },
  { from: 'flee', to: 'idle', when: 'Played enough' },
  { from: 'wander', to: 'meet', when: 'Bumped into another, and something grew' },
  { from: 'idle', to: 'meet', when: 'Bumped into another, and something grew (or the trigger)' },
  { from: 'rest', to: 'meet', when: 'The trigger: made to meet' },
  { from: 'meet', to: 'celebrate', when: 'It grew' },
  { from: 'meet', to: 'idle', when: 'No room to grow' },
  { from: 'celebrate', to: 'idle', when: 'Done celebrating' },
]
export const allowed = (from: LifeState, to: LifeState) => from === to || TRANSITIONS.some((t) => t.from === from && t.to === to)

export type GuiseState = 'normal' | 'hiding' | 'camouflaged' | 'revealing'
export const GUISE_NAMES: Record<GuiseState, string> = { normal: 'normal', hiding: 'hiding', camouflaged: 'camouflaged', revealing: 'revealing' }
export type Guise = { state: GuiseState; level: number; since: number; hold: number; zone: Zone }

export type Cue = 'none' | 'notice' | 'tag' | 'pop'
export type Point = { x: number; z: number }

export type Agent = {
  index: number
  name: string
  x: number
  z: number
  heading: number
  state: LifeState
  /** Seconds in this state; and a countdown it uses as it likes. */
  age: number
  timer: number
  why: string
  target: Point | null
  /** What it's looking at when it stands. */
  focus: Point | null
  partner: number
  /** Ground speed now, units a second: the walk animation reads whether it moves. */
  speed: number
  /** × its walk, at play. */
  pace: number
  traits: Traits
  dem: Demeanour
  palette: number
  /** Half its width: how close another can stand. */
  size: number
  guise: Guise
  cue: { kind: Cue; at: number }
  cooldown: number
  rng: () => number
}

export type Kind = 'bridge' | 'arch' | 'pod' | 'column'
export const KINDS: Kind[] = ['bridge', 'arch', 'pod', 'column']
export const KIND_NAMES: Record<Kind, string> = { bridge: 'living bridge', arch: 'root arch', pod: 'hanging pod', column: 'root column' }

export type Structure = {
  id: number
  kind: Kind
  /** Where it stands: its two ends (the same point for a pod or column) and its middle. */
  a: Point
  b: Point
  mid: Point
  seed: number
  /** The two creatures' palettes, for its buds. */
  palettes: [number, number]
  /** 0 → 1 as it grows; then held, or back to 0 as it returns to the ground. */
  grown: number
  /** Seconds since it finished growing (the settle), or −1. */
  settled: number
  fading: boolean
}

export type Flavour = 'quiet' | 'shared'
export type Phase = 'anticipation' | 'contact' | 'emergence' | 'aftermath'
export type GrowthEvent = {
  id: number
  a: number
  b: number
  phase: Phase
  /** Seconds in this phase. */
  t: number
  /** Where each stands to grow it, facing the other. */
  anchors: [Point, Point]
  structure: Structure
  flavour: Flavour
  why: string
}
export const PHASE_SECONDS: Record<Phase, number> = { anticipation: 1.8, contact: 0.4, emergence: 4.5, aftermath: 2.2 }

type Pursuit = { motive: Motive; chaser: Agent; quarry: Agent; phase: 'approach' | 'chase'; clock: number; retarget: number; pause: number; sinceTag: number; limit: number }

export type Motive = 'play'
/** How a pursuit goes, by why it happens. Only play exists. */
export const MOTIVES: Record<Motive, { name: string; quarryPace: number; tag: boolean; lookBack: [number, number]; run: [number, number]; grows: number }> = {
  play: { name: 'Playful chase', quarryPace: 0.92, tag: true, lookBack: [0.4, 1], run: [1.5, 3.5], grows: 0.85 },
}

export type Happening = { at: number; text: string; kind: 'state' | 'play' | 'growth' }

const NEAR = 0.25
/** The approach is a brisk walk. */
const APPROACH_PACE = 1.4
const CATCH = 0.2
const MAX_STRUCTURES = 6
const SPACING = 1.9
const HIDE_SECONDS = 1.2
const REVEAL_SECONDS = 0.5
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/** How much it wants to go and play with one it notices, 0–1. */
export function appetite(t: Traits): number {
  return t.playfulness * (0.4 + 0.6 * t.curiosity) * (1 - 0.6 * t.caution) * (0.5 + 0.5 * t.sociability) * (0.6 + 0.4 * t.energy)
}
/** The chance it runs off — plays — when one comes over. */
export function willing(t: Traits): number {
  return clamp01(0.25 + 0.55 * t.playfulness + 0.2 * t.sociability - 0.35 * t.caution)
}
/** Chance per second, still, of starting to hide. */
export function hideChance(t: Traits): number {
  return Math.max(0, 0.02 + 0.22 * t.caution - 0.08 * t.sociability)
}

/** Everything that happens in the habitat. */
export class Life {
  readonly agents: Agent[] = []
  readonly events: GrowthEvent[] = []
  readonly structures: Structure[] = []
  readonly log: Happening[] = []
  readonly stats = { noticed: 0, played: 0, declined: 0, tags: 0, meetings: 0, grown: 0, noRoom: 0, invalid: 0 }
  clock = 0
  private pursuits: Pursuit[] = []
  private nextId = 1
  private growthCooldown = 0
  private bumps = new Map<string, number>()
  private rng: () => number
  /** Who last played with whom, and when. */
  private playedWith = new Map<number, { with: number; at: number }>()

  habitat: Habitat

  constructor(habitat: Habitat, designs: Design[], seed = 1) {
    this.habitat = habitat
    this.rng = mulberry32(seed * 7717 + 3)
    this.sync(designs)
  }

  /** The creatures changed (a slider, a new gallery): keep each one where it is, by its place in the list. */
  sync(designs: Design[]) {
    designs.forEach((d, i) => {
      const a = this.agents[i]
      const traits = { ...d.traits }
      const size = 0.24 + 0.12 * d.body.width
      if (a) {
        a.name = d.name
        a.palette = d.palette
        a.traits = traits
        a.dem = demeanour(traits)
        a.size = size
        return
      }
      // Spread round the middle, each on free ground.
      const ang = (i / Math.max(1, designs.length)) * Math.PI * 2 + 0.4
      let p = { x: Math.cos(ang) * 1.6, z: Math.sin(ang) * 1.3 + 0.4 }
      for (let k = 0; k < 20 && !free(this.habitat, p.x, p.z); k++) p = { x: (this.rng() * 2 - 1) * 3, z: (this.rng() * 2 - 1) * 2.5 }
      this.agents.push({ index: i, name: d.name, x: p.x, z: p.z, heading: this.rng() * Math.PI * 2, state: 'idle', age: 0, timer: 0.5 + this.rng() * 2, why: 'Just arrived', target: null, focus: null, partner: -1, speed: 0, pace: 1, traits, dem: demeanour(traits), palette: d.palette, size, guise: { state: 'normal', level: 0, since: 0, hold: 0, zone: 'meadow' }, cue: { kind: 'none', at: -10 }, cooldown: 4, rng: mulberry32(d.seed * 31 + i * 7 + 1) })
    })
    if (this.agents.length > designs.length) {
      const gone = new Set(this.agents.slice(designs.length).map((a) => a.index))
      this.agents.length = designs.length
      this.pursuits = this.pursuits.filter((p) => !gone.has(p.chaser.index) && !gone.has(p.quarry.index))
      for (let i = this.events.length - 1; i >= 0; i--) if (gone.has(this.events[i].a) || gone.has(this.events[i].b)) this.events.splice(i, 1)
    }
  }

  /** A new habitat: everyone stays, put back on free ground; what grew goes. */
  rehome(h: Habitat) {
    this.habitat = h
    this.structures.length = 0
    this.events.length = 0
    this.pursuits = []
    for (const a of this.agents) {
      for (let k = 0; k < 30 && !free(h, a.x, a.z); k++) {
        a.x = (this.rng() * 2 - 1) * 3
        a.z = (this.rng() * 2 - 1) * 2.5
      }
      this.enter(a, 'idle', 'A new habitat')
      a.timer = 0.5
    }
  }

  private note(text: string, kind: Happening['kind']) {
    this.log.push({ at: this.clock, text, kind })
    if (this.log.length > 40) this.log.shift()
  }

  private enter(a: Agent, s: LifeState, why: string) {
    if (!allowed(a.state, s)) {
      this.stats.invalid++
      if (import.meta.env?.DEV) console.warn(`${a.name}: ${a.state} → ${s} isn't in TRANSITIONS`)
    }
    if (s !== a.state) this.note(`${a.name}: ${LIFE_NAMES[a.state]} → ${LIFE_NAMES[s]} — ${why}`, 'state')
    a.state = s
    a.age = 0
    a.why = why
    if (s !== 'approach' && s !== 'chase' && s !== 'flee' && s !== 'inspect' && s !== 'meet') {
      a.partner = -1
      a.pace = 1
    }
    if (s === 'idle' || s === 'rest' || s === 'wander') a.focus = null
  }

  /** The animation action for what it is doing now. */
  static action(a: Agent): Action {
    if (a.speed > 0.02) return 'walk'
    switch (a.state) {
      case 'rest':
        return 'rest'
      case 'inspect':
      case 'meet':
      case 'approach':
      case 'flee':
      case 'chase':
        return 'curious'
      case 'celebrate':
        return 'excited'
      default:
        // Camouflaged, it stays awake: eyes narrowed (habitatScene.ts), not closed — the player can still find them.
        return 'idle'
    }
  }

  update(dt: number, s: LifeSettings) {
    if (dt <= 0) return
    this.clock += dt
    this.growthCooldown -= dt
    for (const a of this.agents) {
      a.age += dt
      a.timer -= dt
      a.cooldown -= dt
    }
    for (const p of this.pursuits) this.advance(p, dt, s)
    this.pursuits = this.pursuits.filter((p) => p.chaser.partner === p.quarry.index && p.quarry.partner === p.chaser.index && (p.chaser.state === 'approach' || p.chaser.state === 'chase' || p.chaser.state === 'flee'))
    for (const e of [...this.events]) this.advanceEvent(e, dt)
    for (const a of this.agents) this.live(a, dt)
    if (s.chase) this.notice(dt, s)
    this.bump(s)
    this.separate()
    for (const a of this.agents) this.guise(a, dt, s)
    // Structures: grow with their event; settle once grown; return to the ground when crowded out.
    for (let i = this.structures.length - 1; i >= 0; i--) {
      const st = this.structures[i]
      if (st.fading) {
        st.grown -= dt / 2
        if (st.grown <= 0) this.structures.splice(i, 1)
      } else if (st.settled >= 0) st.settled += dt
    }
  }

  // --- own devices ---

  private live(a: Agent, dt: number) {
    switch (a.state) {
      case 'idle':
        a.speed = 0
        if (a.timer > 0) break
        {
          const t = a.traits
          const r = a.rng()
          if (r < 0.12 + 0.35 * (1 - t.energy) * (0.5 + 0.5 * t.comfort)) {
            this.enter(a, 'rest', t.energy < 0.4 ? 'Tired' : 'Comfortable here')
            a.timer = 4 + a.rng() * 6
          } else if (r < 0.85) {
            const to = this.wanderTarget(a)
            if (to) {
              a.target = to
              this.enter(a, 'wander', a.traits.caution > 0.6 ? 'Somewhere near cover' : 'Somewhere to go')
            } else a.timer = 1
          } else a.timer = (1.5 + a.rng() * 2.5) / a.dem.tempo
        }
        break
      case 'wander':
        if (!a.target || this.step(a, a.target, a.dem.walkSpeed, dt)) {
          a.target = null
          this.enter(a, 'idle', 'Got there')
          a.timer = (1.2 + a.rng() * 2.5) / a.dem.tempo
        }
        break
      case 'rest':
        a.speed = 0
        if (a.timer <= 0) {
          this.enter(a, 'idle', 'Rested')
          a.timer = 0.8
        }
        break
      case 'inspect':
        a.speed = 0
        if (a.focus) this.face(a, a.focus, dt)
        if (a.timer <= 0) {
          this.enter(a, 'idle', a.partner >= 0 ? 'The other went its own way' : 'Done looking')
          a.timer = 1 + a.rng()
        }
        break
      case 'celebrate':
        a.speed = 0
        if (a.timer <= 0) {
          this.enter(a, 'idle', 'Done celebrating')
          a.timer = 1.5 + a.rng() * 2
        }
        break
      case 'approach':
      case 'chase':
      case 'flee':
        // Moved by their pursuit; one left over (its partner gone) goes back to its own devices.
        if (a.partner < 0 || !this.pursuits.some((p) => p.chaser === a || p.quarry === a)) {
          if (!this.events.some((e) => e.a === a.index || e.b === a.index)) {
            a.speed = 0
            this.enter(a, 'idle', 'Lost interest')
            a.timer = 1
          }
        }
        break
      case 'meet':
        break
    }
  }

  /** Somewhere to wander: cautious ones keep near cover (the wall, the planters), curious ones range further. */
  private wanderTarget(a: Agent): Point | null {
    const h = this.habitat
    let best: Point | null = null
    let bestScore = -Infinity
    for (let k = 0; k < 10; k++) {
      const p = { x: (a.rng() * 2 - 1) * (h.radius - 0.8), z: (a.rng() * 2 - 1) * (h.radius - 0.8) }
      if (!free(h, p.x, p.z, a.size + 0.1)) continue
      const d = dist(p, a)
      const zone = zoneAt(h, p.x, p.z)
      const cover = zone === 'wall' || zone === 'planter' || zone === 'moss' ? 1 : 0
      const score = -Math.abs(d - (1.2 + 3 * a.traits.curiosity)) + 1.5 * a.traits.caution * cover + a.rng() * 0.5
      if (score > bestScore) {
        bestScore = score
        best = p
      }
    }
    return best
  }

  /**
   * One step toward a point at `speed`, round the wall and planters and what has grown: if the
   * way ahead isn't free it tries turning up to 90° either side. True when there.
   */
  private step(a: Agent, to: Point, speed: number, dt: number, stopAt = 0.08): boolean {
    const d = dist(a, to)
    if (d <= stopAt) {
      a.speed = 0
      return true
    }
    const want = Math.atan2(to.x - a.x, to.z - a.z)
    const len = Math.min(d, speed * dt)
    for (const turn of [0, 0.5, -0.5, 1, -1, 1.57, -1.57]) {
      const h = want + turn
      const nx = a.x + Math.sin(h) * len
      const nz = a.z + Math.cos(h) * len
      // Into an obstacle is refused; out of one (pushed in, or something grew round it) never is.
      const ok = (free(this.habitat, nx, nz, a.size) || !free(this.habitat, a.x, a.z, a.size)) && (!this.blocked(nx, nz, a.size, a.index) || this.blocked(a.x, a.z, a.size, a.index))
      if (!ok) continue
      a.x = nx
      a.z = nz
      a.speed = speed
      this.turnTo(a, h, dt)
      return false
    }
    a.speed = 0
    // Wedged: a wander gives up; a pursuit tries again next step.
    return a.state === 'wander'
  }

  /**
   * What has grown is in the way too — its feet, or its stem — and so is a meeting under way: the
   * others keep clear of the space between two creatures growing something (at first one walked
   * straight through a column as it grew).
   */
  private blocked(x: number, z: number, pad: number, self = -1): boolean {
    for (const st of this.structures) {
      if (st.grown < 0.3) continue
      const feet = st.kind === 'bridge' || st.kind === 'arch' ? [st.a, st.b] : [st.mid]
      const r = st.kind === 'bridge' || st.kind === 'arch' ? 0.22 : 0.32
      for (const f of feet) if (Math.hypot(x - f.x, z - f.z) < r + pad) return true
    }
    for (const e of this.events) {
      if (e.a === self || e.b === self || e.phase === 'aftermath') continue
      if (Math.hypot(x - e.structure.mid.x, z - e.structure.mid.z) < 0.75 + pad) return true
    }
    return false
  }

  private turnTo(a: Agent, h: number, dt: number) {
    let d = h - a.heading
    d = Math.atan2(Math.sin(d), Math.cos(d))
    a.heading += d * Math.min(1, dt * 8)
  }

  private face(a: Agent, p: Point, dt: number) {
    this.turnTo(a, Math.atan2(p.x - a.x, p.z - a.z), dt)
    a.focus = p
  }

  /** Nobody stands inside anybody: overlaps are pushed apart, half each. */
  private separate() {
    for (let i = 0; i < this.agents.length; i++)
      for (let j = i + 1; j < this.agents.length; j++) {
        const a = this.agents[i]
        const b = this.agents[j]
        const d = dist(a, b)
        const min = (a.size + b.size) * 0.9
        if (d >= min || d < 1e-6) continue
        const push = (min - d) / 2
        const ux = (a.x - b.x) / d
        const uz = (a.z - b.z) / d
        if (free(this.habitat, a.x + ux * push, a.z + uz * push, a.size)) {
          a.x += ux * push
          a.z += uz * push
        }
        if (free(this.habitat, b.x - ux * push, b.z - uz * push, b.size)) {
          b.x -= ux * push
          b.z -= uz * push
        }
      }
  }

  // --- camouflage ---

  private guise(a: Agent, dt: number, s: LifeSettings) {
    const g = a.guise
    g.since += dt
    g.zone = zoneAt(this.habitat, a.x, a.z)
    const still = a.speed < 0.02 && (a.state === 'rest' || a.state === 'inspect' || (a.state === 'idle' && a.age > 2.5))
    switch (g.state) {
      case 'normal':
        g.level = 0
        if (s.camouflage && still && a.rng() < hideChance(a.traits) * (a.state === 'rest' ? 1.5 : 1) * dt) this.hide(a)
        break
      case 'hiding':
        g.level = Math.min(1, g.since / HIDE_SECONDS)
        if (!s.camouflage || !still) this.reveal(a)
        else if (g.level >= 1) {
          g.state = 'camouflaged'
          g.since = 0
        }
        break
      case 'camouflaged':
        g.level = 1
        if (!s.camouflage || !still || g.since > g.hold) this.reveal(a)
        break
      case 'revealing':
        g.level = Math.max(0, g.level - dt / REVEAL_SECONDS)
        if (g.level <= 0) {
          g.state = 'normal'
          g.since = 0
        }
        break
    }
  }

  /** Starts hiding: as long as its playfulness allows — 3 s for the most playful, about 16 for the least. */
  hide(a: Agent) {
    const g = a.guise
    if (g.state === 'hiding' || g.state === 'camouflaged') return
    g.state = 'hiding'
    g.since = 0
    g.hold = 3 + 13 * (1 - a.traits.playfulness) * (0.7 + 0.6 * a.rng())
  }

  /** Out of hiding, with a little shake. */
  reveal(a: Agent) {
    const g = a.guise
    if (g.state === 'normal' || g.state === 'revealing') return
    g.state = 'revealing'
    g.since = 0
    a.cue = { kind: 'pop', at: this.clock }
  }

  // --- play ---

  private freeFor(a: Agent, states: LifeState[]): boolean {
    if (!states.includes(a.state) || a.cooldown > 0 || a.partner >= 0) return false
    // Hidden, only a playful one comes out to play.
    return a.guise.state === 'normal' || a.guise.state === 'revealing' || a.traits.playfulness > 0.6
  }

  private notice(dt: number, s: LifeSettings) {
    for (const a of this.agents) {
      if (!this.freeFor(a, ['idle', 'wander'])) continue
      const want = s.frequency * 0.3 * appetite(a.traits)
      if (want <= 0) continue
      for (const b of this.agents) {
        if (b === a || !this.freeFor(b, ['idle', 'wander', 'rest']) || dist(a, b) > s.radius) continue
        // A camouflaged one is noticed a quarter as often: that is what hiding is for.
        const seen = b.guise.level > 0.5 ? 0.25 : 1
        if (a.rng() >= want * seen * dt) continue
        this.approach(a, b)
        break
      }
    }
  }

  private approach(a: Agent, b: Agent) {
    this.reveal(a)
    this.enter(a, 'approach', `Noticed ${b.name}, and went over`)
    a.partner = b.index
    a.cue = { kind: 'notice', at: this.clock }
    this.enter(b, 'inspect', `${a.name} is coming over`)
    b.partner = a.index
    b.timer = 9
    b.speed = 0
    b.focus = a
    b.cue = { kind: 'notice', at: this.clock }
    // Time enough to walk there and round something on the way: at first a flat 8 s, and 17 of 20
    // approaches gave up — at a walk of about 0.35 units a second, 3 units takes most of that.
    const limit = 3 + (1.8 * dist(a, b)) / (a.dem.walkSpeed * APPROACH_PACE)
    this.pursuits.push({ motive: 'play', chaser: a, quarry: b, phase: 'approach', clock: 0, retarget: 0, pause: 0, sinceTag: 9, limit })
    this.stats.noticed++
    this.note(`${a.name} noticed ${b.name}`, 'play')
  }

  private advance(p: Pursuit, dt: number, s: LifeSettings) {
    p.clock += dt
    p.sinceTag += dt
    const style = MOTIVES[p.motive]
    const { chaser: a, quarry: b } = p
    if (!s.chase) return this.endPursuit(p, 'Play was switched off', false)
    if (p.phase === 'approach') {
      b.focus = a
      if (this.step(a, b, a.dem.walkSpeed * APPROACH_PACE, dt, a.size + b.size + NEAR)) {
        if (b.rng() < willing(b.traits)) {
          p.phase = 'chase'
          p.clock = 0
          this.enter(b, 'flee', `Ran off from ${a.name}: playing`)
          this.enter(a, 'chase', `${b.name} ran off: after it!`)
          a.partner = b.index
          b.partner = a.index
          b.cue = { kind: 'tag', at: this.clock }
          this.run(p)
          this.stats.played++
          this.note(`${b.name} ran off — ${a.name} gives chase`, 'play')
        } else {
          this.enter(a, 'inspect', `${b.name} didn’t want to play`)
          a.timer = 1.2 + a.rng()
          a.focus = { x: b.x, z: b.z }
          b.timer = 1 + b.rng()
          if (b.traits.caution > 0.55) this.hide(b)
          a.cooldown = b.cooldown = 15
          this.stats.declined++
          this.note(`${b.name} didn’t want to play${b.traits.caution > 0.55 ? ', and hid' : ''}`, 'play')
          const pa = a
          const pb = b
          pa.partner = pb.partner = -1
          // An approach that ends in a meeting may still grow something, more rarely.
          if (s.growth && this.rng() < 0.2) this.meet(pa, pb, false, 'They met')
        }
      } else if (p.clock > p.limit) this.endPursuit(p, 'Took too long getting there', false)
      return
    }
    // The chase.
    a.pace = s.pace
    b.pace = s.pace * style.quarryPace
    if (p.clock > s.duration) return this.endPursuit(p, 'Played enough', true, s)
    if (style.tag && p.sinceTag > 2 && dist(a, b) < a.size + b.size + CATCH) {
      p.chaser = b
      p.quarry = a
      p.sinceTag = 0
      this.enter(a, 'flee', `Tagged ${b.name}: now it runs`)
      this.enter(b, 'chase', `Tagged by ${a.name}: now it chases`)
      a.partner = b.index
      b.partner = a.index
      a.cue = b.cue = { kind: 'tag', at: this.clock }
      this.run(p)
      this.stats.tags++
      this.note(`${a.name} tagged ${b.name}`, 'play')
      return
    }
    const chaser = p.chaser
    const quarry = p.quarry
    chaser.focus = quarry
    // The newly tagged one gives a head start, watching.
    if (p.sinceTag < 0.7) {
      chaser.speed = 0
      this.face(chaser, quarry, dt)
    } else this.step(chaser, quarry, chaser.dem.walkSpeed * chaser.pace, dt, chaser.size + quarry.size)
    // The one pursued runs, stops at the end of each run to look back, runs on.
    if (quarry.target && !this.step(quarry, quarry.target, quarry.dem.walkSpeed * quarry.pace, dt)) quarry.focus = null
    else {
      quarry.target = null
      quarry.speed = 0
      if (p.pause <= 0) p.pause = style.lookBack[0] + (style.lookBack[1] - style.lookBack[0]) * quarry.rng()
      this.face(quarry, chaser, dt)
      p.pause -= dt
      if (p.pause <= 0) this.run(p)
    }
  }

  /** The one pursued picks somewhere to run: away from the chaser, not too far. */
  private run(p: Pursuit) {
    const q = p.quarry
    const c = p.chaser
    const style = MOTIVES[p.motive]
    let best: Point | null = null
    let bestScore = -Infinity
    for (let k = 0; k < 14; k++) {
      const ang = q.rng() * Math.PI * 2
      const d = style.run[0] + (style.run[1] - style.run[0]) * q.rng()
      const t = { x: q.x + Math.sin(ang) * d, z: q.z + Math.cos(ang) * d }
      if (!free(this.habitat, t.x, t.z, q.size + 0.1)) continue
      const score = dist(t, c) + q.rng() * 0.5
      if (score > bestScore) {
        bestScore = score
        best = t
      }
    }
    q.target = best
    p.pause = 0
  }

  private endPursuit(p: Pursuit, why: string, played: boolean, s?: LifeSettings) {
    const { chaser: a, quarry: b } = p
    p.chaser.partner = -1
    p.quarry.partner = -1
    for (const x of [a, b]) {
      x.cooldown = played ? 25 : 12
      x.focus = null
      x.target = null
      x.speed = 0
    }
    if (played) {
      this.playedWith.set(a.index, { with: b.index, at: this.clock })
      this.playedWith.set(b.index, { with: a.index, at: this.clock })
    }
    // A chase that ends brings them together: most often, something grows where they meet.
    if (played && s?.growth && this.rng() < MOTIVES[p.motive].grows && this.meet(a, b, true, 'The chase ended where they met')) return
    for (const x of [a, b]) {
      this.enter(x, 'idle', why)
      x.timer = 1
      // A hop to end on.
      if (played) x.cue = { kind: 'tag', at: this.clock }
    }
  }

  /** Two wanderers passing close: a small chance something grows (once a pair, every 30 s). */
  private bump(s: LifeSettings) {
    if (!s.growth) return
    for (let i = 0; i < this.agents.length; i++)
      for (let j = i + 1; j < this.agents.length; j++) {
        const a = this.agents[i]
        const b = this.agents[j]
        if (dist(a, b) > a.size + b.size + 0.15) continue
        if (!((a.state === 'wander' || a.state === 'idle') && (b.state === 'wander' || b.state === 'idle'))) continue
        const key = `${i}:${j}`
        if ((this.bumps.get(key) ?? -99) > this.clock - 30) continue
        this.bumps.set(key, this.clock)
        if (this.rng() < 0.12) this.meet(a, b, false, 'They bumped into each other')
      }
  }

  /**
   * Makes the two nearest free creatures meet, now: the debug trigger. `kind` forces what grows
   * (for authoring); without it, what grows is decided as for any meeting.
   */
  trigger(kind: Kind | null = null): boolean {
    const ready = (x: Agent) => (x.state === 'idle' || x.state === 'wander' || x.state === 'rest' || x.state === 'inspect') && x.partner < 0
    const pairs: [Agent, Agent, number][] = []
    for (const a of this.agents) for (const b of this.agents) if (a.index < b.index && ready(a) && ready(b)) pairs.push([a, b, dist(a, b)])
    pairs.sort((p, q) => p[2] - q[2])
    // The nearest pair with room to grow something; at first only the nearest was tried, and next to
    // what had already grown it often had none.
    for (const [a, b] of pairs) {
      this.growthCooldown = 0
      if (this.meet(a, b, this.playmates(a, b), 'Made to meet (the trigger)', kind)) return true
    }
    return false
  }

  private playmates(a: Agent, b: Agent) {
    const x = this.playedWith.get(a.index)
    return !!x && x.with === b.index && this.clock - x.at < 25
  }

  // --- meetings and growth ---

  /**
   * Two meet: if there is room, a growth event begins. Where it grows is between them, moved
   * toward the middle of the habitat until it is clear of the wall, the planters and anything
   * already grown. What grows depends on how they came together and where.
   */
  private meet(a: Agent, b: Agent, played: boolean, why: string, forced: Kind | null = null): boolean {
    if (this.growthCooldown > 0 || this.events.some((e) => e.a === a.index || e.b === a.index || e.a === b.index || e.b === b.index)) return false
    this.stats.meetings++
    let mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
    let axis = Math.atan2(b.x - a.x, b.z - a.z)
    if (!Number.isFinite(axis)) axis = 0
    const zone = zoneAt(this.habitat, mid.x, mid.z)
    const kind: Kind = forced ?? (played ? (zone === 'flowers' || zone === 'moss' ? 'arch' : 'bridge') : zone === 'meadow' || zone === 'moss' ? 'column' : 'pod')
    const half = kind === 'bridge' ? 0.95 : kind === 'arch' ? 0.75 : 0.65
    const fits = (m: { x: number; z: number }) => {
      const ends = [
        { x: m.x - Math.sin(axis) * half, z: m.z - Math.cos(axis) * half },
        { x: m.x + Math.sin(axis) * half, z: m.z + Math.cos(axis) * half },
      ]
      return free(this.habitat, m.x, m.z, 0.45) && ends.every((e) => free(this.habitat, e.x, e.z, a.size)) && this.structures.every((st) => st.fading || dist(st.mid, m) > SPACING)
    }
    let ok = fits(mid)
    for (let k = 1; k <= 6 && !ok; k++) {
      const m = { x: mid.x * (1 - k * 0.15), z: mid.z * (1 - k * 0.15) }
      for (const turn of [0, 0.8, -0.8]) {
        const ax = axis + turn
        const ends = [
          { x: m.x - Math.sin(ax) * half, z: m.z - Math.cos(ax) * half },
          { x: m.x + Math.sin(ax) * half, z: m.z + Math.cos(ax) * half },
        ]
        if (free(this.habitat, m.x, m.z, 0.45) && ends.every((e) => free(this.habitat, e.x, e.z, a.size)) && this.structures.every((st) => st.fading || dist(st.mid, m) > SPACING)) {
          mid = m
          axis = ax
          ok = true
          break
        }
      }
    }
    if (!ok) {
      this.stats.noRoom++
      this.note(`${a.name} and ${b.name} met — no room to grow here`, 'growth')
      return false
    }
    const ends: [Point, Point] = [
      { x: mid.x - Math.sin(axis) * half, z: mid.z - Math.cos(axis) * half },
      { x: mid.x + Math.sin(axis) * half, z: mid.z + Math.cos(axis) * half },
    ]
    // They stand just beyond the ends, so what grows from their feet doesn't grow round them.
    const out = (half + 0.35) / half
    const anchors: [Point, Point] = [
      { x: mid.x + (ends[0].x - mid.x) * out, z: mid.z + (ends[0].z - mid.z) * out },
      { x: mid.x + (ends[1].x - mid.x) * out, z: mid.z + (ends[1].z - mid.z) * out },
    ]
    // For a pod or column the creatures stand either side; it grows from the ground between.
    const two = kind === 'bridge' || kind === 'arch'
    const structure: Structure = { id: this.nextId++, kind, a: two ? ends[0] : mid, b: two ? ends[1] : mid, mid, seed: Math.floor(this.rng() * 1e6), palettes: [a.palette, b.palette], grown: 0, settled: -1, fading: false }
    // Crowded: the oldest returns to the ground to make room.
    const standing = this.structures.filter((st) => !st.fading)
    if (standing.length >= MAX_STRUCTURES) standing[0].fading = true
    this.structures.push(structure)
    const flavour: Flavour = played ? 'shared' : 'quiet'
    const e: GrowthEvent = { id: structure.id, a: a.index, b: b.index, phase: 'anticipation', t: 0, anchors, structure, flavour, why: `${why}; ${played ? 'they had been playing' : 'a quiet meeting'}, on ${zone}` }
    this.events.push(e)
    for (const x of [a, b]) {
      this.reveal(x)
      x.target = null
      this.enter(x, 'meet', why)
      x.cue = { kind: 'notice', at: this.clock }
    }
    a.partner = b.index
    b.partner = a.index
    this.growthCooldown = 6
    this.note(`${a.name} and ${b.name} met: a ${KIND_NAMES[kind]} begins (${played ? 'after playing' : 'a quiet meeting'})`, 'growth')
    return true
  }

  private advanceEvent(e: GrowthEvent, dt: number) {
    e.t += dt
    const a = this.agents[e.a]
    const b = this.agents[e.b]
    if (!a || !b) return
    const st = e.structure
    switch (e.phase) {
      case 'anticipation':
        // They step apart to their ends and turn to face each other.
        for (const [x, at, other] of [
          [a, e.anchors[0], e.anchors[1]],
          [b, e.anchors[1], e.anchors[0]],
        ] as [Agent, Point, Point][]) {
          if (this.step(x, at, x.dem.walkSpeed * 1.2, dt, 0.05)) this.face(x, other, dt)
          x.focus = st.mid
        }
        if (e.t >= PHASE_SECONDS.anticipation) this.phase(e, 'contact')
        break
      case 'contact':
        a.speed = b.speed = 0
        if (e.t >= PHASE_SECONDS.contact) this.phase(e, 'emergence')
        break
      case 'emergence': {
        const u = Math.min(1, e.t / PHASE_SECONDS.emergence)
        st.grown = u
        a.focus = b.focus = st.mid
        if (u >= 1) {
          st.settled = 0
          this.phase(e, 'aftermath')
          this.stats.grown++
          for (const x of [a, b]) {
            this.enter(x, 'celebrate', `The ${KIND_NAMES[st.kind]} grew`)
            x.timer = PHASE_SECONDS.aftermath
            x.partner = -1
          }
        }
        break
      }
      case 'aftermath':
        if (e.t >= PHASE_SECONDS.aftermath) {
          this.events.splice(this.events.indexOf(e), 1)
          for (const x of [a, b]) x.cooldown = Math.max(x.cooldown, 8)
        }
        break
    }
  }

  private phase(e: GrowthEvent, p: Phase) {
    e.phase = p
    e.t = 0
    const name = KIND_NAMES[e.structure.kind]
    this.note(p === 'contact' ? `Contact: the ${name} begins` : p === 'emergence' ? `Emergence: the ${name} grows from ${e.structure.kind === 'bridge' || e.structure.kind === 'arch' ? 'both sides' : 'the ground'}` : `Aftermath: the ${name} settles`, 'growth')
  }
}
