import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { applyViewControls } from '../cameraControls'
import { startRenderLoop, wakeOnInput } from '../renderLoop'
import { VIEWPORT_BACKGROUND } from '../theme'
import { inhabitantModel, type InhabitantModel, type Pose } from './inhabitantMesh'
import type { Look } from './look'

export type LookView = 'close' | 'lineup'

type Props = {
  looks: Look[]
  selected: number
  view: LookView
  pose: Pose
  onSelect: (index: number) => void
}

/** Between two creatures in the lineup, units (one is about 1.06 across). */
const GAP = 1.5

/**
 * The Creatures page's view: the game's own model (inhabitantMesh.ts), worn
 * with each look. Looks are re-applied every change — a slider drag only
 * swaps materials and moves the eyes — and the models are made once per slot.
 */
export function LookViewport({ looks, selected, view, pose, onSelect }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const latest = useRef({ looks, selected, view, pose, onSelect })
  const apply = useRef<() => void>(() => {})
  const frame = useRef<(view: LookView) => void>(() => {})

  useEffect(() => {
    latest.current = { looks, selected, view, pose, onSelect }
    apply.current()
  }, [looks, selected, view, pose, onSelect])
  useEffect(() => frame.current(view), [view])

  useEffect(() => {
    const container = ref.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(VIEWPORT_BACKGROUND)
    scene.add(new THREE.HemisphereLight('#f4f1e6', '#5b6b45', 1.6))
    const sun = new THREE.DirectionalLight('#fff6e0', 2.2)
    sun.position.set(3, 6, 4)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 0.5, far: 30 })
    sun.shadow.bias = -0.0005
    scene.add(sun)

    // A patch of lawn to stand on, so colours are judged against the green they'll live on.
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: '#7f9c5c', roughness: 0.95 }))
    lawn.rotation.x = -Math.PI / 2
    lawn.receiveShadow = true
    scene.add(lawn)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 48), new THREE.MeshBasicMaterial({ color: '#f3e7b3', transparent: true, opacity: 0.85 }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.005
    scene.add(ring)

    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 200)
    const controls = new OrbitControls(camera, renderer.domElement)
    applyViewControls(controls, { ground: true })
    controls.enableDamping = true
    controls.maxPolarAngle = Math.PI * 0.49
    controls.minDistance = 1
    controls.maxDistance = 40

    const models: InhabitantModel[] = []
    const lineupX = (k: number, n: number) => (k - (n - 1) / 2) * GAP

    apply.current = () => {
      const { looks, selected, view } = latest.current
      while (models.length < looks.length) {
        const m = inhabitantModel(looks[models.length])
        scene.add(m.group)
        models.push(m)
      }
      models.forEach((m, k) => {
        const on = k < looks.length && (view === 'lineup' || k === selected)
        m.group.visible = on
        if (!on) return
        m.setLook(looks[k])
        m.group.position.x = view === 'lineup' ? lineupX(k, looks.length) : 0
      })
      const n = view === 'lineup' ? looks.length : 1
      lawn.scale.setScalar(view === 'lineup' ? Math.max(2.2, (n * GAP) / 2 + 1) : 2.2)
      ring.visible = view === 'lineup'
      ring.position.x = lineupX(selected, looks.length)
      // One more (or fewer) in the lineup: framed again so none falls off the ends.
      if (view === 'lineup' && looks.length !== framed) frame.current('lineup')
      loop.wake()
    }

    let framed = 0
    frame.current = (view) => {
      const n = latest.current.looks.length
      framed = n
      if (view === 'lineup') {
        // Back far enough that the row's width fits the view's width at this aspect, with a margin.
        const w = Math.max(3, n * GAP + 0.6)
        const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        const d = w / 2 / (half * Math.min(camera.aspect, 2)) + 0.8
        controls.target.set(0, 0.6, 0)
        camera.position.set(0, 0.6 + d * 0.22, d)
      } else {
        // The whole creature with a tall crown at 1.8×, and room to see it walk.
        controls.target.set(0, 0.8, 0)
        camera.position.set(0.55, 1.15, 3.4)
      }
      controls.update()
      loop.wake()
    }

    const resize = () => {
      const w = container.clientWidth
      const h = container.clientHeight
      renderer.setSize(w, h)
      camera.aspect = w / Math.max(1, h)
      camera.updateProjectionMatrix()
      loop.drawNow()
    }

    const start = performance.now()
    const loop = startRenderLoop(() => {
      const t = (performance.now() - start) / 1000
      const { pose } = latest.current
      models.forEach((m, k) => m.group.visible && m.animate(pose, t + k * 1.7))
      controls.update()
      renderer.render(scene, camera)
      // Always moving: the creatures breathe and blink.
      return true
    })
    const stopWaking = wakeOnInput(loop)
    const observer = new ResizeObserver(resize)
    observer.observe(container)

    // A click (not a drag) in the lineup picks the creature under it.
    const ray = new THREE.Raycaster()
    let down: [number, number] | null = null
    const onDown = (e: PointerEvent) => (down = [e.clientX, e.clientY])
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return
      if (latest.current.view !== 'lineup') return
      const r = renderer.domElement.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
      const hit = ray.intersectObjects(models.filter((m) => m.group.visible).map((m) => m.group), true)[0]
      if (!hit) return
      const k = models.findIndex((m) => { let o: THREE.Object3D | null = hit.object; while (o && o !== m.group) o = o.parent; return o === m.group })
      if (k >= 0) latest.current.onSelect(k)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    resize()
    apply.current()
    frame.current(latest.current.view)

    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__lookView = { camera, controls, wake: () => loop.wake() }

    return () => {
      renderer.domElement.removeEventListener('pointerdown', onDown)
      renderer.domElement.removeEventListener('pointerup', onUp)
      observer.disconnect()
      stopWaking()
      loop.dispose()
      controls.dispose()
      renderer.dispose()
      container.removeChild(renderer.domElement)
    }
  }, [])

  return <div ref={ref} className="looks-viewport" />
}
