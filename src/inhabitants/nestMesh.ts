import * as THREE from 'three'
import { ivyLeaf } from '../green/vegetation'
import type { Inhabitant } from './agent'
import { MATURE_NEAR, WAKE_BEATS, type Habitat, type ResidentRecord } from './homes'

/**
 * The nests, drawn: one small pod per resident, on its home's wall, where it
 * sleeps until the green wakes it — and its landmark after.
 *
 * Something between a seed husk and a leafy pocket, in the game's own
 * materials: a rounded husk open to the front, lined with moss; a leaf-like
 * hood curling over it from the wall, so it reads as sheltered; a ring of the
 * game's ivy leaves at its lip; two root tendrils holding it to the wall. It
 * sits on the storey line's ledge (homes.ts), the sleeper curled inside it,
 * visible from the front.
 *
 * It answers the green round it: its lip's leaves are small and pale with
 * nothing growing near, and fill out and green up as mature growth reaches the
 * nest (the sleeper's habitat, homes.ts); while its sleeper wakes they rustle.
 *
 * Local axes: +z out from the wall, +y up. In growth units, like the plants.
 */

const HUSK = new THREE.MeshStandardMaterial({ color: '#9a8455', roughness: 0.92, side: THREE.DoubleSide })
const HOOD = new THREE.MeshStandardMaterial({ color: '#6f8f4a', roughness: 0.85, side: THREE.DoubleSide })
const MOSS = new THREE.MeshStandardMaterial({ color: '#86a65c', roughness: 1 })
const ROOT = new THREE.MeshStandardMaterial({ color: '#6b5a3c', roughness: 0.9 })
/** The lip's leaves: one material per nest, so each can green up on its own. */
const PALE = new THREE.Color('#b9bf8a')
const GREEN = new THREE.Color('#5f9440')

const shapes = (() => {
  // The husk: the lower part of a sphere, its front cut away — a cup open toward +z and up.
  const husk = new THREE.SphereGeometry(0.62, 28, 14, Math.PI * 0.12, Math.PI * 1.76, Math.PI * 0.42, Math.PI * 0.58)
  husk.rotateY(Math.PI / 2)
  husk.scale(1.05, 0.72, 0.78)
  husk.translate(0, 0.42, 0)
  // The hood: the top of a sphere's back half, leaning out over the cup like a curled leaf.
  const hood = new THREE.SphereGeometry(0.66, 24, 10, Math.PI, Math.PI, 0, Math.PI * 0.42)
  hood.scale(1.05, 0.9, 0.7)
  hood.rotateX(0.35)
  hood.translate(0, 0.64, -0.2)
  const lining = new THREE.SphereGeometry(0.5, 20, 8)
  lining.scale(1, 0.16, 0.72)
  lining.translate(0, 0.12, 0)
  const leaf = ivyLeaf()
  leaf.scale(0.42, 0.42, 0.42)
  // Two short roots from the husk's back into the wall behind it (0.45 back), either side, low —
  // holding it there. Reaching out sideways and down, the first ones read as legs.
  const tendril = (s: number) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.38, 0.22, -0.22), new THREE.Vector3(s * 0.5, 0.12, -0.36), new THREE.Vector3(s * 0.56, 0.02, -0.46)]), 8, 0.03, 5)
  return { husk, hood, lining, leaf, tendrils: [tendril(-1), tendril(1)] }
})()

/** Where the lip's leaves sit: round the front of the cup, leaning out. */
const LIP = Array.from({ length: 7 }, (_, k) => {
  const a = Math.PI * (0.15 + (0.7 * k) / 6)
  return { x: Math.cos(a) * 0.62, z: Math.sin(a) * 0.48, turn: -Math.PI / 2 + a, tilt: 0.9 + (k % 2) * 0.25 }
})

type Pod = { group: THREE.Group; leaves: THREE.Mesh[]; lip: THREE.MeshStandardMaterial; nest: ResidentRecord['nest'] }

