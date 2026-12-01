#!/usr/bin/env node
// The inhabitant motion review: reads a clip's frame log (or a scout's) with each resident's state
// per frame (session.mjs, `s.track`) and finds what reads on screen as a glitch, from the same
// numbers inhabitantMesh.ts draws the body from. Measured, not judged from stills.
//
//   node scripts/capture/motion.mjs <frames.json> [--from 2.5 --to 12] [--id 4]
//
// Per resident and frame:
//   turn   the heading's change (°): agent.ts sets it to the direction of the cell being walked to,
//          unsmoothed, so every corner of a path is a one-frame snap. A single change of direction
//          reads as walking; flagged are an about-face (> 60°) and a wobble: a turn > 8° undone by
//          an opposite one within a second — the zig-zag of a diagonal route on the cell grid.
//   tilt   the surface up's change (°): blended across each cell step (agent.ts `move`), so a wall to
//          a roof turns over ~10 frames; a flip back within a second is the "shaking" at an edge.
//   nudge  the second difference of the drawn offset (space.ts' body spacing and solid exit, plus the
//          stand height): the body shoved off its path. Measured over the four town scouts while
//          walking: median 0.0002, 99th percentile 0.10–0.33 (simulation units). Flagged above 0.03
//          (0.01 town units: about 7% of the body's height in one frame).
//   snap   the path position jumping (more than twice a frame's walk).
//   bounce a cell returned to within a second (A → B → A): back-and-forth between neighbours.
//   stuck  "on its way" yet under 0.12 units in 2 s.
//   gone   awake but off the graph: inhabitantMesh.ts doesn't draw it.
import { readFileSync } from 'node:fs'

export const LIMITS = { turn: 60, turnSoft: 8, wobble: 1.0, tilt: 14, nudge: 0.03, snap: 0.05, bounce: 1.0, stuck: 0.12 }
const WALK_FRAME = 0.75 / 30

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a) => Math.hypot(a[0], a[1], a[2])
const norm = (a) => { const l = len(a) || 1; return sc(a, 1 / l) }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const ang = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180) / Math.PI
const MOVING = new Set(['exploring', 'travelling', 'discovering', 'wandering', 'returning', 'fleeing'])

/** What the mesh draws (inhabitantMesh.ts): up, forward laid on the surface, and the drawn offset. */
function pose(a) {
  const up = norm(a.u)
  let f = sub(a.h, sc(up, dot(a.h, up)))
  if (len(f) < 1e-6) f = [0, 0, 1]
  const nudge = add(add(a.o, a.e), sc(up, a.s))
  return { up, fwd: norm(f), path: a.p, nudge, drawn: add(a.p, nudge) }
}

