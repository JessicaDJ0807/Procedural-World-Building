import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { applyViewControls } from '../../cameraControls'
import { createCameraGate, startRenderLoop, wakeOnInput } from '../../renderLoop'
import { VIEWPORT_BACKGROUND } from '../../theme'
import { Animator, STEP, applyPose, writeBends, type Action, type Mood, type WalkPath } from './animate'
import { buildModel, type CreatureModel } from './model'
import { SILHOUETTE_INK, SILHOUETTE_PAPER } from './palettes'
import type { Design } from './params'
import { demeanour, type Demeanour } from './personality'
import { compare, type Comparison, type Mask } from './silhouette'
import { MASK, WILDFORM_CAMERA, type CameraPreset, type ViewMode } from './views'
import type { ColourSet } from './palettes'
import { HabitatScene } from './habitatScene'
import type { Happening, Kind, LifeSettings, LifeState, GuiseState } from './life'

/** The habitat's life, for the editor: each creature's state, recent happenings, tallies. */
export type LifeTick = { agents: { name: string; state: LifeState; guise: GuiseState; zone: string; partner: string }[]; log: Happening[]; stats: Record<string, number>; particles: number; structures: number }
export type Tick = { mood: Mood; speed: number; triangles: number[]; stepMs: number; pixelHeight: number | null; life: LifeTick | null }

/** The layer the creatures are also drawn on, for the readability views' second pass. */
const FIGURE = 1

export type DesignViewportHandle = {
  /** The view as a PNG, drawn fresh. */
  capture: () => Promise<Blob | null>
  /** Render each design alone in ink from the mask views and compare the shapes. */
  measure: (designs: Design[]) => Comparison
}

type Props = {
  designs: Design[]
  selected: number
  view: ViewMode
  ink: boolean
  camera: CameraPreset
  /** Bumped to put the camera back on its preset. */
  cameraToken: number
  action: Action
  walkPath: WalkPath
  playing: boolean
  speed: number
  colours: ColourSet
  habitatSeed: number
  life: LifeSettings
  /** Bumped to make the two nearest creatures meet now (the habitat's debug trigger), and what it grows (null: as the meeting decides). */
  triggerToken: number
  triggerKind: Kind | null
  onSelect: (index: number) => void
  onTick: (t: Tick) => void
  handle: Ref<DesignViewportHandle | null>
}

type Entry = { design: Design; model: CreatureModel; anim: Animator; dem: Demeanour; width: number; colours: ColourSet }

/** The creature's full width and height, crown included, in its rest pose. */
function bounds(m: CreatureModel) {
  m.root.updateMatrixWorld(true)
  const box = new THREE.Box3()
  for (const mesh of m.meshes) box.expandByObject(mesh)
  return box
}

/**
 * The Design Lab's view. It owns the renderer, the models and their
 * animators; React owns the designs. A design object that changes identity is
 * rebuilt (a slider drag is one rebuild per change, a couple of milliseconds);
 * one that does not is only animated.
 */