export class NestsView {
  readonly group = new THREE.Group()
  private pods = new Map<string, Pod>()
  private time = 0

  /** Pods for these residents' nests: made, moved, or dropped to match. */
  sync(residents: ResidentRecord[]) {
    const seen = new Set<string>()
    for (const r of residents) {
      const key = `${r.id}`
      seen.add(key)
      let pod = this.pods.get(key)
      if (!pod) {
        pod = this.pod(r.nest)
        this.pods.set(key, pod)
        this.group.add(pod.group)
      }
      if (pod.nest !== r.nest) {
        pod.nest = r.nest
        this.place(pod.group, r.nest)
      }
      pod.group.userData.resident = r.id
    }
    for (const [key, pod] of this.pods) {
      if (seen.has(key)) continue
      this.group.remove(pod.group)
      pod.lip.dispose()
      this.pods.delete(key)
    }
  }

  private place(g: THREE.Group, nest: ResidentRecord['nest']) {
    g.position.set(nest.pos[0], nest.pos[1], nest.pos[2])
    g.rotation.set(0, Math.atan2(nest.normal[0], nest.normal[2]), 0)
  }

  private pod(nest: ResidentRecord['nest']): Pod {
    const g = new THREE.Group()
    const lip = new THREE.MeshStandardMaterial({ color: PALE.clone(), roughness: 0.75, side: THREE.DoubleSide })
    const parts = [new THREE.Mesh(shapes.husk, HUSK), new THREE.Mesh(shapes.hood, HOOD), new THREE.Mesh(shapes.lining, MOSS), ...shapes.tendrils.map((t) => new THREE.Mesh(t, ROOT))]
    for (const p of parts) {
      p.castShadow = true
      p.receiveShadow = true
      g.add(p)
    }
    const leaves = LIP.map((l) => {
      const m = new THREE.Mesh(shapes.leaf, lip)
      m.position.set(l.x, 0.42, l.z)
      m.rotation.set(-l.tilt, l.turn, 0)
      m.castShadow = true
      g.add(m)
      return m
    })
    this.place(g, nest)
    return { group: g, leaves, lip, nest }
  }

  /**
   * Each frame: the lip's leaves by the green round the nest (mature cells near it, of the
   * MATURE_NEAR that wake its sleeper), full once awake; a rustle while it wakes.
   */
  update(agents: Inhabitant[], habitats: Map<number, Habitat>, dt: number) {
    this.time += dt
    for (const a of agents) {
      const pod = this.pods.get(`${a.id}`)
      if (!pod) continue
      const h = habitats.get(a.id)
      const green = a.life === 'awake' ? 1 : Math.min(1, (h?.mature ?? 0) / MATURE_NEAR) * 0.7 + Math.min(1, (h?.green ?? 0) / 12) * 0.3
      pod.lip.color.copy(PALE).lerp(GREEN, green)
      const rustle = a.life === 'waking' && a.wake < WAKE_BEATS.stretch ? Math.sin(this.time * 22) * 0.18 * (1 - a.wake / WAKE_BEATS.stretch) : 0
      pod.leaves.forEach((m, k) => {
        m.scale.setScalar(0.65 + 0.35 * green)
        m.rotation.x = -LIP[k].tilt + rustle * (k % 2 ? 1 : -1) + Math.sin(this.time * 0.9 + k) * 0.03
      })
    }
  }

  /** The resident whose nest a ray hits first, and how far along it; null if none. */
  pick(ray: THREE.Raycaster): { id: number; distance: number } | null {
    const hit = ray.intersectObject(this.group, true)[0]
    if (!hit) return null
    let o: THREE.Object3D | null = hit.object
    while (o && o.userData.resident === undefined) o = o.parent
    return o ? { id: o.userData.resident as number, distance: hit.distance } : null
  }

  dispose() {
    for (const pod of this.pods.values()) pod.lip.dispose()
    this.group.clear()
    this.pods.clear()
  }
}
