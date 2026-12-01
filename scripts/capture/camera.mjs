// Camera paths for capture: pure functions of time, evaluated once per video frame, so a shot is
// the same every take. A pose is { position: [x, y, z], target: [x, y, z] } in Play's scene units
// (one town block is 3 growth units; BuildViewport's camera). Nothing here touches the page.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// ---------------------------------------------------------------- easing

export const ease = {
  linear: (u) => u,
  /** Zero velocity and acceleration at both ends: no visible start or stop. */
  smoother: (u) => u * u * u * (u * (u * 6 - 15) + 10),
  inOutSine: (u) => 0.5 - 0.5 * Math.cos(Math.PI * u),
  inOutCubic: (u) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2),
}

const clamp01 = (u) => Math.max(0, Math.min(1, u))
const lerp = (a, b, u) => a + (b - a) * u
const lerp3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s]

// ---------------------------------------------------------------- framings

/**
 * A pose from a target, a horizontal bearing (degrees, 0 = +z, 90 = +x), an elevation above the
 * horizon (degrees) and a distance: the one parameterisation the named views below share.
 */
export function aim(target, { bearing = 45, elevation = 35, distance = 20 } = {}) {
  const b = (bearing * Math.PI) / 180
  const e = (elevation * Math.PI) / 180
  const h = Math.cos(e) * distance
  return { target: [...target], position: [target[0] + Math.sin(b) * h, target[1] + Math.sin(e) * distance, target[2] + Math.cos(b) * h] }
}

/** Isometric: 45° round, about 35° down (BuildViewport's own iso is 0.62 / 0.55 / 0.62, i.e. 32°). */
export const isometric = (target, distance = 20, bearing = 45) => aim(target, { bearing, elevation: 35.3, distance })
/** Straight down, a hair off the pole so OrbitControls keeps its up vector. */
export const topDown = (target, distance = 24) => ({ target: [...target], position: [target[0], target[1] + distance, target[2] + 0.03] })
/** Low and looking slightly up the buildings: the cinematic angle. */
export const lowAngle = (target, distance = 16, bearing = 30, elevation = 9) => aim(target, { bearing, elevation, distance })
/** Close-up: from `distance` off a surface along its normal, a little above. */
export const closeUp = (target, normal = [0, 0, 1], distance = 2.4, lift = 0.35) => ({
  target: [...target],
  position: add(add(target, scale(normal, distance)), [0, lift, 0]),
})

// ---------------------------------------------------------------- moves (time → pose)

/** Holds one pose. */
export const fixed = (pose) => () => pose

/** From `a` to `b` over [t0, t1] seconds, eased; held before and after. Position and target together. */
export const move = (a, b, t0, t1, e = ease.smoother) => (t) => {
  const u = e(clamp01((t - t0) / (t1 - t0)))
  return { position: lerp3(a.position, b.position, u), target: lerp3(a.target, b.target, u) }
}

/**
 * The rig turned about a vertical axis through `pivot` (default the pose's target) by `degrees`
 * over [t0, t1]: distance, height and tilt kept, as the app's own turntable does. Eased at both
 * ends, so the turn starts and stops without a jolt; `e = ease.linear` for a constant rate.
 */
export const orbit = (pose, degrees, t0, t1, { pivot = pose.target, e = ease.inOutSine } = {}) => (t) => {
  const a = (degrees * Math.PI) / 180 * e(clamp01((t - t0) / (t1 - t0)))
  const turn = (p) => {
    const d = sub(p, pivot)
    return [pivot[0] + d[0] * Math.cos(a) + d[2] * Math.sin(a), p[1], pivot[2] - d[0] * Math.sin(a) + d[2] * Math.cos(a)]
  }
  return { position: turn(pose.position), target: turn(pose.target) }
}

/** Along the line to the target, to `factor` × the distance (0.6 = in, 1.5 = out), over [t0, t1]. */
export const dolly = (pose, factor, t0, t1, e = ease.smoother) => (t) => {
  const u = e(clamp01((t - t0) / (t1 - t0)))
  const off = sub(pose.position, pose.target)
  return { target: [...pose.target], position: add(pose.target, scale(off, lerp(1, factor, u))) }
}

/** Moves in sequence: each `[until, path]` is used up to `until` seconds; the last runs on. */
export const sequence = (...parts) => (t) => {
  for (const [until, path] of parts) if (t < until) return path(t)
  return parts[parts.length - 1][1](t)
}

/** Several moves added together: `base` and a drift on top (target and position offsets). */
export const drift = (path, offset, t0, t1, e = ease.inOutSine) => (t) => {
  const p = path(t)
  const u = e(clamp01((t - t0) / (t1 - t0)))
  return { position: add(p.position, scale(offset, u)), target: add(p.target, scale(offset, u)) }
}

// ---------------------------------------------------------------- saved framings

const FRAMINGS = fileURLToPath(new URL('./framings.json', import.meta.url))

/** The framings saved so far (scripts/capture/framings.json, tracked: they define the shots). */
export function framings() {
  return existsSync(FRAMINGS) ? JSON.parse(readFileSync(FRAMINGS, 'utf8')) : {}
}
export function loadFraming(name) {
  const f = framings()[name]
  if (!f) throw new Error(`No framing “${name}” in scripts/capture/framings.json`)
  return f
}
export function saveFraming(name, pose) {
  const all = framings()
  const r = (v) => v.map((x) => Math.round(x * 1000) / 1000)
  all[name] = { position: r(pose.position), target: r(pose.target) }
  writeFileSync(FRAMINGS, JSON.stringify(all, null, 2) + '\n')
}
