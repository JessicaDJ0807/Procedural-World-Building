import type { BuildGame } from '../build/game'
import { FRAME, GLASS } from '../green/building'

/**
 * Wildform's first minutes: the opening story, the guided first play, and the
 * hints that come later — as data and a small state machine, kept apart from
 * everything that simulates.
 *
 * Nothing here touches the world. The tutorial is told what the game already
 * knows — a seed planted (`BuildGame.seeds`, counted at each successful
 * planting), cells grown (the growth model's own count), an inhabitant awake
 * (`game.residents`, the same record the journal's `inhabitant_awakened`
 * event is made from) — and answers with which card to show. The inhabitants'
 * state machine, the growth, a world's save and its journal never see it.
 *
 * What is kept is the *player's*, not a world's: whether they've seen the
 * story, finished or skipped the tutorial, and which hints they've had. One
 * record in this browser's storage. A world's own milestones (its first
 * connection, its first crossing) are the journal's, per world, and a world
 * opened from My worlds starts none of this.
 */

// ---------------------------------------------------------------- the story

/** One card of the opening story, and where the camera goes for it. */
export type Scene = { text: string; view: 'wide' | 'nest' | 'spot' | 'overview' }

/**
 * The opening: four short cards over the world itself. The second and third
 * are about the sleepers and only say so when there are sleepers — a world
 * whose inhabitants are all awake (or has none) gets the line that is true.
 */
export function storyScenes(sleepers: number, spot: boolean): Scene[] {
  return [
    { text: 'Two little buildings stand apart.', view: 'wide' },
    sleepers > 0
      ? { text: `Inside, ${sleepers === 1 ? 'a tiny inhabitant is' : 'a few tiny inhabitants are'} sleeping.`, view: 'nest' }
      : { text: 'A few tiny inhabitants live here.', view: 'overview' },
    { text: sleepers > 0 ? 'They need a little greenery before they can explore.' : 'They need a little greenery to find their way.', view: spot ? 'spot' : 'overview' },
    { text: 'Maybe, one day, they’ll find their way to each other.', view: 'overview' },
  ]
}

// ---------------------------------------------------------------- the tutorial

export type StepId = 'look' | 'plant' | 'grow' | 'meet' | 'plants'
export const STEPS: StepId[] = ['look', 'plant', 'grow', 'meet', 'plants']

/**
 * Cells of new growth that count as "it's growing": enough to see. Measured on
 * Play's world, one seed on a wall it likes grows 20 cells in 8–103 steps —
 * under four seconds at 4× — so this is reached by watching, not waiting.
 */
export const GROW_CELLS = 20
/**
 * Steps of running growth with less than STUCK_CELLS new cells before the card
 * says the seed is stuck. Of 40 seeds clicked onto random spots on Play's
 * buildings, 24 never grew five cells in 1,500 steps; the ones that grew had
 * five by step 9 at most, bar one at 785. 160 steps is five seconds at 4×.
 */
export const STUCK_STEPS = 160
export const STUCK_CELLS = 3

export type Tutorial = {
  step: StepId | 'done' | 'skipped'
  /** Growth (cells) and the step when the grow step began watching; null until its first look. */
  grownFrom: number | null
  stepFrom: number | null
  /** New cells since then, and whether that is too few for too long. */
  grown: number
  stuck: boolean
  /** Someone awake — as soon as anyone is, whichever step it is on — for the meet step to name. */
  awake: { id: number; name: string } | null
}

/** What the tutorial listens to: the card's own buttons, and what the game reports. */
export type Signal =
  | { type: 'next' }
  | { type: 'skip' }
  /** A seed went in: the game's count of plantings rose (any plant — a Spreader first counts too). */
  | { type: 'plant_placed' }
  /** The growth as it stands: cells grown by every plant, and the simulation step. */
  | { type: 'growth'; cells: number; step: number }
  /** An inhabitant is awake (or already was): `game.residents`, named. */
  | { type: 'inhabitant_awakened'; id: number; name: string }

export const startTutorial = (): Tutorial => ({ step: 'look', grownFrom: null, stepFrom: null, grown: 0, stuck: false, awake: null })

const after = (s: StepId): StepId | 'done' => STEPS[STEPS.indexOf(s) + 1] ?? 'done'

/**
 * One signal in, the tutorial after it. Each step ends on what it teaches
 * being done, however it was done: a planting during "look around" moves past
 * the planting step too; someone already awake is recognised, not waited for.
 * The meet step can always be passed (`next`) — waking depends on where the
 * player planted, and nobody should be trapped waiting for it.
 */
