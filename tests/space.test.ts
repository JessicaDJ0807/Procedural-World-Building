// Room for a body (src/inhabitants/space.ts): inhabitants apart from each other and
// out of the walls, measured in the studio's own scenes. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HOMES, SCENARIOS, StudioSim } from '../src/inhabitants/scenarios'
import { consider, type Inhabitant } from '../src/inhabitants/agent'
import { DEFAULT_BODY, KNEE, settle, surfaceIndex } from '../src/inhabitants/space'
import { measureBody } from '../src/inhabitants/inhabitantMesh'
import { navFromGame, type NavGraph } from '../src/inhabitants/nav'

const scene = (id: string) => new StudioSim(SCENARIOS.find((s) => s.id === id)!)
const R = DEFAULT_BODY.radius
const drawn = (a: Inhabitant) => [0, 1, 2].map((i) => a.pos[i] + a.offset[i] + a.up[i] * DEFAULT_BODY.lift)
const apart = (p: Inhabitant, q: Inhabitant) => Math.hypot(...[0, 1, 2].map((i) => drawn(p)[i] - drawn(q)[i]))

/** How deep the building's surfaces reach into a body (a capsule along its up), floor below its knees aside. */
function intrusion(a: Inhabitant, nav: NavGraph): number {
  const b = nav.building
  const { radius: r, height: h } = DEFAULT_BODY
  const base = drawn(a)
  const A = base.map((v, i) => v + a.up[i] * r)
  const C = base.map((v, i) => v + a.up[i] * (h - r))
  let worst = 0
  for (const c of surfaceIndex(b).near(base.map((v, i) => v + a.up[i] * (h / 2)) as [number, number, number], h / 2 + r)) {
    const rel = [b.px[c] - base[0], b.py[c] - base[1], b.pz[c] - base[2]]
    const along = rel[0] * a.up[0] + rel[1] * a.up[1] + rel[2] * a.up[2]
    if (b.nx[c] * a.up[0] + b.ny[c] * a.up[1] + b.nz[c] * a.up[2] > 0.7 && along < KNEE) continue
    const ab = [0, 1, 2].map((i) => C[i] - A[i])
    const ap = [b.px[c] - A[0], b.py[c] - A[1], b.pz[c] - A[2]]
    const t = Math.max(0, Math.min(1, ap.reduce((s, v, i) => s + v * ab[i], 0) / ab.reduce((s, v) => s + v * v, 0)))
    worst = Math.max(worst, r - Math.hypot(...ap.map((v, i) => v - ab[i] * t)))
  }
  return worst
}

test('the body is the model’s own: the default kept in step with what the model measures', () => {
  const m = measureBody()
  assert.ok(Math.abs(m.radius - DEFAULT_BODY.radius) < 0.02, `radius ${m.radius.toFixed(3)}`)
  assert.ok(Math.abs(m.height - DEFAULT_BODY.height) < 0.02, `height ${m.height.toFixed(3)}`)
})

test('two on one spot settle a body-width apart — on a wall, and on a bridge’s deck', () => {
  const sim = scene('bridged')
  const nav = sim.nav
  const [p, q] = sim.agents
  const wall = [...Array(nav.building.count).keys()].find((i) => nav.walkable[i] && Math.abs(nav.building.ny[i]) < 0.2)!
  const deck = [...Array(nav.building.count).keys()].filter((i) => nav.walkable[i] && nav.placeOf(i).structure >= 0 && nav.building.ny[i] > 0.8)
  // The middle of the deck, not its end: there is no room to step aside off the end of a bridge.
  const mid = deck.map((c) => ({ c, d: Math.min(...[...Array(nav.building.count).keys()].filter((o) => nav.walkable[o] && nav.placeOf(o).structure < 0).map((o) => Math.hypot(nav.building.px[o] - nav.building.px[c], nav.building.pz[o] - nav.building.pz[c]))) })).sort((a, b) => b.d - a.d)[0].c
  for (const cell of [wall, mid]) {
    for (const a of [p, q]) {
      a.cell = cell
      a.next = -1
      a.pos = nav.pos(cell)
      a.up = nav.normal(cell)
      a.offset = [0, 0, 0]
    }
    for (let k = 0; k < 30; k++) settle([p, q], nav, 0.1)
    assert.ok(apart(p, q) > 2 * R - 0.02, `${apart(p, q).toFixed(2)} apart`)
  }
})

