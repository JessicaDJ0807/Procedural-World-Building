import * as THREE from 'three'
import type { BuildGame } from './game'
import type { TipDecision } from '../wildform/growth'
import type { Living, V3 } from './living'
import { SURFACE, type SurfaceKind } from './surfaces'
import { D, H, W, Town } from './town'
import { TOWN_SCALE } from './townBuilding'
import { cellX, cellZ, roofKind } from './townMesh'
import { LOCK } from './town'
import type { Inhabitant } from '../inhabitants/agent'
import type { NavGraph } from '../inhabitants/nav'
import { currentBody } from '../inhabitants/space'

/**
 * The final-review overlays drawn in growth units (a block is 3), beside the Debug layer's own
 * (debugLayer.ts orchestrates both). Each builder reads the game's data and returns one object to
 * draw; none of them decides anything or writes to what it reads.
 *
 * One palette for meaning, across every overlay (REVIEW_COLOURS): green valid, yellow lower
 * priority or conditional, red refused or obstructed, cyan the selected or chosen one, pink the
 * living architecture — so a colour reads the same in the growth, the mutations and the navigation.
 */

export const REVIEW_COLOURS = {
  valid: '#5fbf5a',
  lower: '#e0c548',
  refused: '#d9644e',
  selected: '#5ee6f0',
  chosen: '#ffffff',
  living: '#ff6fae',
  frame: '#ffb3d4',
  roots: '#c49a6c',
  cables: '#59b3ad',
  anchor: '#ffffff',
  bounds: '#ff6fae',
  home: '#6fb7ff',
  intermediate: '#c9a3ff',
  player: '#8fd16a',
  grid: '#e8e4d8',
  normal: '#9ab4d9',
}

/** Surface kinds, one colour each, for the classification view. */
export const SURFACE_COLOURS: Record<SurfaceKind, string> = {
  [SURFACE.wall]: '#c9c2b0',
  [SURFACE.roofFlat]: '#7fbf6a',
  [SURFACE.roofSlope]: '#d4b04a',
  [SURFACE.ridge]: '#f08a3c',
  [SURFACE.eave]: '#e0c548',
  [SURFACE.gable]: '#b58a5a',
  [SURFACE.deckTop]: '#ff6fae',
  [SURFACE.deckRim]: '#ff9fcb',
  [SURFACE.underside]: '#8a6a9a',
  [SURFACE.support]: '#c9a3ff',
  [SURFACE.junction]: '#ffffff',
  [SURFACE.ground]: '#8fd16a',
}

/** Navigation regions: the eight largest get these, smaller ones grey. */
export const REGION_COLOURS = ['#6fb7ff', '#ff9f6b', '#8fd16a', '#c9a3ff', '#ffe066', '#5ee6f0', '#f4a3d6', '#e8d27a']
export const REGION_SMALL = '#8a8a8a'

export type Mat = <T extends THREE.Material>(key: string, make: () => T) => T

const noRaycast = () => {}
const S = TOWN_SCALE

export function lineMaterial(colour: string, opacity = 0.85, vertexColors = false) {
  return new THREE.LineBasicMaterial({ color: vertexColors ? '#ffffff' : colour, vertexColors, transparent: true, opacity, depthWrite: false, depthTest: false })
}
export function pointMaterial(colour: string, size: number, vertexColors = false) {
  return new THREE.PointsMaterial({ color: vertexColors ? '#ffffff' : colour, size, sizeAttenuation: false, vertexColors, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false })
}

function segments(pos: number[], mat: THREE.Material, colours?: number[]) {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (colours) geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  const o = new THREE.LineSegments(geo, mat)
  o.raycast = noRaycast
  return o
}
function dots(pos: number[], mat: THREE.Material, colours?: number[]) {
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  if (colours) geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3))
  const o = new THREE.Points(geo, mat)
  o.raycast = noRaycast
  return o
}

/** A polyline as segment pairs. */
function polyline(out: number[], pts: readonly V3[], lift: V3 = [0, 0, 0]) {
  for (let k = 1; k < pts.length; k++) out.push(pts[k - 1][0] + lift[0], pts[k - 1][1] + lift[1], pts[k - 1][2] + lift[2], pts[k][0] + lift[0], pts[k][1] + lift[1], pts[k][2] + lift[2])
}

