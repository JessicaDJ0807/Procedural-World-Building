import { Town } from '../build/town'
import { RECIPES, recipeGame, type Recipe } from '../architecture/specimens'
import { navFromGame, type NavGraph } from './nav'
import { land, rehome, seeded, spawn, step, type Inhabitant } from './agent'
import type { Conditions } from './mind'
import { SEASONS } from '../game/seasons'
import { groundY } from '../build/rescue'
import { deserializeWorld, serializeWorld } from '../build/worldState'
import { giveRescuePlant, restoreFallen, tendRescues } from './rescue'
import { settle } from './space'
import { FRAME, GLASS } from '../green/building'
import { BuildGame } from '../build/game'
import { Population } from './population'
import { blockCentre, homesOf } from './homes'
import type { SettlementConfig } from './settlement'

/**
 * The Inhabitants studio's test scenes: each a real Build game, set up from
 * a recipe in the same form as the Architecture page's — two of them its
 * bridge recipes — and grown, then walked by the same agents and navigation
 * as Play. Nothing is scripted: whether an inhabitant can cross is whether
 * the graph joins the two sides.
 *
 * A scenario's game is its own, made fresh on every reset, and never saved:
 * nothing done here reaches a player's worlds.
 */

export type Scenario = {
  id: string
  name: string
  /** What it tests, in a line. */
  blurb: string
  recipe: Recipe
  /** Grown this far before the inhabitants arrive. */
  growTo: number
  /** If the growth runs on while playing: steps a second, and where it stops. */
  growth?: { rate: number; until: number }
  /** Where the inhabitants start: the block (x, z) of the building each stands on; null for the biggest region. */
  starts: ([number, number] | null)[]
  /** The season it opens in (index into SEASONS), and whether it pours. Spring, dry, if not given. */
  season?: number
  downpour?: boolean
  /** A rescue experiment: who has fallen, where to, and from where (inhabitants/rescue.ts). */
  rescue?: RescueSetup
  /**
   * The Homes & Awakening experiment: Play's own lawn world with this seed — its two buildings,
   * their residents asleep in their nests — run by Play's own population (population.ts), not the
   * studio's agents. The recipe and starts are unused.
   */
  homes?: { seed: number }
  /** The settlement experiment: a homes world whose population scores every site, and controls for its rules. */
  settle?: boolean
}

/**
 * A rescue experiment's falls. Falling isn't simulated: each inhabitant starts
 * on the building (`from`: a block x, z and the face's direction dx, dz, at a
 * height), and is put down on the lawn at `at` (growth units, x and z) as if it
 * had fallen. `blocks` are added after the growth, before the fall: the way a
 * scene changes the world without scripting the outcome. `winterAfter`: winter
 * comes this many steps after the first rescue is planted.
 */
export type RescueSetup = {
  falls: { from: [number, number, number, number]; height: number; at: [number, number] }[]
  blocks?: [number, number, number][]
  winterAfter?: number
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'explore',
    name: 'Exploring',
    blurb: 'One building, grown over. Two inhabitants wander their region, stop, and wander again.',
    recipe: { kind: 'balcony', label: 'Explore', columns: [[6, 6, 4]], plant: [[6, 6, 0, 1]], seed: 5, rain: 0.55 },
    growTo: 900,
    starts: [[6, 6], [6, 6]],
  },
  {
    id: 'apart',
    name: 'No way across',
    blurb: 'Two buildings, each grown over by Climbers alone — no meeting, so no structure. Send one across: there is no route.',
    recipe: { kind: 'bridge', label: 'Apart', columns: [[4, 6, 3], [8, 6, 3]], plant: [[4, 6, 1, 0], [8, 6, -1, 0]], sow: [0, 0, 0, 0], seed: 1, rain: 0.55 },
    growTo: 700,
    starts: [[4, 6], [8, 6]],
  },
  {
    id: 'bridged',
    name: 'Joined by a bridge',
    blurb: 'The Architecture page’s three-column bridge, grown to maturity. Its deck is walkable: they can cross.',
    recipe: RECIPES.bridge[1],
    growTo: 520,
    starts: [[4, 6], [4, 6]],
  },
  {
    id: 'forming',
    name: 'A bridge forms',
    blurb: 'The two-column bridge from before it forms. Play: it grows, matures at step 360, and joins their region — watch them discover it.',
    recipe: RECIPES.bridge[0],
    growTo: 40,
    growth: { rate: 15, until: 520 },
    starts: [null, null],
  },
  {
    id: 'shelter',
    name: 'Shelter from rain',
    blurb: 'The Architecture page’s low canopy, and a downpour. Under the canopy is drier: watch who goes there. Stop the rain and they go about their day.',
    recipe: RECIPES.canopy[0],
    growTo: 800,
    starts: [[6, 6], [7, 6], [6, 6]],
    downpour: true,
  },
  {
    id: 'dieback',
    name: 'Winter dieback',
    blurb: 'A grown tower, and winter: the growth runs on at winter’s warmth and withers. Routes vanish under them — watch them replan, give up, or strand.',
    recipe: { kind: 'balcony', label: 'Dieback', columns: [[6, 6, 4]], plant: [[6, 6, 0, 1]], seed: 5, rain: 0.55 },
    growTo: 900,
    growth: { rate: 20, until: 1700 },
    starts: [[6, 6], [6, 6], [6, 6]],
    season: 3,
  },
]

