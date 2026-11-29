import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { applyViewControls, clampTarget } from '../cameraControls'
import { createCameraGate, startRenderLoop, wakeOnInput } from '../renderLoop'
import { sunDirection } from '../green/fields'
import { DAY, daySky } from './sky'
import { WildVegetation } from '../wildform/wildVegetation'
import type { BuildGame } from './game'
import { SEG, anchorForBlock, anchorForLiving, blockEdge, edgeAt, edgeLength, type Edge } from './draper'
import { DraperView } from './draperMesh'
import { GroundCover } from './groundCover'
import { worldsApi } from '../firebase/worlds'
import { memoryDocs } from '../firebase/memoryDocs'
import { SURFACE, SURFACE_NAMES, type SurfaceKind } from './surfaces'
import { GLASS } from '../green/building'
import { SPECIES_NAMES } from '../wildform/names'
import { lawnMesh, shapeLawn } from './lawn'
import { Landscape, landShapeKey } from './landscape'
import { LandscapeDecor } from './landscapeDecor'
import { SeasonFx, type SeasonLook } from './seasonFx'
import { Population } from '../inhabitants/population'
import type { Inhabitant } from '../inhabitants/agent'
import type { NavGraph } from '../inhabitants/nav'
import { InhabitantsView } from '../inhabitants/inhabitantMesh'
import { NestsView } from '../inhabitants/nestMesh'
import { nestWords } from '../inhabitants/homes'
import { nameFor } from '../journal/names'
import { KINDS, KIND_NAMES, type Combo, type Kind, type V3 } from './living'
import { livingObject, type LivingObject } from './livingMesh'
import { D, W } from './town'
import { DEBUG_OFF, DebugLayer, type DebugOptions, type DebugReadout } from './debugLayer'
import { TOWN_SCALE } from './townBuilding'
import { buildTown, cellX, cellZ, worldToCell } from './townMesh'
import { OPENING_VIEW, openingPosition } from './layout'

export type Tool = 'build' | 'remove' | 'plant'

/** The debug view: off, or one behaviour's suitability painted on every cell. */
export type SurfaceView = 'off' | 'climber' | 'spreader' | 'draper'

/** The Plant tool's species: Wildform's Climber (0) and Spreader (1), and the Draper. */
export const DRAPER = 2

export type GameReport = {
  /** The player's blocks: counted for the win card and Debug; there is no budget. */
  placed: number
  step: number
  bySpecies: number[]
  layered: number
  byCombo: Record<Combo, number>
  structures: number
  matured: number
  connections: number
  joined: boolean
  goal: boolean
  merged: boolean
  events: { step: number; text: string }[]
  canUndo: boolean
  drapers: number
  strands: number
  rooted: number
  /** The share of the building's growable surface Draper curtains hang over. */
  draperCoverage: number
  byKind: Record<Kind, number>
  /** The most recent mutation node and what it grew. */
  lastMutation: { combo: Combo; kind: Kind; step: number } | null
  /** The game's change count: what "unsaved changes" compares against. */
  changes: number
  /** Seeds the player has planted — Climber, Spreader, Draper — and whether that's since the world began (false: a world saved before they were counted). */
  seeds: [number, number, number]
  seedsComplete: boolean
  /** Inhabitants living in the scene (0 where there are none). */
  inhabitants: number
  /** Cells grown by every Climber and Spreader, and strands hung by every Draper: growth, counted. */
  grown: number
}

type Props = {
  game: BuildGame
  tool: Tool
  /** The species the Plant tool plants. */
  species: number
  running: boolean
  speed: number
  stepToken: number
  /** Incremented when the game changes from outside: Undo, Clear, Restart, the environment. */
  revision: number
  surfaceView: SurfaceView
  /**
   * A soft tint on every surface by how well it would suit one plant — the
   * same suitability the growth reads — over the scene, plants still showing.
   * The game shows it while a plant is picked; the Lab while weather changes.
   */
  hint?: SurfaceView
  /** After each stretch of growth, with the step: the game's seasons ease the weather here. */
  onAdvance?: (step: number) => void
  /**
   * The world's look at a step — leaf colour, lawn, sky, light, weather in
   * the air (seasonFx.ts). The game passes it to show its seasons; without
   * it the scene keeps its one clear day. Read once, at mount.
   */
  look?: (step: number) => SeasonLook
  /**
   * The inhabitants (src/inhabitants): given, they live in the scene, and
   * this says whether they're shown. Hidden, they carry on — only the models
   * are hidden. Undefined, there are none. Read once for whether they exist.
   */
  inhabitants?: boolean
  /** Whether the landscape's decorations (grass, shrubs, rocks, flowers) are shown. A display preference: the land itself always is. */
  decorations?: boolean
  /** After a successful planting of Climber or Spreader, with the cell. */
  onPlanted?: (species: number, cell: number) => void
  /**
   * Something about building worth saying: a block refused and why (BuildGame.refusal), or that the
   * town has grown big enough to make each block slow (BuildGame.rebuildMs). Play says it in its own
   * voice; the Lab shows the note in the scene.
   */
  onSay?: (text: string) => void
  onReport: (report: GameReport) => void
  /**
   * The Debug layer (debugLayer.ts): what to draw over the scene, and the simulation's
   * timing — frozen, a time scale for growth, inhabitants and weather alike, and a Step
   * counter. Undefined, or all off at scale 1: the scene and its timing as they always were.
   */
  debug?: DebugOptions
  /**
   * Photo Mode (game/PhotoMode.tsx): time stops for everything that moves with it — growth,
   * inhabitants, weather, water — as the Debug layer's Pause does, without touching whether the
   * game is running; clicks don't build or plant, and no ghost block shows. The camera moves.
   */
  photo?: boolean
  /** The viewport's handle, once its scene is up: for capturing and composing photos. */
  onApi?: (api: ViewportApi | null) => void
  /** Called a few times a second with the world and its inhabitants: the journal's Chronicle reads them here. */
  observe?: (game: BuildGame, agents: Inhabitant[], nav: NavGraph | null) => void
}

export type CameraPreset = 'overview' | 'architecture' | 'inhabitant'

/**
 * A view the game can ask the camera to move to, gently: the opening view, a
 * wider one, a nest (by its resident), a cell, a structure or an inhabitant.
 */
export type FocusView =
  | { kind: 'overview' }
  | { kind: 'wide' }
  | { kind: 'nest'; resident: number }
  | { kind: 'cell'; cell: number }
  | { kind: 'block'; block: [number, number, number] }
  | { kind: 'structure'; id: number }
  | { kind: 'inhabitant'; id: number }

/** What a page can ask of the viewport for photos. */
export type ViewportApi = {
  /** The scene as the camera sees it, with no ghost block, cursor marker or debug overlay: the canvas's shape, `longSide` px on its long side. */
  capture: (longSide?: number) => Promise<{ blob: Blob; width: number; height: number }>
  /** Frames a preset; for architecture and inhabitants, the `n`th one there is. What it framed, or null if there's nothing to frame. */
  preset: (p: CameraPreset, n?: number) => { structure?: number; inhabitant?: number } | null
  fov: (degrees?: number) => number
  /** Lets the camera come close (portraits) or puts its usual limits back. */
  closeUps: (on: boolean) => void
  /** The inhabitants now, for the journal's memory book. */
  agents: () => Inhabitant[]
  /**
   * Moves the camera to a view over `seconds`, eased — at once where the player prefers reduced
   * motion, or `seconds` is 0. Grabbing the camera stops it. False if there's nothing to look at.
   */
  focus: (view: FocusView, seconds?: number) => boolean
  /** A ring on a building cell (a place worth planting), or none. */
  mark: (cell: number | null) => void
  /** A suggested place for a block (grid cell): a glowing block with the pin over it, or none. */
  markBlock: (block: [number, number, number] | null) => void
  /** Where the camera is and what it looks at (scene units): for the Debug panel's saved views. */
  pose: () => CameraPose
  /** Moves the camera to a pose, eased over `seconds` (0: at once). */
  setPose: (pose: CameraPose, seconds?: number) => void
  /** A recording view of the town, from the same target and distance each time: straight down, isometric, or the opening's. */
  view: (kind: RecordingView, seconds?: number) => void
  /** What the Debug panel's inspectors and history read (debugReadout.ts), now. */
  debugReadout: (o: DebugOptions) => DebugReadout | null
  /**
   * A turntable for recording: the camera circles the town's middle at `degreesPerSecond`
   * (negative: clockwise from above; 0 stops it), keeping its distance and height. Wall-clock
   * time, so it turns at the same rate paused or at any speed.
   */
  orbit: (degreesPerSecond: number) => void
}

/** The Debug panel's recording views: the town straight down or isometric, the opening's, and the whole site from high up. */
export type RecordingView = 'top' | 'iso' | 'opening' | 'site'

/** A camera position and the point it looks at, scene units. */
export type CameraPose = { position: [number, number, number]; target: [number, number, number] }

/** A press that moves less than this many pixels is a click, not an orbit. */
const CLICK_SLOP = 5
const STEPS_PER_SECOND = 8
const DEBUG_NONE: DebugOptions = DEBUG_OFF
const MAX_STEPS_PER_FRAME = 24
const NOTE_MS = 3600
/** A rebuild this slow (ms) is said, once: with no budget, the town may grow until every block takes a moment. */
const SLOW_REBUILD_MS = 500
const GROUND_EVERY = 16
/** Steps between redraws of the Drapers while they grow. */
const DRAPER_EVERY = 4

/**
 * The lawn, the town, the plants and what they build — one scene.
 *
 * The **Build** tool adds a block against the face you click (on the lawn
 * for the ground floor); **Remove** takes one away (not the existing
 * buildings); right-click or Shift-click removes with any tool. **Plant**
 * puts a seed of the chosen species where you click on a wall or terrace.
 * Growth runs or pauses whatever the tool: editing the town mid-growth
 * carries the plants onto the new building rather than starting again.
 */