/** The twelve edges of an axis-aligned box. */
function box(out: number[], a: V3, b: V3) {
  const [x0, y0, z0] = a
  const [x1, y1, z1] = b
  const c: V3[] = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) out.push(...c[i], ...c[j])
}

/** A town block's box in growth units, a little inset so neighbours' edges don't coincide. */
function blockBox(out: number[], x: number, y: number, z: number, inset = 0.06) {
  const cx = cellX(x) * S
  const cz = cellZ(z) * S
  const h = S / 2 - inset
  box(out, [cx - h, y * S + inset, cz - h], [cx + h, (y + 1) * S - inset, cz + h])
}

/** Cells as translucent tiles on their own surfaces, coloured one by one. */
export function cellTiles(game: BuildGame, cells: ArrayLike<number>, colour: (cell: number, c: THREE.Color) => THREE.Color, mat: THREE.Material, size = 0.82) {
  const b = game.building
  const geo = new THREE.PlaneGeometry(b.cell * size, b.cell * size)
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length))
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const zAxis = new THREE.Vector3(0, 0, 1)
  const n = new THREE.Vector3()
  const p = new THREE.Vector3()
  const one = new THREE.Vector3(1, 1, 1)
  const c = new THREE.Color()
  for (let k = 0; k < cells.length; k++) {
    const i = cells[k]
    n.set(b.nx[i], b.ny[i], b.nz[i])
    q.setFromUnitVectors(zAxis, n)
    p.set(b.px[i], b.py[i], b.pz[i]).addScaledVector(n, 0.06)
    mesh.setMatrixAt(k, m4.compose(p, q, one))
    mesh.setColorAt(k, colour(i, c))
  }
  mesh.count = cells.length
  mesh.computeBoundingSphere()
  mesh.raycast = noRaycast
  return mesh
}

export const tileMaterial = () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })

const cellPos = (game: BuildGame, i: number, lift = 0): V3 => {
  const b = game.building
  return [b.px[i] + b.nx[i] * lift, b.py[i] + b.ny[i] * lift, b.pz[i] + b.nz[i] * lift]
}

// --- vegetation: the growth's last decision ---

/**
 * Every tip's last decision (WildGrowth.trace): a spoke to each of its eight neighbours — red
 * where a gate refused it before scoring, yellow where it was scored and lost, green for the
 * runner-up, cyan for the best (solid if entered, dimmer if the entry roll failed). The selected
 * tip's spokes are drawn heavier and its candidates as dots; the rest are drawn faint, so one
 * decision reads at a time without hiding the others.
 */
export function buildCandidates(game: BuildGame, trace: readonly TipDecision[], selected: TipDecision | null, mat: Mat): THREE.Object3D {
  const group = new THREE.Group()
  const c = new THREE.Color()
  const faint: number[] = []
  const faintCol: number[] = []
  const bold: number[] = []
  const boldCol: number[] = []
  const marks: number[] = []
  const markCol: number[] = []
  for (const d of trace) {
    const sel = d === selected
    const from = cellPos(game, d.cell, 0.3)
    for (const k of d.candidates) {
      if (k.cell < 0) continue
      const isBest = k.cell === d.best
      const isSecond = k.cell === d.second
      const colour = k.refused ? REVIEW_COLOURS.refused : isBest ? REVIEW_COLOURS.selected : isSecond ? REVIEW_COLOURS.valid : REVIEW_COLOURS.lower
      c.set(colour)
      if (isBest && !(d.outcome === 'entered' || d.outcome === 'branched')) c.multiplyScalar(0.7)
      const to = cellPos(game, k.cell, 0.3)
      // A refused spoke stops short: the tip looked, and went no further.
      const f = k.refused ? 0.6 : 1
      const end: V3 = [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f]
      const pos = sel ? bold : faint
      const col = sel ? boldCol : faintCol
      pos.push(...from, ...end)
      col.push(c.r, c.g, c.b, c.r, c.g, c.b)
      if (sel) {
        marks.push(...end)
        markCol.push(c.r, c.g, c.b)
      }
    }
  }
  group.add(segments(faint, mat('cand-faint', () => lineMaterial('#ffffff', 0.35, true)), faintCol))
  group.add(segments(bold, mat('cand-bold', () => lineMaterial('#ffffff', 1, true)), boldCol))
  group.add(dots(marks, mat('cand-marks', () => pointMaterial('#ffffff', 9, true)), markCol))
  // The tips themselves: white dots; the selected one a cyan ring of points.
  const tips: number[] = []
  for (const d of trace) tips.push(...cellPos(game, d.cell, 0.3))
  group.add(dots(tips, mat('cand-tips', () => pointMaterial(REVIEW_COLOURS.chosen, 5))))
  if (selected) group.add(ring(cellPos(game, selected.cell, 0.32), normalOf(game, selected.cell), 0.55, mat('sel-ring', () => lineMaterial(REVIEW_COLOURS.selected, 1))))
  return group
}