test('a spot another is at is worth less: of two lookouts, they don’t both choose the same', () => {
  const sim = scene('explore')
  const [a, b] = sim.agents
  a.needs = { energy: 0.9, comfort: 0.9, curiosity: 0.2 }
  const alone = consider(a, sim.nav, sim.conditions)!
  const look = alone.options.find((o) => o.goal === 'observe')!
  assert.ok(look.available && look.fallbacks.length > 0, 'more than one lookout to choose from')
  // The other stands at its best lookout.
  b.cell = look.dest
  b.pos = sim.nav.pos(look.dest)
  a.crowd = sim.agents
  const shared = consider(a, sim.nav, sim.conditions)!
  assert.notEqual(shared.options.find((o) => o.goal === 'observe')!.dest, look.dest)
})

test('Joined by a bridge: two minutes, and they are rarely in each other or in the building', () => {
  // Measured before space.ts: 29.6% of samples two bodies overlapping, 6.5% a body in the building by
  // more than 5 cm (4.0% by more than half its width). After: 4.6% and 3.8% (2.3%) — what remains
  // is passing on the move, and two at one narrow lookout. Held here with a margin.
  const sim = scene('bridged')
  let n = 0
  let overlap = 0
  let deep = 0
  for (let k = 0; k < 1200; k++) {
    sim.update(0.1)
    if (k % 5) continue
    const [p, q] = sim.agents
    n++
    if (apart(p, q) < 2 * R) overlap++
    for (const a of sim.agents) if (a.cell >= 0 && intrusion(a, sim.nav) > R / 2) deep++
  }
  assert.ok(overlap / n < 0.08, `overlapping ${((100 * overlap) / n).toFixed(1)}%`)
  assert.ok(deep / (2 * n) < 0.04, `deep in the building ${((100 * deep) / (2 * n)).toFixed(1)}%`)
})

test('room for a body never changes where they can go: the bridge still joins the buildings', () => {
  const sim = scene('bridged')
  const nav = sim.nav
  const structure = [...Array(nav.building.count).keys()].find((i) => nav.walkable[i] && nav.placeOf(i).structure >= 0)!
  for (const a of sim.agents) assert.ok(nav.reachable(a.cell, structure), 'the deck is in reach')
})

test('wall to bridge: a body doesn’t pass through the building, and the bridge still joins both buildings', () => {
  // The bridge's support and root plate are laid round with cells on every side, some pressed
  // against or inside the wall; walking from the wall onto the deck, a body vanished into the
  // tower and came out on top — its middle inside a solid 139 of 4,800 samples. Kept to the side it
  // is on, and moved out of any solid by the shortest way: 3.
  const sim = scene('bridged')
  const inside = (poly: [number, number][], x: number, z: number) => {
    let h = false
    for (let a = 0, c = poly.length - 1; a < poly.length; c = a++) {
      const [xa, za] = poly[a]
      const [xc, zc] = poly[c]
      if (za > z !== zc > z && x < ((xc - xa) * (z - za)) / (zc - za) + xa) h = !h
    }
    return h
  }
  let n = 0
  let hidden = 0
  for (let k = 0; k < 2400; k++) {
    sim.update(0.05)
    for (const a of sim.agents) {
      if (a.cell < 0) continue
      n++
      const c = [0, 1, 2].map((i) => a.pos[i] + a.offset[i] + a.exit[i] + a.up[i] * (DEFAULT_BODY.lift + DEFAULT_BODY.height / 2))
      if (sim.nav.solids.some((v) => c[1] > v.y0 && c[1] < v.y1 && inside(v.polygon, c[0], c[2]))) hidden++
    }
  }
  assert.ok(hidden / n < 0.01, `inside a solid ${hidden} of ${n}`)
  // Nothing was taken out of the graph to do it: one region, both buildings, the bridge.
  const nav = sim.nav
  const r = nav.region[sim.agents[0].cell]
  assert.equal(nav.regionMasses[r].size, 2)
  assert.equal(nav.regionStructures[r].size, 1)
})