/** The rescue experiments (Scenarios A–E): one tower grown over on its south face, and a fall onto the lawn in front of it. */
const TOWER: Recipe = { kind: 'balcony', label: 'Rescue', columns: [[6, 6, 4]], plant: [[6, 6, 0, 1]], seed: 5, rain: 0.55 }
/** Its south face is at z = 0, from x −3 to 0; a fall from 6 units up it. */
const FROM_FACE: [number, number, number, number] = [6, 6, 0, 1]

export const RESCUES: Scenario[] = [
  {
    id: 'rescue-gap',
    name: 'A · A ground gap',
    blurb: 'It fell from a tower grown over to the ground, and landed 4.5 units out on bare lawn. Give it a plant: the Spreader grows across, joins the growth at the wall’s foot, and it walks home.',
    recipe: TOWER,
    growTo: 900,
    growth: { rate: 10, until: 99999 },
    starts: [],
    rescue: { falls: [{ from: FROM_FACE, height: 6, at: [-1.5, 4.5] }] },
  },
  {
    id: 'rescue-elevated',
    name: 'B · Growth starts higher up',
    blurb: 'A low plinth was built round the grown tower, so its growth now starts on the tower above it, three units up, and no growth touches the lawn. A Spreader on the lawn can’t climb to it: Give Plant says so, rather than faking a way up.',
    recipe: TOWER,
    growTo: 900,
    growth: { rate: 10, until: 99999 },
    starts: [],
    rescue: { falls: [{ from: FROM_FACE, height: 6, at: [-1.5, 6] }], blocks: [[6, 0, 7], [6, 0, 5], [5, 0, 6], [7, 0, 6]] },
  },
  {
    id: 'rescue-obstacle',
    name: 'C · Something in the way',
    blurb: 'A bare block stands between where it landed and the tower. The way across the lawn goes round it, and so does the plant.',
    recipe: TOWER,
    growTo: 900,
    growth: { rate: 10, until: 99999 },
    starts: [],
    rescue: { falls: [{ from: FROM_FACE, height: 6, at: [-1.5, 7.5] }], blocks: [[6, 0, 8]] },
  },
  {
    id: 'rescue-winter',
    name: 'D · Winter comes',
    blurb: 'Autumn, six units out. Shortly after it is given a plant, winter comes: growth all but stops in the cold. Watch whether the plant gets there, stalls, or picks up again.',
    recipe: TOWER,
    growTo: 900,
    growth: { rate: 10, until: 99999 },
    starts: [],
    season: 2,
    rescue: { falls: [{ from: FROM_FACE, height: 6, at: [-1.5, 6] }], winterAfter: 40 },
  },
  {
    id: 'rescue-two',
    name: 'E · Two stranded',
    blurb: 'Two fell close together. Each can be given its own plant — or one plant, if its mat grows under the other, can bring both home.',
    recipe: TOWER,
    growTo: 900,
    growth: { rate: 10, until: 99999 },
    starts: [],
    rescue: { falls: [{ from: FROM_FACE, height: 6, at: [-2.4, 4.6] }, { from: FROM_FACE, height: 4, at: [-0.9, 5.6] }] },
  },
]

/**
 * Homes & Awakening: the lawn as Play starts it, nobody planted yet, everyone asleep. Grow by a nest
 * (`growBy`) and watch its sleeper's habitat fill in, and it wake — or not, if the green doesn't
 * reach. Growth runs whenever something is planted.
 */