const normalOf = (game: BuildGame, i: number): V3 => [game.building.nx[i], game.building.ny[i], game.building.nz[i]]

/** A circle round `centre` in the plane facing `normal`, as segment pairs into `out`. */
function ringPoints(out: number[], centre: V3, normal: V3, r: number, seg = 32) {
  const n = new THREE.Vector3(...normal).normalize()
  const u = new THREE.Vector3().crossVectors(n, Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize()
  const v = new THREE.Vector3().crossVectors(n, u).normalize()
  const at = (a: number) => [centre[0] + (u.x * Math.cos(a) + v.x * Math.sin(a)) * r, centre[1] + (u.y * Math.cos(a) + v.y * Math.sin(a)) * r, centre[2] + (u.z * Math.cos(a) + v.z * Math.sin(a)) * r]
  for (let k = 0; k < seg; k++) out.push(...at((k / seg) * Math.PI * 2), ...at(((k + 1) / seg) * Math.PI * 2))
}

function ring(centre: V3, normal: V3, r: number, m: THREE.Material, seg = 32) {
  const out: number[] = []
  ringPoints(out, centre, normal, r, seg)
  return segments(out, m)
}

// --- living architecture: the structure's skeleton ---

/** Every point a structure is planned from: for its bounds. */
export function livingPoints(l: Living): V3[] {
  return [...l.decks.flatMap((d) => d.centre), ...l.frame.flat(), ...l.roots.flat(), ...(l.trunks ?? []).flat(), ...(l.cables ?? []).flat(), l.node]
}

export function livingBounds(l: Living): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (const p of livingPoints(l))
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], p[k])
      max[k] = Math.max(max[k], p[k])
    }
  return { min, max }
}

/**
 * Each structure as `planLiving` planned it — the curves it is grown from, not its mesh: each
 * deck's centreline (pink) and its edges at ± width/2 (the swept surface's outline), the frame's
 * rails and ribs (light pink), roots and trunks (bark), the Draper's cables (teal), the node it
 * grew from and the blocks it is anchored to (white boxes — the static town it grew between), and
 * its bounds. The selected structure is drawn opaque; the rest at half strength.
 */