test('turning onto a structure never turns them over: no step turns its up more than 120°', () => {
  // A structure's thin parts have cells on both sides — a support's back against the wall, its
  // front — and a step can be to a cell facing the opposite way. Its up blended through nearly
  // nothing (0.03), and it swung over through the living architecture: 97 samples mid-flip in two
  // minutes of Joined by a bridge. It now keeps to the side it is on (agent.ts' `facing`).
  const sim = scene('bridged')
  let flips = 0
  let shortest = 1
  for (let k = 0; k < 2400; k++) {
    sim.update(0.05)
    for (const a of sim.agents) {
      if (a.next < 0) continue
      const d = a.side[0] * a.nextSide[0] + a.side[1] * a.nextSide[1] + a.side[2] * a.nextSide[2]
      if (d < -0.5) flips++
      shortest = Math.min(shortest, Math.hypot(...[0, 1, 2].map((i) => a.side[i] * (1 - a.t) + a.nextSide[i] * a.t)))
    }
  }
  assert.equal(flips, 0)
  assert.ok(shortest > 0.5, `its blended up was ${shortest.toFixed(2)} long at the sharpest turn`)
})

test('on the surface: leaves keep their clearance only where there is relief, and feet rest on what grows', async () => {
  // Leaves sat 0.08–0.11 off every surface ("clear a ledge"): on a bridge's deck they floated 0.14
  // over it as drawn; creatures stood a fixed 0.3 off every cell — 0.33 over the deck, 0.19 over
  // its leaves. Now: the clearance only beside a ledge or frame; feet on the top of the stack.
  const { standoff, hasRelief, stackTop } = await import('../src/wildform/leafPlacement')
  const sim = scene('bridged')
  const b = sim.game.building
  let plain = 0
  let relief = 0
  for (let i = 0; i < b.count; i++) {
    const s = standoff(b, i)
    if (hasRelief(b, i)) {
      relief++
      assert.ok(s >= 0.08 && s <= 0.11)
    } else {
      plain++
      assert.ok(s < 0.01)
    }
  }
  assert.ok(plain > 0 && relief > 0)
  // At rest, its feet are on the top of what grows on its cell — or on the surface where nothing does.
  let checked = 0
  for (let k = 0; k < 1200; k++) {
    sim.update(0.05)
    for (const a of sim.agents) {
      if (a.cell < 0 || a.next >= 0 || a.age < 1) continue
      const want = stackTop(b, a.cell, sim.game.sim.growth.depth[a.cell])
      assert.ok(Math.abs(a.stand - want) < 0.01, `stands ${a.stand.toFixed(3)} for ${want.toFixed(3)}`)
      assert.ok(a.stand < 0.3)
      checked++
    }
  }
  assert.ok(checked > 100)
})

/** How far a body (a capsule along its up) reaches into the nearest of the terraces' parapets. */
function inParapet(a: Inhabitant, nav: NavGraph): number {
  // Its own body, as settle() keeps it clear (a look's measured body, else the default): measured
  // with the default's radius, the narrower defaults' bodies (0.49 against 0.53) read as inside.
  const { radius: r, height: h } = a.body ?? DEFAULT_BODY
  const o = [0, 1, 2].map((i) => a.pos[i] + a.offset[i] + a.exit[i] + a.up[i] * a.stand)
  let worst = 0
  for (let s = 0; s <= 8; s++) {
    const p = o.map((v, i) => v + a.up[i] * (r + ((h - 2 * r) * s) / 8))
    for (const { solid: v } of nav.parapets) {
      const xs = v.polygon.map((q) => q[0])
      const zs = v.polygon.map((q) => q[1])
      const lo = [Math.min(...xs), v.y0, Math.min(...zs)]
      const hi = [Math.max(...xs), v.y1, Math.max(...zs)]
      worst = Math.max(worst, r - Math.hypot(...[0, 1, 2].map((i) => Math.max(lo[i] - p[i], 0, p[i] - hi[i]))))
    }
  }
  return worst
}

