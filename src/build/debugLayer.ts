import { CHECK_NAMES, LIFE_NAMES } from '../inhabitants/homes'
import * as THREE from 'three'
import type { BuildGame } from './game'
import { UNGROWABLE } from '../green/building'
import { ENTER_CUTOFF } from '../wildform/growth'
import { CLIMBER, SPREADER } from '../wildform/species'
import { COMBO_NAMES, KIND_TITLES, MATURE_AT, NODE_RULES, type NodeCandidate } from './living'
import { SEG } from './draper'
import { startReport } from './guidedStart'
import { BRIDGE_REACH } from './layout'
import { D, W } from './town'
import { TOWN_SCALE } from './townBuilding'
import { cellX, cellZ } from './townMesh'
import { BEHAVIOR_NAMES, type Inhabitant } from '../inhabitants/agent'
import { GOAL_NAMES } from '../inhabitants/mind'
import type { Population } from '../inhabitants/population'
import type { TipDecision } from '../wildform/growth'
import { ALL_LAYERS, SiteDebug, type SiteField, type SiteLayers, type SitePlacement } from './siteDebug'
import { DebugHistory, inhabitantReadout, navSummary, structureReadout, tipReadout, type DebugEvent, type InhabitantReadout, type NavSummary, type StructureReadout, type TipReadout } from './debugReadout'
import { buildBodies, buildCandidates, buildField, buildGhost, buildGrid, buildHeadroom, buildLivingSurfaces, buildNavGraph, buildNormals, buildRoofRules, buildSeparations, buildSkeleton, buildSurfaceKinds, massBounds, regionPalette, roofCells, separations, type Mat } from './reviewOverlays'
import type { PlacementSummary } from './siteDebug'

/**
 * The Debug layer: what the simulation is doing, drawn over the scene. Every
 * overlay reads the game's own data — the growth's layers and tips, the
 * fields' suitability, the node rules (`BuildGame.nodeCandidates`, which
 * shares `findNode`'s code), the inhabitants' state and routes — and draws
 * it; none of it decides anything, so turning one on or off can't change what
 * happens.
 *
 * Drawn in growth units under the scene's `grown` group. Each overlay is one
 * object whose geometry is rebuilt when its data changes, at most four times a
 * second (the inhabitants' every frame — there are six at most). Nothing casts
 * a shadow, and every object's `raycast` does nothing, so picking never sees
 * them. Off, the group is empty and hidden: the scene is as it was.
 */

/** What the inspectors follow: a growing tip (by its place in the last step's decisions), a structure, an inhabitant. */
export type DebugSelection = { kind: 'tip'; n: number } | { kind: 'structure'; id: number } | { kind: 'inhabitant'; id: number }

export type DebugOptions = {
  nodes: boolean
  directions: boolean
  suitability: boolean
  radius: boolean
  mutations: boolean
  inhabitants: boolean
  paths: boolean
  /** The starting architecture (Guided Start): footprints, the gap, ground kept clear, nests, walls facing the gap. */
  layout: boolean
  /** Simulation timing: frozen (growth, inhabitants, weather), its time scale, and a counter each Step bumps. */
  paused: boolean
  timeScale: number
  stepToken: number
  // --- final review: site (siteDebug.ts, scene units) ---
  terrainWire: boolean
  elevation: boolean
  siteLines: boolean
  siteField: SiteField
  siteBounds: boolean
  placement: SitePlacement
  /** The land's generation layers shown — all, by default: a layer view, not an overlay. */
  layers: SiteLayers
  // --- buildings ---
  grid: boolean
  roofRules: boolean
  surfaceKinds: boolean
  normals: boolean
  separation: boolean
  /** A Guided Start candidate drawn in place (its blocks as boxes), without becoming the world. */
  ghost: { cells: Uint8Array; colour: string; label: string } | null
  // --- vegetation ---
  /** Every tip's last decision: its eight neighbours, scored or refused (WildGrowth.trace). */
  candidates: boolean
  // --- living architecture ---
  skeleton: boolean
  livingSurfaces: boolean
  // --- inhabitants ---
  navGraph: boolean
  headroom: boolean
  bodies: boolean
  // --- environment: the fields the growth reads ---
  light: boolean
  moisture: boolean
  /** Record the history (DebugHistory): off by default, like every overlay. */
  events: boolean
  select: DebugSelection | null
  /** Recording: every overlay hidden at once, their settings kept. */
  hidden: boolean
}

export const DEBUG_OFF: DebugOptions = {
  nodes: false,
  directions: false,
  suitability: false,
  radius: false,
  mutations: false,
  inhabitants: false,
  paths: false,
  layout: false,
  paused: false,
  timeScale: 1,
  stepToken: 0,
  terrainWire: false,
  elevation: false,
  siteLines: false,
  siteField: 'off',
  siteBounds: false,
  placement: 'off',
  layers: ALL_LAYERS,
  grid: false,
  roofRules: false,
  surfaceKinds: false,
  normals: false,
  separation: false,
  ghost: null,
  candidates: false,
  skeleton: false,
  livingSurfaces: false,
  navGraph: false,
  headroom: false,
  bodies: false,
  light: false,
  moisture: false,
  events: false,
  select: null,
  hidden: false,
}

/** The overlays drawn in growth units (this layer's group), by name: for `active` and the badge. */
export const OVERLAY_KEYS = ['nodes', 'directions', 'suitability', 'radius', 'mutations', 'inhabitants', 'paths', 'layout', 'grid', 'roofRules', 'surfaceKinds', 'normals', 'separation', 'candidates', 'skeleton', 'livingSurfaces', 'navGraph', 'headroom', 'bodies', 'light', 'moisture'] as const satisfies readonly (keyof DebugOptions)[]

/** Everything the panel's inspectors and history show, read a few times a second. */
export type DebugReadout = {
  step: number
  tips: number
  tip: (TipReadout & { ended: boolean }) | null
  structure: StructureReadout | null
  inhabitant: InhabitantReadout | null
  nav: NavSummary | null
  events: DebugEvent[]
  placement: PlacementSummary | null
  env: { rain: number; sunAzimuth: number; warmth: number; sunElevation: number }
  living: { id: number; title: string }[]
  agents: { id: number; state: string }[]
}

/** Muted colours: one per plant, one per kind of debug information. */
export const DEBUG_COLOURS = {
  climber: '#7fbf6a',
  spreader: '#d4b04a',
  draper: '#59b3ad',
  high: '#5fbf5a',
  moderate: '#e0c548',
  low: '#d9644e',
  none: '#8a8a8a',
  radius: '#9ab4d9',
  spacing: '#c7a6d9',
  ready: '#f08a3c',
  meets: '#f0b03c',
  gathering: '#e8d27a',
  crowded: '#9a9a9a',
  formed: '#ff6fae',
  state: '#ffffff',
  target: '#f0c46a',
  path: '#7dd3fc',
  trail: '#a3a3a3',
  groupA: '#6fb7ff',
  groupB: '#ff9f6b',
  groupC: '#c9a3ff',
  hopStrong: '#8fd16a',
  hopWeak: '#ffe066',
  hopClosed: '#e06a5a',
  banned: '#c0504d',
  buildable: '#8fd16a',
  gap: '#ffe066',
  nest: '#f4a3d6',
}

