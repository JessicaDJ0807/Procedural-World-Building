import type { BuildGame } from '../build/game'
import { navFromGame, type NavGraph } from './nav'
import { rehome, step, type Inhabitant } from './agent'
import { WAKE_GAP, advanceWaking, beginWaking, dormantAgent, finishWaking, habitat, placeAwake, type Habitat } from './homes'
import { settle } from './space'
import { bodyFor } from './inhabitantMesh'
import type { Conditions } from './mind'
import { seasonAt, seasonWeights } from '../game/seasons'

/**
 * The inhabitants of a game: Play's and the Lab's. Reads the game, and writes
 * one thing to it — the step each resident wakes (`game.residents`), which is
 * the world's to keep.
 *
 * - **They live there from the start.** A world's inhabitants are its
 *   residents (homes.ts): two to each of the scenario's buildings, asleep in
 *   nests on its walls. They used to arrive with the green — one for every 120
 *   walkable cells, on a random cell — out of nowhere; now the green wakes them.
 * - **Waking.** Each time the graph is rebuilt, a sleeper whose nest has a
 *   habitat round it (homes.ts' `habitat`: mature leaves near, a walkable cell
 *   to step out onto with room for its body, on a region worth exploring)
 *   starts waking — one at a time, WAKE_GAP apart — and after the few seconds
 *   of its animation is on the graph, idle, for the mind to take over.
 * - **The graph follows the world.** It is rebuilt when the building is
 *   (an edit, a structure maturing) and as growth spreads or withers — every
 *   10 growth steps, at most twice a second. Building one takes 1–2 ms on a
 *   small town.
 * - **A new world, its own inhabitants.** Restart, New world and loading a
 *   world replace the world (`game.epoch`), and the inhabitants with it. Who
 *   they are — name, coat, nature, home, nest, awake or not — comes from the
 *   world and is the same every load; where an awake one stands and its needs
 *   aren't saved, so a loaded one starts again by its nest, rested.
 * - **What they feel** is the game's own weather: its rain, its warmth, and —
 *   where the seasons run (Play, not the Lab) — how much of summer is in the
 *   air (`conditions`).
 */

const GROWTH_STEPS = 10
const REBUILD_SECONDS = 0.5

export class Population {
  nav: NavGraph | null = null
  agents: Inhabitant[] = []
  private navStep = -Infinity
  private navRevision = -1
  private sinceRebuild = Infinity
  private epoch = -1
  /** Seconds since the last one started waking. */
  private sinceWake = Infinity
  /** Each sleeper's habitat at the last look, by id: for the nests' words and the inspector. */
  habitats = new Map<number, Habitat>()
  /** How many times the graph has been rebuilt, for the inspector. */
  rebuilds = 0

  /** The conditions the inhabitants last felt: for the inspector. */
  conditions: Conditions = { rain: 0.55, warmth: 1, heat: 0, season: '' }

  /** What the world is like for them now. `seasons`: the year turns (Play); otherwise its weather holds (the Lab). */
  static conditionsOf(game: BuildGame, seasons: boolean): Conditions {
    return {
      rain: game.env.rain,
      warmth: game.warmth,
      heat: seasons ? seasonWeights(game.sim.step)[1] : 0,
      season: seasons ? seasonAt(game.sim.step).season.name : '',
    }
  }

  /** The ones awake: the only ones the state machine runs, and the only bodies that take up room. */
  get awake(): Inhabitant[] {
    return this.agents.filter((a) => a.life === 'awake')
  }

