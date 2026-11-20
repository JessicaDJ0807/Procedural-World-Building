import * as THREE from 'three'
import { mulberry32 } from '../../noise'
import type { CreatureModel } from './model'
import type { Traits } from './params'
import type { Demeanour } from './personality'

/**
 * Procedural animation for the Design Lab's creatures.
 *
 * Three layers, each cheap:
 * 1. Actions — idle, walk, curious, excited, rest — each a pose as a function
 *    of time. The current action fades in over a quarter of a second while
 *    the last fades out, so switching never pops.
 * 2. Personality — the demeanour (personality.ts) scales and offsets every
 *    action: posture, tempo, bounce, gesture size, how often it glances,
 *    whether it hesitates. The same walk on two creatures is two walks.
 * 3. Secondary motion — every crown part is a damped spring driven by the
 *    acceleration of the head it grows from, so leaves bounce, tendrils sway
 *    and willow strands follow a beat behind. No physics engine: two angles
 *    and two velocities per part.
 *
 * The temporary state lives here and nowhere else: what it is doing, how
 * aroused or drowsy it is now, whether it has stopped to check. The traits
 * are read, never written.
 */

export type Action = 'idle' | 'walk' | 'curious' | 'excited' | 'rest'
export const ACTIONS: Action[] = ['idle', 'walk', 'curious', 'excited', 'rest']
export const ACTION_LABEL: Record<Action, string> = { idle: 'Idle', walk: 'Walk', curious: 'Curious', excited: 'Excited', rest: 'Rest' }

export const STEP = 1 / 60

export type Pose = {
  hop: number
  sit: number
  bob: number
  lean: number
  roll: number
  sy: number
  legSwing: number
  liftL: number
  liftR: number
  armSwing: number
  armRaise: number
  headYaw: number
  headPitch: number
  headRoll: number
  eyeOpen: number
  eyeScale: number
  mouth: number
  perk: number
}

const ZERO: Pose = { hop: 0, sit: 0, bob: 0, lean: 0, roll: 0, sy: 1, legSwing: 0, liftL: 0, liftR: 0, armSwing: 0, armRaise: 0, headYaw: 0, headPitch: 0, headRoll: 0, eyeOpen: 1, eyeScale: 1, mouth: 0, perk: 0 }
const KEYS = Object.keys(ZERO) as (keyof Pose)[]

/** The moment-to-moment state, for the editor to show. */
export type Mood = { arousal: number; drowsiness: number; hesitating: boolean; glancing: boolean }

/**
 * Where a walk goes: on the spot, round a circle of 1.5, or — `free` — wherever its owner puts
 * it: the habitat (life.ts) sets x, z and heading itself, and the walk only animates.
 */
export type WalkPath = 'place' | 'circle' | 'free'

const ease = (x: number, target: number, rate: number, dt: number) => x + (target - x) * (1 - Math.exp(-rate * dt))

export class Animator {
  t = 0
  weights: Record<Action, number> = { idle: 1, walk: 0, curious: 0, excited: 0, rest: 0 }
  pose: Pose = { ...ZERO }
  mood: Mood = { arousal: 0, drowsiness: 0, hesitating: false, glancing: false }
  /** Where it stands and which way it faces, in its own slot of the scene. */
  x = 0
  z = 0
  heading = 0
  /** Distance walked: the circle path's position. */
  travelled = 0
  speed = 0
  private rng: () => number
  private walkPhase = 0
  private hopPhase = 0
  private yaw = 0
  private pitch = 0
  private roll = 0
  private yawTo = 0
  private pitchTo = 0
  private rollTo = 0
  private nextGlance = 0.5
  private nextBlink = 1.5
  private blink = 0
  private hesitate = 0
  private tiltSide = 1
  private nextTilt = 0
  /** Last socket position and velocity, for the crown's drive. */
  private sockPrev: THREE.Vector3 | null = null
  private sockVel = new THREE.Vector3()

  constructor(seed: number) {
    this.rng = mulberry32(seed * 7 + 11)
  }

  /** Back to standing still where it started, crown at rest. */
  reset() {
    this.x = this.z = this.heading = this.travelled = this.speed = 0
    this.sockPrev = null
    this.sockVel.set(0, 0, 0)
  }

