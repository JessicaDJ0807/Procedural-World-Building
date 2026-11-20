import * as THREE from 'three'
import { mulberry32 } from '../../noise'
import { RADIUS, ZONE_TONES, wallDistance, zoneAt, type Habitat } from './habitat'

/**
 * The habitat, drawn (habitat.ts is the layout): a disc of ground coloured by
 * zone, a low stone wall with ivy on its face, two raised planters with a
 * cluster of growth on each, moss, and flowers with seed heads. Instanced
 * where there are many of a thing; nothing is picked but the creatures.
 *
 * Colours are Wildform's: the lawn, ivy lush and young, young Spreader, wall
 * stone, the Draper's dark leaf for the moss.
 */

const STONE = '#b9ab92'
const IVY = ['#3f6a45', '#5f8f4f', '#93b06b']
const CLUSTER = ['#7d8f45', '#a6b465', '#bcc884']
const MOSS = ['#4f6440', '#5e7046', '#6b7f4c']
const FLOWERS = ['#e9c9cf', '#f2ead8', '#d9b85a', '#c7a7d6']
const SEED = '#c8a85a'

export class HabitatView {
  readonly group = new THREE.Group()
  private disposables: { dispose: () => void }[] = []
  /** What the readability views wash out: everything here. */
  readonly meshes: THREE.Mesh[] = []

