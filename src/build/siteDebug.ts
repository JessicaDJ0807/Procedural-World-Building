import * as THREE from 'three'
import { inProtected, scatter, scatterTrees, type Landscape, type PlacementVerdict } from './landscape'
import type { Density } from './landscape'
import type { DecorLayer } from './landscapeDecor'
import { LAWN_SIZE, outside } from './lawn'
import { D, W } from './town'
import { REVIEW_COLOURS, lineMaterial, pointMaterial } from './reviewOverlays'

/**
 * The site's Debug overlays: the land's generation drawn over the lawn, in the scene's own units
 * (a block is one). Everything here reads the Landscape — its height function, its fields, the
 * stream's and paths' planned lines — or calls the land's own seeded scatter again with a
 * recorder (landscape.ts PlacementRecorder), which returns the same placements the scene has and
 * says why each refused candidate was refused. Nothing is changed: the layer view hides meshes
 * (and puts them back), it doesn't remove or rebuild them.
 */

export type SiteField = 'off' | 'forest' | 'moisture' | 'fertility'
export type SitePlacement = 'off' | 'trees' | 'shrub' | 'rock' | 'flower'
export type SiteLayers = { terrain: boolean; water: boolean; paths: boolean; trees: boolean; ground: boolean }
export const ALL_LAYERS: SiteLayers = { terrain: true, water: true, paths: true, trees: true, ground: true }

export type SiteOptions = {
  terrainWire: boolean
  elevation: boolean
  siteLines: boolean
  siteField: SiteField
  siteBounds: boolean
  placement: SitePlacement
  layers: SiteLayers
}

/** Verdicts by meaning: kept green, refused by chance yellow (it could have stood there), refused by a rule red, the budget grey. */
export const VERDICT_COLOURS: Record<PlacementVerdict, string> = {
  kept: REVIEW_COLOURS.valid,
  probability: REVIEW_COLOURS.lower,
  band: '#9a9a9a',
  cap: '#9a9a9a',
  reach: '#9a9a9a',
  protected: REVIEW_COLOURS.refused,
  spacing: '#d98fd0',
  forest: REVIEW_COLOURS.lower,
  'path or water': REVIEW_COLOURS.refused,
  accent: REVIEW_COLOURS.refused,
}

/** What the placement view found, for the panel's legend: candidates by verdict. */
export type PlacementSummary = { kind: SitePlacement; counts: Partial<Record<PlacementVerdict, number>>; ms: number }

/** One label the site layer wants placed (by the Debug layer's label placer). */
export type SiteLabel = { id: string; at: THREE.Vector3; text: string; cls: string }

const noRaycast = () => {}

/** Elevation as colour on the lawn's own geometry: a ramp from low to high and a contour every half unit. */
function elevationMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: { uLow: { value: -1.5 }, uHigh: { value: 5 } },
    vertexShader: /* glsl */ `
      varying float vY;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vY = w.y;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLow;
      uniform float uHigh;
      varying float vY;
      void main() {
        float t = clamp((vY - uLow) / (uHigh - uLow), 0.0, 1.0);
        vec3 low = vec3(0.23, 0.43, 0.65);
        vec3 mid = vec3(0.56, 0.82, 0.42);
        vec3 high = vec3(0.94, 0.69, 0.24);
        vec3 c = t < 0.5 ? mix(low, mid, t * 2.0) : mix(mid, high, t * 2.0 - 1.0);
        // Contours every 0.5 units, a pixel or so wide at any distance.
        float f = vY / 0.5;
        float line = 1.0 - smoothstep(0.0, fwidth(f) * 1.2, abs(fract(f - 0.5) - 0.5));
        c = mix(c, vec3(0.12, 0.14, 0.1), line * 0.7);
        gl_FragColor = vec4(c, 0.62);
      }`,
  })
}

/** The rectangle `d` outside the grid, with rounded corners — the shape `outside()` measures. */
function offsetRect(out: number[], d: number, y: number) {
  const hx = W / 2
  const hz = D / 2
  const pts: [number, number][] = []
  const corner = (cx: number, cz: number, a0: number) => {
    for (let k = 0; k <= 8; k++) {
      const a = a0 + (k / 8) * (Math.PI / 2)
      pts.push([cx + Math.cos(a) * d, cz + Math.sin(a) * d])
    }
  }
  corner(hx, hz, 0)
  corner(-hx, hz, Math.PI / 2)
  corner(-hx, -hz, Math.PI)
  corner(hx, -hz, (3 * Math.PI) / 2)
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k]
    const b = pts[(k + 1) % pts.length]
    out.push(a[0], y, a[1], b[0], y, b[1])
  }
}

