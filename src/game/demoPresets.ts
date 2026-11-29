import { BuildGame, MINIMAL } from '../build/game'
import { planGuidedStart, type Plan } from '../build/guidedStart'
import { RECIPES, recipeGame, type Recipe } from '../architecture/specimens'
import { DEBUG_OFF, type DebugOptions } from '../build/debugLayer'
import type { RecordingView } from '../build/BuildViewport'
import { LOCK } from '../build/town'
import { residentsFor } from '../inhabitants/homes'
import { deserializeWorld, serializeWorld } from '../build/worldState'

/**
 * The final review's demonstration presets: worlds set up to show one technique each, from fixed
 * seeds, through the real systems — a seed for the land, Guided Start's planner for the
 * buildings, the Architecture page's recipes (architecture/specimens.ts) for plants placed where
 * they meet. A preset sets up the *conditions*; what grows, forms and walks after is the
 * simulation's. Two presets start later in a world's life, and get there by running the real
 * simulation forward (`advance`), never by placing a result.
 *
 * Each is loaded into Play as a temporary world, detached from any saved one (WorldMenu's
 * `adopt`), so recording one can't overwrite a save. Loading the same preset again gives the same
 * world: the reset for a retake.
 */

export type PresetId = 'site' | 'guided' | 'species-climber' | 'species-spreader' | 'candidates' | 'mutation' | 'navigation' | 'complete'

export type Preset = {
  id: PresetId
  title: string
  /** What it sets up and what to watch, for the panel. */
  what: string
  overlays: Partial<DebugOptions>
  view: RecordingView | 'close'
  /** Start running (and at what speed, Play's ×1/×4/×16), or paused for stepping. */
  run: { running: boolean; speed: number; paused: boolean }
  /** Ticks to step once loaded (paused), so there is a decision to show before the first Step. */
  ticks?: number
}

/** The world seed the presets share: one land, so the site preset and the complete world are the same place. */
export const PRESET_SEED = 7
export const PRESET_LAYOUT_SEED = 3

/**
 * One tower, three storeys, four seeds of one species at the foot of its south face — the four
 * spots a recipe sows a Climber + Spreader pair twice into: the species comparison's stage. One
 * seed alone was too fragile to compare: a lone Climber here grew three cells and lost its tips.
 */
const SPECIES_STAGE = (species: number): Recipe => ({ kind: 'balcony', label: 'Species comparison', columns: [[6, 6, 3]], plant: [[6, 6, 0, 1]], sow: [species, species, species, species], seed: 3, rain: 0.55 })

export const PRESETS: Preset[] = [
  { id: 'site', title: '1 · Site generation', what: 'Seed 7’s land from high up: the stream and paths as planned, the generation bounds, the terrain’s elevation. Reveal the layers one by one.', overlays: { siteLines: true, siteBounds: true }, view: 'site', run: { running: false, speed: 4, paused: false } },
  { id: 'guided', title: '2 · Guided Start variants', what: 'Seed 7 with layout seed 3: footprints, grid, gaps. Next layout keeps the camera; Candidates shows what was refused and why.', overlays: { grid: true, separation: true }, view: 'iso', run: { running: false, speed: 4, paused: false } },
  { id: 'species-climber', title: '3a · Species: Climber', what: 'One tower, four Climber seeds at the foot of its south face, seed 3. Compare with 3b: the same cells, seed and weather.', overlays: { nodes: true, directions: true }, view: 'iso', run: { running: true, speed: 4, paused: false } },
  { id: 'species-spreader', title: '3b · Species: Spreader', what: 'The same tower, cells, seed and weather as 3a, sown with Spreader: the difference is the species’ rule.', overlays: { nodes: true, directions: true }, view: 'iso', run: { running: true, speed: 4, paused: false } },
  { id: 'candidates', title: '4 · Growth candidate evaluation', what: 'The Climber of 3a, 40 steps grown (run forward), paused on one tip. Step 1 tick to watch it score its eight neighbours.', overlays: { candidates: true, nodes: true, events: true, select: { kind: 'tip', n: 0 } }, view: 'close', run: { running: false, speed: 1, paused: true }, ticks: 1 },
  { id: 'mutation', title: '5 · Interaction → architecture', what: 'The Architecture page’s two-column gap: Climber and Spreader on both inner faces. Watch the mutation points gather, a node form and a bridge grow its frame.', overlays: { mutations: true, radius: true, skeleton: true, events: true }, view: 'iso', run: { running: true, speed: 16, paused: false } },
  { id: 'navigation', title: '6 · Navigation before / after', what: 'The same gap, both towers homes, run forward to 60 steps before the first bridge matures, then slowed to 0.25× (about 2 steps a second). In about 30 s its deck joins the graph, and one region reaches both buildings.', overlays: { navGraph: true, skeleton: true, events: true, timeScale: 0.25 }, view: 'iso', run: { running: true, speed: 1, paused: false } },
  { id: 'complete', title: '7 · Complete world', what: 'Seed 7, layout seed 3: the gameplay-ready Guided Start, no overlays.', overlays: {}, view: 'opening', run: { running: false, speed: 4, paused: false } },
]