export function buildSkeleton(living: readonly Living[], selectedId: number | null, mat: Mat): THREE.Object3D {
  const group = new THREE.Group()
  for (const pass of ['rest', 'selected'] as const) {
    const deck: number[] = []
    const edge: number[] = []
    const frame: number[] = []
    const roots: number[] = []
    const cables: number[] = []
    const anchors: number[] = []
    const bounds: number[] = []
    const nodes: number[] = []
    for (const l of living) {
      if ((l.id === selectedId) !== (pass === 'selected')) continue
      for (const d of l.decks) {
        polyline(deck, d.centre, [0, 0.05, 0])
        // The deck's two edges: the centreline offset across by half its width.
        const left: V3[] = []
        const right: V3[] = []
        d.centre.forEach((p, k) => {
          const a = d.centre[Math.max(0, k - 1)]
          const b = d.centre[Math.min(d.centre.length - 1, k + 1)]
          const t = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).normalize()
          const across: V3 = [-t.z, 0, t.x]
          const w = d.width[k] / 2
          left.push([p[0] + across[0] * w, p[1] + 0.05, p[2] + across[2] * w])
          right.push([p[0] - across[0] * w, p[1] + 0.05, p[2] - across[2] * w])
        })
        polyline(edge, left)
        polyline(edge, right)
        // Ribs across every second sample: where the swept section is laid.
        for (let k = 0; k < left.length; k += 2) edge.push(...left[k], ...right[k])
      }
      for (const f of l.frame) polyline(frame, f)
      for (const r of [...l.roots, ...(l.trunks ?? [])]) polyline(roots, r)
      for (const c of l.cables ?? []) polyline(cables, c)
      blockBox(anchors, ...l.ends.from)
      if (l.ends.to) blockBox(anchors, ...l.ends.to)
      const { min, max } = livingBounds(l)
      box(bounds, min, max)
      nodes.push(...l.node)
    }
    const k = pass === 'selected' ? 1 : 0.5
    group.add(segments(deck, mat(`sk-deck-${pass}`, () => lineMaterial(REVIEW_COLOURS.living, 1 * k))))
    group.add(segments(edge, mat(`sk-edge-${pass}`, () => lineMaterial(REVIEW_COLOURS.living, 0.7 * k))))
    group.add(segments(frame, mat(`sk-frame-${pass}`, () => lineMaterial(REVIEW_COLOURS.frame, 0.8 * k))))
    group.add(segments(roots, mat(`sk-roots-${pass}`, () => lineMaterial(REVIEW_COLOURS.roots, 0.85 * k))))
    group.add(segments(cables, mat(`sk-cables-${pass}`, () => lineMaterial(REVIEW_COLOURS.cables, 0.9 * k))))
    group.add(segments(anchors, mat(`sk-anchor-${pass}`, () => lineMaterial(REVIEW_COLOURS.anchor, 0.9 * k))))
    group.add(segments(bounds, mat(`sk-bounds-${pass}`, () => lineMaterial(REVIEW_COLOURS.bounds, 0.3 * k))))
    group.add(dots(nodes, mat(`sk-node-${pass}`, () => pointMaterial(REVIEW_COLOURS.living, pass === 'selected' ? 16 : 11))))
  }
  return group
}

/**
 * The surfaces living architecture has added to the building (cells whose `structure` is set —
 * they exist only once a structure has matured), green where the inhabitants can walk them now
 * (the nav graph's own mask), grey where they can't (undersides; deck tops not yet joined). And
 * the pitched roofs' patch cells, faint yellow, for contrast: surfaces added by a rule, not grown.
 */
export function buildLivingSurfaces(game: BuildGame, nav: NavGraph | null, mat: Mat): THREE.Object3D {
  const info = game.surface
  const living: number[] = []
  const roofs: number[] = []
  for (let i = info.baseCount; i < game.building.count; i++) {
    if (info.structure[i] >= 0) living.push(i)
    else if (info.kind[i] !== SURFACE.ground) roofs.push(i)
  }
  const group = new THREE.Group()
  const walk = new THREE.Color(REVIEW_COLOURS.valid)
  const no = new THREE.Color('#8a8a8a')
  group.add(cellTiles(game, living, (i, c) => c.copy(nav && nav.building === game.building && nav.walkable[i] ? walk : no), mat('ls-tiles', tileMaterial)))
  group.add(cellTiles(game, roofs, (_i, c) => c.set(REVIEW_COLOURS.lower), mat('ls-roofs', () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))))
  return group
}

// --- navigation ---

/** Region colours: the largest regions first. */
export function regionPalette(nav: NavGraph): (r: number) => string {
  const order = nav.regionSize.map((s, r) => [s, r]).sort((a, b) => b[0] - a[0])
  const colour = new Map<number, string>()
  order.forEach(([size, r], k) => colour.set(r, k < REGION_COLOURS.length && size >= 20 ? REGION_COLOURS[k] : REGION_SMALL))
  return (r) => colour.get(r) ?? REGION_SMALL
}

/**
 * The navigation graph as the inhabitants use it (NavGraph): every walkable cell, coloured by its
 * connected region (flood fill), and every edge between walkable neighbours. A region in one
 * colour is one place an inhabitant can walk to from anywhere in it; two colours meeting nowhere
 * are disconnected. Cells too small to count as a region (< 20) are grey.
 */