function circle(out: number[], r: number, y: number, seg = 96) {
  for (let k = 0; k < seg; k++) {
    const a0 = (k / seg) * Math.PI * 2
    const a1 = ((k + 1) / seg) * Math.PI * 2
    out.push(Math.cos(a0) * r, y, Math.sin(a0) * r, Math.cos(a1) * r, y, Math.sin(a1) * r)
  }
}

export class SiteDebug {
  readonly group = new THREE.Group()
  private parts = new Map<string, { obj: THREE.Object3D; key: string; ownGeometry: boolean }>()
  private materials = new Map<string, THREE.Material>()
  private hiddenLayers: SiteLayers = { ...ALL_LAYERS }
  /** The last placement view's tally, for the panel. */
  summary: PlacementSummary | null = null
  labels: SiteLabel[] = []

  constructor() {
    this.group.name = 'site debug'
  }

  private mat<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.materials.get(key)
    if (!m) {
      m = make()
      // Pixel-sized points in CSS pixels, as the Debug layer's are (debugLayer.ts markerSize): with
      // sizeAttenuation off a point's size is in drawing-buffer pixels, half-size on a Retina screen.
      if (m instanceof THREE.PointsMaterial && !m.sizeAttenuation) m.size *= Math.min(window.devicePixelRatio || 1, 2)
      this.materials.set(key, m)
    }
    return m as T
  }

  private want(name: string, on: boolean, key: string, build: () => THREE.Object3D, ownGeometry = true) {
    const cur = this.parts.get(name)
    if (!on) {
      if (cur) this.drop(name)
      return
    }
    if (cur?.key === key) return
    if (cur) this.drop(name)
    const obj = build()
    obj.traverse((o) => {
      o.raycast = noRaycast
      o.castShadow = false
      o.receiveShadow = false
    })
    this.parts.set(name, { obj, key, ownGeometry })
    this.group.add(obj)
  }

  private drop(name: string) {
    const p = this.parts.get(name)
    if (!p) return
    this.group.remove(p.obj)
    // The terrain views share the lawn's geometry: never disposed here.
    if (p.ownGeometry) p.obj.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
    this.parts.delete(name)
  }

  static active(o: SiteOptions): boolean {
    return o.terrainWire || o.elevation || o.siteLines || o.siteField !== 'off' || o.siteBounds || o.placement !== 'off'
  }

  /**
   * Brings the site overlays and the layer view up to date. Called before the frame is drawn, so a
   * hidden layer is never drawn for a frame. `key` names the land (its shape and density): a new
   * one rebuilds what depends on it.
   */
  update(L: Landscape, lawn: THREE.Mesh, decor: THREE.Group, density: Density, key: string, o: SiteOptions) {
    this.layerView(lawn, decor, o.layers)
    this.want('wire', o.terrainWire, `${key}`, () => new THREE.Mesh(lawn.geometry, this.mat('wire', () => new THREE.MeshBasicMaterial({ color: '#ffffff', wireframe: true, transparent: true, opacity: 0.16, depthWrite: false }))), false)
    this.want('elevation', o.elevation, `${key}`, () => new THREE.Mesh(lawn.geometry, this.mat('elev', elevationMaterial)), false)
    this.want('lines', o.siteLines, key, () => this.buildLines(L))
    this.want('field', o.siteField !== 'off', `${key}:${o.siteField}`, () => this.buildField(L, o.siteField))
    this.want('bounds', o.siteBounds, key, () => this.buildBounds(L))
    this.want('placement', o.placement !== 'off', `${key}:${o.placement}`, () => this.buildPlacement(L, density, o.placement))
    if (o.placement === 'off') this.summary = null
    for (const p of this.parts.values()) p.obj.renderOrder = 9
    this.group.visible = this.parts.size > 0
    this.labels = o.siteLines ? this.lineLabels(L) : []
    if (o.siteBounds) this.labels.push(...this.boundLabels(L))
  }

  /** Hides the generation layers turned off; puts back the ones turned on again. */
  private layerView(lawn: THREE.Mesh, decor: THREE.Group, layers: SiteLayers) {
    lawn.visible = layers.terrain
    for (const child of decor.children) {
      const layer = child.userData.layer as DecorLayer | undefined
      if (!layer) continue
      const on = layer === 'shadows' ? layers.trees || layers.ground : layers[layer]
      if (!on) child.visible = false
      // Turned back on: shown again (the floating leaves decide for themselves each frame).
      else if (!this.hiddenLayers[layer as keyof SiteLayers] && layer !== 'shadows') child.visible = true
    }
    this.hiddenLayers = { ...layers }
  }

  /** The stream's and the paths' planned centrelines, their banks or edges, and their samples. */
  private buildLines(L: Landscape): THREE.Object3D {
    const g = new THREE.Group()
    const stream: number[] = []
    const banks: number[] = []
    const samples: number[] = []
    const paths: number[] = []
    const pathSamples: number[] = []
    const lift = 0.12
    const line = (xs: number[], zs: number[], half: number[], out: number[], edge: number[] | null, pts: number[], every: number) => {
      for (let k = 0; k < xs.length; k++) {
        const y = L.height(xs[k], zs[k]) + lift
        if (k > 0) out.push(xs[k - 1], L.height(xs[k - 1], zs[k - 1]) + lift, zs[k - 1], xs[k], y, zs[k])
        if (k % every === 0 || k === xs.length - 1) pts.push(xs[k], y + 0.05, zs[k])
        if (edge && k > 0) {
          const dx = xs[k] - xs[k - 1]
          const dz = zs[k] - zs[k - 1]
          const l = Math.hypot(dx, dz) || 1
          const ax = -dz / l
          const az = dx / l
          for (const s of [1, -1]) {
            const h0 = half[k - 1] * s
            const h1 = half[k] * s
            edge.push(xs[k - 1] + ax * h0, L.height(xs[k - 1], zs[k - 1]) + lift, zs[k - 1] + az * h0, xs[k] + ax * h1, y, zs[k] + az * h1)
          }
        }
      }
    }
    line(L.stream.x, L.stream.z, L.stream.half, stream, banks, samples, 10)
    for (const p of L.paths) line(p.x, p.z, p.half, paths, null, pathSamples, 8)
    const seg = (pos: number[], m: THREE.Material) => g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), m))
    const pts = (pos: number[], m: THREE.Material) => g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), m))
    seg(stream, this.mat('stream', () => lineMaterial('#5ee6f0', 1)))
    seg(banks, this.mat('banks', () => lineMaterial('#6fb7ff', 0.6)))
    pts(samples, this.mat('stream-pts', () => pointMaterial('#ffffff', 5)))
    seg(paths, this.mat('paths', () => lineMaterial('#f0b03c', 1)))
    pts(pathSamples, this.mat('path-pts', () => pointMaterial('#ffffff', 4)))
    return g
  }

  private lineLabels(L: Landscape): SiteLabel[] {
    const out: SiteLabel[] = []
    const at = (x: number, z: number, up = 0.6) => new THREE.Vector3(x, L.height(x, z) + up, z)
    const st = L.stream
    if (st.x.length) {
      const k = Math.floor(st.x.length * 0.35)
      out.push({ id: 'site-stream', at: at(st.x[k], st.z[k]), text: `stream · ${st.x.length} samples · ${Math.round(st.s[st.s.length - 1])} units · lowest of 8 routes`, cls: 'is-site-water' })
    }
    L.paths.forEach((p, i) => {
      const k = Math.floor(p.x.length * 0.5)
      if (p.x.length) out.push({ id: `site-path-${i}`, at: at(p.x[k], p.z[k]), text: `path ${i + 1} · A* on a 1-unit grid · ${Math.round(p.s[p.s.length - 1])} units`, cls: 'is-site-path' })
    })
    return out
  }

  /** One of the land's continuous fields, sampled on a grid: dot colour and size by value. */
  private buildField(L: Landscape, field: SiteField): THREE.Object3D {
    const pos: number[] = []
    const col: number[] = []
    const lo = new THREE.Color(field === 'forest' ? '#3d4636' : field === 'moisture' ? '#c9b28a' : '#6b5a3a')
    const hi = new THREE.Color(field === 'forest' ? '#5fbf5a' : field === 'moisture' ? '#3b8fd6' : '#d4e06a')
    const c = new THREE.Color()
    const R = 70
    const step = 1.25
    for (let x = -R; x <= R; x += step)
      for (let z = -R; z <= R; z += step) {
        const v = field === 'forest' ? L.forest(x, z) : field === 'moisture' ? L.moisture(x, z) : L.fertility(x, z)
        if (v < 0.04) continue
        pos.push(x, L.height(x, z) + 0.25, z)
        c.copy(lo).lerp(hi, Math.min(1, v))
        col.push(c.r, c.g, c.b)
      }
    const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    return new THREE.Points(geo, this.mat(`field-${field}`, () => new THREE.PointsMaterial({ size: 0.9, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false })))
  }

  /**
   * The generation's bounds: the 14 × 14 grid, the terrain's flattening (it is flat 3 units out
   * of the grid and fully shaped 14 out: the `mask`), the ground protected between and around the
   * buildings (`inProtected`, where no decoration stands), the forest's reach (140) and the lawn.
   */
  private buildBounds(L: Landscape): THREE.Object3D {
    const g = new THREE.Group()
    const grid: number[] = []
    offsetRect(grid, 0.001, 0.08)
    const mask: number[] = []
    offsetRect(mask, 3, 0.1)
    offsetRect(mask, 14, 0.1)
    const reach: number[] = []
    circle(reach, 140, 0.3)
    const lawnEdge: number[] = []
    const h = LAWN_SIZE / 2
    lawnEdge.push(-h, 0.3, -h, h, 0.3, -h, h, 0.3, -h, h, 0.3, h, h, 0.3, h, -h, 0.3, h, -h, 0.3, h, -h, 0.3, -h)
    // Drawn at the land's height where it rises, so the rings lie on the ground, not under it.
    const drape = (pos: number[]) => {
      for (let k = 0; k < pos.length; k += 3) pos[k + 1] += Math.max(0, L.height(pos[k], pos[k + 2]))
      return pos
    }
    const seg = (pos: number[], m: THREE.Material) => g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(drape(pos), 3)), m))
    seg(grid, this.mat('b-grid', () => lineMaterial('#ffffff', 0.9)))
    seg(mask, this.mat('b-mask', () => lineMaterial('#e0c548', 0.8)))
    seg(reach, this.mat('b-reach', () => lineMaterial('#5fbf5a', 0.7)))
    seg(lawnEdge, this.mat('b-lawn', () => lineMaterial('#9a9a9a', 0.6)))
    const prot: number[] = []
    for (let x = -W / 2 - 3; x <= W / 2 + 3; x += 0.5)
      for (let z = -D / 2 - 3; z <= D / 2 + 3; z += 0.5) if (outside(x, z) < 3 && inProtected(x, z)) prot.push(x, L.height(x, z) + 0.12, z)
    g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(prot, 3)), this.mat('b-prot', () => pointMaterial(REVIEW_COLOURS.refused, 3))))
    return g
  }

  private boundLabels(L: Landscape): SiteLabel[] {
    const y = (x: number, z: number) => Math.max(0, L.height(x, z)) + 0.5
    return [
      { id: 'b-grid', at: new THREE.Vector3(W / 2, y(W / 2, -D / 2), -D / 2), text: 'building grid 14 × 14', cls: 'is-site-bound' },
      { id: 'b-mask3', at: new THREE.Vector3(W / 2 + 3, y(W / 2 + 3, 0), 0), text: 'terrain flat to 3', cls: 'is-site-mask' },
      { id: 'b-mask14', at: new THREE.Vector3(W / 2 + 14, y(W / 2 + 14, 0), 0), text: 'fully shaped from 14', cls: 'is-site-mask' },
      { id: 'b-reach', at: new THREE.Vector3(0, y(0, 140), 140), text: 'forest reach 140', cls: 'is-site-reach' },
    ]
  }

  /**
   * Candidates for one kind of placement, from the land's own scatter run again with a recorder:
   * the same seeded order and draws, so its kept set is the scene's. Kept green; refused by the
   * probability roll yellow; by a rule red (protected ground, a path or the water, an accent);
   * by spacing violet; outside the kind's band or past the budget grey.
   */
  private buildPlacement(L: Landscape, density: Density, kind: SitePlacement): THREE.Object3D {
    const t0 = performance.now()
    const byVerdict = new Map<PlacementVerdict, number[]>()
    const counts: Partial<Record<PlacementVerdict, number>> = {}
    // A cap on what's drawn per verdict: the far land's refusals are many and say little.
    const DRAWN = 30000
    const record = (x: number, z: number, v: PlacementVerdict) => {
      counts[v] = (counts[v] ?? 0) + 1
      let list = byVerdict.get(v)
      if (!list) byVerdict.set(v, (list = []))
      if (list.length < DRAWN * 3) list.push(x, L.height(x, z) + 0.2, z)
    }
    if (kind === 'trees') scatterTrees(L, density, record)
    else scatter(L, kind as Exclude<SitePlacement, 'off' | 'trees'>, density, record)
    const g = new THREE.Group()
    for (const [v, pos] of byVerdict) {
      const size = v === 'kept' ? 8 : 5
      g.add(new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), this.mat(`pl-${v}`, () => pointMaterial(VERDICT_COLOURS[v], size))))
    }
    this.summary = { kind, counts, ms: performance.now() - t0 }
    return g
  }

  dispose() {
    for (const name of [...this.parts.keys()]) this.drop(name)
    for (const m of this.materials.values()) m.dispose()
    this.materials.clear()
  }
}
