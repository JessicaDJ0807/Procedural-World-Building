import type { Building, Volume } from '../green/building'
import type { V3 } from '../build/living'
import type { Inhabitant } from './agent'
import type { NavGraph } from './nav'
import type { Parapet } from '../build/townBuilding'

/**
 * Room for a body. An inhabitant is a point on a cell — its route, its
 * decisions and its graph are all about cells — and the model is drawn round
 * that point. Nothing knew how big the model is, so two stood inside each
 * other at the same lookout, and a head went through the wall beside a roof.
 *
 * Here the body is a **capsule** standing on its surface — a radius and a
 * height along its own up — **measured from the model** (inhabitantMesh.ts'
 * `measureBody`, over its everyday poses), never from its current silhouette:
 * change the model, and the room it takes changes with it. Three uses:
 *
 * - **Personal space** (`settle`): each frame, inhabitants closer than two
 *   radii are pushed apart along their surfaces, and surfaces inside a body
 *   push it out — an offset on where it is drawn, eased in and out, never
 *   off the edge of what it stands on. The cells it walks are unchanged.
 * - **Headroom** (`fits`): it doesn't choose to rest, shelter or look out
 *   where something overhead is lower than the body (nav.ts' `fits`, mind.ts).
 *   It can still pass under; as a walkable rule it cut bridges off.
 * - **Cover** counts only above the body's top (mind.ts).
 * - **Clear of the parapets** (`settle`): a terrace's parapet is drawn but has
 *   no cells, so the push from the building's surfaces can't see it; its box
 *   is kept a radius from the body's axis instead, along its surface.
 * - **Out of the solids** (`settle`, `exitFrom`): a structure's cells lie on
 *   every side of it, some against or inside the wall; a body (its whole width) is moved out of
 *   any block or slab by the shortest way; and agent.ts' `facing` keeps it on
 *   the side it was standing on, where a thin part has cells on both.
 */

export type Body = {
  /** Half its widest horizontal extent, in the poses it spends its time in. */
  radius: number
  /** Feet to the top of its head (its leaf), in those poses. */
  height: number
  /** How far off the surface it stands, clear of the leaves growing there. */
  lift: number
}

/**
 * The body the code runs with until the drawn model has been measured (Node, the tests). Kept in
 * step with the model by a test: measured, the current one is 1.06 wide and 1.78 tall.
 */
export const DEFAULT_BODY: Body = { radius: 0.53, height: 1.78, lift: 0.07 }

let body: Body = DEFAULT_BODY
/** The body in use. */
export const currentBody = () => body
/** Set by the view once it has measured the model (InhabitantsView). */
export function setBody(b: Body) {
  body = b
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: V3) => Math.hypot(a[0], a[1], a[2])
/** A vector laid flat on the surface whose up is `up`. */
const flat = (v: V3, up: V3): V3 => sub(v, scale(up, dot(v, up)))

/** Every surface point of a building, hashed by unit cube, for "what is near this body". Built once per building. */
export class SurfaceIndex {
  private grid = new Map<string, number[]>()
  readonly b: Building
  constructor(b: Building) {
    this.b = b
    for (let i = 0; i < b.count; i++) {
      const k = this.key(b.px[i], b.py[i], b.pz[i])
      const list = this.grid.get(k)
      if (list) list.push(i)
      else this.grid.set(k, [i])
    }
  }
  private key(x: number, y: number, z: number) {
    return `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`
  }
  /** Cells within `r` of a point. */
  near(p: V3, r: number, out: number[] = []): number[] {
    out.length = 0
    const n = Math.ceil(r)
    const [fx, fy, fz] = [Math.floor(p[0]), Math.floor(p[1]), Math.floor(p[2])]
    const b = this.b
    for (let dx = -n; dx <= n; dx++)
      for (let dy = -n; dy <= n; dy++)
        for (let dz = -n; dz <= n; dz++) {
          const list = this.grid.get(`${fx + dx},${fy + dy},${fz + dz}`)
          if (!list) continue
          for (const c of list) if ((b.px[c] - p[0]) ** 2 + (b.py[c] - p[1]) ** 2 + (b.pz[c] - p[2]) ** 2 <= r * r) out.push(c)
        }
    return out
  }
}

const indexes = new WeakMap<Building, SurfaceIndex>()
export function surfaceIndex(b: Building): SurfaceIndex {
  let s = indexes.get(b)
  if (!s) {
    s = new SurfaceIndex(b)
    indexes.set(b, s)
  }
  return s
}