export function buildNavGraph(nav: NavGraph, mat: Mat): THREE.Object3D {
  const b = nav.building
  const colourOf = regionPalette(nav)
  const c = new THREE.Color()
  const pos: number[] = []
  const col: number[] = []
  const edges: number[] = []
  const edgeCol: number[] = []
  const lift = 0.18
  for (let i = 0; i < b.count; i++) {
    if (!nav.walkable[i]) continue
    c.set(colourOf(nav.region[i]))
    const p = [b.px[i] + b.nx[i] * lift, b.py[i] + b.ny[i] * lift, b.pz[i] + b.nz[i] * lift]
    pos.push(...p)
    col.push(c.r, c.g, c.b)
    for (let k = 0; k < 8; k++) {
      const n = b.neighbours[i * 8 + k]
      // Each edge once.
      if (n <= i || !nav.walkable[n]) continue
      edges.push(...p, b.px[n] + b.nx[n] * lift, b.py[n] + b.ny[n] * lift, b.pz[n] + b.nz[n] * lift)
      edgeCol.push(c.r, c.g, c.b, c.r, c.g, c.b)
    }
  }
  const group = new THREE.Group()
  group.add(segments(edges, mat('nav-edges', () => lineMaterial('#ffffff', 0.35, true)), edgeCol))
  group.add(dots(pos, mat('nav-nodes', () => pointMaterial('#ffffff', 3, true)), col))
  return group
}

/**
 * Headroom: walkable cells where the body doesn't fit (`nav.fits` — a surface between its feet
 * and its head, within half its radius of its axis), red. The only per-cell obstruction the
 * inhabitants compute; it rules out rest, shelter and observe spots and a nest's clearance.
 */
export function buildHeadroom(nav: NavGraph, mat: Mat): THREE.Object3D {
  const b = nav.building
  const pos: number[] = []
  for (let i = 0; i < b.count; i++) if (nav.walkable[i] && !nav.fits(i)) pos.push(b.px[i] + b.nx[i] * 0.25, b.py[i] + b.ny[i] * 0.25, b.pz[i] + b.nz[i] * 0.25)
  return dots(pos, mat('headroom', () => pointMaterial(REVIEW_COLOURS.refused, 6)))
}

/**
 * Each awake inhabitant's body as the space checks use it: the capsule (radius and height,
 * along its up), and the 2 × radius ring inside which a spot counts as taken by another — the
 * nearest thing to a perception radius the inhabitants have.
 */
export function buildBodies(agents: Inhabitant[], selectedId: number | null, mat: Mat): THREE.Object3D {
  const group = new THREE.Group()
  const caps: number[] = []
  const taken: number[] = []
  const sel: number[] = []
  for (const a of agents) {
    if (a.life === 'dormant') continue
    const body = a.body ?? currentBody()
    const up = new THREE.Vector3(...a.up).normalize()
    const base = new THREE.Vector3(...a.pos).addScaledVector(up, body.lift)
    const out = a.id === selectedId ? sel : caps
    for (const h of [0, body.height * 0.5, body.height]) {
      const centre = base.clone().addScaledVector(up, h)
      ringPoints(out, [centre.x, centre.y, centre.z], [up.x, up.y, up.z], body.radius)
    }
    const side = new THREE.Vector3().crossVectors(up, new THREE.Vector3(1, 0, 0))
    if (side.lengthSq() < 1e-4) side.set(0, 0, 1)
    side.normalize().multiplyScalar(body.radius)
    const side2 = new THREE.Vector3().crossVectors(up, side).normalize().multiplyScalar(body.radius)
    for (const s of [side, side.clone().negate(), side2, side2.clone().negate()]) {
      const p0 = base.clone().add(s)
      const p1 = p0.clone().addScaledVector(up, body.height)
      out.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z)
    }
    ringPoints(taken, [base.x, base.y + 0.02, base.z], [up.x, up.y, up.z], body.radius * 2, 40)
  }
  group.add(segments(caps, mat('bodies', () => lineMaterial(REVIEW_COLOURS.chosen, 0.8))))
  group.add(segments(sel, mat('bodies-sel', () => lineMaterial(REVIEW_COLOURS.selected, 1))))
  group.add(segments(taken, mat('bodies-taken', () => lineMaterial(REVIEW_COLOURS.lower, 0.55))))
  return group
}

// --- buildings ---

/**
 * The town's grid (14 × 14 on the lawn) and every filled cell as a box by role — home (blue),
 * intermediate volume (violet), a player's block (green) — and each building mass's bounds.
 */