/** Per resident: frame metrics and flags. `frames`: the log, each entry with `agents`. */
export function analyse(frames, { fps = 30 } = {}) {
  const ids = [...new Set(frames.flatMap((f) => (f.agents ?? []).map((a) => a.id)))]
  const out = {}
  for (const id of ids) {
    const rows = []
    let prev = null, prev2 = null
    const cells = []
    for (const f of frames) {
      const a = (f.agents ?? []).find((x) => x.id === id)
      if (!a) { rows.push(null); prev = prev2 = null; continue }
      const awake = a.life === 'awake'
      const drawn = a.c >= 0 || a.b === 'stranded' || a.fallen || !awake
      const p = pose(a)
      const r = { i: f.i, t: f.t, step: f.step, b: a.b, goal: a.goal, life: a.life, cell: a.c, kind: a.kind, st: a.st, mass: a.mass, up: p.up, pos: p.drawn, flags: [] }
      if (awake && !drawn) r.flags.push('gone')
      if (prev && prev.awake && awake) {
        r.turn = ang(p.fwd, prev.p.fwd)
        r.tilt = ang(p.up, prev.p.up)
        // Signed turn about up: a left-right-left wobble alternates in sign.
        r.turnSign = Math.sign(dot(cross(prev.p.fwd, p.fwd), p.up)) * r.turn
        r.dp = len(sub(p.path, prev.p.path))
        if (prev2 && prev2.awake) r.nudge = len(add(sub(p.nudge, sc(prev.p.nudge, 2)), prev2.p.nudge))
        if (r.turn > LIMITS.turn) r.flags.push('turn')
        if (r.tilt > LIMITS.tilt) r.flags.push('tilt')
        if ((r.nudge ?? 0) > LIMITS.nudge) r.flags.push('nudge')
        if (r.dp > Math.max(LIMITS.snap, 2 * WALK_FRAME)) r.flags.push('snap')
      }
      if (awake && a.c >= 0) {
        // Bounce: back on a cell left less than a second ago, having been elsewhere in between.
        const last = cells.at(-1)
        if (!last || last.c !== a.c) {
          const back = cells.findLast((x) => x.c === a.c)
          if (back && f.t - back.t < LIMITS.bounce) r.flags.push('bounce')
          cells.push({ c: a.c, t: f.t })
        }
      }
      rows.push(r)
      prev2 = prev
      prev = { awake, p }
    }
    // Stuck: under way, yet hardly moved over 2 s.
    const W = 2 * fps
    for (let k = W; k < rows.length; k++) {
      const r = rows[k], q = rows[k - W]
      if (r && q && r.life === 'awake' && MOVING.has(r.b) && MOVING.has(q.b) && len(sub(r.pos, q.pos)) < LIMITS.stuck) r.flags.push('stuck')
    }
    // Surface flip-flop: the up turning one way then back, within a second (an edge walked along).
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k]
      if (!r || !(r.tilt > 2)) continue
      for (let j = k + 1; j < Math.min(rows.length, k + fps); j++) {
        const q = rows[j]
        if (!q || !(q.tilt > 2)) continue
        // The up at j moving back toward where it was before k.
        const before = rows[k - 1]?.up
        if (before && ang(q.up, before) < ang(rows[j - 1].up, before) - 2 && ang(rows[j - 1].up, before) > 10) { q.flags.push('flipflop'); break }
      }
    }
    // Wobble: a turn undone by an opposite one within a second.
    for (let k = 0; k < rows.length; k++) {
      const r = rows[k]
      if (!r || !(Math.abs(r.turnSign ?? 0) > LIMITS.turnSoft)) continue
      for (let j = k + 1; j < Math.min(rows.length, k + LIMITS.wobble * fps); j++) {
        const q = rows[j]
        if (!q) break
        if (Math.abs(q.turnSign ?? 0) > LIMITS.turnSoft) {
          if (Math.sign(q.turnSign) !== Math.sign(r.turnSign)) { r.flags.push('wobble'); q.flags.push('wobble') }
          break
        }
      }
    }
    out[id] = rows
  }
  return out
}

/** Summary of one resident over [from, to): counts, worst values, and its clean windows. */
export function summarise(rows, { from = 0, to = Infinity, fps = 30, minClean = 6 } = {}) {
  const span = rows.filter((r) => r && r.t >= from && r.t < to)
  const count = {}
  for (const r of span) for (const f of r.flags) count[f] = (count[f] ?? 0) + 1
  const awake = span.filter((r) => r.life === 'awake')
  const softTurns = awake.filter((r) => (r.turn ?? 0) > LIMITS.turnSoft).length
  const walked = awake.reduce((m, r) => m + (r.dp ?? 0), 0)
  const max = (k) => Math.max(0, ...awake.map((r) => r[k] ?? 0))
  // A clean window: awake, drawn, no flag at all. Turns between 8° and 30° are counted, not fatal.
  const windows = []
  let start = null
  const close = (end) => {
    if (start === null) return
    const w = span.filter((r) => r.t >= start.t && r.t <= end.t)
    const d = (end.t - start.t) + 1 / fps
    if (d >= minClean) windows.push(describeWindow(w, d))
    start = null
  }
  for (let k = 0; k < span.length; k++) {
    const r = span[k]
    const ok = r.life === 'awake' && !r.flags.length
    if (ok && start === null) start = r
    if (!ok) close(span[k - 1] ?? r)
  }
  if (span.length) close(span.at(-1))
  return { frames: span.length, awakeFrames: awake.length, flags: count, softTurns, walked: +walked.toFixed(2), maxTurn: +max('turn').toFixed(1), maxTilt: +max('tilt').toFixed(1), maxNudge: +max('nudge').toFixed(4), windows }
}