  constructor(h: Habitat) {
    const r = mulberry32(h.seed * 131 + 7)
    const own = <T extends { dispose: () => void }>(x: T) => {
      this.disposables.push(x)
      return x
    }
    const add = (m: THREE.Mesh) => {
      m.raycast = () => {}
      this.meshes.push(m)
      this.group.add(m)
      return m
    }

    // Ground: a disc in rings, each vertex coloured by its zone, a little mottled, fading at the rim.
    // A ring geometry, finely subdivided, so the zones' edges follow their circles.
    const disc = own(new THREE.RingGeometry(0.001, RADIUS + 1.4, 140, 48))
    disc.rotateX(-Math.PI / 2)
    const pos = disc.getAttribute('position')
    const col = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    const tone = Object.fromEntries(Object.entries(ZONE_TONES).map(([k, v]) => [k, new THREE.Color(v)])) as Record<string, THREE.Color>
    const rim = new THREE.Color('#7c8577')
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      const zone = zoneAt(h, x, z)
      // The ground under the wall's vines and the planters is the meadow; their tone is the plants'.
      c.copy(zone === 'wall' || zone === 'planter' ? tone.meadow : tone[zone])
      const n = Math.sin(x * 3.1 + z * 1.7) * Math.sin(z * 2.3 - x * 0.9)
      c.offsetHSL(0, 0, n * 0.03)
      const d = Math.hypot(x, z)
      c.lerp(rim, Math.max(0, Math.min(1, (d - RADIUS + 0.3) / 1.4)))
      c.toArray(col, i * 3)
    }
    disc.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const groundMesh = add(new THREE.Mesh(disc, own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }))))
    groundMesh.receiveShadow = true

    // The wall: stone, a little capping, ivy over most of its front.
    const w = h.wall
    const len = Math.hypot(w.bx - w.ax, w.bz - w.az)
    const ang = Math.atan2(w.bz - w.az, w.bx - w.ax)
    const wallGeo = own(new THREE.BoxGeometry(len, w.tall, w.thick))
    const wall = add(new THREE.Mesh(wallGeo, own(new THREE.MeshStandardMaterial({ color: STONE, roughness: 0.92 }))))
    wall.position.set((w.ax + w.bx) / 2, w.tall / 2, (w.az + w.bz) / 2)
    wall.rotation.y = -ang
    wall.castShadow = wall.receiveShadow = true
    const cap = add(new THREE.Mesh(own(new THREE.BoxGeometry(len + 0.1, 0.08, w.thick + 0.1)), own(new THREE.MeshStandardMaterial({ color: '#cbbda2', roughness: 0.9 }))))
    cap.position.copy(wall.position).setY(w.tall + 0.04)
    cap.rotation.y = -ang
    cap.castShadow = true

    // Leaves: a little pointed shape, instanced.
    const leafShape = new THREE.Shape()
    leafShape.moveTo(0, 0)
    leafShape.quadraticCurveTo(0.6, 0.45, 0, 1)
    leafShape.quadraticCurveTo(-0.6, 0.45, 0, 0)
    const leafGeo = own(new THREE.ShapeGeometry(leafShape, 3))
    leafGeo.translate(0, -0.15, 0)
    const leafMat = own(new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }))
    const m4 = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, place: (i: number, m: THREE.Matrix4, c: THREE.Color) => void) => {
      const im = new THREE.InstancedMesh(geo, mat, n)
      for (let i = 0; i < n; i++) {
        place(i, m4, c)
        im.setMatrixAt(i, m4)
        im.setColorAt(i, c)
      }
      im.castShadow = true
      im.receiveShadow = true
      return add(im)
    }
    // Ivy on the wall's front face, densest low, thinning upward.
    const nx = -Math.sin(-ang)
    const nz = Math.cos(-ang)
    // The face toward the habitat's middle.
    const front = (w.az + w.bz) / 2 < 0 ? 1 : -1
    instanced(leafGeo, leafMat, 420, (_i, m, cc) => {
      const t = r() - 0.5
      const y = Math.pow(r(), 1.6) * w.tall * 0.95
      const px = (w.ax + w.bx) / 2 + Math.cos(ang) * t * len * 0.96 + nx * front * (w.thick / 2 + 0.02 + r() * 0.06)
      const pz = (w.az + w.bz) / 2 + Math.sin(ang) * t * len * 0.96 + nz * front * (w.thick / 2 + 0.02 + r() * 0.06)
      e.set((r() - 0.5) * 0.8, -ang + (front > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.6, (r() - 0.5) * 1.2)
      q.setFromEuler(e)
      const s = 0.13 + r() * 0.09
      m.compose(new THREE.Vector3(px, y, pz), q, new THREE.Vector3(s, s, s))
      cc.set(IVY[Math.floor(r() * IVY.length)])
    })

    // Planters: a round bed of stone, a mound of growth on top.
    const blob = own(new THREE.IcosahedronGeometry(1, 1))
    const blobMat = own(new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }))
    for (const p of h.planters) {
      const bed = add(new THREE.Mesh(own(new THREE.CylinderGeometry(p.r, p.r * 1.05, p.tall, 24)), own(new THREE.MeshStandardMaterial({ color: '#a89a80', roughness: 0.95 }))))
      bed.position.set(p.x, p.tall / 2, p.z)
      bed.castShadow = bed.receiveShadow = true
    }
    const clusterCount = 26
    instanced(blob, blobMat, clusterCount * h.planters.length, (i, m, cc) => {
      const p = h.planters[Math.floor(i / clusterCount)]
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * p.r * 0.85
      const s = 0.1 + r() * 0.13
      m.compose(new THREE.Vector3(p.x + Math.cos(a) * d, p.tall + s * 0.6 + r() * 0.12, p.z + Math.sin(a) * d), q.identity(), new THREE.Vector3(s, s * 0.8, s))
      cc.set(CLUSTER[Math.floor(r() * CLUSTER.length)])
    })

    // Moss: low flattened mounds over the moss patch.
    instanced(blob, blobMat, 70, (_i, m, cc) => {
      const b = h.moss[Math.floor(r() * h.moss.length)]
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * b.r * 0.9
      const s = 0.08 + r() * 0.12
      m.compose(new THREE.Vector3(b.x + Math.cos(a) * d, s * 0.15, b.z + Math.sin(a) * d), q.identity(), new THREE.Vector3(s * 1.4, s * 0.35, s * 1.4))
      cc.set(MOSS[Math.floor(r() * MOSS.length)])
    })

    // Flowers and seed heads on thin stems.
    const stemGeo = own(new THREE.CylinderGeometry(0.008, 0.01, 1, 4).translate(0, 0.5, 0))
    const headGeo = own(new THREE.IcosahedronGeometry(1, 0))
    const stemMat = own(new THREE.MeshStandardMaterial({ color: '#6b7f4c', roughness: 0.9 }))
    const headMat = own(new THREE.MeshStandardMaterial({ roughness: 0.7 }))
    const spots: { x: number; z: number; h: number }[] = []
    for (let i = 0; i < 90; i++) {
      const b = h.flowers[Math.floor(r() * h.flowers.length)]
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * b.r * 0.95
      spots.push({ x: b.x + Math.cos(a) * d, z: b.z + Math.sin(a) * d, h: 0.15 + r() * 0.28 })
    }
    instanced(stemGeo, stemMat, spots.length, (i, m, cc) => {
      m.compose(new THREE.Vector3(spots[i].x, 0, spots[i].z), q.identity(), new THREE.Vector3(1, spots[i].h, 1))
      cc.set('#ffffff')
    })
    instanced(headGeo, headMat, spots.length, (i, m, cc) => {
      const seed = i % 3 === 0
      const s = seed ? 0.035 : 0.045
      m.compose(new THREE.Vector3(spots[i].x, spots[i].h, spots[i].z), q.identity(), new THREE.Vector3(s, seed ? s * 1.6 : s * 0.6, s))
      cc.set(seed ? SEED : FLOWERS[Math.floor(r() * FLOWERS.length)])
    })

    // A scatter of grass tufts over the meadow, so the open ground isn't flat colour.
    const tuft = own(new THREE.ConeGeometry(0.03, 1, 3).translate(0, 0.5, 0))
    const tuftMat = own(new THREE.MeshStandardMaterial({ roughness: 1 }))
    const tufts: { x: number; z: number }[] = []
    for (let k = 0; tufts.length < 260 && k < 2000; k++) {
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * (RADIUS + 0.6)
      const x = Math.cos(a) * d
      const z = Math.sin(a) * d
      if (zoneAt(h, x, z) !== 'meadow' || wallDistance(h, x, z) < 0.5) continue
      tufts.push({ x, z })
    }
    instanced(tuft, tuftMat, tufts.length, (i, m, cc) => {
      e.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5)
      q.setFromEuler(e)
      const s = 0.08 + r() * 0.1
      m.compose(new THREE.Vector3(tufts[i].x, 0, tufts[i].z), q, new THREE.Vector3(1, s, 1))
      cc.set(r() < 0.5 ? '#7d9a52' : '#93ad62')
    })
  }

  dispose() {
    for (const d of this.disposables) d.dispose()
    this.group.clear()
  }
}
