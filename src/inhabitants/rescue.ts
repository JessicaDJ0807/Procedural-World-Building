import type { BuildGame } from '../build/game'
import { blockedBy, groundKey, groundRoute, groundY, index, centre, shadedAt, MAX_REACH, type RescueRecord } from '../build/rescue'
import { livingVolumes, type V3 } from '../build/living'
import { SURFACE } from '../build/surfaces'
import { COATS, RECOVER_SECONDS, STEP_OFF, footing, land, rescueFailed, returnHome, startPlanting, type Inhabitant } from './agent'
import type { NavGraph } from './nav'

/**
 * Player-assisted rescue, the inhabitants' side (the ground and its growth
 * are build/rescue.ts').
 *
 *     fall → recovering → connected? ── yes → idle
 *                             │ no
 *                          stranded ── Give Plant → planting → waiting
 *                             ▲                                  │
 *                             └──── failed (stopped, died back) ─┤
 *                                                     connected → travelling (goal: return) → idle
 *
 * Nothing here moves an inhabitant through the world but its own walking.
 * Planning reads the walkable graph and the lawn; status reads the growth
 * and the graph; returning is an ordinary A* walk over cells that are
 * walkable by the ordinary rule (and, on the lawn, by the ground's stricter
 * one: nav.ts' GROUND_MATURE and GROUND_MAT).
 */

/** Vegetation this close above the lawn can be joined from it: a ground cell stitches to it (surfaces.ts' STITCH is 0.45). */
const AT_THE_FOOT = 0.5
/** How far out from its wall a target's ground point is: half a cell and a little, so it is the lawn cell in front. */
const TARGET_OUT = 0.15
/** A network smaller than this isn't somewhere to go back to — a scrap of growth, not a building's. */
const MIN_NETWORK = 20
/** Steps without a new ground cell before a rescue that hasn't connected counts as stopped. */
export const STALL_STEPS = 300
/** Steps a seed has to show it has taken. */
const TAKE_STEPS = 30

export type Plan =
  | { ok: true; seed: V3; target: V3; home: V3 | null; route: [number, number][]; length: number; homeRegion: boolean; candidates: V3[] }
  | { ok: false; reason: string; candidates: V3[]; elevated: V3[] }

/** Whether a walkable cell is part of a network worth returning to: a region with something besides a rescue's lawn, and big enough. */
export function onNetwork(game: BuildGame, nav: NavGraph): (cell: number) => boolean {
  const real = new Set<number>()
  for (let i = 0; i < nav.region.length; i++) if (nav.region[i] >= 0 && game.surface.kind[i] !== SURFACE.ground) real.add(nav.region[i])
  return (cell) => {
    const r = nav.region[cell]
    return r >= 0 && real.has(r) && nav.regionSize[r] >= MIN_NETWORK
  }
}

/**
 * Where a rescue would go, or why it can't. The seed goes in at the free
 * ground cell under the landing point. The target is walkable vegetation at
 * the foot of something — low enough for a ground cell to join — on a
 * network worth returning to, reached by the shortest way across the lawn
 * round whatever stands on it (not the nearest as the crow flies). The
 * region it fell from is preferred; another building's is the fallback.
 *
 * If the only vegetation in reach starts higher up a wall, there is no
 * transition a ground Spreader can make: that is reported, not faked.
 */