  step(dt: number, action: Action, dem: Demeanour, traits: Traits, path: WalkPath, model: CreatureModel) {
    this.t += dt
    const t = this.t
    const H = model.dims.H
    const legs = model.design.body.legs

    // Mood: the temporary state each action pulls toward.
    const arousalTo = action === 'excited' ? 1 : action === 'curious' ? 0.45 : action === 'walk' ? 0.25 : action === 'rest' ? 0 : 0.1
    this.mood.arousal = ease(this.mood.arousal, arousalTo, 1 / 1.2, dt)
    this.mood.drowsiness = ease(this.mood.drowsiness, action === 'rest' ? 1 : 0, action === 'rest' ? 1 / 2.5 : 1 / 0.8, dt)

    // Hesitation: a cautious walker stops now and then to check.
    if (action === 'walk' && this.hesitate <= 0 && this.rng() < dem.hesitation * dt) {
      this.hesitate = 0.6 + this.rng() * 0.7
      this.nextGlance = t
    }
    if (this.hesitate > 0) this.hesitate -= dt
    if (action !== 'walk') this.hesitate = 0
    this.mood.hesitating = this.hesitate > 0
    const effective: Action = this.mood.hesitating ? 'idle' : action

    for (const a of Object.keys(this.weights) as Action[]) this.weights[a] = ease(this.weights[a], a === effective ? 1 : 0, 1 / 0.25, dt)

    // Glances: where the head is looking, retargeted at a rate set by curiosity and the action.
    const lookRate = action === 'curious' ? dem.lookRate * 2.5 + 0.5 : action === 'walk' ? dem.lookRate * (this.mood.hesitating ? 3 : 0.5) : action === 'idle' ? dem.lookRate : 0
    this.mood.glancing = false
    if (lookRate > 0 && t >= this.nextGlance) {
      const amp = 0.7 * dem.amplitude
      this.yawTo = (this.rng() * 2 - 1) * amp
      // Curious creatures look up more often: the lookout's habit.
      this.pitchTo = (this.rng() * 2 - 1) * 0.15 - (this.rng() < traits.curiosity * 0.5 ? 0.3 : 0)
      this.rollTo = this.rng() < traits.curiosity * 0.6 ? (this.rng() < 0.5 ? -1 : 1) * 0.22 * dem.amplitude : 0
      this.nextGlance = t + (-Math.log(1 - this.rng() * 0.95) / lookRate) * 0.8 + 0.25
    }
    if (lookRate === 0) this.yawTo = this.pitchTo = this.rollTo = 0
    const headRate = 5 * dem.tempo
    this.yaw = ease(this.yaw, this.yawTo, headRate, dt)
    this.pitch = ease(this.pitch, this.pitchTo, headRate, dt)
    this.roll = ease(this.roll, this.rollTo, headRate * 0.7, dt)
    this.mood.glancing = Math.abs(this.yaw - this.yawTo) > 0.05

    // Blinks, every couple of seconds.
    if (t >= this.nextBlink) {
      this.blink = 0.14
      this.nextBlink = t + 1.8 + this.rng() * 3.2
    }
    this.blink = Math.max(0, this.blink - dt)
    const blinkOpen = this.blink > 0 ? Math.abs(this.blink - 0.07) / 0.07 : 1

    // Clocks.
    const cadence = 1.8 * dem.tempo * (1 + 0.35 * (1 - legs))
    this.walkPhase += Math.PI * cadence * dt * Math.min(1, this.weights.walk * 1.5 + 0.05)
    this.hopPhase += (dt * dem.tempo) / 0.62
    if (t >= this.nextTilt) {
      this.tiltSide = -this.tiltSide
      this.nextTilt = t + (1.2 + this.rng() * 0.8) / dem.tempo
    }

    const bounce = dem.bounce * (1 + 0.3 * this.mood.arousal)
    const amp = dem.amplitude
    const ps: Record<Action, Pose> = {
      idle: (() => {
        const b = Math.sin((t * Math.PI * 2 * dem.tempo) / 3.2)
        return { ...ZERO, bob: 0.006 * H * b * bounce, sy: 1 + 0.018 * b, roll: 0.015 * Math.sin(t * 0.7) * amp, headYaw: this.yaw, headPitch: this.pitch, headRoll: this.roll }
      })(),
      walk: (() => {
        const p = this.walkPhase
        const s = Math.sin(p)
        const c = Math.cos(p)
        return {
          ...ZERO,
          bob: 0.022 * H * bounce * Math.abs(s),
          roll: (0.04 + 0.07 * (1 - legs)) * amp * s,
          lean: 0.07,
          legSwing: 0.38 * (0.6 + 0.4 * amp) * s,
          liftL: 0.035 * H * bounce * Math.max(0, c),
          liftR: 0.035 * H * bounce * Math.max(0, -c),
          armSwing: 0.45 * amp * s,
          headYaw: this.yaw,
          headPitch: this.pitch - 0.03,
          headRoll: this.roll - 0.3 * (0.04 + 0.07 * (1 - legs)) * amp * s,
          perk: 0.05,
        }
      })(),
      curious: {
        ...ZERO,
        lean: 0.1,
        bob: 0.015 * H,
        sy: 1.02,
        headYaw: this.yaw,
        headPitch: this.pitch,
        headRoll: this.roll + this.tiltSide * 0.3 * amp,
        eyeScale: 1.08,
        armRaise: 0.15 * amp,
        perk: 0.15,
      },
      excited: (() => {
        const u = this.hopPhase % 1
        const air = u < 0.6
        const h = air ? Math.sin((Math.PI * u) / 0.6) : 0
        const land = air ? 0 : Math.sin((Math.PI * (u - 0.6)) / 0.4)
        return {
          ...ZERO,
          hop: 0.09 * H * bounce * h,
          sy: air ? 1 + 0.05 * bounce * h : 1 - 0.1 * bounce * land,
          legSwing: air ? -0.25 * h : 0,
          armRaise: 1.5 * amp + 0.25 * Math.sin(t * 9 * dem.tempo),
          headPitch: -0.12,
          eyeScale: 1.15,
          mouth: 1,
          perk: 0.25,
        }
      })(),
      rest: (() => {
        const b = Math.sin((t * Math.PI * 2) / 4.5)
        return { ...ZERO, sit: 1, lean: 0.14, sy: 1 + 0.03 * b, bob: 0.004 * H * b, headPitch: 0.28 + 0.06 * b, headRoll: 0.08, eyeOpen: 0.06, armRaise: -0.06, perk: -0.3 }
      })(),
    }

    let total = 0
    for (const a of ACTIONS) total += this.weights[a]
    const out = this.pose
    for (const k of KEYS) {
      let v = 0
      for (const a of ACTIONS) v += ps[a][k] * this.weights[a]
      out[k] = v / Math.max(total, 1e-6)
    }

    // Personality, over every action.
    out.lean += -0.16 * dem.upright
    out.headPitch += -0.24 * dem.upright
    out.sy *= 1 - 0.12 * dem.compact
    out.armRaise -= 0.2 * dem.compact
    out.eyeOpen = Math.min(out.eyeOpen, 1 - 0.85 * this.mood.drowsiness) * blinkOpen
    out.perk += dem.crownPerk + 0.12 * this.mood.arousal - 0.25 * this.mood.drowsiness

    // Moving: only the walk travels, and only on the circle. Free, its owner moves it.
    if (path === 'free') return
    this.speed = path === 'circle' ? dem.walkSpeed * this.weights.walk : 0
    this.travelled += this.speed * dt
    const R = 1.5
    const a = this.travelled / R
    this.x = R * Math.sin(a)
    this.z = R * Math.cos(a) - R
    this.heading = path === 'circle' ? a + Math.PI / 2 : 0
    if (path === 'place') this.x = this.z = 0
  }

