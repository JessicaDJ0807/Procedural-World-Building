import * as THREE from 'three'

/**
 * The growth events' particles: one `THREE.Points` over a fixed pool, one
 * draw call, nothing allocated per frame. Three shapes from one small shader
 * — a soft mote (pollen, spores, seeds of dust), a leaf (pointed, turning,
 * fluttering as it falls) and a glow (wide, soft: an activation point) — each
 * sized in world units and fading in quickly and out slowly.
 */

export const MOTE = 0
export const LEAF = 1
export const GLOW = 2
export type Shape = typeof MOTE | typeof LEAF | typeof GLOW

const CAPACITY = 600
const ATTRS = ['position', 'aColour', 'aSize', 'aAlpha', 'aShape', 'aRot']

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute float aShape;
  attribute float aRot;
  attribute vec3 aColour;
  uniform float uScale;
  varying float vAlpha;
  varying float vShape;
  varying float vRot;
  varying vec3 vColour;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aAlpha > 0.0 ? aSize * uScale / max(0.05, -mv.z) : 0.0;
    vAlpha = aAlpha;
    vShape = aShape;
    vRot = aRot;
    vColour = aColour;
  }
`
const FRAG = /* glsl */ `
  varying float vAlpha;
  varying float vShape;
  varying float vRot;
  varying vec3 vColour;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float a;
    vec3 col = vColour;
    if (vShape > 1.5) {
      a = pow(max(0.0, 1.0 - length(p) * 2.0), 2.0);
    } else if (vShape > 0.5) {
      float c = cos(vRot), s = sin(vRot);
      vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
      float w = 0.2 * (1.0 - smoothstep(0.0, 0.5, abs(q.y)) * 0.6);
      a = smoothstep(0.02, -0.02, abs(q.x) - w) * smoothstep(0.5, 0.42, abs(q.y));
      col *= 1.0 - 0.25 * smoothstep(0.03, 0.0, abs(q.x));
    } else {
      a = smoothstep(0.5, 0.15, length(p));
    }
    gl_FragColor = vec4(col, a * vAlpha);
    if (gl_FragColor.a < 0.02) discard;
    #include <colorspace_fragment>
  }
`

export class Particles {
  readonly points: THREE.Points
  private geo = new THREE.BufferGeometry()
  private material: THREE.ShaderMaterial
  private pos = new Float32Array(CAPACITY * 3)
  private colour = new Float32Array(CAPACITY * 3)
  private size = new Float32Array(CAPACITY)
  private alpha = new Float32Array(CAPACITY)
  private shape = new Float32Array(CAPACITY)
  private rot = new Float32Array(CAPACITY)
  private vel = new Float32Array(CAPACITY * 3)
  private life = new Float32Array(CAPACITY)
  private maxLife = new Float32Array(CAPACITY)
  private size0 = new Float32Array(CAPACITY)
  private size1 = new Float32Array(CAPACITY)
  private spin = new Float32Array(CAPACITY)
  private gravity = new Float32Array(CAPACITY)
  private drag = new Float32Array(CAPACITY)
  private peak = new Float32Array(CAPACITY)
  private cursor = 0
  private seed = 1
  private c = new THREE.Color()
  live = 0

  constructor() {
    const attr = (a: Float32Array, n: number) => new THREE.BufferAttribute(a, n).setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('position', attr(this.pos, 3))
    this.geo.setAttribute('aColour', attr(this.colour, 3))
    this.geo.setAttribute('aSize', attr(this.size, 1))
    this.geo.setAttribute('aAlpha', attr(this.alpha, 1))
    this.geo.setAttribute('aShape', attr(this.shape, 1))
    this.geo.setAttribute('aRot', attr(this.rot, 1))
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 400 } }, transparent: true, depthWrite: false })
    this.points = new THREE.Points(this.geo, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = 3
    this.points.raycast = () => {}
  }

  /** Pixels per world unit at unit depth: the screen's height over the view's. */
  set scale(v: number) {
    this.material.uniforms.uScale.value = v
  }

  rand() {
    // Its own small stream: the effects must not draw on the creatures' randomness.
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rand() * list.length)]
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, colour: string, shape: Shape, size0: number, size1: number, life: number, gravity = 0, drag = 0, peak = 1) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % CAPACITY
    const j = i * 3
    this.pos[j] = x
    this.pos[j + 1] = y
    this.pos[j + 2] = z
    this.vel[j] = vx
    this.vel[j + 1] = vy
    this.vel[j + 2] = vz
    this.c.set(colour).toArray(this.colour, j)
    this.shape[i] = shape
    this.size0[i] = size0
    this.size1[i] = size1
    this.size[i] = size0
    this.life[i] = this.maxLife[i] = life
    this.gravity[i] = gravity
    this.drag[i] = drag
    this.peak[i] = peak
    this.rot[i] = this.rand() * Math.PI * 2
    this.spin[i] = shape === LEAF ? (this.rand() - 0.5) * 6 : 0
    this.alpha[i] = 0
  }

  step(dt: number) {
    let live = 0
    for (let i = 0; i < CAPACITY; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        this.alpha[i] = 0
        continue
      }
      live++
      const j = i * 3
      const k = Math.max(0, 1 - this.drag[i] * dt)
      this.vel[j] *= k
      this.vel[j + 1] = this.vel[j + 1] * k + this.gravity[i] * dt
      this.vel[j + 2] *= k
      if (this.shape[i] === LEAF) {
        this.vel[j] += Math.sin(this.rot[i]) * 0.5 * dt
        this.vel[j + 2] += Math.cos(this.rot[i]) * 0.5 * dt
      }
      this.pos[j] += this.vel[j] * dt
      this.pos[j + 1] = Math.max(0.01, this.pos[j + 1] + this.vel[j + 1] * dt)
      this.pos[j + 2] += this.vel[j + 2] * dt
      this.rot[i] += this.spin[i] * dt
      const u = 1 - this.life[i] / this.maxLife[i]
      this.size[i] = this.size0[i] + (this.size1[i] - this.size0[i]) * u
      this.alpha[i] = this.peak[i] * Math.min(1, u * 8) * (1 - u * u)
    }
    this.live = live
    for (const name of ATTRS) (this.geo.attributes[name] as THREE.BufferAttribute).needsUpdate = true
  }

  clear() {
    this.life.fill(0)
    this.alpha.fill(0)
    this.live = 0
    ;(this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true
  }

  dispose() {
    this.geo.dispose()
    this.material.dispose()
  }
}