function describeWindow(w, d) {
  const beh = {}
  for (const r of w) beh[r.b] = (beh[r.b] ?? 0) + 1
  const kinds = {}
  for (const r of w) {
    const where = r.kind ? r.kind : r.up[1] > 0.7 ? 'roof' : r.up[1] < -0.3 ? 'under' : 'wall'
    kinds[where] = (kinds[where] ?? 0) + 1
  }
  const pct = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round((100 * v) / w.length)]))
  const walked = w.reduce((m, r) => m + (r.dp ?? 0), 0)
  const turns = w.filter((r) => (r.turn ?? 0) > LIMITS.turnSoft).length
  return { from: w[0].t, to: +(w[0].t + d).toFixed(3), seconds: +d.toFixed(2), steps: [w[0].step, w.at(-1).step], walked: +walked.toFixed(2), turns, turnsPer10s: +((turns * 10) / d).toFixed(1), behaviour: pct(beh), on: pct(kinds), start: w[0].pos.map((v) => +v.toFixed(2)), end: w.at(-1).pos.map((v) => +v.toFixed(2)) }
}

/**
 * Where a point (town units) falls in the frame, from the pose the frame log recorded: Play's
 * camera is a 32° (vertical) perspective at 16:9, looking from `position` at `target`. Returns
 * [x, y] as fractions of the frame (0–1 inside it) and the distance, or null behind the camera.
 */
export function project(pose, p, fov = 32, aspect = 16 / 9) {
  const f = norm(sub(pose.target, pose.position))
  const r = norm(cross(f, [0, 1, 0]))
  const u = cross(r, f)
  const d = sub(p, pose.position)
  const z = dot(d, f)
  if (z <= 0.05) return null
  const t = Math.tan(((fov / 2) * Math.PI) / 180)
  return { x: 0.5 + dot(d, r) / (z * t * aspect) / 2, y: 0.5 - dot(d, u) / (z * t) / 2, z }
}
/**
 * Whether resident row `r` shows in the frame of log entry `f` (with a margin, fractions). The body
 * counts as a sphere (0.12 town units, about its size), not a point: R11's close-up take 1 had a
 * resident walk past the lens, its centre just outside the frame and its body filling it.
 */
export function inFrame(f, r, margin = 0) {
  if (!f?.pose || !r) return null
  const c = r.pos.map((v) => v / 3)
  const q = project(f.pose, [c[0], c[1] + 0.06, c[2]])
  if (!q) return Math.hypot(...sub(c, f.pose.position)) < 0.3
  const rad = 0.12 / (q.z * Math.tan((16 * Math.PI) / 180)) / 2
  const m = margin + rad
  return q.x > -m && q.x < 1 + m && q.y > -m * (16 / 9) && q.y < 1 + m * (16 / 9)
}

/** Flagged intervals (merged within 0.3 s) — the "glitches between" list for a handoff. */
export function intervals(rows, { from = 0, to = Infinity } = {}) {
  const out = []
  for (const r of rows) {
    if (!r || r.t < from || r.t >= to || !r.flags.length) continue
    const last = out.at(-1)
    if (last && r.t - last.to <= 0.3) { last.to = r.t; for (const f of r.flags) last.flags.add(f) }
    else out.push({ from: r.t, to: r.t, flags: new Set(r.flags) })
  }
  return out.map((x) => ({ from: +x.from.toFixed(2), to: +x.to.toFixed(2), flags: [...x.flags] }))
}

/**
 * The replay check: a recorded clip's resident log against the scout's from `at` (scout seconds,
 * of segment `seg` if the scout was segmented). The largest difference in any resident's position
 * (simulation units) and the first frame that differs — 0 means the clip is the scouted motion.
 */