export function BuildViewport(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const noteRef = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const api = useRef<{ refresh: () => void; stepOnce: () => void; wake: () => void; view: () => void; hint: () => void } | null>(null)

  useEffect(() => {
    latest.current = props
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const game = latest.current.game
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.0
    container.appendChild(renderer.domElement)

    // A clear day (sky.ts): blue sky with soft clouds, a pale haze, a barely
    // warm sun and a cool sky fill — a playable sandbox, not a sunset.
    const scene = new THREE.Scene()
    const sunDir = new THREE.Vector3()
    const dome = daySky(sunDir)
    scene.add(dome)
    // Haze starts past the meadow (45 units), so the buildings and the near trees stay crisp, and
    // thickens out to 175: the forest and hills soften with distance. The land reaches 160 and the
    // forest 140, so the haze softens them rather than hiding where they end.
    scene.fog = new THREE.Fog(DAY.haze, 55, 190)
    const camera = new THREE.PerspectiveCamera(OPENING_VIEW.fov, container.clientWidth / Math.max(container.clientHeight, 1), 0.3, 420)
    // The opening view: 16° down, 30 units out from the south-east, aimed just behind and above the
    // two buildings. Aiming above the ground keeps the forested ridge to the
    // north-west in the frame, its tree line against the sky, while the closer distance makes the
    // buildings larger and trims the empty lawn in front of them. Earlier views: 26° at 25 units
    // showed no forest; 31° at 32 lost the ridge above the frame; 15° at 36 showed the ridge but
    // left the buildings small, low in the frame, behind a lot of empty grass.
    // Centred a little east of midway (x −1.2): aimed further west, a grown world's structures on
    // the east building ran into the toolbar at the foot of the frame.
    // The numbers live in layout.ts (OPENING_VIEW), which Guided Start's occlusion check projects through.
    const OPENING_TARGET = new THREE.Vector3(...OPENING_VIEW.target)
    camera.position.set(...openingPosition())
    const controls = new OrbitControls(camera, renderer.domElement)
    applyViewControls(controls, { ground: true })
    controls.enableDamping = true
    controls.target.copy(OPENING_TARGET)
    controls.maxPolarAngle = Math.PI * 0.47
    controls.minDistance = 4
    controls.maxDistance = 45
    controls.update()
    const gate = createCameraGate()

    const skyLight = new THREE.HemisphereLight(DAY.sky, DAY.bounce, 1.4)
    scene.add(skyLight)
    const sun = new THREE.DirectionalLight(DAY.sun, 2.75)
    sun.castShadow = true
    // Wide enough to take the meadow's edge, so the nearest trees cast real shadows; finer map to keep the buildings' sharp.
    sun.shadow.mapSize.set(3072, 3072)
    Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 90 })
    sun.shadow.bias = -0.0005
    sun.shadow.normalBias = 0.02
    // Soft-edged shadows (PCF with a blur radius): crisp enough to read, without hard black edges.
    sun.shadow.radius = 4
    sun.shadow.blurSamples = 12
    scene.add(sun)
    // The light comes from the growth model's sun, so the shadows you see are the light the plants answer to.
    let placedAzimuth = NaN
    const placeSun = () => {
      placedAzimuth = game.env.sunAzimuth
      const [lx, ly, lz] = sunDirection(game.env.sunAzimuth)
      sun.position.set(lx * 40, ly * 40, lz * 40)
      sunDir.set(lx, ly, lz).normalize()
    }
    placeSun()

    // The land round the town (landscape.ts): hills and colour on the lawn, and decorations on it.
    // Rebuilt only when the game's landscape changes — its seed, density, or the stream's or paths'
    // parameters (the Lab) — a new land, not a new game.
    const newLand = () => new Landscape(game.landscape.seed, game.landscape)
    let landscape = newLand()
    let shapeKey = landShapeKey(game.landscape)
    const lawn = lawnMesh(landscape)
    scene.add(lawn)
    const decor = new LandscapeDecor()
    decor.build(landscape, game.landscape.density)
    scene.add(decor.group)
    let landKey = `${shapeKey}:${game.landscape.density}`

    // The rigid town.
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
    const townMesh = new THREE.Mesh(new THREE.BufferGeometry(), material)
    townMesh.castShadow = true
    townMesh.receiveShadow = true
    scene.add(townMesh)
    const rebuildTownMesh = () => {
      const { geometry } = buildTown(game.town)
      townMesh.geometry.dispose()
      townMesh.geometry = geometry
      // Contact shadows under the ground floor, following the town as it's built.
      const feet: [number, number][] = []
      for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) if (game.town.filled(x, 0, z)) feet.push([x - W / 2 + 0.5, z - D / 2 + 0.5])
      decor.groundTown(feet)
    }

    // The plants and the living architecture, in the growth model's units.
    const grown = new THREE.Group()
    grown.scale.setScalar(1 / TOWN_SCALE)
    scene.add(grown)
    let vegetation: WildVegetation | null = null
    let vegetationFor: unknown = null
    let drawnRevision = -1
    const living = new Map<number, LivingObject>()
    // Ground spread, read from the plants: redrawn on every edit, and every
    // GROUND_EVERY steps while growing — it changes slowly, and an update
    // walks every tile of the lawn round the town.
    const ground = new GroundCover(lawn)
    grown.add(...ground.meshes)
    let groundAt = -Infinity
    const syncLand = () => {
      const shape = landShapeKey(game.landscape)
      const key = `${shape}:${game.landscape.density}`
      if (key === landKey) return
      // A new seed, or the stream or paths changed (the Lab): the land itself is rebuilt — the
      // stream cuts the ground, so its parameters change the lawn's heights, not just its lines.
      const reshaped = shape !== shapeKey
      landKey = key
      shapeKey = shape
      if (reshaped) {
        landscape = newLand()
        shapeLawn(lawn, landscape)
        // Ground cover tints the lawn from a copy of its colours: take the new ones.
        ground.rebaseLawn()
        groundAt = -Infinity
      }
      decor.build(landscape, game.landscape.density)
      renderer.shadowMap.needsUpdate = true
      loop.wake()
    }
    // Drapers: redrawn as their strands grow, and on every edit or planting.
    const drapes = new DraperView()
    grown.add(drapes.group)
    let drapedAt = -Infinity
    const syncDrapers = (force: boolean) => {
      const step = game.sim.step
      // Still changing: a strand short of its path, a young lip, or a root base still filling out.
      const growing = game.drapers.list.some((d) => step - d.born < 120 || d.strands.some((st) => st.length < (st.path.length - 1) * SEG - 1e-3 || (st.rootedAt >= 0 && step - st.rootedAt < 120)))
      if (!force && (!growing || game.sim.step - drapedAt < DRAPER_EVERY)) return
      drapes.update(game.drapers.list, game.sim.step)
      drapedAt = game.sim.step
      renderer.shadowMap.needsUpdate = true
    }
    const syncGround = (force: boolean) => {
      if (!force && game.sim.step - groundAt < GROUND_EVERY) return
      ground.update(game)
      groundAt = game.sim.step
    }
    const maturedSeen = new Set<number>()

    // The Debug layer: drawn in growth units with the plants, its labels over the canvas.
    const debugLayer = new DebugLayer(container)
    grown.add(debugLayer.group)
    // The site's overlays are in the scene's own units, over the lawn: not under `grown`.
    scene.add(debugLayer.site.group)
    /** The site's overlays and layer view, before a frame is drawn: a hidden layer is never drawn for a frame. */
    const syncSite = (o: DebugOptions) => {
      const off = o.hidden
      debugLayer.site.update(landscape, lawn, decor.group, game.landscape.density, landKey, off ? { ...o, terrainWire: false, elevation: false, siteLines: false, siteField: 'off', siteBounds: false, placement: 'off' } : o)
    }
    let debugStep = latest.current.debug?.stepToken ?? 0
    // Dev only: real and simulated seconds summed over frames, so a check can read the time scale's effect independent of frame rate.
    const timing = { frames: 0, seconds: 0, simSeconds: 0 }

    // The inhabitants: they read the game and move themselves; nothing here writes to the world.
    const population = latest.current.inhabitants !== undefined ? new Population() : null
    const inhabitantsView = population ? new InhabitantsView() : null
    if (inhabitantsView) grown.add(inhabitantsView.group)
    // The residents' nests (homes.ts), in growth units like the plants — but not among them: the
    // photo presets' clear-view test reads the plants, and a pod round its sleeper isn't in the way.
    const nestsView = population ? new NestsView() : null
    const nestRoot = new THREE.Group()
    nestRoot.scale.setScalar(1 / TOWN_SCALE)
    if (nestsView) nestRoot.add(nestsView.group)
    scene.add(nestRoot)

    // The seasons, if the game shows them: patched onto every leaf material as it appears.
    const fx = latest.current.look ? new SeasonFx({ sun, sky: skyLight }, lawn, dome, scene.fog as THREE.Fog) : null
    if (fx) {
      scene.add(fx.group)
      fx.tint([...ground.meshes.map((m) => m.material), drapes.leaves.material])
      // The land's plants turn with the year too, each layer by its own amount (decor.seasonal).
      for (const [m, strength] of decor.seasonal) fx.tint([m], strength)
    }
    let lookStep = NaN
    const applyLook = () => {
      if (!fx || game.sim.step === lookStep) return
      lookStep = game.sim.step
      const look = latest.current.look!(lookStep)
      fx.apply(look)
      decor.applySeason(look)
      // The stream's banks are drawn over the lawn: they take its seasonal colour exactly.
      decor.matchLawn((lawn.material as THREE.MeshStandardMaterial).color)
    }

    const syncPlants = () => {
      if (vegetationFor !== game.building) {
        if (vegetation) {
          for (const m of vegetation.meshes) grown.remove(m)
          vegetation.dispose()
        }
        vegetation = new WildVegetation(game.building)
        grown.add(...vegetation.meshes)
        fx?.tint(vegetation.foliage.map((m) => m.material))
        vegetationFor = game.building
        drawnRevision = -1
      }
      const rev = game.sim.revision * 1000 + game.revision
      vegetation!.sync(game.sim.growth, game.sim.world.moisture, rev)
      if (drawnRevision !== rev && latest.current.surfaceView !== 'off') syncView()
      if (drawnRevision !== rev && (latest.current.hint ?? 'off') !== 'off') syncHint()
      drawnRevision = rev
    }

    // --- a label beside what just happened ---
    let noteAt: THREE.Vector3 | null = null
    let noteUntil = 0
    const note = (text: string, at: number[], normal: number[]) => {
      if (!noteRef.current) return
      noteRef.current.textContent = text
      noteAt = new THREE.Vector3(at[0] + normal[0] * 1.2, at[1] + 1.2, at[2] + normal[2] * 1.2).divideScalar(TOWN_SCALE)
      noteUntil = performance.now() + NOTE_MS
    }
    const projected = new THREE.Vector3()
    const placeNote = (now: number) => {
      const el = noteRef.current
      if (!el) return false
      if (!noteAt || now > noteUntil) {
        el.hidden = true
        return false
      }
      projected.copy(noteAt).project(camera)
      const rect = container.getBoundingClientRect()
      el.hidden = projected.z > 1
      el.style.transform = `translate(${((projected.x + 1) / 2) * rect.width}px, ${((1 - projected.y) / 2) * rect.height}px) translate(-50%, -100%)`
      el.style.opacity = String(Math.min(1, (noteUntil - now) / 600))
      return true
    }

    let drawnEpoch = game.epoch
    const syncLiving = (announce: boolean) => {
      // Restart, New World or a loaded world replace the list: drop what is
      // drawn. (A loaded world can have as many structures, with the same ids.)
      if (living.size > game.living.length || drawnEpoch !== game.epoch) {
        drawnEpoch = game.epoch
        for (const o of living.values()) {
          grown.remove(o.group)
          o.dispose()
        }
        living.clear()
        maturedSeen.clear()
      }
      for (const l of game.living) {
        if (!living.has(l.id)) {
          const o = livingObject(l)
          living.set(l.id, o)
          grown.add(o.group)
          fx?.tint([o.parts.leaves.material])
          if (announce) note('Mutation node', l.node, l.normal)
        }
        if (l.matured && !maturedSeen.has(l.id)) {
          maturedSeen.add(l.id)
          if (announce) note(`A ${KIND_NAMES[l.kind]}`, l.node, l.normal)
        }
        living.get(l.id)!.grow(game.sim.step - l.born)
      }
      // Draper events with a place: label the latest.
      if (game.notes.length) {
        const last = game.notes[game.notes.length - 1]
        if (announce && last.at) note(last.text, last.at, [0, 0, 0])
        game.notes = []
      }
    }

    // Draper coverage walks every cell: worked out once a step, not every report.
    let coverageAt = -1
    let coverage = 0
    const report = () => {
      const g = game.sim.growth
      const coverageKey = game.sim.step * 1000 + game.drapers.strandCount
      if (coverageKey !== coverageAt) {
        coverage = game.drapers.coverage(game.building)
        coverageAt = coverageKey
      }
      const byKind = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<Kind, number>
      for (const l of game.living) byKind[l.kind]++
      const last = game.living[game.living.length - 1]
      latest.current.onReport({
        placed: game.town.placed(),
        step: game.sim.step,
        bySpecies: [0, 1].map((k) => g.coverageOf(k)),
        layered: g.layering(),
        byCombo: game.byCombo(),
        structures: game.living.length,
        matured: game.living.filter((l) => l.matured).length,
        connections: game.connections,
        joined: game.joined,
        goal: game.goalComplete,
        merged: game.mergedByBlocks,
        events: game.recentEvents(),
        canUndo: game.town.canUndo,
        drapers: game.drapers.list.length,
        strands: game.drapers.strandCount,
        rooted: game.drapers.rootedCount,
        draperCoverage: coverage,
        byKind,
        lastMutation: last ? { combo: last.combo, kind: last.kind, step: last.born } : null,
        changes: game.changes,
        seeds: [...game.seeds],
        seedsComplete: game.seedsComplete,
        inhabitants: population?.agents.length ?? 0,
        grown: g.grownBy[0] + g.grownBy[1] + game.drapers.strandCount,
      })
    }

    /** After anything changes the game from outside the loop. */
    const refresh = () => {
      rebuildTownMesh()
      placeSun()
      // A loaded or new world didn't wither anything here.
      game.sim.growth.drainWithered()
      applyLook()
      syncPlants()
      syncLiving(false)
      syncDrapers(true)
      syncGround(true)
      // Weather changes the fields without changing the revision: redraw the hint here too.
      if ((latest.current.hint ?? 'off') !== 'off') syncHint()
      renderer.shadowMap.needsUpdate = true
      report()
      loop.wake()
    }

    const advance = (n: number) => {
      game.advance(n)
      latest.current.onAdvance?.(game.sim.step)
      // Where plants withered, brown leaves drop: positions from growth units to the town's.
      const withered = game.sim.growth.drainWithered()
      if (fx && withered.length) {
        const b = game.building
        fx.wither(withered.map((c) => [(b.px[c] + b.nx[c] * 0.1) / TOWN_SCALE, (b.py[c] + b.ny[c] * 0.1) / TOWN_SCALE, (b.pz[c] + b.nz[c] * 0.1) / TOWN_SCALE]))
      }
      syncPlants()
      syncLiving(true)
      syncDrapers(false)
      syncGround(false)
    }

    // The ghost: where a click builds (white), or what it removes (red).
    const ghostMaterial = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false })
    const ghost = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02), ghostMaterial)
    ghost.visible = false
    scene.add(ghost)

    // --- picking ---
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const ray = (event: PointerEvent | MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
    }
    /** The block a hit on the town belongs to, and the face's axis. */
    const blockOf = (hit: THREE.Intersection): { cell: [number, number, number]; step: [number, number, number] } | null => {
      const town = game.town
      const n = hit.face!.normal.clone()
      // Snap to the dominant axis: a roof slope counts as "up".
      const ax = Math.abs(n.x)
      const ay = Math.abs(n.y)
      const az = Math.abs(n.z)
      const step: [number, number, number] = ay >= ax && ay >= az ? [0, Math.sign(n.y), 0] : ax >= az ? [Math.sign(n.x), 0, 0] : [0, 0, Math.sign(n.z)]
      const p = hit.point
      let cell = [Math.floor(p.x + W / 2 - step[0] * 0.02), Math.floor(p.y - step[1] * 0.02), Math.floor(p.z + D / 2 - step[2] * 0.02)] as [number, number, number]
      // An arch hangs in the cell under its block; a roof, sill or post sits
      // outside its block's cell, above it. Find the block it belongs to.
      if (!town.filled(...cell) && town.filled(cell[0], cell[1] + 1, cell[2])) cell = [cell[0], cell[1] + 1, cell[2]]
      while (cell[1] > 0 && !town.filled(...cell)) cell = [cell[0], cell[1] - 1, cell[2]]
      return town.filled(...cell) ? { cell, step } : null
    }
    /**
     * For a Draper: the edge a click finds — the nearest valid edge of the
     * block or mature living structure clicked (draper.ts), or null.
     */
    const pickAnchor = (event: PointerEvent | MouseEvent): { edge: Edge; s: number } | null => {
      ray(event)
      const groups = [...living.values()].map((o) => o.group)
      const hit = raycaster.intersectObjects([townMesh, ...groups], true)[0]
      if (!hit) return null
      const q: [number, number, number] = [hit.point.x * TOWN_SCALE, hit.point.y * TOWN_SCALE, hit.point.z * TOWN_SCALE]
      if (hit.object !== townMesh) {
        for (const [id, o] of living) {
          let found = false
          o.group.traverse((c) => {
            if (c === hit.object) found = true
          })
          if (!found) continue
          const l = game.living.find((x) => x.id === id)
          return l ? anchorForLiving(l, q) : null
        }
        return null
      }
      const b = blockOf(hit)
      return b ? anchorForBlock(game.town, b.cell, b.step, q) : null
    }

    type Target = { add: [number, number, number] | null; remove: [number, number, number] | null }
    const pick = (event: PointerEvent | MouseEvent): Target => {
      ray(event)
      const town = game.town
      const hit = raycaster.intersectObjects([townMesh, lawn], false)[0]
      if (!hit) return { add: null, remove: null }
      if (hit.object === lawn) {
        const [x, z] = worldToCell(hit.point.x, hit.point.z)
        return { add: town.inBounds(x, 0, z) && !town.filled(x, 0, z) ? [x, 0, z] : null, remove: null }
      }
      const b = blockOf(hit)
      if (!b) return { add: null, remove: null }
      const { cell, step } = b
      const add: [number, number, number] = [cell[0] + step[0], cell[1] + step[1], cell[2] + step[2]]
      return { add: town.inBounds(...add) && !town.filled(...add) ? add : null, remove: cell }
    }
    /**
     * For planting: the growth cell nearest the point clicked — on a wall, a
     * roof of any pitch, or a mature living structure — or −1, with where the
     * click landed, so a miss can say why.
     */
    const pickCell = (event: PointerEvent | MouseEvent): { cell: number; at: THREE.Vector3 | null; onLiving: boolean } => {
      ray(event)
      const groups = [...living.values()].map((o) => o.group)
      const hit = raycaster.intersectObjects([townMesh, ...groups], true)[0]
      if (!hit) return { cell: -1, at: null, onLiving: false }
      const b = game.building
      const q = hit.point.clone().multiplyScalar(TOWN_SCALE)
      let best = -1
      let bestD = 0.8
      for (let i = 0; i < b.count; i++) {
        const d = Math.abs(b.px[i] - q.x) + Math.abs(b.py[i] - q.y) + Math.abs(b.pz[i] - q.z)
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      return { cell: best, at: q, onLiving: hit.object !== townMesh }
    }

    /**
     * After a planting, a word on the ground it went into — never a refusal
     * unless nothing can grow there (glass). Walls are the common case and
     * stay quiet; on a roof or a structure the label names the surface and
     * how it suits the plant: good, fair, or poor (below the suitability a
     * tip needs to spread, 0.1).
     */
    const plantNote = (cell: number, species: number, ok: boolean) => {
      const at: number[] = [game.building.px[cell], game.building.py[cell], game.building.pz[cell]]
      const n: number[] = [game.building.nx[cell], 0, game.building.nz[cell]]
      if (game.building.flags[cell] & GLASS) return note('Glass — nothing grows here', at, n)
      const kind = game.surface.kind[cell] as SurfaceKind
      if (!ok) return note(`Already a ${SPECIES_NAMES[species]} on top here`, at, n)
      if (kind === SURFACE.wall) return
      const suit = game.sim.world.suitability[species][cell]
      const rating = suit >= 0.45 ? 'good' : suit >= 0.2 ? 'fair' : suit >= 0.1 ? 'poor' : 'poor — it may not spread'
      const name = SURFACE_NAMES[kind]
      note(`${name[0].toUpperCase()}${name.slice(1)} · ${rating} for a ${SPECIES_NAMES[species]}`, at, n)
    }

    // The debug view: every cell as a dot, coloured by one behaviour's
    // suitability (Climber, Spreader: what the growth reads; Draper: how good
    // a hanging anchor it is). The plants are hidden while it shows.
    const debugMaterial = new THREE.PointsMaterial({ size: 0.2, vertexColors: true, sizeAttenuation: true })
    const debugPoints = new THREE.Points(new THREE.BufferGeometry(), debugMaterial)
    debugPoints.visible = false
    grown.add(debugPoints)
    const RAMP = [new THREE.Color('#5a2333'), new THREE.Color('#d9a441'), new THREE.Color('#86e07a')]
    const syncView = () => {
      const view = latest.current.surfaceView
      const showing = view !== 'off'
      debugPoints.visible = showing
      if (vegetation) for (const m of vegetation.meshes) m.visible = !showing
      drapes.group.visible = !showing
      for (const m of ground.meshes) m.visible = !showing
      if (!showing) return
      const b = game.building
      const w = game.sim.world
      const pos = new Float32Array(b.count * 3)
      const col = new Float32Array(b.count * 3)
      const c = new THREE.Color()
      for (let i = 0; i < b.count; i++) {
        pos[i * 3] = b.px[i] + b.nx[i] * 0.06
        pos[i * 3 + 1] = b.py[i] + b.ny[i] * 0.06
        pos[i * 3 + 2] = b.pz[i] + b.nz[i] * 0.06
        if (b.flags[i] & GLASS) {
          c.set('#3a4652')
        } else {
          const v = view === 'draper' ? game.surface.draper[i] : Math.min(1, w.suitability[view === 'climber' ? 0 : 1][i] / 0.7)
          if (v < 0.5) c.copy(RAMP[0]).lerp(RAMP[1], v * 2)
          else c.copy(RAMP[1]).lerp(RAMP[2], (v - 0.5) * 2)
        }
        c.toArray(col, i * 3)
      }
      debugPoints.geometry.dispose()
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      debugPoints.geometry = g
      loop.wake()
    }

    // The hint: soft round dots, good to poor, over the scene. Unlike the
    // debug view it hides nothing — it's for deciding where to plant.
    const dotCanvas = document.createElement('canvas')
    dotCanvas.width = dotCanvas.height = 32
    const dctx = dotCanvas.getContext('2d')!
    const grad = dctx.createRadialGradient(16, 16, 0, 16, 16, 16)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.55, 'rgba(255,255,255,0.85)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    dctx.fillStyle = grad
    dctx.fillRect(0, 0, 32, 32)
    const dotTexture = new THREE.CanvasTexture(dotCanvas)
    const hintMaterial = new THREE.PointsMaterial({ size: 0.34, vertexColors: true, sizeAttenuation: true, map: dotTexture, transparent: true, opacity: 0.8, depthWrite: false })
    const hintPoints = new THREE.Points(new THREE.BufferGeometry(), hintMaterial)
    hintPoints.visible = false
    hintPoints.renderOrder = 5
    grown.add(hintPoints)
    const HINT = { good: new THREE.Color('#8ee868'), fair: new THREE.Color('#ecd35a'), poor: new THREE.Color('#e08a5c'), none: new THREE.Color('#8c8c8c') }
    const syncHint = () => {
      const hint = latest.current.hint ?? 'off'
      hintPoints.visible = hint !== 'off'
      if (hint === 'off') return loop.wake()
      const b = game.building
      const w = game.sim.world
      const pos: number[] = []
      const col: number[] = []
      for (let i = 0; i < b.count; i++) {
        if (b.flags[i] & GLASS) continue
        let c: THREE.Color
        if (hint === 'draper') {
          const v = game.surface.draper[i]
          if (v < 0.25) continue
          c = v >= 0.8 ? HINT.good : v >= 0.5 ? HINT.fair : HINT.poor
        } else {
          // The plant note's thresholds: good from 0.45, fair from 0.2, poor from 0.1, and under 0.1 a tip can't spread.
          const v = w.suitability[hint === 'climber' ? 0 : 1][i]
          c = v >= 0.45 ? HINT.good : v >= 0.2 ? HINT.fair : v >= 0.1 ? HINT.poor : HINT.none
        }
        pos.push(b.px[i] + b.nx[i] * 0.09, b.py[i] + b.ny[i] * 0.09, b.pz[i] + b.nz[i] * 0.09)
        col.push(c.r, c.g, c.b)
      }
      hintPoints.geometry.dispose()
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
      hintPoints.geometry = g
      loop.wake()
    }

    // Where a Draper would hang: a bar along the edge it finds, and three
    // short strands below it, so the player sees it hangs before planting.
    const markerMaterial = new THREE.MeshBasicMaterial({ color: '#a6ffd6', transparent: true, opacity: 0.9, depthWrite: false })
    const marker = new THREE.Group()
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.16, 0.16), markerMaterial)
    bar.scale.x = 1.8
    marker.add(bar)
    const dripGeometry = new THREE.BoxGeometry(0.06, 1, 0.06).translate(0, -0.5, 0)
    for (const [x, h] of [[-0.6, 1.0], [-0.2, 1.6], [0.25, 1.3], [0.6, 0.8]]) {
      const drip = new THREE.Mesh(dripGeometry, markerMaterial)
      drip.position.x = x
      drip.scale.y = h
      marker.add(drip)
    }
    marker.visible = false
    grown.add(marker)
    const showMarker = (event: PointerEvent) => {
      const a = pickAnchor(event)
      marker.visible = !!a
      if (a) {
        const e = edgeAt(a.edge, a.s)
        marker.position.set(...e.p)
        marker.rotation.set(0, Math.atan2(-e.tangent[2], e.tangent[0]), 0)
      }
    }

    let shift = false
    const showGhost = (event: PointerEvent) => {
      const tool = latest.current.tool
      const draping = tool === 'plant' && latest.current.species === DRAPER
      marker.visible = false
      if (draping && !event.buttons) showMarker(event)
      if (event.buttons || tool === 'plant') {
        ghost.visible = false
        loop.wake()
        return
      }
      const t = pick(event)
      const removing = tool === 'remove' || shift
      const cell = removing ? (t.remove && !game.town.isLocked(...t.remove) ? t.remove : null) : t.add
      ghost.visible = !!cell
      if (cell) {
        ghost.position.set(cellX(cell[0]), cell[1] + 0.5, cellZ(cell[2]))
        // Red where a click would take a block away — or wouldn't place one, because it would make
        // the two homes one building (BuildGame.edit refuses it, and says why).
        ghostMaterial.color.set(removing || game.wouldJoinHomes(...cell) ? '#e06a5a' : '#ffffff')
      }
      loop.wake()
    }

    /**
     * A nest under the pointer, in front of anything else there: whose it is and what to say —
     * through the scene's own note, so a nest needs no interface of its own. Asleep, who is in
     * it and what it waits for (homes.ts' `nestWords`).
     */
    let hoveredNest = -1
    const nestUnder = (e: PointerEvent): number => {
      if (!nestsView || !population) return -1
      ray(e)
      const hit = nestsView.pick(raycaster)
      if (!hit) return -1
      const town = raycaster.intersectObjects([townMesh, ...[...living.values()].map((o) => o.group)], true)[0]
      return town && town.distance < hit.distance ? -1 : hit.id
    }
    const sayNest = (id: number) => {
      const a = population?.agents.find((x) => x.id === id)
      if (!a?.nest) return
      const w = nestWords(nameFor(game.seed, id), a.life, population!.habitats.get(id) ?? null)
      note(w.detail ? `${w.title} ${w.detail}` : w.title, a.nest.pos, a.nest.normal)
      loop.wake()
    }

    let slowSaid = false
    let down: { x: number; y: number; button: number } | null = null
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, button: e.button }
    }
    const onUp = (e: PointerEvent) => {
      // Composing a photo: the scene is looked at, not built on.
      if (latest.current.photo) {
        down = null
        return
      }
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > CLICK_SLOP) {
        down = null
        return
      }
      const button = down.button
      down = null
      // A click on a nest says who sleeps there, and builds or plants nothing behind it.
      if (button === 0) {
        const nest = nestUnder(e)
        if (nest >= 0) {
          sayNest(nest)
          return
        }
      }
      const tool = latest.current.tool
      const remove = button === 2 || e.shiftKey || (button === 0 && tool === 'remove')
      if (!remove && tool === 'plant' && button === 0 && latest.current.species === DRAPER) {
        const a = pickAnchor(e)
        if (a && game.plantDraper(a.edge, a.s)) {
          syncDrapers(true)
          report()
          loop.wake()
        }
        return
      }
      if (!remove && tool === 'plant' && button === 0) {
        const { cell, at, onLiving } = pickCell(e)
        const species = latest.current.species
        if (cell < 0) {
          // A structure is grown on once it has matured and its surfaces exist.
          if (onLiving && at) note('Not yet — a structure takes plants once it matures', [at.x, at.y, at.z], [0, 0, 0])
          return
        }
        const ok = game.plant(species, cell)
        plantNote(cell, species, ok)
        if (ok) {
          syncPlants()
          report()
          latest.current.onPlanted?.(species, cell)
        }
        loop.wake()
        return
      }
      const t = pick(e)
      let changed = false
      if (remove && t.remove) changed = game.edit(...t.remove, 0)
      else if (!remove && button === 0 && t.add) {
        changed = game.edit(...t.add, game.town.colourFor(...t.add, t.remove))
        // Refused for a reason worth saying (it would join the homes with blocks): said where it was clicked.
        if (!changed && game.refusal) {
          note(game.refusal, [cellX(t.add[0]) * TOWN_SCALE, (t.add[1] + 1) * TOWN_SCALE, cellZ(t.add[2]) * TOWN_SCALE], [0, 0, 0])
          latest.current.onSay?.(game.refusal)
        }
      }
      if (changed) refresh()
      // Said once a visit: blocks aren't rationed, so a big town is allowed to be slow — and told so.
      if (changed && !slowSaid && game.rebuildMs > SLOW_REBUILD_MS) {
        slowSaid = true
        latest.current.onSay?.(`Big town! Each block now takes ${(game.rebuildMs / 1000).toFixed(1)} s to rebuild the plants’ surfaces.`)
      }
      showGhost(e)
    }
    const onMove = (e: PointerEvent) => {
      shift = e.shiftKey
      if (latest.current.photo) {
        ghost.visible = false
        marker.visible = false
        return
      }
      const nest = e.buttons ? -1 : nestUnder(e)
      if (nest !== hoveredNest && nest >= 0) sayNest(nest)
      hoveredNest = nest
      if (nest >= 0) {
        ghost.visible = false
        marker.visible = false
        return
      }
      showGhost(e)
    }
    const onLeave = () => {
      ghost.visible = false
      marker.visible = false
      loop.wake()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Shift') shift = e.type === 'keydown'
    }
    const noMenu = (e: Event) => e.preventDefault()
    const canvas = renderer.domElement
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('contextmenu', noMenu)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)

    let pending = 0
    /** Fractional growth steps carried between `__buildAdvanceFrame` calls (dev only). */
    let frameCarry = 0
    let reportAt = 0
    let shadowStep = -1
    /**
     * The camera stays in the world: the orbit target can pan over the town and
     * a margin round it, not off into the forest (clampTarget moves the camera
     * with it, so a clamp never turns into a rotation); and the camera never
     * sinks into the ground — on the hills outside the meadow, orbiting low
     * could put it under the terrain.
     */
    // Dev only: lifted by `__buildFreeCamera(true)`, so a check can look at the stream up close.
    let freeCamera = false
    const keepCameraInWorld = () => {
      if (freeCamera) return
      clampTarget(controls, camera, { x0: -13, x1: 13, z0: -11, z1: 11 })
      const floor = landscape.height(camera.position.x, camera.position.z) + 0.8
      if (camera.position.y < floor) camera.position.y = floor
    }

    let observedAt = 0
    /** The camera's glide, a frame on (set up below with the views it glides between); false when still. */
    let stepGlide: (delta: number) => boolean = () => false
    /** The suggested spot's marker, animated while it shows (below, with `mark`). */
    let stepMarker: (delta: number) => boolean = () => false
    /** The recording turntable, a frame on (set up below with the views); false when still. */
    let stepOrbit: (delta: number) => boolean = () => false
    const loop = startRenderLoop((delta) => {
      // The sun follows the weather as it changes — the game's seasons ease it — not only on a refresh.
      if (game.env.sunAzimuth !== placedAzimuth) placeSun()
      syncLand()
      decor.group.visible = latest.current.decorations !== false
      applyLook()
      const { running, speed } = latest.current
      // The Debug layer's timing: one time scale for everything that moves with time — growth,
      // inhabitants, weather, water — and a freeze that stops them all (the camera and the
      // overlays carry on). Off (scale 1, not frozen), `simDelta` is `delta`: as it always was.
      const dbg = latest.current.debug
      // Photo Mode freezes time too, for a still to compose — the game's own running untouched.
      const frozen = !!dbg?.paused || !!latest.current.photo
      // The growth's decision trace on before any step this frame, if the overlays want it.
      debugLayer.prepare(game, dbg ?? DEBUG_NONE)
      const simDelta = frozen ? 0 : delta * (dbg?.timeScale ?? 1)
      // Inhabitants keep the loop awake: at 30 fps shown, and slowly while hidden, since they carry on.
      // Sleepers only breathe, slowly: 10 fps while shown, and nothing hidden — a world where
      // everyone is still asleep idles as it did before anyone lived in it.
      const living = !!population && population.agents.some((a) => a.life !== 'dormant')
      const shown = latest.current.inhabitants === true
      const sleeping = !living && !!population && population.agents.length > 0 && shown
      const inspecting = DebugLayer.active(latest.current.debug)
      loop.setMaxFps(running ? 30 : living ? (shown ? 30 : 8) : inspecting ? 15 : sleeping ? 10 : 60)
      if (population && inhabitantsView) {
        population.update(game, simDelta, !!latest.current.look)
        inhabitantsView.visible = shown
        inhabitantsView.sync(population.agents, simDelta)
        nestsView?.sync(game.residents)
        nestsView?.update(population.agents, population.habitats, simDelta)
      }
      if (running && !frozen) {
        pending += simDelta * STEPS_PER_SECOND * speed
        const whole = Math.min(Math.floor(pending), MAX_STEPS_PER_FRAME)
        if (whole > 0) advance(whole)
        pending = Math.min(pending - whole, 1)
        if (vegetation) vegetation.uStep.value = game.sim.step + pending
        // The weather moves while time does; paused, it holds still like the plants.
        fx?.update(simDelta, renderer.domElement.height)
        decor.tick(simDelta)
      } else if (vegetation) {
        vegetation.uStep.value = game.sim.step
      }
      // Step: frozen, one growth step — and everything else moved on by the time one step takes
      // at this speed (1 / (8 × speed) s), so the inhabitants and weather keep pace with the growth.
      // As many ticks as Steps were pressed since the last frame: two presses inside one slow
      // frame were one tick at first.
      if (dbg && dbg.stepToken !== debugStep) {
        const presses = Math.max(0, Math.min(20, dbg.stepToken - debugStep))
        debugStep = dbg.stepToken
        if (frozen) {
          const tick = 1 / (STEPS_PER_SECOND * speed)
          for (let k = 0; k < presses; k++) {
            advance(1)
            if (population && inhabitantsView) {
              population.update(game, tick, !!latest.current.look)
              inhabitantsView.sync(population.agents, tick)
            }
            fx?.update(tick, renderer.domElement.height)
            decor.tick(tick)
          }
          pending = 0
          if (vegetation) vegetation.uStep.value = game.sim.step
          report()
        }
      }
      if (import.meta.env.DEV) {
        timing.frames++
        timing.seconds += delta
        timing.simSeconds += simDelta
      }
      const now = performance.now()
      if (game.sim.revision * 1000 + game.revision !== drawnRevision) syncPlants()
      // Living structures change shape as they grow: refresh the shadow map
      // every few steps while anything is growing, not every frame.
      const growingLiving = game.living.some((l) => game.sim.step - l.born < 520)
      if (growingLiving && game.sim.step - shadowStep >= 8) {
        shadowStep = game.sim.step
        renderer.shadowMap.needsUpdate = true
      }
      const gliding = stepGlide(delta)
      const marking = stepMarker(delta)
      const orbiting = stepOrbit(delta)
      controls.update()
      keepCameraInWorld()
      decor.setCamera(camera.position)
      syncSite(dbg ?? DEBUG_NONE)
      renderer.render(scene, camera)
      debugLayer.update(game, population, dbg ?? DEBUG_NONE, latest.current.species, camera, container.clientWidth, container.clientHeight, delta)
      const noting = placeNote(now)
      // The journal's Chronicle: what happened, a few times a second — not every frame.
      if (latest.current.observe && now - observedAt > 250) {
        observedAt = now
        latest.current.observe(game, population?.agents ?? [], population?.nav ?? null)
      }
      if (running && now - reportAt > 300) {
        reportAt = now
        report()
      }
      return gliding || marking || orbiting || running || noting || inspecting || (!!population && population.agents.some((a) => a.life !== 'dormant')) || (!!population && population.agents.length > 0 && latest.current.inhabitants === true) || gate(camera.position, controls.target)
    })
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container
      if (!w || !h) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      loop.wake()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    const stopWaking = wakeOnInput(loop)

    if (import.meta.env.DEV) {
      // Dev only: edit, plant and run exactly, and place the camera — for checks and figures.
      const w = window as unknown as Record<string, unknown>
      w.__buildGame = game
      // A point in town units (a block is one) to client pixels: for headless checks that click where a player would.
      w.__project = (x: number, y: number, z: number) => {
        const v = new THREE.Vector3(x, y, z).project(camera)
        const r = container.getBoundingClientRect()
        return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]
      }
      w.__buildPopulation = population
      w.__buildRefresh = refresh
      // Where the camera is and looks (town units): for checks that measure a camera move.
      w.__buildPose = () => ({ position: camera.position.toArray(), target: controls.target.toArray() })
      // The camera, placed exactly (town units): for figures from views a player would orbit to.
      w.__buildView = (target: [number, number, number], position: [number, number, number]) => {
        controls.target.set(...target)
        camera.position.set(...position)
        controls.update()
        loop.wake()
      }
      w.__inhabitants = population
      w.__debugLayer = debugLayer
      w.__debugTiming = timing
      w.__landscape = () => ({ landscape, decor })
      w.__buildGround = ground
      w.__buildDrapes = drapes
      // A store in memory for the world menu, since nobody can sign in headless (WorldMenu's devWorlds).
      w.__memoryWorlds = (uid: string, persist?: string) => {
        w.__wildformWorlds = { uid, api: worldsApi(memoryDocs(persist)) }
      }
      w.__buildDraper = (x: number, y: number, z: number, dx: number, dz: number, level: 'top' | 'bottom', at = 0.5) => {
        const e = blockEdge(game.town, x, y, z, dx, dz, level)
        const ok = !!e && game.plantDraper(e, edgeLength(e) * at)
        syncDrapers(true)
        syncGround(true)
        loop.wake()
        return ok
      }
      w.__buildGrowTo = (n: number) => {
        if (n > game.sim.step) advance(n - game.sim.step)
        if (vegetation) vegetation.uStep.value = game.sim.step
        renderer.shadowMap.needsUpdate = true
        report()
        loop.wake()
        return game.sim.step
      }
      // Dev only: advance exactly `seconds` of play — growth at `speed`, the weather, the
      // inhabitants — and draw it. A headless browser renders a frame every few seconds and
      // each frame steps at most 0.1 s, so a GIF captured in real time showed weather barely moving.
      w.__buildAdvanceFrame = (seconds: number, speed = 4) => {
        frameCarry += seconds * STEPS_PER_SECOND * speed
        const whole = Math.floor(frameCarry)
        frameCarry -= whole
        if (whole > 0) advance(whole)
        if (vegetation) vegetation.uStep.value = game.sim.step + frameCarry
        applyLook()
        fx?.update(seconds, renderer.domElement.height)
        decor.tick(seconds)
        if (population && inhabitantsView) {
          population.update(game, seconds, !!latest.current.look)
          inhabitantsView.sync(population.agents, seconds)
        }
        renderer.shadowMap.needsUpdate = true
        controls.update()
        syncSite(latest.current.debug ?? DEBUG_NONE)
        renderer.render(scene, camera)
        debugLayer.update(game, population, latest.current.debug ?? DEBUG_NONE, latest.current.species, camera, container.clientWidth, container.clientHeight, seconds)
        return game.sim.step
      }
      w.__buildProject = (p: number[]) => {
        const v = new THREE.Vector3(p[0], p[1], p[2]).project(camera)
        const rect = container.getBoundingClientRect()
        return [((v.x + 1) / 2) * rect.width, ((1 - v.y) / 2) * rect.height]
      }
      // Dev only: what the last frame cost, for the landscape's performance notes.
      w.__buildRenderInfo = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, decorMs: Math.round(decor.ms), meshes: decor.group.children.flatMap((o) => (o instanceof THREE.InstancedMesh ? [{ name: o.name, count: o.count, triangles: (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, shadow: o.castShadow }] : [])) })
      w.__buildFreeCamera = (on: boolean) => {
        freeCamera = on
      }
      w.__buildCamera = (p: number[], t: number[]) => {
        camera.position.set(p[0], p[1], p[2])
        controls.target.set(t[0], t[1], t[2])
        controls.update()
        loop.wake()
      }
    }

    // --- photos ---
    const OPENING_POSITION = camera.position.clone()
    const BASE_FOV = camera.fov
    const capture = async (longSide = 2400) => {
      const w = container.clientWidth
      const h = container.clientHeight
      const base = renderer.getPixelRatio()
      const gl = renderer.getContext()
      const maxBuffer = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, 8192)
      const ratio = Math.max(0.5, Math.min(longSide / Math.max(w, h), maxBuffer / Math.max(w, h)))
      // Nothing that is the interface: the ghost block, the cursor's marker, the debug overlays.
      const hide: [THREE.Object3D, boolean][] = [ghost, marker, spotRing, suggestBlock, debugLayer.group, debugLayer.site.group].map((o) => [o, o.visible])
      for (const [o] of hide) o.visible = false
      // Drawn once at the photo's size and copied in the same task — before the browser can clear
      // a WebGL canvas (no preserveDrawingBuffer, so nothing is kept every frame for this).
      renderer.setPixelRatio(ratio)
      renderer.setSize(w, h, false)
      fx?.update(0, renderer.domElement.height)
      renderer.shadowMap.needsUpdate = true
      renderer.render(scene, camera)
      const out = document.createElement('canvas')
      out.width = renderer.domElement.width
      out.height = renderer.domElement.height
      out.getContext('2d')!.drawImage(renderer.domElement, 0, 0)
      renderer.setPixelRatio(base)
      renderer.setSize(w, h, false)
      fx?.update(0, renderer.domElement.height)
      for (const [o, v] of hide) o.visible = v
      renderer.render(scene, camera)
      const blob = await new Promise<Blob>((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error('The photo couldn’t be encoded.'))), 'image/jpeg', 0.92))
      const size = { width: out.width, height: out.height }
      out.width = out.height = 0
      return { blob, ...size }
    }
    const frameAt = (target: THREE.Vector3, position: THREE.Vector3) => {
      controls.target.copy(target)
      camera.position.copy(position)
      controls.update()
      loop.wake()
    }
    /**
     * Of some camera positions all looking at `target`, the one with least in the way. Two kinds of
     * ray: a 3 × 3 cluster aimed at the subject itself (a disc of `radius` round the target),
     * stopped just short of it — anything they hit hides the subject, so each counts four; and a
     * 5 × 5 grid across the frame, stopped at three quarters of the way, for the foreground clutter
     * that hides nothing but fills the picture. The first view with neither wins.
     * Measured on the first try: a single ray to the target missed a building standing beside the
     * line of sight that filled half the frame; the frame grid alone missed a Climber's stem lying
     * across a creature's face, close enough to the creature to be past the three-quarter mark.
     */
    const clearest = (target: THREE.Vector3, views: THREE.Vector3[], radius: number): THREE.Vector3 => {
      const ray = new THREE.Raycaster()
      // The town and every mesh grown on it: the plants' stems as well as the living architecture.
      // Meshes only — the falling leaves are Points, which have nothing to hit (and throw if asked).
      const solids: THREE.Object3D[] = [townMesh]
      grown.traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh) solids.push(o)
      })
      const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.85
      const tanX = tanY * camera.aspect
      let best = views[0], fewest = Infinity
      for (const at of views) {
        const fwd = target.clone().sub(at)
        const dist = fwd.length()
        fwd.normalize()
        const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0))
        if (right.lengthSq() < 1e-6) right.set(1, 0, 0)
        right.normalize()
        const upv = new THREE.Vector3().crossVectors(right, fwd)
        let blocked = 0
        for (let i = -1; i <= 1; i++)
          for (let j = -1; j <= 1; j++) {
            const aim = target.clone().addScaledVector(right, i * radius * 0.7).addScaledVector(upv, j * radius * 0.7).sub(at)
            ray.set(at, aim.clone().normalize())
            ray.far = aim.length() - radius
            if (ray.intersectObjects(solids, false).length) blocked += 4
          }
        for (let i = -2; i <= 2; i++)
          for (let j = -2; j <= 2; j++) {
            ray.set(at, fwd.clone().addScaledVector(right, (tanX * i) / 2).addScaledVector(upv, (tanY * j) / 2).normalize())
            ray.far = dist * 0.75
            if (ray.intersectObjects(solids, false).length) blocked++
          }
        if (blocked < fewest) {
          fewest = blocked
          best = at
          if (blocked === 0) break
        }
      }
      return best
    }
    const preset = (p: CameraPreset, n = 0): { structure?: number; inhabitant?: number } | null => {
      if (p === 'overview') {
        frameAt(OPENING_TARGET, OPENING_POSITION)
        return {}
      }
      if (p === 'architecture') {
        const all = game.living.filter((l) => l.matured).concat(game.living.filter((l) => !l.matured))
        const l = all[n % Math.max(1, all.length)]
        if (!l) return null
        const v = structureView(l)
        frameAt(v.target, v.position)
        return { structure: l.id }
      }
      // Sleepers too, curled in their nests: they are there to be photographed.
      const agents = (population?.agents ?? []).filter((a) => a.cell >= 0 || a.life !== 'awake')
      const a = agents[n % Math.max(1, agents.length)]
      if (!a) return null
      const v = agentView(a)
      frameAt(v.target, v.position)
      return { inhabitant: a.id }
    }
    /** Where to look at a structure from: its decks, from the side its wall faces, whichever turn has least in the way. */
    const structureView = (l: (typeof game.living)[number]) => {
      // Its decks' middle (growth units, drawn at 1/TOWN_SCALE), seen from the side its wall faces, a little above.
      const pts = l.decks.flatMap((d) => d.centre)
      const c = pts.length ? pts.reduce((a, q) => [a[0] + q[0] / pts.length, a[1] + q[1] / pts.length, a[2] + q[2] / pts.length], [0, 0, 0]) : l.node
      const target = new THREE.Vector3(c[0], c[1], c[2]).divideScalar(TOWN_SCALE)
      const base = new THREE.Vector3(l.normal[0], 0, l.normal[2])
      if (base.lengthSq() < 1e-4) base.set(0.6, 0, 0.8)
      base.normalize()
      // From the side its wall faces, turned a little either way: whichever view has least in
      // the way. Aimed straight out at a fixed angle, the neighbouring building filled half the frame.
      const up = new THREE.Vector3(0, 1, 0)
      const views = [0.5, -0.5, 0, 1.0, -1.0, 1.5, -1.5, 2.2, -2.2, Math.PI].map((turn) =>
        target.clone().add(base.clone().applyAxisAngle(up, turn).multiplyScalar(7).add(new THREE.Vector3(0, 2.4, 0))),
      )
      return { target, position: clearest(target, views, 0.6) }
    }
    /** Where to look at an inhabitant from: in front of its face, whichever way has least in the way. */
    const agentView = (a: Inhabitant) => {
      // In front of it, at its own height: looking at its face. Growth units to town units.
      const up = new THREE.Vector3(...a.up)
      const at = new THREE.Vector3(a.pos[0] + a.offset[0], a.pos[1] + a.offset[1], a.pos[2] + a.offset[2]).divideScalar(TOWN_SCALE).addScaledVector(up, 0.3)
      const fwd = new THREE.Vector3(...a.heading)
      // In front first, a little above; then turned toward either side, raised off its surface,
      // and further back — whichever has least in the way. "Above" is off its own surface: for a
      // creature on a wall, out from the wall.
      const views: THREE.Vector3[] = []
      for (const d of [1.6, 2.4])
        for (const lift of [0.25, 0.7, 1.1])
          for (const turn of [0.35, -0.35, 1.0, -1.0]) {
            const dir = fwd.clone().applyAxisAngle(up, turn).multiplyScalar(Math.cos(lift)).addScaledVector(up, Math.sin(lift))
            views.push(at.clone().addScaledVector(dir, d))
          }
      return { target: at, position: clearest(at, views, 0.3) }
    }
    /** A point on the building (growth units) seen from out along its wall, a little above: a nest, a cell. */
    const wallView = (p: V3, normal: V3, lift: number) => {
      const target = new THREE.Vector3(p[0], p[1], p[2]).divideScalar(TOWN_SCALE).add(new THREE.Vector3(0, lift, 0))
      const base = new THREE.Vector3(normal[0], 0, normal[2])
      if (base.lengthSq() < 1e-4) base.set(0.6, 0, 0.8)
      base.normalize()
      const up = new THREE.Vector3(0, 1, 0)
      const views = [0.45, -0.45, 0, 0.9, -0.9].map((turn) => target.clone().add(base.clone().applyAxisAngle(up, turn).multiplyScalar(8.5).add(new THREE.Vector3(0, 2.6, 0))))
      return { target, position: clearest(target, views, 0.6) }
    }

    // --- the opening's camera: eased glides between views, for the story and "show me" ---
    let glide: { t: number; dur: number; fromT: THREE.Vector3; fromP: THREE.Vector3; toT: THREE.Vector3; toP: THREE.Vector3 } | null = null
    // The player taking the camera stops a glide where it is.
    controls.addEventListener('start', () => {
      glide = null
    })
    const glideTo = (target: THREE.Vector3, position: THREE.Vector3, seconds: number) => {
      const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (seconds <= 0 || still) {
        glide = null
        frameAt(target, position)
        return
      }
      glide = { t: 0, dur: seconds, fromT: controls.target.clone(), fromP: camera.position.clone(), toT: target.clone(), toP: position.clone() }
      loop.wake()
    }
    stepGlide = (delta: number) => {
      if (!glide) return false
      glide.t = Math.min(glide.dur, glide.t + delta)
      const u = glide.t / glide.dur
      const e = u * u * (3 - 2 * u)
      controls.target.lerpVectors(glide.fromT, glide.toT, e)
      camera.position.lerpVectors(glide.fromP, glide.toP, e)
      if (glide.t >= glide.dur) glide = null
      return true
    }
    const focus = (view: FocusView, seconds = 2.4): boolean => {
      let v: { target: THREE.Vector3; position: THREE.Vector3 } | null = null
      if (view.kind === 'overview') v = { target: OPENING_TARGET.clone(), position: OPENING_POSITION.clone() }
      else if (view.kind === 'wide') {
        // The opening view from further out and a little round: where the story's first card starts.
        const off = OPENING_POSITION.clone().sub(OPENING_TARGET).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.3).multiplyScalar(1.3)
        v = { target: OPENING_TARGET.clone(), position: OPENING_TARGET.clone().add(off) }
      } else if (view.kind === 'nest') {
        const r = game.residents.find((x) => x.id === view.resident)
        if (r) v = wallView(r.nest.pos, r.nest.normal, 0.3)
      } else if (view.kind === 'cell') {
        const b = game.building
        if (view.cell >= 0 && view.cell < b.count) v = wallView([b.px[view.cell], b.py[view.cell], b.pz[view.cell]], [b.nx[view.cell], b.ny[view.cell], b.nz[view.cell]], 0.8)
      } else if (view.kind === 'block') {
        // From the opening view's side (the south-east), a little above: the block and both buildings either side of it.
        const [x, y, z] = view.block
        v = wallView([cellX(x) * TOWN_SCALE, y * TOWN_SCALE, cellZ(z) * TOWN_SCALE], [0.6, 0, 0.8], 0.5)
      } else if (view.kind === 'structure') {
        const l = game.living.find((x) => x.id === view.id)
        if (l) v = structureView(l)
      } else {
        const a = population?.agents.find((x) => x.id === view.id)
        if (a && (a.cell >= 0 || a.life !== 'awake')) v = agentView(a)
      }
      if (!v) return false
      glideTo(v.target, v.position, seconds)
      return true
    }

    // The suggested spot, the opening's "plant here": a soft glow on the wall where the seed goes, and a
    // seedling pin bobbing above it. It replaced a yellow hoop standing on the wall (1.5 across, no depth
    // test), which read as a strange ring rather than a place — and before that, at 0.85 across and
    // depth-tested, as a sliver of arc beside a door. The pin is a sprite, always facing the camera and
    // drawn over what is in front of it, so it is found from any view; the glow is depth-tested, on the wall.
    const markCanvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      draw(c.getContext('2d')!)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    }
    const glowTexture = markCanvas(128, 128, (g) => {
      const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
      // Gold, not pale yellow: on the buildings' beige render a pale glow all but vanished.
      r.addColorStop(0, 'rgba(255, 222, 80, 1)')
      r.addColorStop(0.45, 'rgba(255, 205, 60, 0.6)')
      r.addColorStop(1, 'rgba(255, 200, 60, 0)')
      g.fillStyle = r
      g.fillRect(0, 0, 128, 128)
    })
    const pinTexture = markCanvas(128, 168, (g) => {
      // A round badge with a seedling, and a point beneath it toward the wall.
      g.shadowColor = 'rgba(40, 50, 30, 0.35)'
      g.shadowBlur = 10
      g.shadowOffsetY = 3
      g.fillStyle = '#fffdf7'
      g.beginPath()
      g.moveTo(46, 104)
      g.lineTo(64, 150)
      g.lineTo(82, 104)
      g.closePath()
      g.fill()
      g.beginPath()
      g.arc(64, 62, 50, 0, Math.PI * 2)
      g.fill()
      g.shadowColor = 'transparent'
      g.lineWidth = 6
      g.strokeStyle = '#5c9a4e'
      g.beginPath()
      g.arc(64, 62, 47, 0, Math.PI * 2)
      g.stroke()
      // A seedling drawn, not an emoji: an emoji font isn't everywhere (headless Chrome drew nothing).
      g.strokeStyle = '#4f8a43'
      g.lineWidth = 6
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(64, 92)
      g.quadraticCurveTo(62, 72, 64, 56)
      g.stroke()
      g.fillStyle = '#6fb257'
      const leaf = (x: number, y: number, angle: number) => {
        g.save()
        g.translate(x, y)
        g.rotate(angle)
        g.beginPath()
        g.ellipse(0, 0, 19, 9, 0, 0, Math.PI * 2)
        g.fill()
        g.restore()
      }
      leaf(47, 52, -0.55)
      leaf(81, 46, 0.55)
      g.fillStyle = '#8a6a48'
      g.beginPath()
      g.ellipse(64, 94, 20, 6, 0, 0, Math.PI * 2)
      g.fill()
    })
    const spotRing = new THREE.Group()
    const glowMaterial = new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const spotGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), glowMaterial)
    spotGlow.renderOrder = 9
    const spotPin = new THREE.Sprite(new THREE.SpriteMaterial({ map: pinTexture, transparent: true, depthWrite: false, depthTest: false }))
    // About 2.4 units wide: at the opening view a 1.3-unit pin was some 20 px, easy to miss.
    spotPin.scale.set(2.4, 2.4 * (168 / 128), 1)
    spotPin.center.set(0.5, 0)
    spotPin.renderOrder = 10
    spotRing.add(spotGlow, spotPin)
    spotRing.visible = false
    grown.add(spotRing)
    const pinBase = new THREE.Vector3()
    let markTime = 0
    // The Build step's suggestion: a glowing block where one can go, and the same pin over it. In town
    // units (a block is one), so it sits exactly where the build ghost would.
    const suggestMaterial = new THREE.MeshBasicMaterial({ color: '#ffd36b', transparent: true, opacity: 0.5, depthWrite: false })
    const suggestEdges = new THREE.LineBasicMaterial({ color: '#fff3c9', transparent: true, opacity: 0.95 })
    const suggestBlock = new THREE.Group()
    const suggestBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), suggestMaterial)
    suggestBox.renderOrder = 9
    suggestBlock.add(suggestBox, new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)), suggestEdges))
    const suggestPin = new THREE.Sprite(spotPin.material)
    suggestPin.scale.copy(spotPin.scale).multiplyScalar(1 / TOWN_SCALE)
    suggestPin.center.set(0.5, 0)
    suggestPin.renderOrder = 10
    suggestBlock.add(suggestPin)
    suggestBlock.visible = false
    scene.add(suggestBlock)
    const stepSuggest = (delta: number) => {
      if (!suggestBlock.visible) return false
      const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (still) {
        suggestPin.position.set(0, 0.75, 0)
        suggestMaterial.opacity = 0.5
        return false
      }
      markTime += delta
      suggestPin.position.set(0, 0.75 + 0.07 * Math.sin(markTime * 3), 0)
      suggestMaterial.opacity = 0.35 + 0.25 * (0.5 + 0.5 * Math.sin(markTime * 2.2))
      return true
    }
    stepMarker = (delta) => {
      const suggesting = stepSuggest(delta)
      if (!spotRing.visible) return suggesting
      const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (still) {
        spotPin.position.copy(pinBase)
        glowMaterial.opacity = 0.85
        spotGlow.scale.setScalar(1)
        return false
      }
      markTime += delta
      // A slow bob and breath: noticed, not nagging.
      spotPin.position.copy(pinBase).setY(pinBase.y + 0.22 * Math.sin(markTime * 3))
      const breath = 0.5 + 0.5 * Math.sin(markTime * 2.2)
      glowMaterial.opacity = 0.6 + 0.35 * breath
      spotGlow.scale.setScalar(0.92 + 0.16 * breath)
      return true
    }
    const mark = (cell: number | null) => {
      const b = game.building
      spotRing.visible = cell !== null && cell >= 0 && cell < b.count
      if (spotRing.visible) {
        const c = cell!
        const n = new THREE.Vector3(b.nx[c], b.ny[c], b.nz[c])
        // The glow on the wall, just off it, centred a little above the cell (the seed goes at its foot).
        spotGlow.position.set(b.px[c], b.py[c], b.pz[c]).addScaledVector(n, 0.08)
        spotGlow.position.y += 0.9
        spotGlow.lookAt(spotGlow.position.clone().add(n))
        // The pin stands out from the wall, above the glow, its point toward it.
        pinBase.set(b.px[c], b.py[c], b.pz[c]).addScaledVector(n, 0.5)
        // High enough to clear the nest above the door.
        pinBase.y += 3.4
        spotPin.position.copy(pinBase)
        markTime = 0
      }
      loop.wake()
    }
    /** The town's blocks: their middle (a little up, where the eye rests) and their largest extent. */
    const townFrame = () => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = 1
      for (let y = 0; y < 8; y++)
        for (let z = 0; z < 14; z++)
          for (let x = 0; x < 14; x++) {
            if (!game.town.filled(x, y, z)) continue
            x0 = Math.min(x0, cellX(x)); x1 = Math.max(x1, cellX(x)); z0 = Math.min(z0, cellZ(z)); z1 = Math.max(z1, cellZ(z)); top = Math.max(top, y + 1)
          }
      if (!Number.isFinite(x0)) {
        x0 = z0 = -3
        x1 = z1 = 3
      }
      return { target: new THREE.Vector3((x0 + x1) / 2, top * 0.4, (z0 + z1) / 2), extent: Math.max(x1 - x0 + 1, z1 - z0 + 1, top) }
    }
    const recordingView = (kind: RecordingView, seconds = 1.2) => {
      // The site's view is the one beyond the town's orbit: its distance limit is lifted for it,
      // and put back by every other view.
      controls.maxDistance = kind === 'site' ? 150 : 45
      if (kind === 'opening') return glideTo(OPENING_TARGET.clone(), OPENING_POSITION.clone(), seconds)
      if (kind === 'site') return glideTo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 95, 55), seconds)
      // Framed on the town's blocks — their middle, from a distance set by their extent — so a small
      // recipe town fills the frame as a Guided Start does. Variants of one world share a grid and
      // land, and a fixed framing for them is the saved camera's job (Save / ↺).
      const { target, extent } = townFrame()
      const d = Math.min(42, Math.max(11, extent * 2.1))
      // Straight down is at the orbit's pole, which the controls allow (the polar limit is from the top).
      const position = kind === 'top' ? target.clone().add(new THREE.Vector3(0, d * 1.15, 0.03)) : target.clone().add(new THREE.Vector3(d * 0.62, d * 0.55, d * 0.62))
      glideTo(target, position, seconds)
    }

    // --- the recording turntable ---
    // The whole rig (camera and target) turns about a vertical axis through the town's middle, so
    // the shot's distance, height and tilt stay as framed. Starting it swings the target onto that
    // middle first (a glide, which the turn waits for), so the buildings stay centred all the way
    // round. A drag or a wheel holds the turn while the hand is on the camera, then it carries on
    // from the new framing — height and zoom can be set mid-take without stopping it. Any other
    // glide (a view button, a preset, a saved camera, a close-up) re-aims it: once the glide lands,
    // the turn is about whatever that view looks at — the town for Top and Isometric, a tip for a
    // close-up, a new town's middle after a preset.
    let orbitRate = 0
    let orbitPivot = new THREE.Vector3()
    let reaim = false
    let handOnCamera = false
    controls.addEventListener('start', () => {
      handOnCamera = true
    })
    controls.addEventListener('end', () => {
      handOnCamera = false
    })
    const turnAxis = new THREE.Vector3(0, 1, 0)
    const offset = new THREE.Vector3()
    stepOrbit = (delta: number) => {
      if (!orbitRate) return false
      if (glide) {
        reaim = true
        return true
      }
      if (reaim) {
        orbitPivot.copy(controls.target)
        reaim = false
      }
      if (handOnCamera) return true
      // A long frame (a tab in the background) would jump the shot: at most a tenth of a second's turn.
      const a = THREE.MathUtils.degToRad(orbitRate) * Math.min(delta, 0.1)
      for (const v of [camera.position, controls.target]) v.sub(orbitPivot).applyAxisAngle(turnAxis, a).add(orbitPivot)
      return true
    }
    const orbit = (degreesPerSecond: number) => {
      const starting = !orbitRate && degreesPerSecond !== 0
      orbitRate = degreesPerSecond
      if (starting) {
        orbitPivot = townFrame().target
        // Camera kept where it is; only the point it looks at moves to the pivot.
        offset.copy(camera.position)
        glideTo(orbitPivot.clone(), offset.clone(), 0.8)
      }
      loop.wake()
    }
    const photoApi: ViewportApi = {
      capture,
      preset,
      pose: () => ({ position: camera.position.toArray() as [number, number, number], target: controls.target.toArray() as [number, number, number] }),
      setPose: (p, seconds = 1.2) => glideTo(new THREE.Vector3(...p.target), new THREE.Vector3(...p.position), seconds),
      view: recordingView,
      orbit,
      debugReadout: (o) => debugLayer.readout(o),
      fov: (degrees) => {
        if (degrees !== undefined) {
          camera.fov = Math.max(18, Math.min(60, degrees))
          camera.updateProjectionMatrix()
          loop.wake()
        }
        return camera.fov
      },
      closeUps: (on) => {
        controls.minDistance = on ? 0.6 : 4
        if (!on && Math.abs(camera.fov - BASE_FOV) > 1e-3) {
          camera.fov = BASE_FOV
          camera.updateProjectionMatrix()
        }
        loop.wake()
      },
      agents: () => population?.agents ?? [],
      focus,
      mark,
      markBlock: (block) => {
        suggestBlock.visible = !!block
        if (block) {
          suggestBlock.position.set(cellX(block[0]), block[1] + 0.5, cellZ(block[2]))
          markTime = 0
        }
        loop.wake()
      },
    }
    latest.current.onApi?.(photoApi)

    api.current = {
      refresh,
      stepOnce: () => {
        advance(1)
        report()
        loop.wake()
      },
      wake: () => loop.wake(),
      view: () => syncView(),
      hint: () => syncHint(),
    }
    refresh()

    return () => {
      latest.current.onApi?.(null)
      api.current = null
      stopWaking()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('contextmenu', noMenu)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      loop.dispose()
      observer.disconnect()
      controls.dispose()
      vegetation?.dispose()
      ground.dispose()
      drapes.dispose()
      bar.geometry.dispose()
      dripGeometry.dispose()
      markerMaterial.dispose()
      for (const o of living.values()) o.dispose()
      townMesh.geometry.dispose()
      lawn.geometry.dispose()
      for (const m of [material, ghostMaterial, lawn.material, dome.material, debugMaterial]) (m as THREE.Material).dispose()
      debugPoints.geometry.dispose()
      hintPoints.geometry.dispose()
      hintMaterial.dispose()
      dotTexture.dispose()
      dome.geometry.dispose()
      fx?.dispose()
      inhabitantsView?.dispose()
      nestsView?.dispose()
      debugLayer.dispose()
      decor.dispose()
      ghost.geometry.dispose()
      renderer.dispose()
      canvas.remove()
    }
  }, [])

  const { revision, stepToken, running, surfaceView, hint, decorations, debug } = props
  useEffect(() => {
    api.current?.wake()
  }, [debug])
  // The render loop sleeps when nothing moves: showing or hiding the decorations,
  // or a new land or density (pages re-render this on changing them), must wake it.
  const landKeyNow = `${landShapeKey(props.game.landscape)}:${props.game.landscape.density}`
  useEffect(() => {
    api.current?.wake()
  }, [decorations, landKeyNow])
  useEffect(() => {
    api.current?.view()
  }, [surfaceView])
  useEffect(() => {
    api.current?.hint()
  }, [hint])
  const first = useRef(revision)
  useEffect(() => {
    if (revision === first.current) return
    api.current?.refresh()
  }, [revision])

  const firstStep = useRef(stepToken)
  useEffect(() => {
    if (stepToken === firstStep.current) return
    api.current?.stepOnce()
  }, [stepToken])

  useEffect(() => {
    api.current?.wake()
  }, [running])

  return (
    <div className="build-viewport" ref={containerRef}>
      <div ref={noteRef} className="wild-note" hidden />
    </div>
  )
}
