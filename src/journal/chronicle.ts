import type { BuildGame } from '../build/game'
import { KIND_TITLES, type Living } from '../build/living'
import { Town } from '../build/town'
import { seasonAt } from '../game/seasons'
import { standingOn, type Inhabitant } from '../inhabitants/agent'
import type { NavGraph } from '../inhabitants/nav'
import { onNetwork, rescueStatus } from '../inhabitants/rescue'
import { JOURNAL_VERSION, type EventType, type WorldEvent } from './model'
import { residentName } from './names'

/**
 * Watches a world and says what happened in it — the one source of the
 * journal's events (model.ts). It reads only what the simulation already
 * tracks: the game's goal (`goalComplete`), its step and seasons, its living
 * structures (each with the plants that met and where), its rescues (their
 * status read off the world, rescue.ts), and where each inhabitant stands on
 * the walkable graph. Nothing is inferred from pictures.
 *
 * Each event has a deterministic key, so it is recorded once per world however
 * often it is observed, and a world that is reopened carries on from the keys
 * it already has (`seen`). Opening a world, `prime` records what is already
 * there — the structures standing, the seasons passed — quietly: real, but not
 * seen happening, so nothing is suggested for them.
 *
 * The per-inhabitant memories are a small set of firsts — the first time
 * walking onto each kind of structure, the first crossing from one building to
 * another, the first time on a building other than its own, a rescue, its
 * waking — never every step or decision.
 */
export class Chronicle {
  world: string
  private seen: Set<string>
  /** Per inhabitant: the building it started on, the last building it stood on, and the structure it crossed since. */
  private walk = new Map<number, { first: number; last: number; via: number }>()
  private wasGoal = false
  private seasonIndex = -1

  constructor(world: string, seen: Iterable<string> = []) {
    this.world = world
    this.seen = new Set(seen)
  }

  /**
   * The same world under a new key — its first save gives it one. Everything it has seen stays
   * seen and it isn't primed again: priming would record as "already there" whatever happened
   * while the move was under way.
   */
  rename(world: string) {
    this.world = world
  }

  /** Keys the journal already holds for this world, learnt after the chronicle started: seen from now on. */
  adopt(keys: Iterable<string>) {
    for (const k of keys) this.seen.add(k)
  }

  has(key: string): boolean {
    return this.seen.has(key)
  }

  private event(game: BuildGame, key: string, type: EventType, extra: Partial<WorldEvent> = {}): WorldEvent | null {
    if (this.seen.has(key)) return null
    this.seen.add(key)
    // When it happened: the step given (a structure's formation), else now — and its season from that step.
    const step = extra.step ?? game.sim.step
    const s = seasonAt(step)
    return { id: `${this.world}|${key}`, world: this.world, key, type, season: s.season.name, year: s.year, at: Date.now(), postcards: [], v: JOURNAL_VERSION, ...extra, step }
  }

  private structureEvents(game: BuildGame, l: Living, quiet: boolean): WorldEvent[] {
    const out: WorldEvent[] = []
    const formation = {
      combo: l.combo,
      born: l.born,
      node: [l.node[0], l.node[1], l.node[2]] as [number, number, number],
      from: l.ends.from,
      to: l.ends.to,
      // Joins two buildings: it reaches a block of a different building than the one it grew from.
      joins: !!l.ends.to && game.town.masses()[townIndex(l.ends.to)] !== game.town.masses()[townIndex(l.ends.from)],
    }
    const inst = this.event(game, `structure:${l.id}`, 'structure', { structure: l.id, kind: l.kind, formation, quiet, step: l.born })
    if (inst) out.push(inst)
    const kind = this.event(game, `discovery:${l.kind}`, 'discovery', { structure: l.id, kind: l.kind, formation, quiet, step: l.born })
    if (kind) out.push(kind)
    return out
  }