  /**
   * One step of the crown's springs, after the pose is applied and the
   * matrices updated: the head's acceleration, in each part's own frame,
   * drives it; the personality's perk or droop is where it settles.
   */
  stepCrown(dt: number, model: CreatureModel, dem: Demeanour) {
    const sock = model.crown.getWorldPosition(new THREE.Vector3())
    const acc = new THREE.Vector3()
    if (this.sockPrev) {
      const v = sock.clone().sub(this.sockPrev).divideScalar(dt)
      acc.copy(v).sub(this.sockVel).divideScalar(dt)
      this.sockVel.copy(v)
      // A teleport (reset, a new slot) is not an acceleration.
      if (acc.length() > 400) acc.set(0, 0, 0)
    }
    this.sockPrev = sock
    const q = new THREE.Quaternion()
    const local = new THREE.Vector3()
    const t = this.t
    for (const p of model.parts) {
      p.pivot.getWorldQuaternion(q)
      local.copy(acc).applyQuaternion(q.invert())
      const w0 = Math.PI * 2 * p.dyn.freq
      const k = (p.dyn.gain * dem.crownMotion * 0.6) / Math.max(0.05, p.length)
      // A lift only raises parts that lean; a droop lowers any of them.
      const perk = this.pose.perk
      const lift = perk > 0 ? perk * Math.min(1, Math.max(0, p.pitch) / 0.4) : perk
      const breeze = 0.03 * dem.crownMotion * Math.sin(t * 1.3 + p.length * 17)
      const toX = -lift * p.dyn.droop + breeze
      const toZ = 0.5 * breeze
      const accX = -w0 * w0 * (p.ax - toX) - 2 * p.dyn.damping * w0 * p.vx - k * local.z
      const accZ = -w0 * w0 * (p.az - toZ) - 2 * p.dyn.damping * w0 * p.vz + k * local.x
      p.vx += accX * dt
      p.vz += accZ * dt
      p.ax = Math.max(-0.8, Math.min(0.8, p.ax + p.vx * dt))
      p.az = Math.max(-0.8, Math.min(0.8, p.az + p.vz * dt))
    }
  }
}