/** Play's world with both buildings grown over: planted at every third cell round their feet. */
function grownPlay() {
  const sim = new StudioSim(HOMES)
  ;[...sim.game.building.ground].filter((_, i) => i % 3 === 0).forEach((c, k) => sim.game.plant(k % 2, c))
  sim.game.advance(1600)
  sim.update(1 / 60)
  return sim
}

test('a terrace’s parapet: a body on a roof cell under one is moved clear of it, onto the roof', () => {
  const sim = grownPlay()
  // The graph of the grown world (the studio's own is rebuilt on its own clock).
  const nav = navFromGame(sim.game)
  const b = nav.building
  assert.ok(nav.parapets.length > 0, 'Play’s buildings have terraces with parapets')
  // Every walkable roof cell lying under a parapet: the outermost row, 0.125 in from an edge the parapet covers to 0.18.
  const under = [...Array(b.count).keys()].filter((c) => nav.walkable[c] && b.ny[c] > 0.9 && nav.placeOf(c).structure < 0 && nav.parapets.some(({ solid: v }) => {
    const xs = v.polygon.map((q) => q[0])
    const zs = v.polygon.map((q) => q[1])
    return b.px[c] > Math.min(...xs) && b.px[c] < Math.max(...xs) && b.pz[c] > Math.min(...zs) && b.pz[c] < Math.max(...zs) && Math.abs(v.y0 - b.py[c]) < 0.3
  }))
  assert.ok(under.length > 20, `${under.length} roof cells under a parapet`)
  const a = sim.agents[0]
  a.life = 'awake'
  let worst = 0
  for (const cell of under) {
    a.cell = cell
    a.next = -1
    a.pos = nav.pos(cell)
    a.up = nav.normal(cell)
    a.stand = nav.stand[cell]
    a.offset = [0, 0, 0]
    a.exit = [0, 0, 0]
    // Standing on its cell, it is in the parapet — up to its whole radius.
    for (let k = 0; k < 30; k++) settle([a], nav, 0.1)
    worst = Math.max(worst, inParapet(a, nav))
  }
  assert.ok(worst < 0.05, `the deepest still ${worst.toFixed(2)} into a parapet`)
})

test('Play’s world, four minutes: bodies on a building’s roof are almost never in a parapet', () => {
  // Before parapets were known to the bodies: 1,015 of 4,943 samples on a roof were in one, by up to 0.53.
  const sim = grownPlay()
  let roof = 0
  let inside = 0
  for (let f = 0; f < 60 * 240; f++) {
    sim.update(1 / 60)
    if (f % 6) continue
    for (const a of sim.agents) {
      if (a.life !== 'awake' || a.cell < 0 || sim.nav.building.ny[a.cell] < 0.8 || sim.nav.placeOf(a.cell).structure >= 0) continue
      roof++
      if (inParapet(a, sim.nav) > 0.05) inside++
    }
  }
  assert.ok(roof > 1000, `${roof} samples on a roof`)
  assert.ok(inside / roof < 0.01, `${inside} of ${roof} on a roof in a parapet`)
})

test('Play’s world, two minutes: a body’s shift doesn’t shake — it doesn’t turn back on itself frame after frame', () => {
  // Before: the footing check cut a shift to a fixed 0.4 of it, so a body pressed off a structure's
  // edge was cut, back on its footing, pushed out again — every other frame — and deep in a curved
  // structure the push changed sides each frame. 555 reversals of the shift in these two minutes.
  const sim = grownPlay()
  const last = new Map<number, [number, number, number][]>()
  let reversals = 0
  for (let f = 0; f < 60 * 120; f++) {
    sim.update(1 / 60)
    for (const a of sim.agents) {
      if (a.life !== 'awake' || a.cell < 0 || a.fallen) {
        last.delete(a.id)
        continue
      }
      const h = last.get(a.id) ?? []
      h.push([...a.offset])
      if (h.length > 3) h.shift()
      last.set(a.id, h)
      if (h.length < 3) continue
      const v1 = h[1].map((x, i) => x - h[0][i])
      const v2 = h[2].map((x, i) => x - h[1][i])
      const l1 = Math.hypot(...v1)
      const l2 = Math.hypot(...v2)
      // Faster than a quarter unit a second, and back the way it came: a shake, not a slide.
      if (l1 > 0.004 && l2 > 0.004 && v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2] < -0.5 * l1 * l2) reversals++
    }
  }
  assert.ok(reversals < 60, `${reversals} reversals of a body's shift`)
})