export function advance(t: Tutorial, s: Signal): Tutorial {
  if (t.step === 'done' || t.step === 'skipped') return t
  if (s.type === 'skip') return { ...t, step: 'skipped' }
  if (s.type === 'inhabitant_awakened') return t.awake ? t : { ...t, awake: { id: s.id, name: s.name } }
  switch (t.step) {
    case 'look':
      if (s.type === 'next') return { ...t, step: 'plant' }
      if (s.type === 'plant_placed') return { ...t, step: 'grow' }
      return t
    case 'plant':
      return s.type === 'plant_placed' ? { ...t, step: 'grow' } : t
    case 'grow': {
      if (s.type !== 'growth') return t
      if (t.grownFrom === null || t.stepFrom === null) return { ...t, grownFrom: s.cells, stepFrom: s.step, grown: 0 }
      const grown = Math.max(0, s.cells - t.grownFrom)
      if (grown >= GROW_CELLS) return { ...t, step: 'meet', grown, stuck: false }
      return { ...t, grown, stuck: grown < STUCK_CELLS && s.step - t.stepFrom >= STUCK_STEPS }
    }
    case 'meet':
    case 'plants':
      return s.type === 'next' ? { ...t, step: after(t.step) } : t
  }
}

/** The card for a step: a title, one playful line, one thing to do. */
export function card(t: Tutorial, spot = true): { title: string; line: string; todo: string } | null {
  switch (t.step) {
    case 'look':
      return { title: 'Look around', line: 'Two buildings. Two little communities. Take a look around!', todo: 'Drag to turn, right-drag to move, scroll or pinch to zoom.' }
    case 'plant':
      return { title: 'Plant your first seed', line: 'These buildings could use a little greenery.', todo: spot ? 'Choose Climber and click a building wall — the glowing spot under the 🌱 pin is a good one.' : 'Choose Climber and click a building wall — a sunny one, near a nest.' }
    case 'grow':
      return t.stuck
        ? { title: 'Hmm, nothing’s spreading', line: 'That spot is too dry or too dark for it.', todo: spot ? 'Try another wall — the glowing spot under the 🌱 pin is one it likes.' : 'Try another wall, a sunnier one.' }
        : { title: 'Let it grow', line: 'Let’s see what grows!', todo: 'Press ▶ to start time, and ⏩ to speed it up.' }
    case 'meet':
      return t.awake
        ? { title: `${t.awake.name} is awake!`, line: 'Your little inhabitants explore on their own.', todo: 'They can only walk on green — so where you plant is where they can go.' }
        : { title: 'Someone’s stirring…', line: 'A sleeper wakes when the green round its nest is thick enough to live in.', todo: 'Keep it growing by a nest — or carry on and meet them later.' }
    case 'plants':
      return { title: 'What happens when they meet?', line: 'Different plants grow in different ways.', todo: 'Mix them where they’ll meet, and see what they build.' }
    default:
      return null
  }
}

// ---------------------------------------------------------------- the hints

/**
 * Later lessons, each once, when it matters. No hint here for a stranded
 * inhabitant: nothing in Play makes one fall (inhabitants.md, Rescue), so
 * there is nothing true to say about it yet.
 */
export type HintId = 'build' | 'mutation' | 'season' | 'postcard' | 'save'

export const HINTS: Record<HintId, { title: string; text: string }> = {
  build: { title: 'Need a little more room?', text: 'Click the lawn or a block to add one — plants grow on blocks too. Right-click (or Remove) takes one away. Plants reach about five columns; these buildings are eight apart.' },
  mutation: { title: 'When plants meet, surprising things can happen!', text: 'Where growth piles up, it turns into living architecture — and you don’t get to choose what.' },
  season: { title: 'The seasons are turning', text: 'The world changes with the seasons. Some plants grow, while others rest.' },
  postcard: { title: 'A moment worth remembering!', text: 'Not now? It waits in your 📖 Journal for a while. 📷 Photo stops time to frame a shot of your own.' },
  save: { title: 'Like this world?', text: 'Save (top right) keeps it, plants, inhabitants and all. Continue brings it back.' },
}

// ---------------------------------------------------------------- what is kept

export type Prefs = {
  v: 1
  story: 'unseen' | 'seen' | 'skipped'
  tutorial: 'unseen' | 'done' | 'skipped'
  hints: HintId[]
}

export const PREFS_KEY = 'wildform.onboarding'
/** The first opening's "done" flag: a player who finished or skipped it then has seen enough. */
export const LEGACY_TUTORIAL_KEY = 'wildform.game.tutorial-done'

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void }

const fresh = (): Prefs => ({ v: 1, story: 'unseen', tutorial: 'unseen', hints: [] })