  /**
   * On opening a world: what is already there, recorded quietly. The structures
   * standing (each with its formation step — when it actually formed); the
   * goal, if already met; the seasons already passed; where each inhabitant is.
   */
  prime(game: BuildGame, agents: Inhabitant[] = [], nav: NavGraph | null = null): WorldEvent[] {
    const out: WorldEvent[] = []
    for (const l of game.living) out.push(...this.structureEvents(game, l, true))
    this.wasGoal = game.goalComplete
    if (this.wasGoal) {
      const e = this.event(game, 'connection', 'connection', { quiet: true })
      if (e) out.push(e)
    }
    // Already awake (or arrived) when the world was opened: real, but not seen happening.
    out.push(...this.wakings(game, true))
    out.push(...this.settlings(game, true))
    const s = seasonAt(game.sim.step)
    this.seasonIndex = s.index
    // Seasons already reached (the first year's, up to now) count as seen, quietly — not recorded:
    // when it first happened isn't known. So a world reopened in autumn won't announce its first autumn.
    const reached = s.year > 1 ? 4 : s.index + 1
    for (let k = 0; k < reached; k++) this.seen.add(`season:${k}`)
    this.walk.clear()
    if (nav) for (const a of agents) this.track(a, nav)
    return out
  }

  /** Where an inhabitant is, without recording anything: its starting building, on first sight. */
  private track(a: Inhabitant, nav: NavGraph) {
    if (a.cell < 0 || this.walk.has(a.id)) return
    const s = standingOn(a, nav)
    this.walk.set(a.id, { first: s.mass, last: s.mass, via: -1 })
  }

  /** The residents awake and not yet recorded: one event each, and the world's first waking. */
  private wakings(game: BuildGame, quiet: boolean): WorldEvent[] {
    const out: WorldEvent[] = []
    for (const r of [...game.residents].sort((a, b) => (a.awakenedAt ?? 0) - (b.awakenedAt ?? 0) || a.id - b.id)) {
      // A settler didn't wake: it arrived (`settlings`).
      if (r.awakenedAt === null || r.origin === 'settler') continue
      const extra: Partial<WorldEvent> = { inhabitant: r.id, name: residentName(game, r.id), home: r.home, nest: r.nest.id, step: r.awakenedAt, quiet }
      const own = this.event(game, `inh:${r.id}:awakened`, 'inhabitant_awakened', extra)
      if (own) out.push(own)
      const first = this.event(game, 'first-awakening', 'inhabitant_awakened', extra)
      if (first) out.push(first)
    }
    return out
  }

  /**
   * The settlers out of their pods and not yet recorded: one event each — keyed by its number, so a
   * rename later doesn't make it new, and a reopened world doesn't replay it — and the world's first.
   */
  private settlings(game: BuildGame, quiet: boolean): WorldEvent[] {
    const out: WorldEvent[] = []
    for (const r of [...game.residents].sort((a, b) => (a.awakenedAt ?? 0) - (b.awakenedAt ?? 0) || a.id - b.id)) {
      if (r.origin !== 'settler' || r.awakenedAt === null) continue
      const extra: Partial<WorldEvent> = { inhabitant: r.id, name: residentName(game, r.id), home: r.home, nest: r.nest.id, step: r.awakenedAt, quiet }
      const own = this.event(game, `inh:${r.id}:settled`, 'inhabitant_settled', extra)
      if (own) out.push(own)
      const first = this.event(game, 'first-settlement', 'inhabitant_settled', extra)
      if (first) out.push(first)
    }
    return out
  }

