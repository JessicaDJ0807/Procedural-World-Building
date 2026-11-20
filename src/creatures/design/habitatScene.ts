import * as THREE from 'three'
import { STEP, applyPose, writeBends, type Animator } from './animate'
import { habitat, ZONE_TONES, type Habitat } from './habitat'
import { HabitatView } from './habitatMesh'
import { GUISE_NAMES, KIND_NAMES, LIFE_NAMES, Life, type GrowthEvent, type Kind, type LifeSettings, type Phase } from './life'
import { RIM } from './look'
import type { CreatureModel } from './model'
import type { ColourSet } from './palettes'
import type { Design } from './params'
import { GLOW, LEAF, MOTE, Particles } from './particles'
import type { Demeanour } from './personality'
import { structureObject, type StructureObject } from './structureMesh'

/**
 * The habitat in the Design Lab's viewport: the garden (habitatMesh.ts), the
 * creatures' life in it (life.ts), what grows where they meet
 * (structureMesh.ts), the effects (particles.ts) and the debug overlays.
 *
 * The viewport owns the models and their animators; this moves them: every
 * fixed step, life decides where each one is and what it is doing, and the
 * animator plays the matching action on the spot (`WalkPath` 'free') — with
 * the pace of a chase, the hops of a tag, the twitch of noticing something,
 * and camouflage's settled posture laid over it.
 */

export type Entry = { design: Design; model: CreatureModel; anim: Animator; dem: Demeanour }

/** What each kind of structure shakes loose at contact. */
const BURST: Record<Kind, { colours: string[]; leaves: number }> = {
  bridge: { colours: ['#f2e2a0', '#d8c46a', '#a9c46c'], leaves: 0.45 },
  arch: { colours: ['#e9e4b8', '#c8d98a', '#8fb064'], leaves: 0.55 },
  pod: { colours: ['#e3dcef', '#f3ecf6', '#c9d4b0'], leaves: 0.15 },
  column: { colours: ['#d9c6a0', '#eadcb6', '#9fb07a'], leaves: 0.3 },
}
const PETALS = ['#ecb3c2', '#f6dfe4', '#f2e3b0']
const POLLEN = ['#f4e6a4', '#efe0b6', '#e2ecb4']
const AFTER = ['#7d9a52', '#a3b866', '#c9b45e', '#8aa86a']

const pulse = (age: number, length: number) => (age >= 0 && age < length ? Math.sin((Math.PI * age) / length) : 0)

export class HabitatScene {
  readonly group = new THREE.Group()
  life: Life
  private h: Habitat
  private view: HabitatView
  private structures = new Map<number, StructureObject>()
  private colours: ColourSet = 'readable'
  readonly particles = new Particles()
  private phases = new Map<number, Phase>()
  private owed = new Map<string, number>()
  private tones: THREE.Color[] = []
  private scratch: Demeanour | null = null
  private tipBuf = Array.from({ length: 16 }, () => new THREE.Vector3())
  // Debug overlays.
  private rings: THREE.LineLoop[] = []
  private ringGeo: THREE.BufferGeometry
  private ringMat = new THREE.LineBasicMaterial({ color: '#f3c7e0', transparent: true, opacity: 0.8, depthTest: false })
  private paths = new THREE.Group()
  private pathMat = new THREE.LineBasicMaterial({ color: '#b8f08a', transparent: true, opacity: 0.9, depthTest: false })
  private marker: THREE.Mesh
  private zoneTone = Object.fromEntries(Object.entries(ZONE_TONES).map(([k, v]) => [k, new THREE.Color(v)])) as Record<string, THREE.Color>