/**
 * Whether a body standing on a cell has its height clear above it: no
 * surface point in a narrow column (half its radius) from just above its lift
 * to the top of its head, along the cell's normal. Narrow on purpose — only
 * what is over its head, not what is beside it (a wall cell just above a
 * bridge's deck has the deck beside it, and must stay walkable, or the bridge
 * would no longer join the wall).
 */
export function fits(b: Building, cell: number, bd: Body = body, index = surfaceIndex(b)): boolean {
  const up: V3 = [b.nx[cell], b.ny[cell], b.nz[cell]]
  const p: V3 = [b.px[cell], b.py[cell], b.pz[cell]]
  const lo = bd.lift + 0.2
  const hi = bd.lift + bd.height
  const mid = add(p, scale(up, (lo + hi) / 2))
  for (const c of index.near(mid, (hi - lo) / 2 + bd.radius)) {
    const v = sub([b.px[c], b.py[c], b.pz[c]], p)
    const along = dot(v, up)
    if (along < lo || along > hi) continue
    if (len(flat(v, up)) < bd.radius * 0.5) return false
  }
  return true
}

/**
 * How far a body may be shifted from its cell, as a share of its radius: enough to step aside, not
 * to leave its footing (which is checked as well). At 1.2 one resting on a sloped roof against a
 * taller wall — its up tilted with the slope, so its head leaned in — stayed 0.23 in the wall.
 */
const MAX_SHIFT = 1.7
/** How quickly the shift follows where it should be, per second (an ease, so nothing jumps). */
const EASE = 14
/** How quickly an unneeded shift relaxes back toward its cell, per second: slower than the push, so two side by side settle rather than shuffle. */
const RELAX = 1.2

const scratch: number[] = []
/** How long the building's push is averaged over, seconds. */
const PUSH_TAU = 0.08
/** Per inhabitant, the building's push as it has been felt (averaged). */
const pushes = new WeakMap<Inhabitant, V3>()

const inOutline = (poly: [number, number][], x: number, z: number) => {
  let inside = false
  for (let a = 0, c = poly.length - 1; a < poly.length; c = a++) {
    const [xa, za] = poly[a]
    const [xc, zc] = poly[c]
    if (za > z !== zc > z && x < ((xc - xa) * (z - za)) / (zc - za) + xa) inside = !inside
  }
  return inside
}
const inAny = (solids: Volume[], p: V3) => solids.some((v) => p[1] > v.y0 && p[1] < v.y1 && inOutline(v.polygon, p[0], p[2]))

/**
 * The shortest way for a point on a body's axis to be `reach` clear of the solids: up over a
 * solid's top, down under its bottom, or out past the nearest side of its outline — whichever is
 * shortest — plus a margin. Null if it is clear of all of them. Solids are prisms (an outline and a
 * height), so this is exact.
 *
 * `reach` is the body's radius, and it is sideways only: a body stands on a roof, its axis a radius
 * above it, and that is not in the roof. Clearing only the axis left the rest of the body behind —
 * on a structure's root against a tower, a body with no shift at all stood 0.4 to 0.53 in the wall,
 * its middle just outside and moved 0.05 clear. A way out that ends inside another solid (the next
 * block of the same building, across a face they share) is no way out, and is not taken.
 */
function exitFrom(solids: Volume[], p: V3, margin: number, reach = 0): V3 | null {
  let best: V3 | null = null
  let bestLen = Infinity
  const consider = (o: V3) => {
    const l = len(o)
    if (l < bestLen && !inAny(solids, add(p, o))) {
      bestLen = l
      best = o
    }
  }
  for (const v of solids) {
    if (p[1] <= v.y0 || p[1] >= v.y1) continue
    const poly = v.polygon
    const inside = inOutline(poly, p[0], p[2])
    // Outside: the nearest side, if it is within reach.
    let nearest: [number, number] | null = null
    let nearestD = Infinity
    const sides: V3[] = []
    for (let a = 0, c = poly.length - 1; a < poly.length; c = a++) {
      const [xa, za] = poly[c]
      const [xb, zb] = poly[a]
      const ex = xb - xa
      const ez = zb - za
      const t = Math.max(0, Math.min(1, ((p[0] - xa) * ex + (p[2] - za) * ez) / (ex * ex + ez * ez || 1)))
      const qx = xa + ex * t - p[0]
      const qz = za + ez * t - p[2]
      const d = Math.hypot(qx, qz)
      if (d < nearestD) {
        nearestD = d
        nearest = [qx, qz]
      }
      // Inside: to the nearest point of this side, and reach and a margin beyond.
      const k = (d + reach + margin) / (d || 1)
      sides.push([qx * k, 0, qz * k])
    }
    if (inside) {
      consider([0, v.y1 - p[1] + margin, 0])
      consider([0, v.y0 - p[1] - margin, 0])
      for (const o of sides) consider(o)
    } else if (nearest && nearestD < reach && nearestD > 1e-6) {
      // Away from the nearest side, until it is reach and a margin off.
      const k = -(reach + margin - nearestD) / nearestD
      consider([nearest[0] * k, 0, nearest[1] * k])
    }
  }
  return best
}