const SPECIES_COLOUR = [DEBUG_COLOURS.climber, DEBUG_COLOURS.spreader]
const noRaycast = () => {}
const REBUILD_SECONDS = 0.25

/** Suitability bands, from the growth's own rule: a cell is entered only above ENTER_CUTOFF (0.1), with chance 0.05 + 0.95·s². */
export function suitabilityBand(s: number, growable: boolean): 'high' | 'moderate' | 'low' | 'none' {
  if (!growable || s <= ENTER_CUTOFF) return 'none'
  if (s >= 0.6) return 'high'
  if (s >= 0.3) return 'moderate'
  return 'low'
}

type Overlay = { obj: THREE.Object3D; key: string }

export class DebugLayer {
  readonly group = new THREE.Group()
  private overlays = new Map<string, Overlay>()
  private materials: THREE.Material[] = []
  private labelLayer: HTMLDivElement
  private labels = new Map<string, HTMLDivElement>()
  private sinceRebuild = Infinity
  private trails = new Map<number, THREE.Vector3[]>()
  private trailClock = 0
  private sinceInhabitants = 0
  private v = new THREE.Vector3()

  constructor(host: HTMLElement) {
    this.group.name = 'debug'
    this.labelLayer = document.createElement('div')
    this.labelLayer.className = 'debug-labels'
    host.appendChild(this.labelLayer)
  }

  private mat<T extends THREE.Material>(m: T): T {
    if (m instanceof THREE.PointsMaterial) {
      m.userData.baseSize = m.size
      m.size = this.markerSize(m)
    }
    this.materials.push(m)
    return m
  }

