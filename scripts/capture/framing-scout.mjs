#!/usr/bin/env node
// Framing scout: runs a scouting world (inhabitants.mjs' W takes, or WH) to each candidate window
// and photographs the resident there from eight bearings, a contact sheet per window — which side
// is open, what is in the way, what the resident looks like doing what it is doing. Each photo
// ticks one frame, so later windows run a few frames late; good enough for choosing a framing,
// never used for the clip itself.
//
//   node scripts/capture/framing-scout.mjs W drapers 3@84:2.2 3@27:2 …     resident@seconds[:distance]
//   node scripts/capture/framing-scout.mjs WH - 2@1:2 3+4@62:2.5
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { openPlay } from './session.mjs'
import { aim } from './camera.mjs'
import { SHOTS } from './inhabitants.mjs'

const ROOT = new URL('../../', import.meta.url).pathname
const OUT = join(ROOT, 'final-review', 'scout', 'framing')
// --full: photograph at the recording's own size (1920 × 1080 at scale 2). Needed for H's world:
// its playthrough plants by clicking projected points, and at 960 × 540 a click can land on the
// next cell — another world grows (measured: R01's explore had the wrong residents on the bridge).
const argv = process.argv.slice(2)
const full = argv.includes('--full') ? (argv.splice(argv.indexOf('--full'), 1), true) : false
const [id, variant, ...wants] = argv
const shot = SHOTS[id]
const s = await openPlay({ base: 'http://localhost:5199', fps: 30, scale: full ? 2 : 1, gl: 'metal', ...(shot.session ?? {}), width: full ? 1920 : 960, height: full ? 1080 : 540, profileDir: undefined, downloads: undefined })
s.dry = true
try {
  const ctx = await shot.setup.call(shot, s, shot.segments ? {} : shot.takes[variant])
  if (shot.segments) for (const seg of shot.segments.slice(0, -1)) {
    await s.record(null, seg.seconds, (t, i) => seg.frame.call(shot, s, ctx, t, i, seg))
    if (seg.after) await seg.after.call(shot, s, ctx)
  }
  let frame = 0
  mkdirSync(OUT, { recursive: true })
  for (const w of wants) {
    const [who, rest] = w.split('@')
    const [at, dist = '2.2'] = rest.split(':')
    const ids = who.split('+').map(Number)
    const target = Math.round(+at * 30)
    await s.record(null, (target - frame) / 30, null)
    frame = target
    const pos = await s.eval(`(() => { const L = window.__inhabitants.agents.filter((a) => ${JSON.stringify(ids)}.includes(a.id)).map((a) => [0, 1, 2].map((j) => (a.pos[j] + a.offset[j] + a.exit[j] + a.up[j] * a.stand) / 3)); return [0, 1, 2].map((j) => L.reduce((m, p) => m + p[j], 0) / L.length) })()`)
    const name = `${id}${variant && variant !== '-' ? '_' + variant : ''}_${who}@${at}`
    const tmp = join(OUT, `_tmp_${name}`)
    rmSync(tmp, { recursive: true, force: true })
    mkdirSync(tmp, { recursive: true })
    for (let k = 0; k < 8; k++) {
      await s.camera(aim([pos[0], pos[1] + 0.08, pos[2]], { bearing: k * 45, elevation: 16, distance: +dist }))
      await s.advance(1)
      frame++
      await s.shot(null, join(tmp, `${k}.png`))
    }
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', join(tmp, '%d.png'), '-vf', 'scale=480:-1,tile=4x2', '-frames:v', '1', join(OUT, `${name}.jpg`)])
    rmSync(tmp, { recursive: true, force: true })
    console.log(`${name}: resident(s) at ${pos.map((v) => v.toFixed(2)).join(', ')} → ${join(OUT, name + '.jpg')}  (tiles left→right, top→bottom: bearings 0, 45 … 315°)`)
  }
} finally {
  await Promise.race([s.close(), new Promise((r) => setTimeout(r, 5000))])
  process.exit(0)
}