/** How far a body may be moved out of a solid, units: a structure's root inside a wall is short; further than this, it's a wall it's walking through, and it shows. */
const MAX_EXIT = 1.5
/** Below this, along its up, a surface facing its own way is floor, not an obstacle. */
export const KNEE = 0.35

const boxDist = (lo: V3, hi: V3, p: V3) => Math.hypot(Math.max(lo[0] - p[0], 0, p[0] - hi[0]), Math.max(lo[1] - p[1], 0, p[1] - hi[1]), Math.max(lo[2] - p[2], 0, p[2] - hi[2]))

/**
 * The least move along a surface (flat to `up`), off a parapet to its own side, that keeps a capsule —
 * its axis from `bottom` along `axis`, its radius `r` — clear of the parapet; [0,0,0] if only
 * touching (within 0.1), null if well clear. Searched for, not a push away from the nearest point:
 * a body standing just over a parapet's top is pushed from it straight up, which is nothing laid
 * flat on a roof. And only toward its own side (its cell's): the shortest way out of one it stood
 * in from the roof was often outward, off the building, which its footing refused — and there it stayed.
 */
function clearOf(pp: Parapet, bottom: V3, axis: V3, up: V3, r: number, cell: V3): V3 | null {
  const v = pp.solid
  const lo: V3 = [Infinity, v.y0, Infinity]
  const hi: V3 = [-Infinity, v.y1, -Infinity]
  for (const [x, z] of v.polygon) {
    lo[0] = Math.min(lo[0], x)
    hi[0] = Math.max(hi[0], x)
    lo[2] = Math.min(lo[2], z)
    hi[2] = Math.max(hi[2], z)
  }
  const samples: V3[] = []
  for (let s = 0; s <= 6; s++) samples.push(add(bottom, scale(axis, s / 6)))
  const gap = (shift: V3) => Math.min(...samples.map((p) => boxDist(lo, hi, add(p, shift)))) - r
  const g0 = gap([0, 0, 0])
  if (g0 > 0.1) return null
  if (g0 >= 0) return [0, 0, 0]
  // Toward the side its cell is on: inward from the roof, outward from a structure's deck that runs
  // out past the edge at the roof's height (a living terrace), which inward drove back through it.
  // Its cell, not where it is drawn: nudged into the parapet from the roof, its middle was past the centre line.
  const side = (cell[0] - (lo[0] + hi[0]) / 2) * pp.inward[0] + (cell[2] - (lo[2] + hi[2]) / 2) * pp.inward[1] >= 0 ? 1 : -1
  const f = flat([pp.inward[0] * side, 0, pp.inward[1] * side], up)
  const l = len(f)
  if (l < 1e-3) return [0, 0, 0]
  const u = scale(f, 1 / l)
  let far = 2 * r + Math.max(hi[0] - lo[0], hi[2] - lo[2])
  if (gap(scale(u, far)) < 0) return [0, 0, 0]
  let near = 0
  for (let k = 0; k < 14; k++) {
    const m = (near + far) / 2
    if (gap(scale(u, m)) < 0) near = m
    else far = m
  }
  return scale(u, far)
}

/**
 * Personal space, one frame. For each inhabitant on the graph, where its body
 * should be shifted along its surface so that it isn't inside another or
 * inside the building:
 *
 * - **each other:** two bodies closer than the sum of their radii (measured
 *   between where each is drawn) are pushed apart along the surface by the
 *   overlap, each taking half — and if they stand on the same spot, apart by
 *   their numbers, so the push has a direction;
 * - **the building:** every surface point inside its capsule pushes it away
 *   along the surface by its depth — except the floor it stands on (points
 *   facing its own way, below its feet);
 *
 * then clamped to MAX_SHIFT of its radius, and dropped back toward none where
 * the shifted spot has no walkable cell under it (no stepping off a deck's
 * edge to make room). Eased toward, so bodies slide rather than jump. The
 * cells it walks, its route and its choices are untouched: this is where it
 * stands, not where it goes.
 */