export function buildGrid(game: BuildGame, mat: Mat): THREE.Object3D {
  const t = game.town
  const group = new THREE.Group()
  const grid: number[] = []
  const y = 0.05
  for (let x = 0; x <= W; x++) grid.push((x - W / 2) * S, y, (-D / 2) * S, (x - W / 2) * S, y, (D / 2) * S)
  for (let z = 0; z <= D; z++) grid.push((-W / 2) * S, y, (z - D / 2) * S, (W / 2) * S, y, (z - D / 2) * S)
  group.add(segments(grid, mat('grid', () => lineMaterial(REVIEW_COLOURS.grid, 0.35))))
  const byRole: Record<'home' | 'intermediate' | 'player', number[]> = { home: [], intermediate: [], player: [] }
  for (let yy = 0; yy < H; yy++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        if (!t.filled(x, yy, z)) continue
        const role = t.locked[Town.index(x, yy, z)]
        blockBox(byRole[role === LOCK.intermediate ? 'intermediate' : role ? 'home' : 'player'], x, yy, z)
      }
  for (const [k, pos] of Object.entries(byRole)) group.add(segments(pos, mat(`grid-${k}`, () => lineMaterial(REVIEW_COLOURS[k as 'home'], 0.75))))
  const bounds: number[] = []
  for (const m of massBounds(game)) box(bounds, [cellX(m.x0) * S - S / 2 - 0.15, 0, cellZ(m.z0) * S - S / 2 - 0.15], [cellX(m.x1) * S + S / 2 + 0.15, (m.y1 + 1) * S + 0.15, cellZ(m.z1) * S + S / 2 + 0.15])
  group.add(segments(bounds, mat('grid-bounds', () => lineMaterial('#ffffff', 0.55))))
  return group
}

/** Each connected building (Town.masses): its block count, its bounds on the grid, and its role. */
export function massBounds(game: BuildGame) {
  const t = game.town
  const masses = t.masses()
  const out = new Map<number, { id: number; blocks: number; x0: number; x1: number; y1: number; z0: number; z1: number; home: boolean }>()
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        if (!t.filled(x, y, z)) continue
        const i = Town.index(x, y, z)
        const m = masses[i]
        const o = out.get(m) ?? { id: m, blocks: 0, x0: x, x1: x, y1: y, z0: z, z1: z, home: false }
        o.blocks++
        o.x0 = Math.min(o.x0, x)
        o.x1 = Math.max(o.x1, x)
        o.z0 = Math.min(o.z0, z)
        o.z1 = Math.max(o.z1, z)
        o.y1 = Math.max(o.y1, y)
        if (t.locked[i] === LOCK.home) o.home = true
        out.set(m, o)
      }
  return [...out.values()]
}

/**
 * The separation between every pair of buildings: the nearest pair of blocks, horizontally (in
 * blocks), as a line — what a bridge has to span (a bridge reaches 5).
 */
export function separations(game: BuildGame): { a: number; b: number; gap: number; from: V3; to: V3 }[] {
  const t = game.town
  const masses = t.masses()
  const cols = new Map<number, [number, number, number][]>()
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        if (!t.filled(x, y, z)) continue
        const m = masses[Town.index(x, y, z)]
        const list = cols.get(m) ?? []
        list.push([x, y, z])
        cols.set(m, list)
      }
  const ids = [...cols.keys()]
  const out: { a: number; b: number; gap: number; from: V3; to: V3 }[] = []
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      let best = Infinity
      let pair: [[number, number, number], [number, number, number]] | null = null
      for (const p of cols.get(ids[i])!)
        for (const q of cols.get(ids[j])!) {
          // Face to face: the gap between blocks, not between their centres.
          const d = Math.hypot(Math.max(0, Math.abs(p[0] - q[0]) - 1), Math.max(0, Math.abs(p[2] - q[2]) - 1)) + 0.01 * Math.abs(p[1] - q[1])
          if (d < best) {
            best = d
            pair = [p, q]
          }
        }
      if (pair) out.push({ a: ids[i], b: ids[j], gap: Math.round(best * 10) / 10, from: [cellX(pair[0][0]) * S, (pair[0][1] + 0.5) * S, cellZ(pair[0][2]) * S], to: [cellX(pair[1][0]) * S, (pair[1][1] + 0.5) * S, cellZ(pair[1][2]) * S] })
    }
  return out.sort((p, q) => p.gap - q.gap).slice(0, 6)
}