  update(game: BuildGame, dt: number, seasons = false) {
    if (game.epoch !== this.epoch) {
      this.epoch = game.epoch
      this.nav = null
      this.habitats.clear()
      this.sinceWake = Infinity
      // Everyone the world has, asleep in their nests; the awake ones are put on the green once there is a graph.
      this.agents = game.residents.map((r) => {
        const a = dormantAgent(r, game.seed, game.epoch)
        if (a.look) a.body = bodyFor(a.look)
        if (r.awakenedAt !== null) a.life = 'awake'
        return a
      })
      this.placed = false
    }
    this.sinceRebuild += dt
    this.sinceWake += dt
    const changed = !this.nav || this.nav.building !== game.building || game.revision !== this.navRevision
    const grew = game.sim.step - this.navStep >= GROWTH_STEPS
    if ((changed || grew) && this.sinceRebuild >= REBUILD_SECONDS) {
      const rebuilt = !this.nav || this.nav.building !== game.building
      this.nav = navFromGame(game)
      this.navStep = game.sim.step
      this.navRevision = game.revision
      this.sinceRebuild = 0
      this.rebuilds++
      // The nests may have moved with the town (homes.ts' carryResidents): every agent keeps its record's.
      for (const a of this.agents) a.nest = game.residents.find((r) => r.id === a.id)?.nest ?? a.nest
      if (!this.placed) this.place(game)
      // New cells (a rebuilt building) or changed walkability: every awake inhabitant finds its footing again.
      for (const a of this.awake) if (rebuilt || a.cell < 0 || !this.nav.walkable[a.cell] || (a.next >= 0 && !this.nav.walkable[a.next])) rehome(a, this.nav)
      this.wakeOne(game)
    }
    const nav = this.nav
    if (!nav) return
    // One held back by the gap between wakers: looked at again once the gap has passed — not only at
    // the next rebuild, which a paused world never has.
    if (this.held && this.sinceWake >= WAKE_GAP) this.wakeOne(game)
    this.conditions = Population.conditionsOf(game, seasons)
    // Waking: the animation's few seconds, then on the graph.
    for (const a of this.agents) {
      if (a.life !== 'waking') continue
      if (advanceWaking(a, nav, dt)) {
        finishWaking(a, nav)
        const r = game.residents.find((x) => x.id === a.id)
        if (r) r.awakenedAt = game.sim.step
      }
    }
    const awake = this.awake
    for (const a of awake) {
      a.crowd = awake
      step(a, nav, dt, this.conditions)
    }
    // Room for their bodies: apart from each other and out of the walls (space.ts).
    settle(awake, nav, dt)
  }

  /** Whether the awake residents of a world just opened have been put on the green. */
  private placed = false

  /**
   * A world just opened: its awake residents onto the green by their nests. A world saved before
   * homes (`residentsInferred`): whoever's nest already has a habitat round it was out and about
   * already — awake at once, no animation, dated now — and the rest sleep until the green reaches them.
   */
  private place(game: BuildGame) {
    const nav = this.nav!
    const taken = () => this.agents.filter((x) => x.life === 'awake' && x.cell >= 0).map((x) => x.pos)
    for (const a of this.agents) if (a.life === 'awake') placeAwake(a, nav, game, taken())
    if (game.residentsInferred) {
      for (const a of this.agents) {
        if (a.life !== 'dormant') continue
        if (!habitat(game, nav, a.nest!, taken()).ready) continue
        placeAwake(a, nav, game, taken())
        const r = game.residents.find((x) => x.id === a.id)
        if (r) r.awakenedAt = game.sim.step
      }
      game.residentsInferred = false
    }
    this.placed = true
  }

  /** A sleeper's nest was ready, but another had just started waking. */
  private held = false

  /** Looks at every sleeper's nest; starts the first that can wake, if none started waking too recently. */
  private wakeOne(game: BuildGame) {
    const nav = this.nav!
    this.held = false
    // Where everyone else is, or is stepping out to: a sleeper won't step out on top of them.
    const others = this.agents
      .filter((a) => a.life !== 'dormant')
      .map((a) => (a.life === 'waking' && a.exitCell >= 0 ? nav.pos(a.exitCell) : a.pos))
    for (const a of this.agents) {
      if (a.life !== 'dormant' || !a.nest) continue
      const h = habitat(game, nav, a.nest, others)
      this.habitats.set(a.id, h)
      if (!h.ready) continue
      if (this.sinceWake >= WAKE_GAP) {
        beginWaking(a, h.exit)
        others.push(nav.pos(h.exit))
        this.sinceWake = 0
      } else this.held = true
    }
  }
}