/** A recipe's game, with its towers made homes so the world has residents (recipes have none). */
function homesRecipe(recipe: Recipe): BuildGame {
  const g = recipeGame(recipe)
  const cells = g.town.cells.slice()
  const locked = new Uint8Array(cells.length)
  for (let i = 0; i < cells.length; i++) if (cells[i]) locked[i] = LOCK.home
  // The plants and Drapers already planted stay: restore keeps the growth when rebuilt with carry.
  g.town.restore(cells, locked)
  g.rebuild()
  g.residents = residentsFor(g)
  return g
}

/** Runs the real simulation forward until `until` holds (or `max` steps): how a preset starts later in a world's life. */
function runUntil(g: BuildGame, until: (g: BuildGame) => boolean, max: number) {
  for (let k = 0; k < max && !until(g); k++) g.advance(1)
}

export type Built = { plan: Plan | null }

/** Puts a preset's world into `game` (Play's own). Same preset, same world. */
export function buildPreset(game: BuildGame, id: PresetId, layoutSeed = PRESET_LAYOUT_SEED): Built {
  const guided = () => {
    const plan = planGuidedStart({ worldSeed: PRESET_SEED, layoutSeed, landscape: { ...game.landscape, seed: PRESET_SEED } })
    game.newWorld(PRESET_SEED, plan.start)
    return { plan }
  }
  // A recipe world goes in the way a saved one does — written and read back — so Play's game is
  // the recipe's exactly, through the same path a save takes.
  const adopt = (g: BuildGame) => {
    const { head, body } = serializeWorld(g)
    game.load(deserializeWorld(JSON.parse(JSON.stringify(head)), body))
    return { plan: null }
  }
  switch (id) {
    case 'site':
      game.newWorld(PRESET_SEED, MINIMAL)
      return { plan: null }
    case 'guided':
    case 'complete':
      return guided()
    case 'species-climber':
      return adopt(recipeGame(SPECIES_STAGE(0)))
    case 'species-spreader':
      return adopt(recipeGame(SPECIES_STAGE(1)))
    case 'candidates': {
      const g = recipeGame(SPECIES_STAGE(0))
      runUntil(g, (x) => x.sim.step >= 40, 40)
      return adopt(g)
    }
    case 'mutation':
      return adopt(recipeGame(RECIPES.bridge[0]))
    case 'navigation': {
      const g = homesRecipe(RECIPES.bridge[0])
      const bridge = (x: BuildGame) => x.living.find((l) => l.kind === 'bridge')
      runUntil(g, (x) => !!bridge(x), 3000)
      const b = bridge(g)
      if (b) runUntil(g, (x) => x.sim.step >= b.born + 240, 400)
      return adopt(g)
    }
  }
}

/** The overlays a preset turns on, over all off (the timing kept). */
export function presetOverlays(p: Preset, current: DebugOptions): DebugOptions {
  return { ...DEBUG_OFF, paused: p.run.paused, timeScale: 1, stepToken: current.stepToken, ...p.overlays }
}
