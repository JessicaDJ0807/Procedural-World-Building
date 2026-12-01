#!/usr/bin/env node
// Scouts inhabitant motion without recording: replays a shot (or a whole segmented session) dry —
// the same setup, clicks and ticks as its recording — with every resident logged each frame
// (session.mjs `s.track`), writes the log to final-review/scout/, and prints motion.mjs' review.
//
//   node scripts/capture/scout.mjs F01 a4              a storyboard / R-series take, as recorded
//   node scripts/capture/scout.mjs R11 <take>          a take of the inhabitant session
//
// For a segmented shot every segment is replayed and logged; the log's `seg` field says which.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openPlay } from './session.mjs'
import { SHOTS as STORYBOARD } from './storyboard.mjs'
import { SHOTS as ADDITIONAL } from './additional.mjs'
import { SHOTS as INHABITANTS } from './inhabitants.mjs'
import { analyse, summarise, intervals } from './motion.mjs'

const SHOTS = { ...STORYBOARD, ...ADDITIONAL, ...INHABITANTS }
const ROOT = new URL('../../', import.meta.url).pathname
const OUT = join(ROOT, 'final-review', 'scout')
const args = process.argv.slice(2)
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args.splice(i, 2)[1] : d }
const scale = +opt('scale', 1)
const width = +opt('width', 960), height = +opt('height', 540)
const [id, variant] = args
const shot = SHOTS[id]
if (!shot) throw new Error(`No shot ${id}`)

// Scouting renders small — 960 × 540 at scale 1 — for worlds built in code (checked: the drapers
// town's clips replay its scout exactly). H's world is planted by clicks at projected points and
// must be scouted at the recording's size: --width 1920 --height 1080 --scale 2.
const s = await openPlay({ base: 'http://localhost:5199', fps: 30, scale, gl: 'metal', ...(shot.session ?? {}), width, height, profileDir: undefined, downloads: undefined })
s.dry = true
const t0 = Date.now()
try {
  const take = shot.segments ? {} : shot.takes[variant ?? Object.keys(shot.takes)[0]]
  const ctx = await shot.setup.call(shot, s, take)
  const log = []
  const runs = shot.segments ? shot.segments.map((g) => [g.file, g]) : [[take.file, take]]
  for (const [name, seg] of runs) {
    const frame = seg.frame ?? shot.frame
    const seconds = seg.seconds ?? shot.seconds
    s.track = true
    const part = await s.record(null, seconds, (t, i) => frame.call(shot, s, ctx, t, i, seg))
    s.track = false
    for (const f of part) log.push({ ...f, seg: name })
    if (seg.after) await seg.after.call(shot, s, ctx)
    console.log(`${name}: ${part.length} frames logged (${((Date.now() - t0) / 1000).toFixed(0)} s so far)`)
  }
  mkdirSync(OUT, { recursive: true })
  const file = join(OUT, `${id}${variant ? '_' + variant : ''}.frames.json`)
  writeFileSync(file, JSON.stringify(log) + '\n')
  console.log(`→ ${file}`)
  for (const [name] of runs) {
    const part = log.filter((f) => f.seg === name)
    const all = analyse(part)
    for (const [rid, rows] of Object.entries(all)) {
      const sm = summarise(rows)
      if (!sm.awakeFrames) continue
      console.log(`${name} · resident ${rid}: awake ${sm.awakeFrames}/${sm.frames}, walked ${sm.walked}, flags ${JSON.stringify(sm.flags)}, turns>8° ${sm.softTurns}`)
      for (const g of intervals(rows).slice(0, 12)) console.log(`   ✗ ${g.from}–${g.to}: ${g.flags.join(', ')}`)
      for (const w of sm.windows) console.log(`   ✓ ${w.from.toFixed(2)}–${w.to.toFixed(2)} (${w.seconds} s): walked ${w.walked}, ${w.turns} turns, ${JSON.stringify(w.behaviour)} on ${JSON.stringify(w.on)}`)
    }
  }
} finally {
  // Closing can hang on a browser that is still painting; the log is written by now.
  await Promise.race([s.close(), new Promise((r) => setTimeout(r, 5000))])
  process.exit(0)
}