/** Per inhabitant, the last settle's push from others and from the building, and whether its footing cut the shift: for measuring. */
export const settleStats = new Map<number, { others: number; building: number; held: boolean }>()

export function settle(agents: Inhabitant[], nav: NavGraph, dt: number, fallback: Body = body) {
  // Each its own body: a creature wearing a designed look brings the room it measures (`Inhabitant.body`).
  const bodyOf = (a: Inhabitant) => a.body ?? fallback
  const b = nav.building
  const index = surfaceIndex(b)
  const on = agents.filter((a) => a.cell >= 0 && !a.fallen)
  const want = new Map<Inhabitant, V3>()
  for (const a of on) want.set(a, [0, 0, 0])
  // Who is near another (within a little of touching): those hold their shift rather than relax —
  // relaxing against the push left two side by side overlapping by a tenth of a unit for ever.
  const near = new Set<Inhabitant>()
  const drawn = (a: Inhabitant): V3 => add(a.pos, a.offset)
  // Each other.
  for (let i = 0; i < on.length; i++)
    for (let j = i + 1; j < on.length; j++) {
      const p = on[i]
      const q = on[j]
      const d = sub(drawn(p), drawn(q))
      const gap = bodyOf(p).radius + bodyOf(q).radius - len(d)
      if (gap > -0.1) {
        near.add(p)
        near.add(q)
      }
      if (gap <= 0) continue
      let dir = d
      if (len(flat(dir, p.up)) < 1e-3) {
        // On the same spot: apart along the way it faces (on a deck, along the deck; a fixed world
        // axis ran across a narrow bridge into its rails, and they pushed back), by their numbers.
        const ahead = flat(p.heading, p.up)
        const side: V3 = len(ahead) > 1e-3 ? ahead : Math.abs(p.up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
        dir = scale(flat(side, p.up), p.id < q.id ? 1 : -1)
      }
      const fp = flat(dir, p.up)
      const fq = flat(scale(dir, -1), q.up)
      want.set(p, add(want.get(p)!, scale(fp, (gap / 2) / (len(fp) || 1))))
      want.set(q, add(want.get(q)!, scale(fq, (gap / 2) / (len(fq) || 1))))
    }
  // The building.
  for (const a of on) {
    const bd = bodyOf(a)
    const up = a.up
    // Where it is drawn: on what is under it (agent.ts' `stand`).
    const base = add(drawn(a), scale(up, a.stand))
    const top = add(base, scale(up, Math.max(bd.radius, bd.height - bd.radius)))
    const bottom = add(base, scale(up, bd.radius))
    const axis = sub(top, bottom)
    const L2 = dot(axis, axis)
    const push: V3 = [0, 0, 0]
    for (const c of index.near(add(base, scale(up, bd.height / 2)), bd.height / 2 + bd.radius, scratch)) {
      const p: V3 = [b.px[c], b.py[c], b.pz[c]]
      // Its own floor: a surface facing its way, below its knees — a curved deck rising ahead of it
      // is still floor. (Counted from its feet, the deck ahead pushed two on a bridge back together
      // — they settled 0.77 apart, for a body 1.06 across.)
      if (b.nx[c] * up[0] + b.ny[c] * up[1] + b.nz[c] * up[2] > 0.7 && dot(sub(p, base), up) < KNEE) continue
      const ap = sub(p, bottom)
      const t = L2 > 0 ? Math.max(0, Math.min(1, dot(ap, axis) / L2)) : 0
      const away = sub(add(bottom, scale(axis, t)), p)
      const d = len(away)
      const depth = bd.radius - d
      // Touching a surface holds the shift too: relaxing against a wall's push left one resting on a
      // roof with its head in the wall beside it, the whole of a winter (232 of 235 samples).
      if (depth > -0.1) near.add(a)
      if (depth <= 0) continue
      const f = flat(d > 1e-4 ? away : [b.nx[c], b.ny[c], b.nz[c]], up)
      const fl = len(f)
      if (fl < 1e-4) continue
      const k = depth / fl
      // The deepest point decides each direction: summing every point would push a body along a wall by many times its depth.
      for (let i = 0; i < 3; i++) {
        const v = f[i] * k
        if (Math.abs(v) > Math.abs(push[i])) push[i] = v
      }
    }
    // The parapets: no cells of their own, so the loop above never saw them, and a body on the
    // roof's outermost row stood in one (in Play's world, 23% of the time on a roof; up to its
    // full radius). Its whole width kept clear of each, by the least move along its surface.
    for (const v of nav.parapets) {
      const c = clearOf(v, bottom, axis, up, bd.radius, a.pos)
      if (c === null) continue
      near.add(a)
      for (let i = 0; i < 3; i++) if (Math.abs(c[i]) > Math.abs(push[i])) push[i] = c[i]
    }
    settleStats.set(a.id, { others: len(want.get(a)!), building: len(push), held: false })
    // Averaged over a few frames. Deep in a curved structure, the surface points nearest its axis
    // push it away in directions that turn over as it moves, and the deepest of them changed sides
    // every frame; followed as it came, the shift zigzagged with them.
    const was = pushes.get(a) ?? push
    const k = 1 - Math.exp(-dt / PUSH_TAU)
    const felt = add(was, scale(sub(push, was), k))
    pushes.set(a, felt)
    want.set(a, add(want.get(a)!, felt))
  }
  // Out of the solids. A structure meets a building in many ways — its root plate pressed on the
  // wall, its support against it, the wall cells behind its deck — and its cells are laid on every
  // side, some of them inside the wall. A body on those was inside the building, whichever way it
  // stood: in "Joined by a bridge" it vanished on the way from the wall to the deck. Moved out by
  // the shortest way — not along its surface, since a solid in the way can be under its feet too.
  const exits = new Map<Inhabitant, V3>()
  const held = new Set<Inhabitant>()
  const worstExit = (a: Inhabitant, shift: V3): V3 | null => {
    const bd = bodyOf(a)
    let worst: V3 | null = null
    for (const along of [bd.radius, bd.height / 2, bd.height - bd.radius]) {
      const e = exitFrom(nav.solids, add(add(drawn(a), shift), scale(a.up, a.stand + along)), 0.05, bd.radius)
      if (e && (!worst || len(e) > len(worst))) worst = e
    }
    return worst
  }
  for (const a of on) {
    const still = worstExit(a, a.exit)
    if (still) exits.set(a, still)
    // Out, but only because it has been moved: it holds there rather than relax back in and flicker.
    else if (len(a.exit) > 1e-3 && worstExit(a, [0, 0, 0])) held.add(a)
  }

  const ease = Math.min(1, EASE * dt)
  for (const a of agents) {
    // The way out of a solid eases in and out like the rest, kept apart from the shift along the surface.
    const out = exits.get(a)
    let exit: V3 = out ? add(a.exit, out) : held.has(a) ? a.exit : scale(a.exit, Math.max(0, 1 - RELAX * 2 * dt))
    if (len(exit) > MAX_EXIT) exit = scale(exit, MAX_EXIT / len(exit))
    a.exit = add(a.exit, scale(sub(exit, a.exit), ease))
    const w = want.get(a)
    if (!w) {
      // Off the graph (fallen, stranded on nothing): no shift.
      a.offset = [0, 0, 0]
      a.exit = [0, 0, 0]
      continue
    }
    let target = add(near.has(a) ? a.offset : scale(a.offset, Math.max(0, 1 - RELAX * dt)), w)
    target = flat(target, a.up)
    // Never into a solid it is being moved out of: the building's push is "away from the nearest
    // surface point", and once its middle is past a wall's face that points further in. Stepping
    // from a wall onto a sloping structure root, the shift ran 0.88 into the tower while the exit
    // pulled 0.63 back, and the body stood a third of its width in the wall for over a second.
    if (out || held.has(a)) {
      const e = out ?? a.exit
      const el = len(e)
      if (el > 1e-3) {
        const inward = dot(target, e) / el
        if (inward < 0) target = sub(target, scale(e, inward / el))
      }
    }
    const l = len(target)
    const cap = MAX_SHIFT * bodyOf(a).radius
    if (l > cap) target = scale(target, cap / l)
    // Never shifted off its footing: the shifted spot must have a walkable cell under it. Cut back to
    // as much of the shift as keeps it — searched for, so it comes to rest at its footing's edge. A
    // fixed cut (to 0.4 of it) was a switch: cut, it was back on its footing, so the push came back
    // in full and was cut again, every other frame — a shake of about 0.03 units at 30 Hz, mostly on
    // a structure pressed against the building.
    const footed = (s: V3) => nav.nearest(add(a.pos, s), 0.35) >= 0
    if (len(target) > 0.05 && !footed(target)) {
      let lo = 0
      let hi = 1
      for (let k = 0; k < 8; k++) {
        const m = (lo + hi) / 2
        if (footed(scale(target, m))) lo = m
        else hi = m
      }
      target = scale(target, lo)
      const st = settleStats.get(a.id)
      if (st) st.held = true
    }
    a.offset = add(a.offset, scale(sub(target, a.offset), ease))
  }
}