export function buildSeparations(game: BuildGame, mat: Mat): THREE.Object3D {
  const pos: number[] = []
  for (const s of separations(game)) pos.push(...s.from, ...s.to)
  return segments(pos, mat('sep', () => lineMaterial(REVIEW_COLOURS.lower, 1)))
}

/** Roof kinds, by the neighbour rule (townMesh.ts roofKind), one colour each. */
export const ROOF_COLOURS = { terrace: '#7fbf6a', 'gable-x': '#f08a3c', 'gable-z': '#e0c548', hip: '#c9a3ff' } as const

/** Every top block's roof, from its neighbours: a tile on the roof in the kind's colour, and the label (placed by the layer). */
export function roofCells(game: BuildGame): { x: number; y: number; z: number; kind: keyof typeof ROOF_COLOURS }[] {
  const t = game.town
  const out: { x: number; y: number; z: number; kind: keyof typeof ROOF_COLOURS }[] = []
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) {
        if (!t.filled(x, y, z)) continue
        const k = roofKind(t, x, y, z)
        if (k) out.push({ x, y, z, kind: k })
      }
  return out
}

export function buildRoofRules(game: BuildGame, mat: Mat): THREE.Object3D {
  const group = new THREE.Group()
  const geo = new THREE.PlaneGeometry(S * 0.7, S * 0.7).rotateX(-Math.PI / 2)
  const cells = roofCells(game)
  const mesh = new THREE.InstancedMesh(geo, mat('roof-tiles', () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, depthWrite: false, depthTest: false, side: THREE.DoubleSide })), Math.max(1, cells.length))
  const m4 = new THREE.Matrix4()
  const c = new THREE.Color()
  cells.forEach((r, k) => {
    // Over the roof's ridge, so a pitched roof doesn't hide its tile.
    mesh.setMatrixAt(k, m4.makeTranslation(cellX(r.x) * S, (r.y + 1) * S + 1.4, cellZ(r.z) * S))
    mesh.setColorAt(k, c.set(ROOF_COLOURS[r.kind]))
  })
  mesh.count = cells.length
  mesh.computeBoundingSphere()
  mesh.raycast = noRaycast
  group.add(mesh)
  // The neighbours each roof read: a short tick toward every filled side at its height.
  const ticks: number[] = []
  for (const r of cells) {
    const cx = cellX(r.x) * S
    const cz = cellZ(r.z) * S
    const y = (r.y + 1) * S + 1.45
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (game.town.filled(r.x + dx, r.y, r.z + dz)) ticks.push(cx, y, cz, cx + dx * S * 0.5, y, cz + dz * S * 0.5)
  }
  group.add(segments(ticks, mat('roof-ticks', () => lineMaterial('#ffffff', 0.9))))
  return group
}

/** Every cell's surface kind (surfaces.ts), as a tile in the kind's colour. */
export function buildSurfaceKinds(game: BuildGame, mat: Mat): THREE.Object3D {
  const all = Array.from({ length: game.building.count }, (_, i) => i)
  return cellTiles(game, all, (i, c) => c.set(SURFACE_COLOURS[game.surface.kind[i] as SurfaceKind] ?? '#888'), mat('kinds', tileMaterial))
}

/** Each cell's normal, a short line — every `every`th cell, so a dense town stays legible. */
export function buildNormals(game: BuildGame, mat: Mat, every = 3): THREE.Object3D {
  const b = game.building
  const pos: number[] = []
  for (let i = 0; i < b.count; i += every) pos.push(b.px[i], b.py[i], b.pz[i], b.px[i] + b.nx[i] * 0.7, b.py[i] + b.ny[i] * 0.7, b.pz[i] + b.nz[i] * 0.7)
  return segments(pos, mat('normals', () => lineMaterial(REVIEW_COLOURS.normal, 0.8)))
}

/**
 * A Guided Start candidate's blocks, as boxes on the grid: green if it passed every check,
 * red if refused, cyan for the one chosen — to show the candidates the generator weighed, in
 * place, without making any of them the world.
 */