  /**
   * Point markers are sized in CSS pixels. With sizeAttenuation off, a point's size is in
   * drawing-buffer pixels, so on a Retina screen (ratio 2) every marker drew at half its size: the
   * 3 px growth nodes were 1.5 CSS px. They now scale by the pixel ratio.
   *
   * Recording mode (the `.is-recording` class that already sets the labels a size up) gives the
   * growth nodes a floor of 5 px: 3 px pale green on green leaves read as nothing at a medium
   * framing in the final review's pilot capture. Only them: a first try doubled every marker, and
   * the hundreds of 3 px contact points became a white wall over the tower, and the 13–14 px
   * mutation markers pink blocks. Those already read at their own size.
   */
  private markerRatio = 1
  private recording = false
  private markerSize(m: THREE.PointsMaterial) {
    const base = m.userData.baseSize as number
    const floor = this.recording ? ((m.userData.recordingMin as number | undefined) ?? 0) : 0
    return Math.max(base, floor) * this.markerRatio
  }
  private applyMarkerScale() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    const recording = !!this.labelLayer.closest('.is-recording')
    if (ratio === this.markerRatio && recording === this.recording) return
    this.markerRatio = ratio
    this.recording = recording
    for (const m of this.materials) if (m instanceof THREE.PointsMaterial) m.size = this.markerSize(m)
  }

  // Drawn over the scene (no depth test), as debug views are: placed just off the surface, the
  // growth nodes and tips were hidden inside the plants' own foliage. Suitability tiles are the
  // exception — they sit on their surfaces.
  private pointsMat = (colour: string, size: number) => this.mat(new THREE.PointsMaterial({ color: colour, size, sizeAttenuation: false, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }))
  private lineMat = (colour: string, opacity = 0.75, vertexColors = false) => this.mat(new THREE.LineBasicMaterial({ color: vertexColors ? '#ffffff' : colour, vertexColors, transparent: true, opacity, depthWrite: false, depthTest: false }))

  /** Puts an overlay's object in place of the last, disposing the old one's geometry. */
  private place(name: string, key: string, obj: THREE.Object3D) {
    this.drop(name)
    obj.traverse((o) => {
      o.raycast = noRaycast
      o.castShadow = false
      o.receiveShadow = false
      o.renderOrder = 8
    })
    this.overlays.set(name, { obj, key })
    this.group.add(obj)
  }

  private drop(name: string) {
    const o = this.overlays.get(name)
    if (!o) return
    this.group.remove(o.obj)
    o.obj.traverse((x) => (x as THREE.Mesh).geometry?.dispose())
    this.overlays.delete(name)
  }

  private keyOf(name: string) {
    return this.overlays.get(name)?.key
  }

  /**
   * Brings the overlays up to date. `species` is the plant the player has picked (the
   * suitability overlay shows its rule; the Draper has none of its own on walls, so it shows
   * the Climber's). `dt` is real seconds, for the throttle and the inhabitants' trails.
   */
  update(game: BuildGame, population: Population | null, o: DebugOptions, species: number, camera: THREE.Camera, width: number, height: number, dt: number) {
    // The growth's decisions are recorded only while something shows them: the candidates, a
    // selected tip, or the history. Otherwise the trace is off and `advance` records nothing.
    this.prepare(game, o)
    this.applyMarkerScale()
    if (o.events) this.history.observe(game, population, o.paused)
    this.population = population
    this.game = game
    const any = !o.hidden && (OVERLAY_KEYS.some((k) => o[k]) || !!o.ghost || o.select !== null || this.site.labels.length > 0)
    this.group.visible = any
    this.labelLayer.hidden = !any
    if (!any) {
      if (this.overlays.size) for (const name of [...this.overlays.keys()]) this.drop(name)
      this.hideLabels(new Set())
      this.trails.clear()
      return
    }
    const sim = game.sim
    const stamp = `${sim.revision}:${sim.step}:${game.revision}:${game.building.count}`
    this.sinceRebuild += dt
    // A different world (restart, new, loaded) is drawn at once, not after the throttle.
    if (game.epoch !== this.epoch || game.building !== this.building) {
      this.epoch = game.epoch
      this.building = game.building
      this.sinceRebuild = Infinity
      this.lastCandidates = null
      this.trails.clear()
    }
    const due = this.sinceRebuild >= REBUILD_SECONDS
    let rebuilt = false
    const want = (name: string, on: boolean, key: string, build: () => THREE.Object3D) => {
      if (!on) return this.drop(name)
      if (this.keyOf(name) === key || (!due && this.keyOf(name) !== undefined)) return
      this.place(name, key, build())
      rebuilt = true
    }
    // Recording mode draws these two differently (outlined nodes, ribbon arrows): part of the key.
    const look = this.recording ? ':rec' : ''
    want('nodes', o.nodes, stamp + look, () => this.buildNodes(game))
    want('directions', o.directions, stamp + look, () => this.buildDirections(game))
    const sp = species === SPREADER ? SPREADER : CLIMBER
    want('suitability', o.suitability, `${game.building.count}:${sp}:${sim.revision}:${game.env.rain}:${game.env.sunAzimuth}`, () => this.buildSuitability(game, sp))
    const needNodes = o.radius || o.mutations
    const candidates = needNodes && (due || !this.lastCandidates) ? (this.lastCandidates = thin(game.nodeCandidates(), game)) : this.lastCandidates
    want('radius', o.radius, stamp, () => this.buildRadius(game, candidates ?? []))
    // The starting layout changes only with the town (and the residents' nests with it).
    const report = o.layout ? (this.lastReport?.revision === game.revision && this.lastReport.epoch === game.epoch ? this.lastReport.r : startReport(game)) : null
    if (report) this.lastReport = { revision: game.revision, epoch: game.epoch, r: report }
    want('layout', o.layout, `${game.epoch}:${game.revision}`, () => this.buildLayout(game, report!))
    want('mutations', o.mutations, stamp, () => this.buildMutations(game, candidates ?? []))
    // --- the final review's overlays (reviewOverlays.ts) ---
    const mat = this.cached
    const nav = population?.nav ?? null
    const navKey = nav ? `${this.navId(nav)}` : 'none'
    const selTip = this.selectedTip(game, o)
    const sel = o.select
    want('candidates', o.candidates || sel?.kind === 'tip', `${this.traceStep}:${selTip?.cell ?? -1}:${o.candidates}`, () => buildCandidates(game, o.candidates ? this.trace : selTip ? [selTip] : [], selTip, mat))
    want('skeleton', o.skeleton || sel?.kind === 'structure', `${stamp}:${game.living.length}:${sel?.kind === 'structure' ? sel.id : -1}`, () => buildSkeleton(o.skeleton ? game.living : game.living.filter((l) => sel?.kind === 'structure' && l.id === sel.id), sel?.kind === 'structure' ? sel.id : null, mat))
    want('livingSurfaces', o.livingSurfaces, `${game.revision}:${navKey}`, () => buildLivingSurfaces(game, nav, mat))
    want('navGraph', o.navGraph && !!nav, navKey, () => buildNavGraph(nav!, mat))
    want('headroom', o.headroom && !!nav, navKey, () => buildHeadroom(nav!, mat))
    want('grid', o.grid, `${game.epoch}:${game.revision}`, () => buildGrid(game, mat))
    want('separation', o.separation, `${game.epoch}:${game.revision}`, () => buildSeparations(game, mat))
    want('roofRules', o.roofRules, `${game.epoch}:${game.revision}`, () => buildRoofRules(game, mat))
    want('surfaceKinds', o.surfaceKinds, `${game.revision}:${game.building.count}`, () => buildSurfaceKinds(game, mat))
    want('normals', o.normals, `${game.revision}:${game.building.count}`, () => buildNormals(game, mat))
    want('light', o.light, `${game.revision}:${sim.revision}:${game.env.rain}:${game.env.sunAzimuth}`, () => buildField(game, game.sim.world.sun, '#2b3a55', '#ffd75e', 'f-sun', mat))
    want('moisture', o.moisture, `${game.revision}:${sim.revision}:${game.env.rain}:${game.env.sunAzimuth}`, () => buildField(game, game.sim.world.moisture, '#d8c9a3', '#2f7fd0', 'f-moist', mat))
    want('ghost', !!o.ghost, o.ghost ? `${o.ghost.label}:${o.ghost.colour}` : '', () => buildGhost(o.ghost!.cells, o.ghost!.colour, mat))
    if (rebuilt) this.sinceRebuild = 0
    // The bodies move: redrawn with the inhabitants, ten times a second.
    if (!(o.bodies || sel?.kind === 'inhabitant') || !(population?.agents.length)) this.drop('bodies')
    else if (this.sinceBodies >= 0.1 || !this.overlays.has('bodies')) {
      this.place('bodies', '', buildBodies(population.agents, sel?.kind === 'inhabitant' ? sel.id : null, mat))
      this.sinceBodies = 0
    }
    this.sinceBodies += dt

    // The inhabitants: ten times a second — they move.
    const agents = population?.agents ?? []
    this.sinceInhabitants += dt
    if (!(o.inhabitants || o.paths) || !agents.length || !population?.nav) this.drop('inhabitants')
    else if (this.sinceInhabitants >= 0.1 || !this.overlays.has('inhabitants')) {
      this.place('inhabitants', '', this.buildInhabitants(agents, population, o, this.sinceInhabitants))
      this.sinceInhabitants = 0
    }

    // Labels, projected.
    const shown = new Set<string>()
    const placed: [number, number, number][] = []
    const label = (id: string, p: THREE.Vector3, text: string, cls: string, world = false, colour = '') => {
      // Growth units → the scene, through the `grown` group this layer sits in, → the screen.
      this.v.copy(p)
      if (!world) this.v.applyMatrix4(this.group.matrixWorld)
      this.v.project(camera)
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.1 || Math.abs(this.v.y) > 1.1) return
      // Never on top of another: the first placed (the more important) wins.
      const sx = ((this.v.x + 1) / 2) * width
      const sy = ((1 - this.v.y) / 2) * height
      // Its width from its text (10.5 px monospace is about 6.4 px a character, plus padding).
      const w = text.length * 6.4 + 14
      if (placed.some(([x, y, pw]) => Math.abs(x - sx) < (w + pw) / 2 && Math.abs(y - sy) < 17)) return
      placed.push([sx, sy, w])
      let el = this.labels.get(id)
      if (!el) {
        el = document.createElement('div')
        this.labelLayer.appendChild(el)
        this.labels.set(id, el)
      }
      el.className = `debug-label ${cls}`
      // A label in its overlay's own colour (a navigation region's), on its left border.
      el.style.borderLeftColor = colour
      if (el.textContent !== text) el.textContent = text
      el.hidden = false
      el.style.transform = `translate(${((this.v.x + 1) / 2) * width}px, ${((1 - this.v.y) / 2) * height}px) translate(-50%, -100%)`
      shown.add(id)
    }
    const labelWorld = (id: string, p: THREE.Vector3, text: string, cls: string) => label(id, p, text, cls, true)
    if (o.mutations) {
      for (const l of game.living) {
        const grownFor = sim.step - l.born
        label(`formed-${l.id}`, new THREE.Vector3(...l.node).add(new THREE.Vector3(0, 1.2, 0)), `${KIND_TITLES[l.kind]} · ${COMBO_NAMES[l.combo]}${l.matured ? '' : ` · ${Math.round((100 * grownFor) / MATURE_AT)}% to mature`}`, 'is-formed')
      }
      // Labelled: the one to form next, those that qualify, and the closest few still gathering —
      // not those too near a structure (their marker is grey), which crowded every label out.
      const gathering = (candidates ?? []).filter((x) => !x.meets && !x.crowded).slice(0, 4)
      for (const c of [...(candidates ?? []).filter((x) => x.meets), ...gathering]) {
        const b = game.building
        label(`cand-${c.cell}`, new THREE.Vector3(b.px[c.cell], b.py[c.cell] + 0.9, b.pz[c.cell]), `${shortCombo(c.combo)} ${c.count}/${c.need} · ${Math.round(c.age)}/${c.minAge} steps${c.crowded ? ' · too near a structure' : c.ready ? ` · forms at step ${game.nextNodeCheck}` : c.meets ? ' · qualifies' : ''}`, c.ready ? 'is-ready' : c.meets ? 'is-meets' : c.crowded ? 'is-crowded' : 'is-gathering')
      }
    }
    // The site's labels, in the scene's own units (siteDebug.ts): placed first, they're the backdrop's.
    for (const l of this.site.labels) labelWorld(l.id, l.at, l.text, `is-site ${l.cls}`)
    if (selTip && (o.candidates || sel?.kind === 'tip')) {
      const b = game.building
      const d = selTip
      label(`tip-${d.cell}`, new THREE.Vector3(b.px[d.cell], b.py[d.cell] + 0.9, b.pz[d.cell]), `${d.species === SPREADER ? 'Spreader' : 'Climber'} tip · ${d.outcome}${d.chance ? ` · p ${d.chance.toFixed(2)}` : ''}`, 'is-tip')
      for (const k of d.candidates) {
        if (k.cell < 0) continue
        const best = k.cell === d.best
        label(`cand-${d.cell}-${k.cell}`, new THREE.Vector3(b.px[k.cell] + b.nx[k.cell] * 0.5, b.py[k.cell] + b.ny[k.cell] * 0.5 + 0.25, b.pz[k.cell] + b.nz[k.cell] * 0.5), k.refused ? k.refused : `${best ? '★ ' : ''}${k.score.toFixed(2)}`, k.refused ? 'is-refused' : best ? 'is-best' : k.cell === d.second ? 'is-second' : 'is-scored')
      }
    }
    if (o.navGraph && nav) {
      const colourOf = regionPalette(nav)
      const firstCell = new Map<number, number>()
      for (let i = 0; i < nav.building.count; i++) if (nav.walkable[i] && !firstCell.has(nav.region[i])) firstCell.set(nav.region[i], i)
      const big = nav.regionSize.map((size, r) => [size, r]).filter(([size]) => size >= 20).sort((p, q) => q[0] - p[0]).slice(0, 8)
      for (const [size, r] of big) {
        // Labelled at its highest cell, where it's least likely to be behind a wall.
        let top = firstCell.get(r)!
        for (const c of nav.cellsIn(r)) if (nav.building.py[c] > nav.building.py[top]) top = c
        const p = nav.pos(top)
        label(`reg-${r}`, new THREE.Vector3(p[0], p[1] + 1, p[2]), `region · ${size} cells · ${nav.regionMasses[r].size} building${nav.regionMasses[r].size === 1 ? '' : 's'}${nav.regionStructures[r].size ? ` · via #${[...nav.regionStructures[r]].join(', #')}` : ''}`, 'is-region', false, colourOf(r))
      }
    }
    if (o.skeleton || sel?.kind === 'structure') {
      for (const l of game.living) {
        if (!o.skeleton && !(sel?.kind === 'structure' && sel.id === l.id)) continue
        const f = game.formations.find((x) => x.id === l.id)
        label(`sk-${l.id}`, new THREE.Vector3(...l.node).add(new THREE.Vector3(0, 2, 0)), `#${l.id} ${KIND_TITLES[l.kind]} · ${l.decks.length} deck${l.decks.length === 1 ? '' : 's'} · ${l.frame.length} frame curves${l.ends.to ? ' · anchored both ends' : ''}${f?.surfaceCells !== undefined ? ` · +${f.surfaceCells} cells` : ''}`, 'is-formed')
        if (sel?.kind === 'structure' && sel.id === l.id) {
          const S = TOWN_SCALE
          label(`sk-from-${l.id}`, new THREE.Vector3(cellX(l.ends.from[0]) * S, (l.ends.from[1] + 1) * S + 0.3, cellZ(l.ends.from[2]) * S), 'anchor (grew from)', 'is-anchor')
          if (l.ends.to) label(`sk-to-${l.id}`, new THREE.Vector3(cellX(l.ends.to[0]) * S, (l.ends.to[1] + 1) * S + 0.3, cellZ(l.ends.to[2]) * S), 'anchor (reached)', 'is-anchor')
        }
      }
    }
    if (o.grid) {
      const S = TOWN_SCALE
      for (const m of massBounds(game)) label(`mass-${m.id}`, new THREE.Vector3(cellX((m.x0 + m.x1) / 2) * S, (m.y1 + 1) * S + 2.2, cellZ((m.z0 + m.z1) / 2) * S), `building · ${m.blocks} blocks · ${m.y1 + 1} storeys · ${m.x1 - m.x0 + 1}×${m.z1 - m.z0 + 1}${m.home ? ' · home' : ''}`, 'is-mass')
    }
    if (o.separation) for (const sp of separations(game)) label(`sep-${sp.a}-${sp.b}`, new THREE.Vector3((sp.from[0] + sp.to[0]) / 2, (sp.from[1] + sp.to[1]) / 2 + 0.6, (sp.from[2] + sp.to[2]) / 2), `gap ${sp.gap} blocks${sp.gap <= 5 ? ' · a bridge can span it' : ' · beyond a bridge’s 5'}`, sp.gap <= 5 ? 'is-hop-strong' : 'is-hop-closed')
    if (o.roofRules) {
      const S = TOWN_SCALE
      for (const r of roofCells(game)) label(`roof-${r.x}-${r.y}-${r.z}`, new THREE.Vector3(cellX(r.x) * S, (r.y + 1) * S + 1.9, cellZ(r.z) * S), r.kind, `is-roof is-roof-${r.kind}`)
    }
    if (o.ghost) label('ghost', new THREE.Vector3(0, 8 * TOWN_SCALE, 0), o.ghost.label, 'is-ghost')
    if (o.layout && report) {
      const S = TOWN_SCALE
      // G1, G2… west to east: a home (west or east) or an intermediate volume.
      const homeAt = report.groups.map((g, k) => (g.home ? k : -1)).filter((k) => k >= 0)
      const names = report.groups.map((_, k) => `G${k + 1}`)
      const kind = (k: number) => (!report.groups[k].home ? 'intermediate' : k === homeAt[0] ? 'west home' : 'east home')
      report.groups.forEach((g, k) => label(`grp-${k}`, new THREE.Vector3(cellX(g.centre[0]) * S, g.height * S + 1.2, cellZ(g.centre[1]) * S), `${names[k]} ${kind(k)} · ${g.blocks} blocks · ${g.height} storeys`, g.home ? (k === homeAt[0] ? 'is-group-a' : 'is-group-b') : 'is-group-c'))
      label('paths', new THREE.Vector3(0, 7 * S, 0), report.paths ? `${report.paths} plant-only ${report.paths === 1 ? 'way' : 'ways'} home to home (every gap of it strong)` : 'no plant-only way home to home: a gap needs blocks', report.paths ? 'is-hop-strong' : 'is-hop-closed')
      report.hops.forEach((h, k) => {
        const e = report.hopEnds[k]
        const m = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]
        const how = h.strength === 'closed' ? 'out of reach' : `${h.faces} launch faces · storeys ${h.storeys.map((y) => y + 1).join(', ')}`
        label(`hop-${h.a}-${h.b}`, new THREE.Vector3(cellX(m[0]) * S, 0.8 + k * 0.9, cellZ(m[1]) * S), `${names[h.a]}–${names[h.b]} · ${h.gap.toFixed(1)} blocks · ${h.strength}: ${how} · a bridge reaches ${BRIDGE_REACH}`, `is-hop-${h.strength}`)
      })
      for (const r of game.residents) label(`nest-${r.id}`, new THREE.Vector3(...r.nest.pos).add(new THREE.Vector3(0, 1.4, 0)), `nest #${r.id}${r.awakenedAt === null ? ' · asleep' : ''}`, 'is-nest')
    }
    if (o.inhabitants) {
      for (const a of agents) {
        // Not yet in the state machine: its stage of life, and — asleep — the first thing its nest still lacks.
        if (a.life !== 'awake') {
          const h = population?.habitats.get(a.id)
          const lacks = a.life === 'dormant' && h?.missing ? ` · needs: ${CHECK_NAMES[h.missing].toLowerCase()}` : ''
          label(`inh-${a.id}`, new THREE.Vector3(...a.pos).add(new THREE.Vector3(0, 1.7, 0)), `#${a.id} ${LIFE_NAMES[a.life]}${lacks}`, 'is-inhabitant is-dormant')
          continue
        }
        if (a.cell < 0 && a.behavior !== 'stranded') continue
        const up = new THREE.Vector3(...a.up).multiplyScalar(1.7)
        label(`inh-${a.id}`, new THREE.Vector3(...a.pos).add(up), `#${a.id} ${BEHAVIOR_NAMES[a.behavior]}${a.goal && !a.sent ? ` · ${GOAL_NAMES[a.goal]}` : a.sent ? ' · sent' : ''}`, `is-inhabitant is-${a.behavior}`)
      }
    }
    this.hideLabels(shown)
  }

  /** The site's overlays (scene units): its group sits in the scene, not under `grown` (BuildViewport adds it). */
  readonly site = new SiteDebug()
  readonly history = new DebugHistory()
  private cache = new Map<string, THREE.Material>()
  private cached: Mat = (key, make) => {
    let m = this.cache.get(key)
    if (!m) this.cache.set(key, (m = make()))
    return m as ReturnType<typeof make>
  }
  private sinceBodies = 0
  private game: BuildGame | null = null
  private population: Population | null = null
  /** The last step's decisions, copied (the growth reuses its array), and the step they were made in. */
  private trace: TipDecision[] = []
  private traceStep = -1
  /** The cell of the tip the inspector follows from step to step, and the selection it came from. */
  private tipCell = -1
  private tipEnded = false
  private tipFrom = ''
  private navIds = new WeakMap<object, number>()
  private nextNavId = 0
  private navId(nav: object) {
    let id = this.navIds.get(nav)
    if (id === undefined) this.navIds.set(nav, (id = this.nextNavId++))
    return id
  }

  /**
   * Before the frame's growth: the decision trace on if anything shows it. Called by the viewport
   * ahead of `advance` as well as from `update` — turned on only in `update`, a Step pressed in the
   * same frame as the candidates were switched on ran untraced, and showed nothing.
   */
  prepare(game: BuildGame, o: DebugOptions) {
    this.traceDecisions(game, o.candidates || o.select?.kind === 'tip' || o.events)
  }

  /** Turns the growth's decision trace on or off, and copies a new step's decisions when there is one. */
  private traceDecisions(game: BuildGame, on: boolean) {
    const g = game.sim.growth
    if (!on) {
      g.trace = null
      return
    }
    if (!g.trace) g.trace = []
    const t = g.trace
    if (!t.length || t[0].step === this.traceStep) return
    // The selected tip moved on: follow it into the cell it entered, or stay where it waited.
    const prev = this.trace.find((d) => d.cell === this.tipCell)
    if (prev) {
      if (prev.outcome === 'entered' || prev.outcome === 'branched') this.tipCell = prev.best
      this.tipEnded = prev.outcome === 'died' || prev.outcome === 'dropped' || prev.outcome === 'blocked'
    }
    this.trace = [...t]
    this.traceStep = t[0].step
  }

  /** The decision the inspector shows: the selected tip's, followed from step to step. */
  private selectedTip(_game: BuildGame, o: DebugOptions): TipDecision | null {
    const sel = o.select
    if (sel?.kind !== 'tip') {
      this.tipFrom = ''
      return null
    }
    const key = `${sel.n}:${this.traceStep >= 0 ? 'on' : ''}`
    if (key !== this.tipFrom) {
      this.tipFrom = key
      const d = this.trace[Math.max(0, Math.min(this.trace.length - 1, sel.n))]
      this.tipCell = d?.cell ?? -1
      this.tipEnded = false
    }
    return this.trace.find((d) => d.cell === this.tipCell) ?? null
  }

  /** What the panel shows: built when asked (a few times a second while it's open), from what's here now. */
  readout(o: DebugOptions): DebugReadout | null {
    const game = this.game
    if (!game) return null
    const population = this.population
    const sel = o.select
    const tip = sel?.kind === 'tip' ? this.trace.findIndex((d) => d.cell === this.tipCell) : -1
    const t = tip >= 0 ? tipReadout(game, this.trace, tip) : null
    return {
      step: game.sim.step,
      tips: this.trace.length,
      tip: t ? { ...t, ended: this.tipEnded } : null,
      structure: sel?.kind === 'structure' ? structureReadout(game, population?.nav ?? null, sel.id) : null,
      inhabitant: sel?.kind === 'inhabitant' ? inhabitantReadout(population, sel.id) : null,
      nav: population?.nav ? navSummary(population.nav) : null,
      events: this.history.events,
      placement: this.site.summary,
      env: { rain: game.env.rain, sunAzimuth: game.env.sunAzimuth, warmth: game.warmth, sunElevation: 38 },
      living: game.living.map((l) => ({ id: l.id, title: KIND_TITLES[l.kind] })),
      agents: (population?.agents ?? []).map((a) => ({ id: a.id, state: a.life === 'awake' ? BEHAVIOR_NAMES[a.behavior] : LIFE_NAMES[a.life] })),
    }
  }

  private lastCandidates: NodeCandidate[] | null = null
  private lastReport: { revision: number; epoch: number; r: ReturnType<typeof startReport> } | null = null

  /**
   * The starting architecture, on the ground and on the walls: each group's footprint outlined
   * (west blue, east orange), the ground no layout may use (the grid's edge and the paths, red), the
   * empty ground between the groups where blocks can go toward the gap (green), the gap itself (a
   * yellow line, nearest block to nearest block), the Climber's walls that face the other group
   * (gold points) and a ring at every nest.
   */
  private buildLayout(game: BuildGame, r: ReturnType<typeof startReport>): THREE.Object3D {
    const S = TOWN_SCALE
    const g = new THREE.Group()
    const tile = (cells: number[], colour: string, opacity: number, inset: number) => {
      const geo = new THREE.PlaneGeometry(S * (1 - inset), S * (1 - inset)).rotateX(-Math.PI / 2)
      const mesh = new THREE.InstancedMesh(geo, this.mat(new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide })), Math.max(1, cells.length))
      const m4 = new THREE.Matrix4()
      cells.forEach((c, k) => mesh.setMatrixAt(k, m4.makeTranslation(cellX(c % W) * S, 0.06, cellZ(Math.floor(c / W)) * S)))
      mesh.count = cells.length
      mesh.computeBoundingSphere()
      g.add(mesh)
    }
    tile(r.banned.filter((c) => c % W >= 0 && c % W < W && Math.floor(c / W) < D), DEBUG_COLOURS.banned, 0.28, 0.12)
    tile(r.gapGround, DEBUG_COLOURS.buildable, 0.22, 0.2)
    // Footprint outlines: every ground cell's edge that borders a cell outside its group.
    r.groups.forEach((grp, k) => {
      const set = new Set(grp.foot)
      const pts: number[] = []
      for (const c of grp.foot) {
        const x = c % W
        const z = Math.floor(c / W)
        const x0 = (x - W / 2) * S, x1 = x0 + S, z0 = (z - D / 2) * S, z1 = z0 + S
        const y = 0.1
        if (!set.has(c - 1) || x === 0) pts.push(x0, y, z0, x0, y, z1)
        if (!set.has(c + 1) || x === W - 1) pts.push(x1, y, z0, x1, y, z1)
        if (!set.has(c - W)) pts.push(x0, y, z0, x1, y, z0)
        if (!set.has(c + W)) pts.push(x0, y, z1, x1, y, z1)
      }
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
      const homes = r.groups.map((x, j) => (x.home ? j : -1)).filter((j) => j >= 0)
      g.add(new THREE.LineSegments(geo, this.lineMat(!grp.home ? DEBUG_COLOURS.groupC : k === homes[0] ? DEBUG_COLOURS.groupA : DEBUG_COLOURS.groupB, 0.95)))
    })
    // Each hop, nearest block to nearest block, in its strength's colour.
    r.hops.forEach((h, k) => {
      const a = r.hopEnds[k].a, b = r.hopEnds[k].b
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([cellX(a[0]) * S, 0.3, cellZ(a[1]) * S, cellX(b[0]) * S, 0.3, cellZ(b[1]) * S], 3))
      g.add(new THREE.LineSegments(geo, this.lineMat(h.strength === 'strong' ? DEBUG_COLOURS.hopStrong : h.strength === 'weak' ? DEBUG_COLOURS.hopWeak : DEBUG_COLOURS.hopClosed, 1)))
    })
    const b = game.building
    const wall: number[] = []
    for (const i of r.gapWalls) if (i % 3 === 0) wall.push(b.px[i] + b.nx[i] * 0.06, b.py[i], b.pz[i] + b.nz[i] * 0.06)
    g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)), this.pointsMat(DEBUG_COLOURS.gap, 2.5)))
    const ring: number[] = []
    for (const res of game.residents) {
      const [x, y, z] = res.nest.pos
      for (let k = 0; k < 24; k++) {
        const t0 = (k / 24) * Math.PI * 2, t1 = ((k + 1) / 24) * Math.PI * 2
        ring.push(x + Math.cos(t0) * 0.7, y + 0.05, z + Math.sin(t0) * 0.7, x + Math.cos(t1) * 0.7, y + 0.05, z + Math.sin(t1) * 0.7)
      }
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(ring, 3)), this.lineMat(DEBUG_COLOURS.nest, 1)))
    return g
  }
  private epoch = -1
  private building: unknown = null

  /** Whether any overlay is on: the render loop stays awake (slowly) while one is, so it follows the world. */
  static active(o: DebugOptions | undefined): boolean {
    return !!o && !o.hidden && (OVERLAY_KEYS.some((k) => o[k]) || !!o.ghost || o.events || o.select !== null || SiteDebug.active(o))
  }

  private hideLabels(keep: Set<string>) {
    for (const [id, el] of this.labels) if (!keep.has(id)) el.hidden = true
  }

  // --- vegetation ---

  /** Every layer of growth — the cells the growth model filled, each with its species — and the link to the layer it grew from. */
  private buildNodes(game: BuildGame): THREE.Object3D {
    const g = game.sim.growth
    const b = game.building
    const ML = g.stack.length / g.N
    const pos: number[] = []
    const col: number[] = []
    const lines: number[] = []
    const lineCol: number[] = []
    const c = new THREE.Color()
    const at = (cell: number, level: number) => {
      const o = 0.12 + 0.1 * level
      return [b.px[cell] + b.nx[cell] * o, b.py[cell] + b.ny[cell] * o, b.pz[cell] + b.nz[cell] * o]
    }
    for (let cell = 0; cell < g.N; cell++) {
      for (let k = 0; k < g.depth[cell]; k++) {
        const e = g.stack[cell * ML + k]
        const sp = g.entrySpecies[e]
        c.set(SPECIES_COLOUR[sp] ?? DEBUG_COLOURS.climber)
        pos.push(...at(cell, k))
        col.push(c.r, c.g, c.b)
        const parent = g.entryParent[e]
        if (parent >= 0) {
          const pc = g.entryCell[parent]
          lines.push(...at(pc, g.levelOf(parent)), ...at(cell, k))
          lineCol.push(c.r, c.g, c.b, c.r, c.g, c.b)
        }
      }
    }
    // The Draper's strands: the nodes of their paths as far as each has grown (every second node, SEG apart).
    for (const d of game.drapers.list)
      for (const s of d.strands) {
        const n = Math.min(s.path.length - 1, Math.floor(s.length / SEG))
        c.set(DEBUG_COLOURS.draper)
        for (let k = 0; k <= n; k += 2) {
          pos.push(...s.path[k])
          col.push(c.r, c.g, c.b)
          if (k + 2 <= n) {
            lines.push(...s.path[k], ...s.path[k + 2])
            lineCol.push(c.r, c.g, c.b, c.r, c.g, c.b)
          }
        }
      }
    const group = new THREE.Group()
    const pg = new THREE.BufferGeometry()
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    pg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    const pm =
      this.pointsMaterial ??
      (this.pointsMaterial = this.mat(new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false, userData: { recordingMin: 5 } })))
    // Recording mode: a dark ring under every node, so pale green reads against green leaves and
    // pale walls alike (a 1080p capture lost them on both). Drawn first, the same points, larger.
    if (this.recording) group.add(new THREE.Points(pg, this.nodeOutline ?? (this.nodeOutline = this.mat(new THREE.PointsMaterial({ color: '#0d1f14', size: 8, sizeAttenuation: false, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false })))))
    group.add(new THREE.Points(pg, pm))
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
    lg.setAttribute('color', new THREE.Float32BufferAttribute(lineCol, 3))
    group.add(new THREE.LineSegments(lg, this.nodeLines ?? (this.nodeLines = this.lineMat('#ffffff', 0.22, true))))
    return group
  }
  private pointsMaterial?: THREE.PointsMaterial
  private nodeOutline?: THREE.PointsMaterial
  private nodeLines?: THREE.LineBasicMaterial

  /** An arrow at every active tip, along the direction `advance` will score its neighbours by; and each growing Draper strand's next step. */
  private buildDirections(game: BuildGame): THREE.Object3D {
    const g = game.sim.growth
    const b = game.building
    const cells = g.tipCells()
    const dirs = g.tipDirections()
    const sps = g.tipSpecies()
    const pos: number[] = []
    const col: number[] = []
    const c = new THREE.Color()
    const normals: number[] = []
    const arrow = (p: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, len: number) => {
      const tip = p.clone().addScaledVector(d, len)
      const side = new THREE.Vector3().crossVectors(n, d).normalize().multiplyScalar(len * 0.22)
      const back = tip.clone().addScaledVector(d, -len * 0.35)
      for (const [a, z] of [[p, tip], [tip, back.clone().add(side)], [tip, back.clone().sub(side)]] as const) {
        pos.push(a.x, a.y, a.z, z.x, z.y, z.z)
        normals.push(n.x, n.y, n.z)
        col.push(c.r, c.g, c.b, c.r, c.g, c.b)
      }
    }
    for (let t = 0; t < cells.length; t++) {
      const cell = cells[t]
      c.set(SPECIES_COLOUR[sps[t]] ?? DEBUG_COLOURS.climber)
      const n = new THREE.Vector3(b.nx[cell], b.ny[cell], b.nz[cell])
      const p = new THREE.Vector3(b.px[cell], b.py[cell], b.pz[cell]).addScaledVector(n, 0.25)
      const d = new THREE.Vector3(dirs[t * 3], dirs[t * 3 + 1], dirs[t * 3 + 2])
      if (d.lengthSq() < 1e-6) continue
      arrow(p, d.normalize(), n, 1.8)
    }
    for (const dr of game.drapers.list)
      for (const s of dr.strands) {
        const k = Math.floor(s.length / SEG)
        if (s.length <= 0 || k + 1 >= s.path.length) continue
        c.set(DEBUG_COLOURS.draper)
        const p = new THREE.Vector3(...s.path[k])
        const d = new THREE.Vector3(...s.path[k + 1]).sub(p).normalize()
        const n = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
        arrow(p, d, n, 1.2)
      }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    if (!this.recording) return new THREE.LineSegments(geo, this.arrowMat ?? (this.arrowMat = this.lineMat('#ffffff', 0.95, true)))
    // Recording mode: WebGL draws every line 1 px wide whatever `linewidth` says, too thin to read
    // in a 1080p capture. Each segment becomes a flat ribbon in the surface's plane (0.16 growth
    // units), over a dark one twice as wide: the same arrows, the same data, with a width.
    const group = new THREE.Group()
    group.add(this.ribbons(pos, col, normals, 0.32, '#0d1f14'))
    group.add(this.ribbons(pos, col, normals, 0.16, null))
    return group
  }
  private ribbons(pos: number[], col: number[], normals: number[], width: number, solid: string | null) {
    const v: number[] = []
    const c: number[] = []
    const a = new THREE.Vector3(), z = new THREE.Vector3(), n = new THREE.Vector3(), side = new THREE.Vector3()
    for (let i = 0; i < pos.length; i += 6) {
      a.set(pos[i], pos[i + 1], pos[i + 2])
      z.set(pos[i + 3], pos[i + 4], pos[i + 5])
      n.set(normals[i / 2], normals[i / 2 + 1], normals[i / 2 + 2])
      side.subVectors(z, a).cross(n).normalize().multiplyScalar(width / 2)
      const q = [a.clone().add(side), a.clone().sub(side), z.clone().add(side), z.clone().sub(side)]
      for (const k of [0, 1, 2, 2, 1, 3]) v.push(q[k].x, q[k].y, q[k].z)
      for (let k = 0; k < 6; k++) c.push(col[i], col[i + 1], col[i + 2])
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3))
    const key = solid ? 'ribbonBack' : 'ribbon'
    const mat = (this.ribbonMats[key] ??= this.mat(new THREE.MeshBasicMaterial(solid ? { color: solid, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, side: THREE.DoubleSide } : { vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, depthTest: false, side: THREE.DoubleSide })))
    return new THREE.Mesh(geo, mat)
  }
  private ribbonMats: Record<string, THREE.MeshBasicMaterial> = {}
  private arrowMat?: THREE.LineBasicMaterial

  /** Each cell's suitability for a species — the fields' own number — as a translucent tile in its band. */
  private buildSuitability(game: BuildGame, sp: number): THREE.Object3D {
    const b = game.building
    const suit = game.sim.world.suitability[sp]
    const flags = game.sim.world.building.flags
    const size = b.cell * 0.82
    const geo = new THREE.PlaneGeometry(size, size)
    const mat = this.suitMat ?? (this.suitMat = this.mat(new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })))
    const mesh = new THREE.InstancedMesh(geo, mat, b.count)
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const z = new THREE.Vector3(0, 0, 1)
    const n = new THREE.Vector3()
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    const c = new THREE.Color()
    for (let i = 0; i < b.count; i++) {
      n.set(b.nx[i], b.ny[i], b.nz[i])
      q.setFromUnitVectors(z, n)
      p.set(b.px[i], b.py[i], b.pz[i]).addScaledVector(n, 0.05)
      m4.compose(p, q, one)
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, c.set(DEBUG_COLOURS[suitabilityBand(suit[i], !(flags[i] & UNGROWABLE))]))
    }
    mesh.computeBoundingSphere()
    return mesh
  }
  private suitMat?: THREE.MeshBasicMaterial

  /**
   * The node rules' distances, where they apply: a ring of NODE_RADIUS (1.2) round each place
   * a combination is gathering — the cells inside it are the ones counted — and a ring of
   * SPACING (5) round each structure's node, inside which no new node may form. And every cell
   * where the two plants overlap (both in its stack): the contacts the rules start from.
   */
  private buildRadius(game: BuildGame, candidates: NodeCandidate[]): THREE.Object3D {
    const b = game.building
    const g = game.sim.growth
    const group = new THREE.Group()
    const ring: number[] = []
    const spacing: number[] = []
    const circle = (out: number[], centre: THREE.Vector3, normal: THREE.Vector3, r: number, seg = 28) => {
      const u = new THREE.Vector3().crossVectors(normal, Math.abs(normal.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize()
      const v = new THREE.Vector3().crossVectors(normal, u).normalize()
      for (let k = 0; k < seg; k++) {
        const a0 = (k / seg) * Math.PI * 2
        const a1 = ((k + 1) / seg) * Math.PI * 2
        const p0 = centre.clone().addScaledVector(u, Math.cos(a0) * r).addScaledVector(v, Math.sin(a0) * r)
        const p1 = centre.clone().addScaledVector(u, Math.cos(a1) * r).addScaledVector(v, Math.sin(a1) * r)
        out.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z)
      }
    }
    for (const c of candidates) {
      const n = new THREE.Vector3(b.nx[c.cell], b.ny[c.cell], b.nz[c.cell])
      circle(ring, new THREE.Vector3(b.px[c.cell], b.py[c.cell], b.pz[c.cell]).addScaledVector(n, 0.2), n, NODE_RULES.NODE_RADIUS)
    }
    for (const l of game.living) {
      const centre = new THREE.Vector3(...l.node)
      circle(spacing, centre, new THREE.Vector3(0, 1, 0), NODE_RULES.SPACING, 48)
      circle(spacing, centre, new THREE.Vector3(1, 0, 0), NODE_RULES.SPACING, 48)
    }
    const add = (pos: number[], mat: THREE.Material) => {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      group.add(new THREE.LineSegments(geo, mat))
    }
    add(ring, this.ringMat ?? (this.ringMat = this.lineMat(DEBUG_COLOURS.radius, 0.85)))
    add(spacing, this.spacingMat ?? (this.spacingMat = this.lineMat(DEBUG_COLOURS.spacing, 0.4)))
    const contacts = g.contacts()
    const pts: number[] = []
    for (const cell of contacts) pts.push(b.px[cell] + b.nx[cell] * 0.3, b.py[cell] + b.ny[cell] * 0.3, b.pz[cell] + b.nz[cell] * 0.3)
    const pg = new THREE.BufferGeometry()
    pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    group.add(new THREE.Points(pg, this.contactMat ?? (this.contactMat = this.pointsMat('#ffffff', 3))))
    return group
  }
  private ringMat?: THREE.LineBasicMaterial
  private spacingMat?: THREE.LineBasicMaterial
  private contactMat?: THREE.PointsMaterial

  /** Where the rules find a node forming, and where they have: markers by status, labelled. */
  private buildMutations(game: BuildGame, candidates: NodeCandidate[]): THREE.Object3D {
    const b = game.building
    const group = new THREE.Group()
    const byStatus: Record<string, number[]> = { ready: [], meets: [], gathering: [], crowded: [], formed: [] }
    for (const c of candidates) {
      const status = c.ready ? 'ready' : c.meets ? 'meets' : c.crowded ? 'crowded' : 'gathering'
      byStatus[status].push(b.px[c.cell] + b.nx[c.cell] * 0.35, b.py[c.cell] + b.ny[c.cell] * 0.35, b.pz[c.cell] + b.nz[c.cell] * 0.35)
    }
    for (const l of game.living) byStatus.formed.push(...l.node)
    const sizes: Record<string, number> = { ready: 13, meets: 10, gathering: 7, crowded: 6, formed: 14 }
    for (const [status, pos] of Object.entries(byStatus)) {
      if (!pos.length) continue
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      const key = `mut-${status}`
      const mat = (this.mutMats[key] ??= this.pointsMat(DEBUG_COLOURS[status as keyof typeof DEBUG_COLOURS], sizes[status]))
      group.add(new THREE.Points(geo, mat))
    }
    return group
  }
  private mutMats: Record<string, THREE.PointsMaterial> = {}

  // --- inhabitants ---

  /** Each one's target (a line to where it's going), its planned route (A*'s cells, still to step), and where it has been (recorded while this view is on). */
  private buildInhabitants(agents: Inhabitant[], population: Population, o: DebugOptions, dt: number): THREE.Object3D {
    const nav = population.nav!
    const group = new THREE.Group()
    const target: number[] = []
    const route: number[] = []
    const waypoints: number[] = []
    const trail: number[] = []
    const marks: number[] = []
    this.trailClock += dt
    const record = this.trailClock >= 0.25
    if (record) this.trailClock = 0
    const lift = (p: readonly number[], up: readonly number[], k = 0.35) => [p[0] + up[0] * k, p[1] + up[1] * k, p[2] + up[2] * k]
    for (const a of agents) {
      const here = lift(a.pos, a.up)
      if (o.inhabitants && a.destinationPos) {
        const d = a.destination >= 0 ? lift(a.destinationPos, nav.normal(a.destination)) : a.destinationPos
        target.push(...here, ...d)
        marks.push(...d)
      }
      if (o.paths) {
        let prev = here
        for (const c of a.path) {
          const p = lift(nav.pos(c), nav.normal(c), 0.25)
          route.push(...prev, ...p)
          waypoints.push(...p)
          prev = p
        }
        const list = this.trails.get(a.id) ?? []
        if (record) {
          list.push(new THREE.Vector3(...here))
          if (list.length > 40) list.shift()
          this.trails.set(a.id, list)
        }
        for (let k = 1; k < list.length; k++) trail.push(list[k - 1].x, list[k - 1].y, list[k - 1].z, list[k].x, list[k].y, list[k].z)
      }
    }
    const lines = (pos: number[], mat: THREE.Material) => {
      if (!pos.length) return
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      group.add(new THREE.LineSegments(geo, mat))
    }
    const points = (pos: number[], mat: THREE.Material) => {
      if (!pos.length) return
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      group.add(new THREE.Points(geo, mat))
    }
    lines(target, (this.targetMat ??= this.lineMat(DEBUG_COLOURS.target, 0.9)))
    points(marks, (this.markMat ??= this.pointsMat(DEBUG_COLOURS.target, 8)))
    lines(route, (this.routeMat ??= this.lineMat(DEBUG_COLOURS.path, 0.9)))
    points(waypoints, (this.waypointMat ??= this.pointsMat(DEBUG_COLOURS.path, 3)))
    lines(trail, (this.trailMat ??= this.lineMat(DEBUG_COLOURS.trail, 0.5)))
    return group
  }
  private targetMat?: THREE.LineBasicMaterial
  private markMat?: THREE.PointsMaterial
  private routeMat?: THREE.LineBasicMaterial
  private waypointMat?: THREE.PointsMaterial
  private trailMat?: THREE.LineBasicMaterial

  dispose() {
    for (const name of [...this.overlays.keys()]) this.drop(name)
    for (const m of this.materials) m.dispose()
    for (const m of this.cache.values()) m.dispose()
    this.site.dispose()
    this.labelLayer.remove()
    this.labels.clear()
  }
}