export const HOMES: Scenario = {
  id: 'homes',
  name: 'Homes & Awakening',
  blurb: 'Play’s two buildings as a world begins: two inhabitants asleep in nests on each. Nothing is planted. Pick a sleeper and grow by its nest — it wakes when the green round its nest is somewhere it can live.',
  recipe: TOWER,
  growTo: 0,
  growth: { rate: 12, until: 4000 },
  starts: [],
  homes: { seed: 7 },
}

/**
 * Settlement: Play's world from its first step, and Play's population, settling included — the
 * same evaluator, the same rules (settlement.ts), here with their numbers on sliders and every
 * site scored. Plant by one building or both, change the cap, the cooldown, how much green each
 * resident needs, and watch who comes, where, and why not.
 */
export const SETTLE: Scenario = {
  id: 'settle',
  name: 'Settlement',
  blurb: 'Play’s world, Play’s population and Play’s settlement rules. Grow by one building or both, change the rules, and watch newcomers arrive where a habitat has developed — or read why nobody can.',
  recipe: TOWER,
  growTo: 0,
  growth: { rate: 24, until: 6000 },
  starts: [],
  homes: { seed: 7 },
  settle: true,
}

/** How often the graph is rebuilt while growth runs, seconds. */
const REBUILD_SECONDS = 0.25

/** One scenario, running: its game, its graph, its inhabitants. */
export class StudioSim {
  readonly scenario: Scenario
  game: BuildGame
  nav: NavGraph
  agents: Inhabitant[] = []
  rebuilds = 1
  /** The season (index into SEASONS) and the rain the studio has set — on this scene's own game only. */
  season = 0
  downpour = false
  private pendingSteps = 0
  private sinceRebuild = 0
  private navStep: number
  /** Rescue experiments: where each fallen one was on the building, by id; and whether winter has come. */
  homes = new Map<number, [number, number, number]>()
  wintered = false

  /** The homes experiment's population — Play's own — or null. */
  population: Population | null = null

  constructor(scenario: Scenario) {
    this.scenario = scenario
    if (scenario.homes) {
      this.game = new BuildGame()
      this.game.newWorld(scenario.homes.seed)
      this.population = new Population()
      // The settlement plate shows every site; the homes plate is about waking, so nobody settles there.
      this.population.detail = !!scenario.settle
      this.population.settling = !!scenario.settle
      this.population.update(this.game, 0)
      this.nav = this.population.nav!
      this.navStep = this.game.sim.step
      this.agents = this.population.agents
      return
    }
    this.game = recipeGame(scenario.recipe)
    this.game.advance(scenario.growTo)
    this.setWeather(scenario.season ?? 0, !!scenario.downpour, false)
    if (scenario.rescue?.blocks) {
      for (const [x, y, z] of scenario.rescue.blocks) this.game.edit(x, y, z, 1)
    }
    this.nav = navFromGame(this.game)
    this.navStep = this.game.sim.step
    if (scenario.rescue) {
      this.fall(scenario.rescue)
      return
    }
    const masses = this.game.town.masses()
    const rng = seeded(scenario.growTo * 31 + scenario.starts.length)
    scenario.starts.forEach((at, k) => {
      const cell = this.startCell(at ? masses[Town.index(at[0], 0, at[1])] : -1, rng)
      if (cell >= 0) this.agents.push(spawn(k + 1, this.nav, cell, 1000 + k * 97))
    })
  }

  /** Puts the scene's fallen inhabitants on the lawn: each starts on the face it fell from, then lands. */
  private fall(setup: RescueSetup, only?: Set<number>) {
    const b = this.game.building
    setup.falls.forEach((f, k) => {
      const id = k + 1
      if (only && !only.has(id)) return
      const [bx, bz, dx, dz] = f.from
      const cx = (bx - 7 + 0.5) * 3 + dx * 1.5
      const cz = (bz - 7 + 0.5) * 3 + dz * 1.5
      // The walkable cell on that face nearest the height it fell from; any cell of the face if none.
      let home = -1
      let best = Infinity
      for (let i = 0; i < b.count; i++) {
        if (Math.round(b.nx[i]) !== dx || Math.round(b.nz[i]) !== dz) continue
        const d = Math.hypot(b.px[i] - cx, b.py[i] - f.height, b.pz[i] - cz) + (this.nav.walkable[i] ? 0 : 50)
        if (d < best) {
          best = d
          home = i
        }
      }
      const a = spawn(id, this.nav, home, 1000 + k * 97)
      const homePos = this.nav.pos(home)
      this.homes.set(id, homePos)
      land(a, [f.at[0], groundY(f.at[0], f.at[1]), f.at[1]], homePos)
      this.agents.push(a)
    })
    this.agents.sort((p, q) => p.id - q.id)
  }