export function planRescue(game: BuildGame, nav: NavGraph, origin: V3, home: V3 | null): Plan {
  const b = game.building
  const net = onNetwork(game, nav)
  const blocked = blockedBy([...b.volumes, ...game.living.filter((l) => l.matured).flatMap(livingVolumes)])
  const candidates: V3[] = []
  const elevated: V3[] = []
  const homeCell = home ? nav.nearest(home, 1.5) : -1
  const homeRegion = homeCell >= 0 ? nav.region[homeCell] : -1
  const prefer: V3[] = []
  for (let i = 0; i < b.count; i++) {
    if (!nav.walkable[i] || !net(i)) continue
    if (Math.hypot(b.px[i] - origin[0], b.pz[i] - origin[2]) > MAX_REACH) continue
    const above = b.py[i] - groundY(b.px[i], b.pz[i])
    const p: V3 = [b.px[i], b.py[i], b.pz[i]]
    if (above > AT_THE_FOOT) {
      // Where growth starts up a wall: the walls' own cells, not a roof patch's at the junction.
      if (above < 6 && b.segment[i] >= 0) elevated.push(p)
      continue
    }
    // Its ground point: just out from the wall along its normal. A wall cell lies on the face, and
    // the lawn cell under it is inside the building — so a target on a face at x = −3 was "blocked"
    // and never reached, while one at z = 0 worked by falling on the right side of a lattice line.
    const out: V3 = [b.px[i] + b.nx[i] * TARGET_OUT, b.py[i], b.pz[i] + b.nz[i] * TARGET_OUT]
    candidates.push(out)
    if (nav.region[i] === homeRegion) prefer.push(out)
  }
  const si = index(origin[0])
  const sj = index(origin[2])
  if (blocked(si, sj)) return { ok: false, reason: 'It landed where nothing can be planted.', candidates, elevated }
  const seed: V3 = [centre(si), groundY(centre(si), centre(sj)), centre(sj)]
  if (!candidates.length) {
    if (elevated.length) {
      const low = Math.min(...elevated.map((p) => p[1] - groundY(p[0], p[2])))
      return { ok: false, reason: `The growth nearby starts ${low.toFixed(1)} units up the wall. A Spreader on the lawn can’t climb to it — nothing joins the ground to it.`, candidates, elevated }
    }
    return { ok: false, reason: `No growth reaches the ground within ${MAX_REACH} units.`, candidates, elevated }
  }
  // The way across the lawn: shortest, but shade costs SHADE_COST times as much — the Spreader is
  // the light-seeking plant, and on the shaded lawn in front of a tower its front crept (suitability
  // 0.18 there against 0.62 in the sun) until the rescue stalled.
  const shaded = shadedAt([...b.volumes, ...game.living.filter((l) => l.matured).flatMap(livingVolumes)], game.env.sunAzimuth)
  const go = (goals: V3[]) => groundRoute([origin[0], origin[2]], goals.map((p) => [p[0], p[2]] as [number, number]), blocked, (i, j) => (shaded(i, j) ? SHADE_COST : 1))
  let route = prefer.length ? go(prefer) : null
  const fromHome = !!route
  let goals = prefer
  if (!route) {
    route = go(candidates)
    goals = candidates
  }
  if (!route) return { ok: false, reason: `Growth reaches the ground nearby, but there is no way across the lawn to it within ${MAX_REACH} units.`, candidates, elevated }
  return { ok: true, seed, target: goals[route.goal], home, route: route.cells, length: route.length, homeRegion: fromHome, candidates }
}

/** What a shaded ground cell costs a route, against 1 in the sun. */
export const SHADE_COST = 4

export type Status = {
  state: 'growing' | 'connected' | 'failed'
  /** Ground cells grown of the rescue's own, and how many it has. */
  grown: number
  of: number
  /** How far along toward the target its furthest grown cell is, units left. */
  left: number
  why: string
}

/**
 * Where a rescue stands, read off the world — never stored, so it can't
 * disagree with it, and a reloaded world says the same:
 *
 * - **connected** — a mature mat runs from under the landing point into a
 *   network worth returning to (walkable cells, joined by real stitches);
 * - **failed** — not connected, and either the seed never took, or no new
 *   ground cell has grown for STALL_STEPS (cold, or nowhere left to grow);
 * - **growing** — otherwise.
 *
 * It can change back: a failed rescue that grows again in spring is growing
 * again, and a connected one whose mat dies back isn't connected.
 */
export function rescueStatus(game: BuildGame, nav: NavGraph, r: RescueRecord, net = onNetwork(game, nav)): Status {
  const cells = game.rescueCells.get(r.id) ?? []
  const g = game.sim.growth
  const b = game.building
  let grown = 0
  let last = -1
  let left = Infinity
  for (const c of cells) {
    if (!g.depth[c]) continue
    grown++
    last = Math.max(last, g.bornAt(1, c))
    left = Math.min(left, Math.hypot(b.px[c] - r.target[0], b.pz[c] - r.target[2]))
  }
  const under = nav.nearest(r.origin, STEP_OFF)
  if (under >= 0 && net(under)) return { state: 'connected', grown, of: cells.length, left: 0, why: 'A walkable mat runs from where it landed to the building' }
  const step = game.sim.step
  if (!cells.length) return { state: 'failed', grown, of: 0, left, why: 'Its ground is gone — built over' }
  if (!grown && step - r.plantedAt > TAKE_STEPS) return { state: 'failed', grown, of: cells.length, left, why: 'The seed didn’t take, or died back' }
  if (grown && step - Math.max(last, r.plantedAt) > STALL_STEPS) {
    const why = left < 0.6 ? 'It reached the building, but no walkable join formed' : game.warmth < 0.5 ? 'It stopped growing in the cold' : 'It stopped growing before it reached the building'
    return { state: 'failed', grown, of: cells.length, left, why }
  }
  return { state: 'growing', grown, of: cells.length, left, why: grown ? 'Growing toward the building' : 'Just planted' }
}