export function buildGhost(cells: Uint8Array, colour: string, mat: Mat): THREE.Object3D {
  const pos: number[] = []
  for (let y = 0; y < H; y++)
    for (let z = 0; z < D; z++)
      for (let x = 0; x < W; x++) if (cells[Town.index(x, y, z)]) blockBox(pos, x, y, z, 0.12)
  return segments(pos, mat(`ghost-${colour}`, () => lineMaterial(colour, 1)))
}

// --- environment: the fields the growth reads ---

/** A 0–1 field per cell (world.sun, world.moisture) on a two-colour ramp. */
export function buildField(game: BuildGame, values: Float32Array, lo: string, hi: string, key: string, mat: Mat): THREE.Object3D {
  const a = new THREE.Color(lo)
  const b = new THREE.Color(hi)
  const all = Array.from({ length: game.building.count }, (_, i) => i)
  return cellTiles(game, all, (i, c) => c.copy(a).lerp(b, Math.max(0, Math.min(1, values[i]))), mat(key, tileMaterial))
}

// --- settlement (inhabitants/settlement.ts) ---

/** What a site's verdict is drawn in: the best (cyan), valid (green), or the kind of check that failed first. */
export const SETTLEMENT_COLOURS = {
  best: '#7dd3fc',
  valid: '#5fbf5a',
  /** Not enough green: growth near it, established leaves. */
  green: '#e0c548',
  /** Nowhere to step out: a walkable cell, room for a body, a region, nobody there. */
  walk: '#d9644e',
  /** Too close, too crowded, or no room on its green for one more. */
  space: '#c7a6d9',
}

export type SiteVerdict = keyof typeof SETTLEMENT_COLOURS
export function siteVerdict(s: { missing: string | null }, best: boolean): SiteVerdict {
  if (best) return 'best'
  if (s.missing === null) return 'valid'
  if (s.missing === 'greenery' || s.missing === 'mature') return 'green'
  if (s.missing === 'spacing' || s.missing === 'crowd' || s.missing === 'capacity') return 'space'
  return 'walk'
}

/**
 * Every place a settler's pod could hang, as settlement scores it: a ring on its seat and a short
 * stalk up from it, coloured by verdict; the best site's exit (a line to the cell it would step
 * onto) and its crowd radius; and the pods already there, ringed.
 */
export function buildSettlement(report: { sites: { seat: V3; normal: V3; missing: string | null; cell: number; habitat: { exit: number } }[]; best: { cell: number; seat: V3; habitat: { exit: number } } | null }, nav: NavGraph | null, crowdRadius: number, pods: V3[], mat: Mat): THREE.Object3D {
  const group = new THREE.Group()
  const by: Record<SiteVerdict, number[]> = { best: [], valid: [], green: [], walk: [], space: [] }
  for (const s of report.sites) {
    const v = siteVerdict(s, report.best?.cell === s.cell)
    const out = by[v]
    ringPoints(out, [s.seat[0], s.seat[1] + 0.05, s.seat[2]], [0, 1, 0], v === 'best' ? 0.55 : 0.35, 20)
    out.push(s.seat[0], s.seat[1], s.seat[2], s.seat[0] + s.normal[0] * 0.3, s.seat[1] + (v === 'best' ? 1.6 : 0.8), s.seat[2] + s.normal[2] * 0.3)
  }
  const best = report.best
  if (best && nav && best.habitat.exit >= 0) {
    const e = nav.pos(best.habitat.exit)
    by.best.push(best.seat[0], best.seat[1] + 0.3, best.seat[2], e[0], e[1] + 0.2, e[2])
    ringPoints(by.best, [best.seat[0], best.seat[1] + 0.05, best.seat[2]], [0, 1, 0], crowdRadius, 64)
  }
  for (const k of Object.keys(by) as SiteVerdict[]) if (by[k].length) group.add(segments(by[k], mat(`settle-${k}`, () => lineMaterial(SETTLEMENT_COLOURS[k], k === 'best' ? 1 : 0.85))))
  const podRings: number[] = []
  for (const p of pods) ringPoints(podRings, [p[0], p[1] + 0.05, p[2]], [0, 1, 0], 0.8, 28)
  if (podRings.length) group.add(segments(podRings, mat('settle-pods', () => lineMaterial('#f4a3d6', 0.9))))
  return group
}