  /** Give Plant, for one of the scene's inhabitants: what rescue.ts says, and the graph rebuilt at once. */
  give(a: Inhabitant): { ok: true } | { ok: false; reason: string } {
    const res = giveRescuePlant(this.game, this.nav, a)
    if (!res.ok) return res
    this.nav = navFromGame(this.game)
    this.navStep = this.game.sim.step
    this.rebuilds++
    return { ok: true }
  }

  /**
   * Saves the scene's world and loads it back into a fresh game — what a player's save
   * and reload does (worldState.ts). Inhabitants aren't saved: the ones whose rescue is
   * still under way come back where they landed, tending their plants (rescue.ts'
   * `restoreFallen`); the scene re-makes its other falls.
   */
  reload() {
    const { head, body } = serializeWorld(this.game)
    const game = recipeGame(this.scenario.recipe)
    game.load(deserializeWorld(head, body))
    this.game = game
    this.nav = navFromGame(game)
    this.navStep = game.sim.step
    this.rebuilds++
    const restored = restoreFallen(game, this.nav, (id) => spawn(id, this.nav, this.nav.nearest(this.homes.get(id) ?? [0, 0, 0], 3), 1000 + (id - 1) * 97))
    const kept = new Set(this.agents.filter((a) => !a.fallen && a.cell >= 0).map((a) => a.id))
    const agents: Inhabitant[] = [...restored]
    // Home already: back on its building (not saved, so re-made there).
    for (const a of this.agents) {
      if (!kept.has(a.id) || restored.some((r) => r.id === a.id)) continue
      const cell = this.nav.nearest(a.pos, 1.5)
      if (cell >= 0) agents.push(spawn(a.id, this.nav, cell, 1000 + (a.id - 1) * 97))
    }
    this.agents = agents
    const unsaved = new Set(this.scenario.rescue?.falls.map((_, k) => k + 1).filter((id) => !agents.some((a) => a.id === id)))
    if (this.scenario.rescue && unsaved.size) this.fall(this.scenario.rescue, unsaved)
  }

  /** A random walkable cell on a building (or anywhere, for −1), in the biggest region there. */
  private startCell(mass: number, rng: () => number): number {
    const nav = this.nav
    const count = new Map<number, number>()
    for (let i = 0; i < nav.region.length; i++) {
      if (nav.region[i] < 0 || (mass >= 0 && nav.placeOf(i).mass !== mass)) continue
      count.set(nav.region[i], (count.get(nav.region[i]) ?? 0) + 1)
    }
    const best = [...count].sort((a, b) => b[1] - a[1])[0]
    if (!best) return -1
    const cells: number[] = []
    for (let i = 0; i < nav.region.length; i++) if (nav.region[i] === best[0] && (mass < 0 || nav.placeOf(i).mass === mass)) cells.push(i)
    return cells[Math.floor(rng() * cells.length)]
  }

  /**
   * Sets this scene's weather: the season's rain and warmth on its own game (so a winter
   * scene's growth really withers as it runs), and a downpour if asked. Never a saved world.
   */
  setWeather(season: number, downpour: boolean, rebuild = true) {
    this.season = season
    this.downpour = downpour
    const s = SEASONS[season]
    this.game.setEnvironment({ rain: downpour ? 0.92 : s.env.rain, sunAzimuth: s.env.sunAzimuth }, false)
    this.game.setWarmth(s.warmth)
    if (rebuild) {
      // The sunlight changed with the sun's direction: the graph reads it.
      this.nav = navFromGame(this.game)
      this.rebuilds++
      // Only the awake are on the graph: a sleeper stays in its nest whatever the weather.
      for (const a of this.agents) if (a.life === 'awake') rehome(a, this.nav)
    }
  }

  /** What the scene's inhabitants feel. */
  get conditions(): Conditions {
    return { rain: this.game.env.rain, warmth: this.game.warmth, heat: this.season === 1 ? 1 : 0, season: SEASONS[this.season].name }
  }

  get growing(): boolean {
    const g = this.scenario.growth
    return !!g && this.game.sim.step < g.until
  }