  constructor(seed: number, designs: Design[], colours: ColourSet) {
    this.h = habitat(seed)
    this.view = new HabitatView(this.h)
    this.life = new Life(this.h, designs, seed)
    this.colours = colours
    this.group.add(this.view.group, this.particles.points, this.paths)
    const circle: THREE.Vector3[] = []
    for (let i = 0; i < 48; i++) circle.push(new THREE.Vector3(Math.cos((i / 48) * Math.PI * 2), 0.03, Math.sin((i / 48) * Math.PI * 2)))
    this.ringGeo = new THREE.BufferGeometry().setFromPoints(circle)
    this.marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: '#ff9f6e', depthTest: false }))
    this.marker.renderOrder = 9
    this.marker.visible = false
    this.group.add(this.marker)
  }

  get habitat(): Habitat {
    return this.h
  }

  /** A new garden from a seed: everyone stays; what grew goes. */
  reseed(seed: number) {
    if (seed === this.h.seed) return
    this.group.remove(this.view.group)
    this.view.dispose()
    this.h = habitat(seed)
    this.view = new HabitatView(this.h)
    this.group.add(this.view.group)
    this.life.rehome(this.h)
    this.clearStructures()
    this.particles.clear()
  }

  /** The creatures changed, or the colour set: life keeps its place; structures re-tint. */
  sync(designs: Design[], colours: ColourSet) {
    this.life.sync(designs)
    if (colours !== this.colours) {
      this.colours = colours
      this.clearStructures()
    }
  }

  private clearStructures() {
    for (const o of this.structures.values()) {
      this.group.remove(o.group)
      o.dispose()
    }
    this.structures.clear()
  }

  /** One fixed step of life and of every creature's animation. */
  step(entries: Entry[], s: LifeSettings) {
    this.life.update(STEP, s)
    const life = this.life
    entries.forEach((e, i) => {
      const a = life.agents[i]
      if (!a) return
      const g = a.guise.level
      // At play, a quicker, bouncier walk; hidden, the crown lies flat.
      const dem = (this.scratch = Object.assign(this.scratch ?? ({} as Demeanour), e.dem))
      if (a.pace > 1 && a.speed > 0) {
        dem.tempo = e.dem.tempo * (0.6 + 0.4 * a.pace)
        dem.bounce = e.dem.bounce * 1.35
      }
      dem.crownPerk = e.dem.crownPerk - 0.6 * g
      e.anim.step(STEP, Life.action(a), dem, e.design.traits, 'free', e.model)
      const pose = e.anim.pose
      const H = e.model.dims.H
      const age = life.clock - a.cue.at
      // Noticing: the crown twitches up, the eyes widen. A tag or coming out of hiding: a hop.
      const notice = a.cue.kind === 'notice' ? pulse(age, 0.7) : 0
      pose.perk += 0.6 * notice * Math.abs(Math.sin(age * 30))
      pose.eyeScale *= 1 + 0.18 * notice
      if (a.cue.kind === 'tag') pose.hop += 0.08 * H * pulse(age, 0.35)
      if (a.cue.kind === 'pop') {
        pose.hop += 0.05 * H * pulse(age, 0.3)
        pose.roll += 0.12 * pulse(age, 0.45) * Math.sin(age * 40)
      }
      // Camouflage: settled lower, eyes narrowed, head tucked — partway.
      pose.sy *= 1 - 0.1 * g
      pose.eyeOpen *= 1 - 0.7 * g
      pose.headPitch += 0.2 * g
      // Looking at what it's looking at: the head turns, within reason.
      if (a.focus && a.speed < 0.02) {
        let yaw = Math.atan2(a.focus.x - a.x, a.focus.z - a.z) - a.heading
        yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
        pose.headYaw = Math.max(-0.9, Math.min(0.9, pose.headYaw * 0.3 + yaw))
      }
      e.anim.x = a.x
      e.anim.z = a.z
      e.anim.heading = a.heading
      applyPose(e.model, pose, e.anim)
      e.model.root.updateMatrixWorld(true)
      e.anim.stepCrown(STEP, e.model, dem)
    })
    this.effects(STEP, s)
  }

  /** Once a frame: bends, light, structures, overlays. */
  frame(entries: Entry[], s: LifeSettings, dt: number, pixelsPerUnit: number) {
    const life = this.life
    entries.forEach((e, i) => {
      const a = life.agents[i]
      if (!a) return
      writeBends(e.model)
      const g = a.guise.level
      const tone = (this.tones[i] ??= new THREE.Color().copy(this.zoneTone.meadow))
      tone.lerp(this.zoneTone[a.guise.zone], Math.min(1, dt * 2))
      e.model.look.tone.value.copy(tone)
      // Never the whole way: 55% of the ground at most, 30% with contrast assist.
      e.model.look.camo.value = g * (s.contrast ? 0.3 : 0.55)
      e.model.look.rim.value = (s.contrast ? RIM.assist : RIM.normal) * (1 - 0.85 * g)
      const sm = e.model.shadow.material as THREE.MeshBasicMaterial
      sm.opacity = (s.contrast ? 0.6 : 0.42) * (1 - 0.3 * g)
    })
    // Structures follow life's list.
    const alive = new Set<number>()
    for (const st of life.structures) {
      alive.add(st.id)
      let o = this.structures.get(st.id)
      if (!o) {
        o = structureObject(st, this.colours)
        this.structures.set(st.id, o)
        this.group.add(o.group)
      }
      o.grow(st.grown, st.settled)
    }
    for (const [id, o] of this.structures) {
      if (alive.has(id)) continue
      this.group.remove(o.group)
      o.dispose()
      this.structures.delete(id)
    }
    this.particles.scale = pixelsPerUnit
    this.overlays(s)
  }

  private owe(key: string, rate: number, dt: number) {
    const v = (this.owed.get(key) ?? 0) + rate * dt
    const n = Math.floor(v)
    this.owed.set(key, v - n)
    return n
  }

  /** The growth events' effects, by phase: anticipation's pollen, contact's burst, emergence's tips, the aftermath's leaves. */
  private effects(dt: number, s: LifeSettings) {
    const p = this.particles
    const on = s.particles && s.effects > 0
    const k = s.effects
    for (const e of this.life.events) {
      const st = e.structure
      const was = this.phases.get(e.id)
      if (was !== e.phase) {
        this.phases.set(e.id, e.phase)
        if (on && e.phase === 'contact') this.burst(e, k)
        if (on && e.phase === 'aftermath') {
          for (let j = 0; j < Math.round(18 * k); j++) {
            const t = p.rand()
            const x = st.a.x + (st.b.x - st.a.x) * t + (p.rand() - 0.5) * 0.4
            const z = st.a.z + (st.b.z - st.a.z) * t + (p.rand() - 0.5) * 0.4
            p.emit(x, 0.9 + p.rand() * 0.8, z, (p.rand() - 0.5) * 0.4, -0.15, (p.rand() - 0.5) * 0.4, p.pick(AFTER), LEAF, 0.13 + p.rand() * 0.06, 0.12, 2.2 + p.rand(), -0.35, 2.2)
          }
        }
      }
      if (!on) continue
      if (e.phase === 'anticipation') {
        for (let j = this.owe(`a${e.id}`, 18 * k, dt); j > 0; j--) {
          const r = 0.6 * Math.sqrt(p.rand())
          const t = p.rand() * Math.PI * 2
          p.emit(st.mid.x + Math.cos(t) * r, 0.05 + p.rand() * 0.3, st.mid.z + Math.sin(t) * r, (p.rand() - 0.5) * 0.08, 0.3 + p.rand() * 0.25, (p.rand() - 0.5) * 0.08, p.pick(POLLEN), MOTE, 0.05 + p.rand() * 0.04, 0.02, 1.5 + p.rand(), 0, 0.3)
        }
        if (this.owe(`g${e.id}`, 1.3 * Math.min(1, k), dt) > 0) p.emit(st.mid.x, 0.15, st.mid.z, 0, 0, 0, '#fff2b8', GLOW, 0.4, 1.4, 1.1, 0, 0, 0.55)
      }
      if (e.phase === 'emergence') {
        const o = this.structures.get(st.id)
        if (!o) continue
        const n = o.tips(st.grown, this.tipBuf)
        for (let j = this.owe(`t${e.id}`, 14 * k, dt); j > 0 && n > 0; j--) {
          const tip = this.tipBuf[Math.floor(p.rand() * n)]
          p.emit(tip.x, tip.y, tip.z, (p.rand() - 0.5) * 0.25, 0.15 + p.rand() * 0.25, (p.rand() - 0.5) * 0.25, p.pick(POLLEN), MOTE, 0.05, 0.015, 0.8 + p.rand() * 0.5, 0, 0.6, 0.95)
        }
      }
    }
    for (const id of this.phases.keys()) if (!this.life.events.some((e) => e.id === id)) this.phases.delete(id)
    p.step(dt)
  }

  private burst(e: GrowthEvent, k: number) {
    const p = this.particles
    const st = e.structure
    const kind = BURST[st.kind]
    const shared = e.flavour === 'shared'
    const n = Math.round(42 * k * (shared ? 1.4 : 1))
    for (let j = 0; j < n; j++) {
      const leaf = p.rand() < kind.leaves
      const a = p.rand() * Math.PI * 2
      const up = 0.6 + p.rand() * 1.2
      const out = leaf ? 0.5 + p.rand() * 0.8 : 0.6 + p.rand() * 1.2
      p.emit(st.mid.x, 0.15, st.mid.z, Math.cos(a) * out, up, Math.sin(a) * out, p.pick(kind.colours), leaf ? LEAF : MOTE, leaf ? 0.14 + p.rand() * 0.08 : 0.05 + p.rand() * 0.04, leaf ? 0.12 : 0.025, 1.3 + p.rand() * 1.3, leaf ? -0.6 : -0.25, leaf ? 1.6 : 1.2)
    }
    // Two who had been playing: petals too, and a larger glow.
    if (shared) {
      for (let j = 0; j < Math.round(18 * k); j++) {
        const a = p.rand() * Math.PI * 2
        p.emit(st.mid.x, 0.2, st.mid.z, Math.cos(a) * (0.4 + p.rand() * 0.7), 0.6 + p.rand(), Math.sin(a) * (0.4 + p.rand() * 0.7), p.pick(PETALS), LEAF, 0.12 + p.rand() * 0.05, 0.11, 1.8 + p.rand(), -0.4, 1.6)
      }
    }
    const g = shared ? 1.4 : 1
    p.emit(st.mid.x, 0.2, st.mid.z, 0, 0, 0, '#fff0b0', GLOW, 0.5 * g, 2.2 * g, 1.4, 0, 0, Math.min(1, k))
    p.emit(st.mid.x, 0.2, st.mid.z, 0, 0, 0, '#f4ffd0', GLOW, 0.3 * g, 1.2 * g, 1, 0, 0, 0.9 * Math.min(1, k))
  }

  private overlays(s: LifeSettings) {
    const life = this.life
    // Detection: a ring round each, as far as it notices another.
    while (this.rings.length < life.agents.length) {
      const l = new THREE.LineLoop(this.ringGeo, this.ringMat)
      l.renderOrder = 8
      this.rings.push(l)
      this.group.add(l)
    }
    this.rings.forEach((l, i) => {
      const a = life.agents[i]
      l.visible = !!a && s.detection
      if (a) {
        l.position.set(a.x, 0, a.z)
        l.scale.setScalar(s.radius)
      }
    })
    // Growth: the paths each structure grows along, and the contact point.
    this.paths.visible = s.growthDebug
    this.marker.visible = false
    if (s.growthDebug) {
      for (const c of this.paths.children) (c as THREE.Line).geometry.dispose()
      this.paths.clear()
      for (const e of life.events) {
        const o = this.structures.get(e.structure.id)
        if (o) for (const pts of o.curves) this.paths.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), this.pathMat))
        this.marker.visible = true
        this.marker.position.set(e.structure.mid.x, 0.2 + 0.05 * Math.sin(life.clock * 6), e.structure.mid.z)
      }
      for (const c of this.paths.children) c.renderOrder = 8
    }
  }

  /** Label text for each creature (state and camouflage) and for each growth event, with where to put it. */
  labels(entries: Entry[], s: LifeSettings): { key: string; text: string; at: THREE.Vector3; kind: 'creature' | 'event' }[] {
    const out: { key: string; text: string; at: THREE.Vector3; kind: 'creature' | 'event' }[] = []
    entries.forEach((e, i) => {
      const a = this.life.agents[i]
      if (!a) return
      let text = e.design.name
      if (s.labels) {
        const partner = a.partner >= 0 ? ` · ${this.life.agents[a.partner]?.name ?? ''}` : ''
        text += ` — ${LIFE_NAMES[a.state]}${partner}${a.guise.state !== 'normal' ? ` · ${GUISE_NAMES[a.guise.state]}` : ''}`
      }
      out.push({ key: `c${i}`, text, at: new THREE.Vector3(a.x, 0, a.z + 0.35), kind: 'creature' })
    })
    if (s.growthDebug) {
      for (const ev of this.life.events) out.push({ key: `e${ev.id}`, text: `${ev.phase[0].toUpperCase()}${ev.phase.slice(1)} · ${KIND_NAMES[ev.structure.kind]}${ev.flavour === 'shared' ? ' · after playing' : ''}`, at: new THREE.Vector3(ev.structure.mid.x, 2.1, ev.structure.mid.z), kind: 'event' })
    }
    return out
  }

  /** Every mesh of the garden and what grew: what the readability views wash out. */
  get worldMeshes(): THREE.Object3D[] {
    return [this.view.group, ...[...this.structures.values()].map((o) => o.group)]
  }

  dispose() {
    this.view.dispose()
    this.clearStructures()
    this.particles.dispose()
    this.ringGeo.dispose()
    this.ringMat.dispose()
    for (const c of this.paths.children) (c as THREE.Line).geometry.dispose()
    this.pathMat.dispose()
    this.marker.geometry.dispose()
    ;(this.marker.material as THREE.Material).dispose()
  }
}