  /** What happened since the last look. Cheap: a handful of inhabitants and structures. */
  observe(game: BuildGame, agents: Inhabitant[], nav: NavGraph | null): WorldEvent[] {
    const out: WorldEvent[] = []
    const push = (e: WorldEvent | null) => e && out.push(e)

    // The goal: the two main buildings joined.
    if (game.goalComplete && !this.wasGoal) {
      const joining = game.living.filter((l) => l.matured && l.ends.to).map((l) => l.id)
      push(this.event(game, 'connection', 'connection', { structure: joining[0] }))
    }
    this.wasGoal = game.goalComplete

    // A season reached for the first time.
    const s = seasonAt(game.sim.step)
    if (s.index !== this.seasonIndex) {
      this.seasonIndex = s.index
      if (s.index !== 0 || s.year > 1) push(this.event(game, `season:${s.index}`, 'season'))
    }

    // Structures: every new one, and the first of each kind.
    for (const l of game.living) if (!this.seen.has(`structure:${l.id}`)) out.push(...this.structureEvents(game, l, false))

    // Rescues that have joined.
    if (nav && game.rescues.length) {
      const net = onNetwork(game, nav)
      for (const r of game.rescues) {
        if (this.seen.has(`rescue:${r.id}`)) continue
        if (rescueStatus(game, nav, r, net).state !== 'connected') continue
        push(this.event(game, `rescue:${r.id}`, 'rescue', { inhabitant: r.inhabitant, name: residentName(game, r.inhabitant) }))
      }
    }

    // Wakings: each inhabitant's once, dated by the step it finished waking (homes.ts), and the world's first.
    for (const e of this.wakings(game, false)) push(e)
    // Settlings: each newcomer's once, when it is out of its pod (settlement.ts), and the world's first.
    for (const e of this.settlings(game, false)) push(e)

    // Each inhabitant's firsts.
    if (nav) {
      for (const a of agents) {
        if (a.cell < 0 || a.cell >= nav.building.count) continue
        const on = standingOn(a, nav)
        const name = residentName(game, a.id)
        // First seen: where it is now. Possibly on a structure, not a building — then its first
        // building is the first one it steps onto. (Waiting for a building before tracking at all,
        // as this first did, lost every visit by an inhabitant that spawned on a bridge.)
        let w = this.walk.get(a.id)
        if (!w) this.walk.set(a.id, (w = { first: on.mass, last: on.mass, via: -1 }))
        if (w.first < 0 && on.mass >= 0) w.first = w.last = on.mass
        if (on.structure >= 0) {
          w.via = on.structure
          const l = game.living.find((x) => x.id === on.structure)
          if (l) push(this.event(game, `inh:${a.id}:visit:${l.kind}`, 'visit', { inhabitant: a.id, name, structure: l.id, kind: l.kind }))
        } else if (on.mass >= 0 && on.mass !== w.last) {
          // From one building to another: across a structure, if it walked one since.
          if (w.via >= 0) {
            const l = game.living.find((x) => x.id === w!.via)
            push(this.event(game, `inh:${a.id}:cross`, 'crossing', { inhabitant: a.id, name, structure: w.via, kind: l?.kind }))
            // The world's first crossing, by anyone: the one worth a postcard.
            push(this.event(game, 'first-crossing', 'crossing', { inhabitant: a.id, name, structure: w.via, kind: l?.kind }))
          }
          if (on.mass !== w.first) push(this.event(game, `inh:${a.id}:reach`, 'reach', { inhabitant: a.id, name }))
          w.last = on.mass
          w.via = -1
        }
      }
    }
    return out
  }
}

const townIndex = ([x, y, z]: [number, number, number]) => Town.index(x, y, z)

/** Whether an event is worth suggesting a postcard for: the world's milestones, not every inhabitant's first. */
export function suggestible(e: WorldEvent): boolean {
  if (e.quiet) return false
  return e.type === 'connection' || e.type === 'season' || e.type === 'discovery' || e.type === 'rescue' || (e.type === 'crossing' && e.key === 'first-crossing') || e.key === 'first-awakening' || e.key === 'first-settlement'
}

/** A title and caption for an event, from authored templates and its own data. Editable afterwards. */
export function eventCaption(e: WorldEvent): { title: string; caption: string } {
  const kind = e.kind ? KIND_TITLES[e.kind].toLowerCase() : 'structure'
  switch (e.type) {
    case 'connection':
      return { title: 'They’re holding hands!', caption: `The buildings, joined at last — ${e.season}, Year ${e.year}.` }
    case 'season':
      return { title: `Our first ${e.season.toLowerCase()}`, caption: `Year ${e.year}: the world turns ${e.season === 'Autumn' ? 'golden' : e.season === 'Winter' ? 'quiet and cold' : 'warm and green'}.` }
    case 'discovery':
      return { title: 'Something new is growing!', caption: `A ${kind}, the first in this world.` }
    case 'crossing':
      return { title: `${e.name} made it across!`, caption: `Over the ${kind}, from one building to the other.` }
    case 'rescue':
      return { title: 'A little help goes a long way.', caption: `${e.name} walked home over the Spreader it was given.` }
    case 'inhabitant_awakened':
      return { title: `${e.name} woke up!`, caption: 'Out of its nest, and into the green.' }
    case 'inhabitant_settled':
      return { title: 'Someone new has moved in!', caption: `${e.name} found a home in your world.` }
    default:
      return { title: 'A moment worth remembering', caption: '' }
  }
}