  /**
   * Homes: plants at the foot of the wall under a resident's nest, as a player would — a Climber
   * and a Spreader each side of it, on the four nearest feet clear of doors and window frames — and
   * the growth does the rest, or doesn't: a face in shade may grow too slowly to wake anyone soon.
   * False if there is nowhere to plant.
   */
  growBy(a: Inhabitant): boolean {
    if (!a.nest) return false
    const b = this.game.building
    const n = a.nest.normal
    // Not on an opening or its frame: nothing grows on glass, and a seed in a doorway — where the
    // first try put #1's — never got past its own cell.
    const feet = [...b.ground]
      .filter((c) => Math.round(b.nx[c]) === Math.round(n[0]) && Math.round(b.nz[c]) === Math.round(n[2]) && !(b.flags[c] & (GLASS | FRAME)))
      .sort((p, q) => Math.hypot(b.px[p] - a.nest!.pos[0], b.pz[p] - a.nest!.pos[2]) - Math.hypot(b.px[q] - a.nest!.pos[0], b.pz[q] - a.nest!.pos[2]))
    if (feet.length < 2) return false
    const ok = feet.slice(0, 4).map((c, k) => this.game.plant(k % 2, c))
    return ok.some(Boolean)
  }

  /**
   * Settlement: plants at the foot of one home's walls (or every home's, for −1) — a Climber and a
   * Spreader by turns, every fourth foot clear of doors and frames — as a player would plant to
   * green one building. False if there was nowhere.
   */
  growHome(home: number): boolean {
    const b = this.game.building
    const homes = homesOf(this.game.town)
    const near = (c: number) => homes.some((h) => (home < 0 || h.id === home) && [...h.blocks].some((i) => {
      const p = blockCentre(i)
      return Math.abs(p[0] - b.px[c]) < 2.2 && Math.abs(p[2] - b.pz[c]) < 2.2
    }))
    const feet = [...b.ground].filter((c) => !(b.flags[c] & (GLASS | FRAME)) && near(c))
    const ok = feet.filter((_, k) => k % 4 === 0).map((c, k) => this.game.plant(k % 2, c))
    return ok.some(Boolean)
  }

  /** Settlement: one of its rules changed, on this scene's game only — looked at again at once. */
  setRule(key: keyof SettlementConfig, value: number) {
    this.game.settlement.config = { ...this.game.settlement.config, [key]: value }
    this.population!.recheck()
  }

  /** Settlement: the same experiment on another world seed — new nests, new tie-breaks, rules kept. */
  reseed(seed: number) {
    const config = { ...this.game.settlement.config }
    this.game.newWorld(seed)
    this.game.settlement.config = config
    this.population!.update(this.game, 0)
    this.nav = this.population!.nav!
    this.agents = this.population!.agents
  }

  /** Advances by `dt` seconds: the growth, if this scenario grows; the graph, when the world changed; the inhabitants. */
  update(dt: number) {
    const g = this.scenario.growth
    // Homes: growth runs once something is planted — a lawn with nothing on it has nothing to grow.
    const planted = !this.population || this.game.sim.growth.occupied > 0
    if (g && planted && this.game.sim.step < g.until) {
      this.pendingSteps += dt * g.rate
      const n = Math.min(Math.floor(this.pendingSteps), g.until - this.game.sim.step)
      if (n > 0) {
        this.game.advance(n)
        this.pendingSteps -= n
      }
    }
    if (this.population) {
      this.population.update(this.game, dt)
      this.nav = this.population.nav!
      this.agents = this.population.agents
      this.rebuilds = this.population.rebuilds
      return
    }
    // Winter, on cue: some steps after the first rescue went in.
    const w = this.scenario.rescue?.winterAfter
    const first = this.game.rescues[0]
    if (w !== undefined && first && !this.wintered && this.game.sim.step >= first.plantedAt + w) {
      this.wintered = true
      this.setWeather(3, false)
    }
    this.sinceRebuild += dt
    const changed = this.nav.building !== this.game.building || this.game.sim.step !== this.navStep
    if (changed && this.sinceRebuild >= REBUILD_SECONDS) {
      const rebuilt = this.nav.building !== this.game.building
      this.nav = navFromGame(this.game)
      this.navStep = this.game.sim.step
      this.sinceRebuild = 0
      this.rebuilds++
      for (const a of this.agents) if (rebuilt || a.cell < 0 || !this.nav.walkable[a.cell] || (a.next >= 0 && !this.nav.walkable[a.next])) rehome(a, this.nav)
    }
    // Fallen ones: got up, connected, failed, home — read off the world as it now is.
    if (this.scenario.rescue) tendRescues(this.game, this.nav, this.agents)
    const c = this.conditions
    for (const a of this.agents) {
      a.crowd = this.agents
      step(a, this.nav, dt, c)
    }
    // Room for their bodies: apart from each other and out of the walls (space.ts).
    settle(this.agents, this.nav, dt)
  }
}