/** What the Give Plant action would do for an inhabitant now: a plan, or why not. */
export function giveCheck(game: BuildGame, nav: NavGraph, a: Inhabitant): Plan {
  if (!a.fallen) return { ok: false, reason: 'It isn’t stranded: it is on walkable growth.', candidates: [], elevated: [] }
  if (a.behavior === 'recovering') return { ok: false, reason: 'It is still getting up.', candidates: [], elevated: [] }
  if (a.rescue >= 0) return { ok: false, reason: 'It already has a plant growing.', candidates: [], elevated: [] }
  return planRescue(game, nav, a.pos, a.fallen.home)
}

/**
 * The Give Plant action: checks again, plants, and starts the inhabitant
 * planting. One action, one record, one seed — a second press while one is
 * growing is refused, so a seed is never charged twice.
 */
export function giveRescuePlant(game: BuildGame, nav: NavGraph, a: Inhabitant): { ok: true; rescue: RescueRecord } | { ok: false; reason: string } {
  const plan = giveCheck(game, nav, a)
  if (!plan.ok) return plan
  const rescue = game.giveRescue({ inhabitant: a.id, origin: [...a.pos], seed: plan.seed, target: plan.target, home: plan.home, route: plan.route })
  if (!rescue) return { ok: false, reason: 'The seed couldn’t go in there.' }
  startPlanting(a, rescue.id, plan.target)
  return { ok: true, rescue }
}

/**
 * Moves fallen inhabitants on, from what the world now says. Called after
 * the graph is rebuilt (the studio's scene, Play's population): a fallen one
 * that has got up finds out whether it's connected; a waiting one learns its
 * plant has joined, or failed; a stranded one whose ground has become a way
 * home (another's rescue, a plant reaching it) takes it.
 */
export function tendRescues(game: BuildGame, nav: NavGraph, agents: Inhabitant[]) {
  const net = onNetwork(game, nav)
  for (const a of agents) {
    if (!a.fallen) continue
    const at = footing(a, nav, net)
    if (a.behavior === 'recovering') {
      if (a.age < RECOVER_SECONDS) continue
      if (at >= 0) returnHome(a, nav, at, 'Got up within a step of walkable growth')
      else {
        a.cell = -1
        rescueFailedOrStranded(a, 'Landed on bare lawn: nothing walkable within a step')
      }
      continue
    }
    if (a.behavior === 'planting') continue
    if (at >= 0) {
      returnHome(a, nav, at, a.rescue >= 0 ? 'Its plant reached the building' : 'Growth under it reaches the building')
      continue
    }
    if (a.behavior === 'waiting' && a.rescue >= 0) {
      const r = game.rescues.find((x) => x.id === a.rescue)
      const s = r ? rescueStatus(game, nav, r, net) : null
      if (!s) rescueFailed(a, 'Its plant is gone')
      else if (s.state === 'failed') rescueFailed(a, s.why)
      else {
        // Watching its plant: turned toward where it's growing.
        const d: V3 = [r!.target[0] - a.pos[0], 0, r!.target[2] - a.pos[2]]
        const l = Math.hypot(d[0], d[2])
        if (l > 1e-3) a.heading = [d[0] / l, 0, d[2] / l]
      }
    }
  }
}

function rescueFailedOrStranded(a: Inhabitant, why: string) {
  a.rescue = -1
  rescueFailed(a, why)
}

/** A rescued world reloaded: its inhabitants aren't saved, so the ones still waiting on a rescue are put back where they landed. */
export function restoreFallen(game: BuildGame, nav: NavGraph, make: (id: number) => Inhabitant): Inhabitant[] {
  const out: Inhabitant[] = []
  const net = onNetwork(game, nav)
  for (const r of game.rescues) {
    const s = rescueStatus(game, nav, r, net)
    if (s.state === 'connected') continue
    // Through the machine's own transitions, as if it had just happened: landed, stranded, and —
    // if its plant is still growing — tending it again (a moment's planting, then waiting).
    const a = make(r.inhabitant)
    land(a, r.origin, r.home)
    rescueFailed(a, s.state === 'growing' ? 'Back where it landed' : s.why)
    if (s.state === 'growing') startPlanting(a, r.id, r.target)
    out.push(a)
  }
  return out
}

/** The rescue overlay's colours (and the page's legend). */
export const RESCUE_COLOURS = {
  bare: '#c9c3ae',
  grown: '#d9b44a',
  walkable: '#4f9a3c',
  join: '#2f7fd0',
  noJoin: '#c0584a',
  landing: '#c0584a',
  seed: '#7a4fa0',
  target: '#2f7fd0',
  candidate: '#2f7fd0',
  elevated: '#e08a3c',
}

/** An inhabitant's name, for the stranded line. */
export const nameOf = (a: Inhabitant) => COATS[a.coat].name

/** The ground lattice key under a point: for overlays. */
export const keyUnder = (p: V3) => groundKey(p[0], p[2])