/** How far a body's capsule reaches into the building's solids: rings round its axis, at its feet, middle and head. */
function inSolids(a: Inhabitant, nav: NavGraph): number {
  const { radius: r, height: h } = DEFAULT_BODY
  const up = a.up
  const ref = Math.abs(up[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v))
  const e1 = unit(cross(up, ref))
  const e2 = unit(cross(up, e1))
  const p = [0, 1, 2].map((i) => a.pos[i] + a.offset[i] + a.exit[i] + up[i] * (a.stand + DEFAULT_BODY.lift))
  let worst = 0
  for (const along of [r, h / 2, h - r])
    for (let s = 0; s <= r; s += r / 4)
      for (let k = 0; k < 12; k++) {
        const t = (k / 12) * Math.PI * 2
        const q = [0, 1, 2].map((i) => p[i] + up[i] * along + (e1[i] * Math.cos(t) + e2[i] * Math.sin(t)) * s)
        if (nav.solids.some((v) => q[1] > v.y0 + 0.02 && q[1] < v.y1 && inPolygon(v.polygon, q[0], q[2]))) worst = Math.max(worst, r - s)
      }
  return worst
}
function inPolygon(poly: [number, number][], x: number, z: number) {
  let h = false
  for (let a = 0, c = poly.length - 1; a < poly.length; c = a++) {
    const [xa, za] = poly[a]
    const [xc, zc] = poly[c]
    if (za > z !== zc > z && x < ((xc - xa) * (z - za)) / (zc - za) + xa) h = !h
  }
  return h
}

test('wall to a structure’s root: a shift carried into the wall is undone, not pushed deeper', () => {
  // Walking off a wall onto a structure's root, a body's shift along the wall turned with its up and
  // carried its middle past the wall's face — where the building's push, "away from the nearest
  // surface point", points further in. In a guided world it ran 0.88 into the tower while the
  // solid's exit pulled 0.63 back: a third of its width in the wall. Here, on every deck cell beside
  // a wall, a body is started shifted 0.9 into it and given a second and a half to come out.
  const sim = scene('bridged')
  const nav = sim.nav
  const b = nav.building
  const a = sim.agents[0]
  a.life = 'awake'
  const rest = sim.agents.slice(1)
  for (const o of rest) o.cell = -1
  const beside = [...Array(b.count).keys()].filter((c) => nav.walkable[c] && nav.placeOf(c).structure >= 0 && b.ny[c] > 0.7 && nav.solids.some((v) => v.y1 - v.y0 > 2 && b.py[c] > v.y0 && b.py[c] < v.y1 && [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([dx, dz]) => inPolygon(v.polygon, b.px[c] + dx, b.pz[c] + dz))))
  assert.ok(beside.length >= 4, `${beside.length} deck cells beside a wall`)
  let worst = 0
  for (const cell of beside) {
    const into = [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].find(([dx, dz]) => nav.solids.some((v) => v.y1 - v.y0 > 2 && b.py[cell] > v.y0 && b.py[cell] < v.y1 && inPolygon(v.polygon, b.px[cell] + dx, b.pz[cell] + dz)))!
    a.cell = cell
    a.next = -1
    a.pos = nav.pos(cell)
    a.up = nav.normal(cell)
    a.offset = [into[0] * 1.5, 0, into[1] * 1.5]
    a.exit = [0, 0, 0]
    for (let k = 0; k < 90; k++) settle([a], nav, 1 / 60)
    worst = Math.max(worst, inSolids(a, nav))

  }
  assert.ok(worst < 0.15, `${beside.length} cells, deepest ${worst.toFixed(2)} into the wall`)
})