export function DesignViewport(props: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const loupeRef = useRef<HTMLCanvasElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  const api = useRef<DesignViewportHandle | null>(null)
  const wakeRef = useRef<() => void>(() => {})
  const reframeRef = useRef<() => void>(() => {})
  useEffect(() => {
    latest.current = props
  })
  useImperativeHandle(props.handle, () => ({
    capture: () => api.current?.capture() ?? Promise.resolve(null),
    measure: (d) => api.current!.measure(d),
  }))

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(container.clientWidth, container.clientHeight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const background = new THREE.Color(VIEWPORT_BACKGROUND)
    const paper = new THREE.Color(SILHOUETTE_PAPER)
    const fog = new THREE.Fog(VIEWPORT_BACKGROUND, 40, 110)
    const hemi = new THREE.HemisphereLight(0xd2dae2, 0x4f5249, 1.35)
    const key = new THREE.DirectionalLight(0xfff6ea, 2.0)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.bias = -0.0005
    key.shadow.normalBias = 0.02
    key.shadow.radius = 3
    scene.add(hemi, key, key.target)

    const camera = new THREE.PerspectiveCamera(35, container.clientWidth / Math.max(container.clientHeight, 1), 0.05, 400)
    const controls = new OrbitControls(camera, renderer.domElement)
    applyViewControls(controls)
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI * 0.495
    controls.minDistance = 0.8
    controls.maxDistance = 60
    const gate = createCameraGate(0.002)

    const ground = new THREE.Mesh(new THREE.CircleGeometry(120, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7c8577, roughness: 1 }))
    ground.receiveShadow = true
    const grid = new THREE.GridHelper(40, 80, 0x8f978b, 0x868d83)
    ;(grid.material as THREE.Material).transparent = true
    ;(grid.material as THREE.Material).opacity = 0.35
    grid.position.y = 0.003
    scene.add(ground, grid)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.47, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe7d9a8, transparent: true, opacity: 0.85 }))
    ring.position.y = 0.006
    scene.add(ring)
    const ink = new THREE.MeshBasicMaterial({ color: SILHOUETTE_INK, side: THREE.DoubleSide })

    // The habitat: made the first time it's shown, kept after (life goes on while it's hidden? no:
    // it pauses — only the shown view steps).
    let habitatScene: HabitatScene | null = null
    const ensureHabitat = () => {
      const p = latest.current
      if (!habitatScene) {
        habitatScene = new HabitatScene(p.habitatSeed, p.designs, p.colours)
        scene.add(habitatScene.group)
      }
      return habitatScene
    }
    let triggerSeen = latest.current.triggerToken
    // Readability views' second pass: a wash over the world, then the creatures alone, over it.
    const wash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#f1efe8', transparent: true, opacity: 0.72, depthTest: false, depthWrite: false }))
    wash.frustumCulled = false
    const washScene = new THREE.Scene()
    washScene.add(wash)
    const washCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    hemi.layers.enable(FIGURE)
    key.layers.enable(FIGURE)

    let entries: Entry[] = []
    let spacing = 1.6
    let inkOn = false
    const slotX = (i: number, n: number) => (i - (n - 1) / 2) * spacing

    const sync = () => {
      const p = latest.current
      let changed = entries.length !== p.designs.length
      const next: Entry[] = p.designs.map((d, i) => {
        const old = entries[i]
        if (old && old.design === d && old.colours === p.colours) return old
        changed = true
        if (old) {
          scene.remove(old.model.root)
          old.model.dispose()
        }
        const model = buildModel(d, p.colours)
        const anim = old && old.design.seed === d.seed ? old.anim : new Animator(d.seed + i * 101)
        const b = bounds(model)
        const width = Math.max(b.max.x - b.min.x, b.max.z - b.min.z)
        for (const m of model.meshes) {
          m.castShadow = true
          m.layers.enable(FIGURE)
        }
        scene.add(model.root)
        return { design: d, model, anim, dem: demeanour(d.traits), width, colours: p.colours }
      })
      for (let i = next.length; i < entries.length; i++) {
        scene.remove(entries[i].model.root)
        entries[i].model.dispose()
      }
      entries = next
      if (changed || inkOn !== p.ink) {
        for (const e of entries) e.model.setInk(p.ink ? ink : null)
        inkOn = p.ink
      }
      spacing = Math.max(1.3, ...entries.map((e) => e.width)) + 0.35
      return changed
    }

    const visible = (i: number) => latest.current.view !== 'one' || i === latest.current.selected

    /** The middle of what is on screen, and how big it is. */
    const subject = () => {
      const p = latest.current
      const n = entries.length
      let tall = 1.1
      for (let i = 0; i < n; i++) {
        if (!visible(i)) continue
        const b = bounds(entries[i].model)
        tall = Math.max(tall, b.max.y)
      }
      if (p.view === 'habitat') return { centre: new THREE.Vector3(0, 0.35, 0.3), wide: 11.5, tall: 2.5 }
      if (p.view === 'all') return { centre: new THREE.Vector3(0, tall * 0.45, 0), wide: n * spacing, tall }
      // On the circle it walks a ring of radius 1.5 from where it stood: frame the ring.
      if (p.walkPath === 'circle') return { centre: new THREE.Vector3(slotX(p.selected, n), tall * 0.35, -1.5), wide: 3 + spacing, tall: tall + 1 }
      return { centre: new THREE.Vector3(slotX(p.selected, n), tall * 0.45, 0), wide: spacing, tall }
    }

    const reframe = () => {
      const p = latest.current
      const { centre, wide, tall } = subject()
      let az: number
      let el: number
      let d: number
      if (p.camera === 'wildform') {
        camera.fov = WILDFORM_CAMERA.fov
        az = p.view === 'all' ? 0.25 : p.view === 'habitat' ? 0.3 : 0.63
        el = WILDFORM_CAMERA.elevation
        d = WILDFORM_CAMERA.distance
      } else {
        camera.fov = 35
        az = p.view === 'all' ? 0.12 : p.view === 'habitat' ? 0.25 : 0.5
        el = p.view === 'all' ? 0.22 : p.view === 'habitat' ? 0.5 : 0.18
        const vh = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        const hh = vh * camera.aspect
        d = Math.max((tall * 1.35) / vh, (wide * 1.08) / hh) + 0.4
      }
      camera.updateProjectionMatrix()
      controls.target.copy(centre)
      camera.position.set(centre.x + Math.sin(az) * Math.cos(el) * d, centre.y + Math.sin(el) * d, centre.z + Math.cos(az) * Math.cos(el) * d)
      controls.update()
    }
    reframeRef.current = () => {
      sync()
      reframe()
      loop.wake()
    }

    const labels = new Map<number, HTMLDivElement>()
    const tmp = new THREE.Vector3()
    const placeLabels = () => {
      const host = labelsRef.current
      if (!host) return
      const p = latest.current
      const rect = renderer.domElement.getBoundingClientRect()
      if (p.view === 'habitat' && habitatScene) {
        const list = habitatScene.labels(entries, p.life)
        const used = new Set<number>()
        list.forEach((l, k) => {
          used.add(k + 1000)
          let el = labels.get(k + 1000)
          if (!el) {
            el = document.createElement('div')
            host.appendChild(el)
            labels.set(k + 1000, el)
          }
          el.className = `design-label${l.kind === 'event' ? ' is-event' : ''}${l.key === `c${p.selected}` ? ' is-selected' : ''}${p.ink ? ' is-ink' : ''}`
          if (el.textContent !== l.text) el.textContent = l.text
          tmp.copy(l.at).project(camera)
          el.style.display = tmp.z < 1 ? '' : 'none'
          el.style.transform = `translate(${((tmp.x + 1) / 2) * rect.width}px, ${((1 - tmp.y) / 2) * rect.height}px) translate(-50%, 0)`
        })
        for (const [i, el] of labels) if (!used.has(i)) el.style.display = 'none'
        return
      }
      for (const [i, el] of labels) if (i >= 1000) el.style.display = 'none'
      const show = p.view === 'all'
      entries.forEach((e, i) => {
        let el = labels.get(i)
        if (!el) {
          el = document.createElement('div')
          el.className = 'design-label'
          host.appendChild(el)
          labels.set(i, el)
        }
        el.textContent = e.design.name
        el.classList.toggle('is-selected', i === p.selected)
        el.classList.toggle('is-ink', p.ink)
        tmp.set(e.model.root.position.x, -0.02, e.model.root.position.z + 0.5).project(camera)
        el.style.display = show && tmp.z < 1 ? '' : 'none'
        el.style.transform = `translate(${((tmp.x + 1) / 2) * rect.width}px, ${((1 - tmp.y) / 2) * rect.height}px) translate(-50%, 0)`
      })
      for (const [i, el] of labels) {
        if (i >= entries.length && i < 1000) {
          el.remove()
          labels.delete(i)
        }
      }
    }

    // The loupe: the subject at the exact pixels Wildform's camera gives it,
    // read back and blown up without smoothing.
    const loupeTarget = new THREE.WebGLRenderTarget(4, 4)
    let loupeFrame = 0
    let pixelHeight: number | null = null
    const drawLoupe = () => {
      const p = latest.current
      const canvas = loupeRef.current
      if (!canvas) return
      if (p.camera !== 'wildform') {
        canvas.parentElement!.style.display = 'none'
        pixelHeight = null
        return
      }
      canvas.parentElement!.style.display = ''
      if (loupeFrame++ % 3) return
      const size = renderer.getDrawingBufferSize(new THREE.Vector2())
      const box = new THREE.Box3()
      entries.forEach((e, i) => {
        if (visible(i)) for (const m of e.model.meshes) box.expandByObject(m)
      })
      if (box.isEmpty()) return
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const cx of [box.min.x, box.max.x])
        for (const cy of [box.min.y, box.max.y])
          for (const cz of [box.min.z, box.max.z]) {
            tmp.set(cx, cy, cz).project(camera)
            x0 = Math.min(x0, tmp.x)
            x1 = Math.max(x1, tmp.x)
            y0 = Math.min(y0, tmp.y)
            y1 = Math.max(y1, tmp.y)
          }
      const pad = 6
      const px0 = Math.floor(((x0 + 1) / 2) * size.x) - pad
      const px1 = Math.ceil(((x1 + 1) / 2) * size.x) + pad
      const py0 = Math.floor(((1 - y1) / 2) * size.y) - pad
      const py1 = Math.ceil(((1 - y0) / 2) * size.y) + pad
      const w = Math.max(8, Math.min(480, px1 - px0))
      const h = Math.max(8, Math.min(240, py1 - py0))
      // Each creature's own height on screen, crown included — ground under its
      // centre to the top of its crown — and the tallest of those.
      pixelHeight = 0
      entries.forEach((e, i) => {
        if (!visible(i)) return
        const b = new THREE.Box3()
        for (const m of e.model.meshes) b.expandByObject(m)
        const cx = (b.min.x + b.max.x) / 2
        const cz = (b.min.z + b.max.z) / 2
        const top = tmp.set(cx, b.max.y, cz).project(camera).y
        const bottom = tmp.set(cx, 0, cz).project(camera).y
        pixelHeight = Math.max(pixelHeight ?? 0, Math.round(((top - bottom) / 2) * size.y))
      })
      if (loupeTarget.width !== w || loupeTarget.height !== h) loupeTarget.setSize(w, h)
      camera.setViewOffset(size.x, size.y, px0, py0, w, h)
      renderer.setRenderTarget(loupeTarget)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      camera.clearViewOffset()
      const buf = new Uint8Array(w * h * 4)
      renderer.readRenderTargetPixels(loupeTarget, 0, 0, w, h, buf)
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      const img = ctx.createImageData(w, h)
      // Render targets are bottom-up; images are top-down.
      for (let y = 0; y < h; y++) img.data.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4)
      // Linear target, sRGB screen: brighten to match what the canvas shows.
      for (let i = 0; i < img.data.length; i += 4) {
        for (let c = 0; c < 3; c++) img.data[i + c] = Math.round(255 * Math.pow(img.data[i + c] / 255, 1 / 2.2))
        img.data[i + 3] = 255
      }
      ctx.putImageData(img, 0, 0)
      const scale = Math.max(1, Math.min(4, Math.floor(Math.min(360 / w, 200 / h))))
      canvas.style.width = `${w * scale}px`
      canvas.style.height = `${h * scale}px`
    }

    const draw = () => {
      const p = latest.current
      const n = entries.length
      const inHabitat = p.view === 'habitat'
      // In the habitat, silhouettes are drawn over the washed-out garden, not on paper.
      scene.background = p.ink && !inHabitat ? paper : background
      scene.fog = p.ink && !inHabitat ? null : fog
      ground.visible = grid.visible = !p.ink && !inHabitat
      if (habitatScene) habitatScene.group.visible = inHabitat
      ring.visible = !p.ink && (p.view === 'all' || inHabitat)
      entries.forEach((e, i) => {
        e.model.root.visible = visible(i)
      })
      if (ring.visible && entries[p.selected]) {
        const a = inHabitat ? habitatScene?.life.agents[p.selected] : null
        if (a) ring.position.set(a.x, 0.02, a.z)
        else ring.position.set(slotX(p.selected, n), 0.006, 0)
      }
      const span = Math.max(4, Math.min(30, camera.position.distanceTo(controls.target) * 0.7))
      key.position.set(controls.target.x - span * 0.6, span * 1.4 + 3, controls.target.z + span * 0.8)
      key.target.position.copy(controls.target)
      const cam = key.shadow.camera
      if (cam.right !== span) {
        cam.left = cam.bottom = -span
        cam.right = cam.top = span
        cam.near = 0.5
        cam.far = span * 5 + 20
        cam.updateProjectionMatrix()
      }
    }

    /**
     * Draws the frame, in a readability view if one is on (the habitat): Values greys the canvas (CSS,
     * so the scene is drawn once); Spotlight — and Silhouette, in the habitat — wash the garden out
     * and draw the creatures again over it, in colour or in ink, keeping the first pass's depth so
     * one behind the wall stays hidden.
     */
    const render = () => {
      const p = latest.current
      const inHabitat = p.view === 'habitat'
      const mode = inHabitat ? p.life.readability : 'normal'
      container.style.filter = mode === 'values' ? 'grayscale(1)' : ''
      const second = inHabitat && (mode === 'spotlight' || p.ink)
      if (inHabitat && p.ink) for (const e of entries) e.model.setInk(null)
      renderer.render(scene, camera)
      if (!second) return
      const autoClear = renderer.autoClear
      const bg = scene.background
      renderer.autoClear = false
      renderer.render(washScene, washCamera)
      scene.background = null
      camera.layers.set(FIGURE)
      if (p.ink) for (const e of entries) e.model.setInk(ink)
      renderer.render(scene, camera)
      camera.layers.set(0)
      scene.background = bg
      renderer.autoClear = autoClear
    }

    let habitatWas = false
    let owed = 0
    let lastTick = 0
    let stepMs = 0
    let firstFrame = true
    const loop = startRenderLoop((delta) => {
      const p = latest.current
      sync()
      if (firstFrame) {
        reframe()
        firstFrame = false
      }
      const t0 = performance.now()
      let steps = 0
      if (p.playing) {
        owed += delta * p.speed
        while (owed >= STEP && steps < 8) {
          owed -= STEP
          steps++
        }
        if (steps === 8) owed = 0
      }
      const inHabitat = p.view === 'habitat'
      if (inHabitat) {
        const h = ensureHabitat()
        h.reseed(p.habitatSeed)
        h.sync(p.designs, p.colours)
        if (p.triggerToken !== triggerSeen) {
          triggerSeen = p.triggerToken
          h.life.trigger(p.triggerKind)
        }
        for (let s = 0; s < steps; s++) h.step(entries, p.life)
        const size = renderer.getDrawingBufferSize(new THREE.Vector2())
        h.frame(entries, p.life, steps * STEP, size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))))
        if (steps) stepMs = (performance.now() - t0) / steps / Math.max(1, entries.length)
      } else if (habitatWas) {
        // Back from the habitat: everyone to their slot, crowns at rest.
        for (const e of entries) e.anim.reset()
      }
      habitatWas = inHabitat
      const path: WalkPath = p.view === 'all' ? 'place' : p.walkPath
      entries.forEach((e, i) => {
        if (inHabitat || !visible(i)) return
        for (let s = 0; s < steps; s++) {
          e.anim.step(STEP, p.action, e.dem, e.design.traits, path, e.model)
          applyPose(e.model, e.anim.pose, e.anim)
          e.model.root.position.x += slotX(i, entries.length)
          e.model.root.updateMatrixWorld(true)
          e.anim.stepCrown(STEP, e.model, e.dem)
          e.model.root.position.x -= slotX(i, entries.length)
        }
        applyPose(e.model, e.anim.pose, e.anim)
        e.model.root.position.x += slotX(i, entries.length)
        writeBends(e.model)
      })
      const shown = entries.filter((_, i) => visible(i)).length
      if (steps && shown && !inHabitat) stepMs = (performance.now() - t0) / steps / shown
      draw()
      controls.update()
      const moved = gate(camera.position, controls.target)
      render()
      drawLoupe()
      placeLabels()
      const now = performance.now()
      const sel = entries[p.selected]
      if (sel && now - lastTick > 200) {
        lastTick = now
        const life = inHabitat && habitatScene ? habitatScene.life : null
        p.onTick({
          mood: { ...sel.anim.mood },
          speed: sel.anim.speed,
          triangles: entries.map((e) => e.model.triangles),
          stepMs,
          pixelHeight,
          life: life
            ? { agents: life.agents.map((a) => ({ name: a.name, state: a.state, guise: a.guise.state, zone: a.guise.zone, partner: a.partner >= 0 ? (life.agents[a.partner]?.name ?? '') : '' })), log: life.log.filter((h) => h.kind !== 'state').slice(-8), stats: { ...life.stats }, particles: habitatScene!.particles.live, structures: life.structures.filter((x) => !x.fading).length }
            : null,
        })
      }
      return p.playing || moved
    })
    wakeRef.current = () => loop.wake()

    if (import.meta.env.DEV) {
      // Dev only: the habitat's life and the camera, for checks and figures.
      const w = window as unknown as Record<string, unknown>
      w.__designHabitat = {
        life: () => habitatScene?.life ?? null,
        camera: (pos: number[], target: number[]) => {
          camera.position.set(pos[0], pos[1], pos[2])
          controls.target.set(target[0], target[1], target[2])
          controls.update()
          loop.wake()
        },
        /** Runs `seconds` of life at once (fixed steps), then draws. */
        advance: (seconds: number) => {
          if (!habitatScene) return 0
          const p = latest.current
          const n = Math.round(seconds / STEP)
          for (let k = 0; k < n; k++) habitatScene.step(entries, p.life)
          const size = renderer.getDrawingBufferSize(new THREE.Vector2())
          habitatScene.frame(entries, p.life, seconds, size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))))
          draw()
          render()
          placeLabels()
          return habitatScene.life.clock
        },
      }
    }

    api.current = {
      capture: () =>
        new Promise((resolve) => {
          render()
          renderer.domElement.toBlob((b) => resolve(b), 'image/png')
        }),
      measure: (designs) => {
        const target = new THREE.WebGLRenderTarget(MASK.px, MASK.px)
        const half = MASK.span / 2
        const cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50)
        const solo = new THREE.Scene()
        solo.background = new THREE.Color(0x000000)
        const white = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        const masks: Mask[][] = designs.map((d) => {
          const m = buildModel(d)
          m.setInk(white)
          solo.add(m.root)
          const out = MASK.views.map((az) => {
            const centre = new THREE.Vector3(0, half - 0.05, 0)
            const el = WILDFORM_CAMERA.elevation
            cam.position.set(Math.sin(az) * Math.cos(el) * 20, centre.y + Math.sin(el) * 20, Math.cos(az) * Math.cos(el) * 20)
            cam.lookAt(centre)
            renderer.setRenderTarget(target)
            renderer.render(solo, cam)
            const buf = new Uint8Array(MASK.px * MASK.px * 4)
            renderer.readRenderTargetPixels(target, 0, 0, MASK.px, MASK.px, buf)
            const data = new Uint8Array(MASK.px * MASK.px)
            for (let i = 0; i < data.length; i++) data[i] = buf[i * 4] > 127 ? 1 : 0
            return { width: MASK.px, height: MASK.px, data }
          })
          solo.remove(m.root)
          m.dispose()
          return out
        })
        renderer.setRenderTarget(null)
        target.dispose()
        white.dispose()
        loop.wake()
        return compare(masks)
      },
    }

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = container
      if (!w || !h) return
      renderer.setSize(w, h)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      loop.drawNow()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(container)
    const stopWaking = wakeOnInput(loop)

    // Click (not drag) a creature to select it.
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let downX = 0
    let downY = 0
    const onDown = (e: PointerEvent) => {
      downX = e.clientX
      downY = e.clientY
    }
    const onUp = (e: PointerEvent) => {
      if (e.target !== renderer.domElement || Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return
      const rect = renderer.domElement.getBoundingClientRect()
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      let best = -1
      let dist = Infinity
      entries.forEach((en, i) => {
        if (!visible(i)) return
        const hit = raycaster.intersectObjects(en.model.meshes, false)[0]
        if (hit && hit.distance < dist) {
          dist = hit.distance
          best = i
        }
      })
      if (best >= 0) latest.current.onSelect(best)
      loop.wake()
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)

    return () => {
      renderer.domElement.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      stopWaking()
      loop.dispose()
      observer.disconnect()
      controls.dispose()
      for (const e of entries) e.model.dispose()
      for (const el of labels.values()) el.remove()
      ground.geometry.dispose()
      ;(ground.material as THREE.Material).dispose()
      grid.geometry.dispose()
      ;(grid.material as THREE.Material).dispose()
      ring.geometry.dispose()
      ;(ring.material as THREE.Material).dispose()
      ink.dispose()
      habitatScene?.dispose()
      wash.geometry.dispose()
      ;(wash.material as THREE.Material).dispose()
      loupeTarget.dispose()
      key.shadow.map?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      api.current = null
    }
  }, [])

  // A new camera preset, view or selection frames the view anew.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    reframeRef.current()
  }, [props.camera, props.cameraToken, props.view, props.selected, props.designs.length, props.walkPath])

  useEffect(() => {
    wakeRef.current()
  })

  return (
    <>
      <div ref={containerRef} className="scene-canvas design-viewport" />
      <div ref={labelsRef} className="design-labels" aria-hidden="true" />
      <div className="study-overlay design-loupe" style={{ display: 'none' }}>
        <div className="design-loupe-title">Wildform scale, actual pixels</div>
        <canvas ref={loupeRef} />
      </div>
    </>
  )
}