/** The player's onboarding, as kept; unreadable storage (a private window) reads as a first visit. */
export function loadPrefs(store: Store | null): Prefs {
  try {
    const raw = store?.getItem(PREFS_KEY)
    if (raw) {
      const p = JSON.parse(raw) as Partial<Prefs>
      if (p.v === 1)
        return {
          v: 1,
          story: p.story === 'seen' || p.story === 'skipped' ? p.story : 'unseen',
          tutorial: p.tutorial === 'done' || p.tutorial === 'skipped' ? p.tutorial : 'unseen',
          hints: Array.isArray(p.hints) ? p.hints.filter((h): h is HintId => h in HINTS) : [],
        }
    }
    // Someone who went through the first opening has played: no story, no tutorial.
    if (store?.getItem(LEGACY_TUTORIAL_KEY)) return { ...fresh(), story: 'seen', tutorial: 'done' }
  } catch {
    // Unreadable: a first visit.
  }
  return fresh()
}

export function savePrefs(store: Store | null, p: Prefs) {
  try {
    store?.setItem(PREFS_KEY, JSON.stringify(p))
  } catch {
    // Blocked storage: it all shows again next time, which is the safe way to be wrong.
  }
}

/** Whether a new world should open with guidance: the story and tutorial, each only until seen. */
export const guidance = (p: Prefs) => ({ story: p.story === 'unseen' && p.tutorial === 'unseen', tutorial: p.tutorial === 'unseen' })

// ---------------------------------------------------------------- where to plant first

/** Steps a candidate is grown for on a copy of the world, and the cells it must reach there. */
export const TRIAL_STEPS = 120
/**
 * Candidates tried at most: each a copy of the world grown TRIAL_STEPS. Over Play's world and
 * thirty more seeds, 8 found a spot in 27 of 31, 16 in 29 (40 found no more); the whole search
 * took 39–563 ms in Node — and 1.8 s in a headless browser's dev build, which is why the game runs
 * it one trial at a time while the story's first card is up (GamePage), not in one go.
 */
const TRIALS = 16

/**
 * A first spot for a Climber that will grow and wake someone: on the wall
 * below a sleeping inhabitant's nest, at its foot (where the Lab's "Grow by its
 * nest" plants), not on glass or a window frame — and *tried*: planted on a
 * copy of the world and grown, and kept only if it grew GROW_CELLS. Null when
 * nobody is asleep or nothing near a nest takes.
 *
 * Tried, because the fields don't say. On one wall of one world, a cell of
 * suitability 0.52 grew 174 cells in 200 steps and its twin across the door,
 * also 0.52, grew none; a spot chosen by suitability (and then by light as
 * well) never grew in five worlds of thirty-one. Tried, a found spot grew as
 * predicted every time and woke its own sleeper in 161–348 steps, 5.0–10.9 s
 * at 4× (by suitability: up to 28.5 s, or never). Growth is deterministic, so a
 * copy planted at the same step grows as the world will — as long as the
 * player plants there before anything else changes, which the paused opening
 * makes the usual case.
 *
 * `copy` makes the world's twin (the game passes a serialized copy; tests can
 * pass `new BuildGame()` + `newWorld`).
 */
export function firstSpot(game: BuildGame, copy: () => BuildGame): Spot | null {
  for (const c of spotCandidates(game)) if (grows(copy, c.cell)) return c
  return null
}

export type Spot = { cell: number; resident: number }

/** The places worth trying, best first, at most TRIALS: at the foot of a sleeper's nest wall, not glass, liked by a Climber. */
export function spotCandidates(game: BuildGame): Spot[] {
  const b = game.building
  const suit = game.sim.world.suitability[0]
  const found: { cell: number; resident: number; score: number }[] = []
  for (const r of game.residents) {
    if (r.awakenedAt !== null) continue
    const n = r.nest.normal
    for (const c of b.ground) {
      if (Math.round(b.nx[c]) !== Math.round(n[0]) || Math.round(b.nz[c]) !== Math.round(n[2])) continue
      if (b.flags[c] & (GLASS | FRAME)) continue
      const d = Math.hypot(b.px[c] - r.nest.pos[0], b.pz[c] - r.nest.pos[2])
      if (d > 4 || suit[c] < 0.2) continue
      found.push({ cell: c, resident: r.id, score: suit[c] - d * 0.08 })
    }
  }
  found.sort((p, q) => q.score - p.score)
  return found.slice(0, TRIALS).map((f) => ({ cell: f.cell, resident: f.resident }))
}

/** One trial: a Climber planted at `cell` on a fresh twin of the world, grown TRIAL_STEPS — did it take? */
export function grows(copy: () => BuildGame, cell: number): boolean {
  const twin = copy()
  if (!twin.plant(0, cell)) return false
  const from = twin.sim.growth.grownBy[0]
  twin.advance(TRIAL_STEPS)
  return twin.sim.growth.grownBy[0] - from >= GROW_CELLS
}