const shortCombo = (c: string) => (c === 'climber+spreader' ? 'C+S' : c === 'climber+layered' ? 'C+layered' : 'S+layered')

/**
 * Thins the candidates for drawing: where cells of one combination crowd together, the one
 * nearest to qualifying stands for its neighbours within NODE_RADIUS. The one that would form
 * next always stays. At most 40.
 */
function thin(all: NodeCandidate[], game: BuildGame): NodeCandidate[] {
  // (Drawn ones only: `BuildGame.nodeCandidates` returns them all.)
  const b = game.building
  const progress = (c: NodeCandidate) => (c.ready ? 3 : c.meets ? 2 : 0) + Math.min(1, c.count / c.need) + Math.min(1, c.age / c.minAge) * 0.5
  const sorted = [...all].sort((p, q) => progress(q) - progress(p))
  const kept: NodeCandidate[] = []
  for (const c of sorted) {
    if (kept.length >= 40) break
    const near = kept.some((k) => k.combo === c.combo && Math.hypot(b.px[k.cell] - b.px[c.cell], b.py[k.cell] - b.py[c.cell], b.pz[k.cell] - b.pz[c.cell]) < NODE_RULES.NODE_RADIUS * 1.5)
    if (!near) kept.push(c)
  }
  return kept
}