export function replayCheck(clip, scout, at, seg = null) {
  const base = seg ? scout.filter((f) => f.seg === seg) : scout
  const k0 = Math.round(at * 30)
  let worst = 0, first = null
  for (const f of clip) {
    const g = base[k0 + f.i]
    if (!g || !f.agents) continue
    for (const a of f.agents) {
      const b = g.agents?.find((x) => x.id === a.id)
      if (!b) { worst = Infinity; first ??= f.i; continue }
      const d = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2])
      if (d > 1e-3) first ??= f.i
      worst = Math.max(worst, d)
    }
  }
  return { frames: clip.length, worst: +worst.toFixed(4), firstDifference: first }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  // node motion.mjs <frames.json> [--from s --to s] [--id n] [--min 6]   one log, in detail
  // node motion.mjs --rank <logs…> [--min 6]                            every clean window, most walking first
  const args = process.argv.slice(2)
  const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? +args.splice(i, 2)[1] : d }
  const flag = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? (args.splice(i, 1), true) : false }
  const from = opt('from', 0), to = opt('to', Infinity), only = opt('id', null), minClean = opt('min', 6)
  const rank = flag('rank')
  const check = args.indexOf('--check')
  if (check >= 0) {
    // node motion.mjs --check <clip.frames.json> <scout.frames.json> <at> [seg]
    const [clipFile, scoutFile, at, seg] = args.slice(check + 1)
    const r = replayCheck(JSON.parse(readFileSync(clipFile, 'utf8')), JSON.parse(readFileSync(scoutFile, 'utf8')), +at, seg)
    console.log(`${clipFile.split('/').pop()} vs ${scoutFile.split('/').pop()} @ ${at}: ${r.frames} frames, worst position difference ${r.worst}${r.firstDifference !== null ? `, first at frame ${r.firstDifference}` : ' — identical'}`)
    process.exit(0)
  }
  const found = []
  for (const file of args) {
    const frames = JSON.parse(readFileSync(file, 'utf8'))
    // A scout of a segmented session logs each segment from t = 0: reviewed one segment at a time.
    const segs = [...new Set(frames.map((f) => f.seg ?? ''))]
    for (const seg of segs) {
      const part = frames.filter((f) => (f.seg ?? '') === seg)
      for (const [id, rows] of Object.entries(analyse(part))) {
        if (only !== null && +id !== only) continue
        const s = summarise(rows, { from, to, minClean })
        if (!s.awakeFrames) continue
        if (rank) { for (const w of s.windows) found.push({ file: file.split('/').pop(), seg, id, ...w }); continue }
        console.log(`${seg ? seg + ' · ' : ''}resident ${id}: ${s.awakeFrames}/${s.frames} frames awake, walked ${s.walked}, flags ${JSON.stringify(s.flags)}, turns>8° ${s.softTurns}, max turn ${s.maxTurn}° tilt ${s.maxTilt}° nudge ${s.maxNudge}`)
        for (const g of intervals(rows, { from, to })) {
          // With camera poses in the log (a recorded clip), say whether the resident was in frame.
          const seen = part.filter((f) => f.t >= g.from - 1e-6 && f.t <= g.to + 1e-6).map((f) => inFrame(f, rows[part.indexOf(f)], 0.02))
          const vis = seen.some((v) => v === null) ? '' : seen.some(Boolean) ? ' — IN FRAME' : ' — off screen'
          console.log(`   ✗ ${g.from}–${g.to} s: ${g.flags.join(', ')}${vis}`)
        }
        for (const w of s.windows) console.log(`   ✓ ${w.from.toFixed(2)}–${w.to.toFixed(2)} s (${w.seconds} s, steps ${w.steps.join('–')}): walked ${w.walked}, ${w.turns} turns, ${JSON.stringify(w.behaviour)} on ${JSON.stringify(w.on)}`)
      }
    }
  }
  if (rank) {
    found.sort((a, b) => b.walked - a.walked)
    for (const w of found) console.log(`${w.file}${w.seg ? ' ' + w.seg : ''} #${w.id} ${w.from.toFixed(2)}–${w.to.toFixed(2)} (${w.seconds} s, steps ${w.steps.join('–')}): walked ${w.walked}, ${w.turns} turns, ${JSON.stringify(w.behaviour)} on ${JSON.stringify(w.on)}`)
  }
}