/** Copy a pose onto the model's joints. */
export function applyPose(m: CreatureModel, pose: Pose, a: Animator) {
  const d = m.dims
  const sitDrop = pose.sit * (d.legLen * 0.85 + 0.02 * d.H)
  m.root.position.set(a.x, pose.hop, a.z)
  m.root.rotation.y = a.heading
  // The shadow stays on the ground through a hop, and tightens as it rises.
  m.shadow.position.y = 0.012 - pose.hop
  const k = 1 / (1 + 4 * pose.hop)
  m.shadow.scale.x = m.shadow.userData.w ?? (m.shadow.userData.w = m.shadow.scale.x)
  m.shadow.scale.z = m.shadow.userData.d ?? (m.shadow.userData.d = m.shadow.scale.z)
  m.shadow.scale.x *= k
  m.shadow.scale.z *= k
  const fold = d.legLen > 0.01 ? pose.sit * 1.35 : pose.sit * 0.3
  m.legs.forEach((leg, i) => {
    const sgn = i === 0 ? 1 : -1
    leg.position.y = d.hipY - sitDrop + (i === 0 ? pose.liftL : pose.liftR)
    leg.rotation.x = -sgn * pose.legSwing - fold
  })
  m.torso.position.y = d.hipY - sitDrop + pose.bob
  m.torso.rotation.set(pose.lean, 0, pose.roll)
  const sxz = 1 / Math.sqrt(Math.max(0.5, pose.sy))
  m.torso.scale.set(sxz, pose.sy, sxz)
  m.arms.forEach((arm, i) => {
    const sgn = i === 0 ? 1 : -1
    arm.rotation.set(sgn * pose.armSwing, 0, sgn * Math.max(0.05, d.armSplay + pose.armRaise))
  })
  // There is no head: a look, a nod or a tilt bends the upper body (the neck bone, which the body
  // is skinned to above its neck line), by the share its species takes — a slender sprout turns
  // freely, a heavy pod barely. The face rides on the upper body, so it is never stretched.
  const mob = d.mobility
  m.neck.rotation.set(pose.headPitch * mob, pose.headYaw * mob, pose.headRoll * mob, 'YXZ')
  for (const e of m.eyes) {
    e.scale.set(pose.eyeScale, Math.max(0.05, pose.eyeOpen) * pose.eyeScale, pose.eyeScale)
    // The glint is a highlight on an open eye; on a closed one it was a white dot on the eyelid.
    e.children[1].visible = pose.eyeOpen > 0.35
  }
  m.mouth.scale.set(1 + 0.25 * pose.mouth, 1 + 1.4 * pose.mouth, 1)
}

/**
 * Bend each crown part by its spring angles: every vertex turns about the
 * part's base by the angle × its bend weight, so the base stays put and the
 * tip moves most — a curve, from one rotation per vertex. Normals turn with
 * it, so the lighting follows.
 */
export function writeBends(m: CreatureModel) {
  for (const p of m.parts) {
    const pos = p.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const nor = p.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    const P = pos.array as Float32Array
    const N = nor.array as Float32Array
    const mag = Math.hypot(p.ax, p.az)
    if (mag < 1e-5) {
      P.set(p.base)
      N.set(p.baseNormal)
    } else {
      const kx = p.ax / mag
      const kz = p.az / mag
      for (let i = 0, j = 0; i < p.w.length; i++, j += 3) {
        const phi = mag * p.w[i]
        const c = Math.cos(phi)
        const s = Math.sin(phi)
        rotate(p.base, P, j, kx, kz, c, s)
        rotate(p.baseNormal, N, j, kx, kz, c, s)
      }
    }
    pos.needsUpdate = true
    nor.needsUpdate = true
  }
}

/** Rodrigues' rotation about the unit axis (kx, 0, kz). */
function rotate(src: Float32Array, dst: Float32Array, j: number, kx: number, kz: number, c: number, s: number) {
  const x = src[j]
  const y = src[j + 1]
  const z = src[j + 2]
  const dot = kx * x + kz * z
  // k × v for k = (kx, 0, kz): (0·z − kz·y, kz·x − kx·z, kx·y − 0·x)
  dst[j] = x * c + -kz * y * s + kx * dot * (1 - c)
  dst[j + 1] = y * c + (kz * x - kx * z) * s
  dst[j + 2] = z * c + kx * y * s + kz * dot * (1 - c)
}
