#!/usr/bin/env node
// Captures pilot clips from Play, frame by frame.
//
//   node scripts/capture/run.mjs P01                 every take of P01
//   node scripts/capture/run.mjs P04 clean           one take
//   node scripts/capture/run.mjs all                 the five pilots
//   options: --scale 2 (default; 1 for native) · --gl metal|swiftshader · --base http://localhost:5199
//
// Output goes to final-review/ (git-ignored): the MP4, three preview frames and a JSON sidecar per
// take; a contact sheet per take in previews/; the manifest and the gallery rebuilt after each run.
// A take is never overwritten: each run of a variant is the next take number.
import { spawn, execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { openPlay } from './session.mjs'
import { SHOTS as PILOTS } from './shots.mjs'
import { SHOTS as STORYBOARD } from './storyboard.mjs'
import { SHOTS as ADDITIONAL } from './additional.mjs'
import { SHOTS as INHABITANTS } from './inhabitants.mjs'
import { buildAdditional } from './additional-manifest.mjs'

const SHOTS = { ...PILOTS, ...STORYBOARD, ...ADDITIONAL, ...INHABITANTS }
import { validate } from './validate.mjs'
import { buildGallery } from './gallery.mjs'

const ROOT = new URL('../../', import.meta.url).pathname
const OUT = join(ROOT, 'final-review')
const FPS = 30

const args = process.argv.slice(2)
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`)
  return i >= 0 ? args.splice(i, 2)[1] : d
}
const scale = +opt('scale', 2)
const gl = opt('gl', 'metal')
const base = opt('base', 'http://localhost:5199')
// --from <segment>: for a shot recorded as consecutive segments, replay the ones before it dry —
// the same clicks and ticks, no screenshots, no file — and record from it. A retake of a late
// segment (H07 after a whole playthrough) without re-recording, or re-numbering, the earlier ones.
const from = opt('from', null)
// --still: set each take up and save its first frame only (final-review/stills/): framing checks
// before spending minutes on a render.
const still = args.includes('--still') ? (args.splice(args.indexOf('--still'), 1), true) : false
const [which = 'all', ...variants] = args
// `all` = the pilots; a comma list runs several shots in one process (e.g. B01,B02,C01).
const ids = which === 'all' ? Object.keys(PILOTS) : which.split(',').map((x) => x.trim())

async function devServer() {
  try {
    await fetch(`${base}/play`)
    return null
  } catch {
    const port = new URL(base).port
    console.log(`Starting the dev server on ${port}…`)
    const p = spawn('npx', ['vite', '--port', port, '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: false })
    for (let k = 0; k < 60; k++) {
      await new Promise((r) => setTimeout(r, 500))
      try {
        await fetch(`${base}/play`)
        return p
      } catch { /* not yet */ }
    }
    throw new Error('The dev server did not start')
  }
}

const nextTake = (dir, stem) => {
  const taken = existsSync(dir) ? readdirSync(dir).map((f) => f.match(new RegExp(`^${stem}_take(\\d+)\\.mp4$`))?.[1]).filter(Boolean).map(Number) : []
  return String(Math.max(0, ...taken) + 1).padStart(2, '0')
}

/**
 * Preview frames: the beginning, up to three moments the shot logged as events (a node formed, an
 * overlay switched on, a click) — so a technical clip's previews show its progression, not even
 * spacing — and the end. Short clips without events get the middle instead.
 */
function previews(file, dir, name, duration, events = []) {
  const at = [['begin', 0.25]]
  const evs = events.map((e) => +e.split(' s:')[0]).filter((t) => t > 0.6 && t < duration - 0.8)
  const pick = evs.length > 3 ? [evs[0], evs[Math.floor(evs.length / 2)], evs.at(-1)] : evs
  if (pick.length) pick.forEach((t, k) => at.push([`event${k + 1}`, Math.min(duration - 0.3, t + 0.7)]))
  else at.push(['middle', duration / 2])
  at.push(['end', Math.max(0, duration - 0.25)])
  const out = {}
  for (const [k, t] of at) {
    const f = join(dir, `${name}_${k}.jpg`)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-q:v', '2', f])
    out[k] = relative(OUT, f)
  }
  const sheet = join(OUT, 'previews', `${name}_sheet.jpg`)
  mkdirSync(join(OUT, 'previews'), { recursive: true })
  const keys = Object.keys(out)
  const ins = keys.flatMap((k) => ['-i', join(OUT, out[k])])
  const filter = keys.map((_, i) => `[${i}]scale=480:-1[v${i}]`).join(';') + ';' + keys.map((_, i) => `[v${i}]`).join('') + `hstack=${keys.length}`
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...ins, '-filter_complex', filter, '-q:v', '3', sheet])
  return { ...out, sheet: relative(OUT, sheet) }
}

/** Records one clip in an open session and writes its sidecar: the pilots' and phase 2's shared path. */
async function recordOne(s, ctx, o) {
  const { id, variant, dir, stem, describe, seconds, frame, take, shot, t0 } = o
  mkdirSync(dir, { recursive: true })
  if (still) {
    await frame.call(shot, s, ctx, 0, 0, take)
    await s.advance(2)
    const f = join(OUT, 'stills', `${stem}.png`)
    await s.shot(null, f)
    console.log(`still: ${relative(OUT, f)}`)
    return null
  }
  const name = `${stem}_take${nextTake(dir, stem)}`
  const file = join(dir, `${name}.mp4`)
  console.log(`${name}: ${describe}`)
  // Rendered under a temporary name and renamed when ffmpeg has finished: another agent reading the
  // folder never picks up a half-written clip.
  const partial = join(dir, `${name}.rendering.mp4`)
  const log = await s.record(partial, seconds, (t, i) => frame.call(shot, s, ctx, t, i, take))
  renameSync(partial, file)
  const check = validate(file, log, FPS)
  const pv = previews(file, dir, name, check.probe.duration, check.timing.events)
  const scenario = typeof ctx.config === 'function' ? ctx.config(o) : ctx.config
  const entry = {
    clip: id,
    shot: stem.split('_')[0],
    variant,
    take: name.slice(-2),
    title: shot.title,
    section: o.section ?? shot.section ?? null,
    technique: o.technique ?? shot.technique ?? null,
    describe,
    file: relative(OUT, file),
    previews: pv,
    duration: check.probe.duration,
    resolution: `${check.probe.width}×${check.probe.height}`,
    fps: check.probe.fps,
    encoding: `${check.probe.codec} ${check.probe.profile} ${check.probe.pixFmt}, CRF 14, ${check.probe.bitrateMbps} Mb/s, ${check.probe.sizeMB} MB`,
    scenario,
    camera: { first: log[0]?.pose, last: log.at(-1)?.pose },
    edit: o.edit ? o.edit(check.timing.events, check.probe.duration) : { in: 0.5, out: +(check.probe.duration - 0.5).toFixed(2) },
    capture: {
      method: 'headless Chrome (CDP) on Play’s dev build; a virtual clock steps requestAnimationFrame and performance.now exactly 1/30 s per frame; each frame screenshotted and piped to ffmpeg (libx264)',
      renderer: gl === 'metal' ? 'ANGLE on Metal (the Mac’s GPU)' : 'SwiftShader (software)',
      deviceScaleFactor: scale,
      rendered: `${1920 * scale}×${1080 * scale}${scale > 1 ? ', Lanczos-downscaled to 1920×1080 (the game renders at pixel ratio 2, as on a Retina screen)' : ''}`,
      capturedAt: new Date().toISOString(),
      captureSeconds: Math.round((Date.now() - t0) / 1000),
    },
    validation: { ok: check.ok, issues: check.issues, timing: check.timing, freezes: check.freezes, black: check.black },
    knownIssues: [],
    regenerate: `node scripts/capture/run.mjs ${id}${variant ? ` ${variant}` : ''}${scale !== 2 ? ` --scale ${scale}` : ''}${gl !== 'metal' ? ` --gl ${gl}` : ''}`,
  }
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(entry, null, 2) + '\n')
  writeFileSync(join(dir, `${name}.frames.json`), JSON.stringify(log) + '\n')
  console.log(`  ${check.probe.duration} s · ${entry.resolution} · ${entry.fps} fps · ${check.ok ? 'checks passed' : 'ISSUES: ' + check.issues.join('; ')}`)
  for (const e of check.timing.events) console.log(`    ${e}`)
  // The R-series manifest is published clip by clip, for the editor working in parallel.
  if (shot.out) buildAdditional(OUT)
  return entry
}

const server = await devServer()
let failed = 0
try {
  for (const id of ids) {
    const shot = SHOTS[id]
    if (!shot) throw new Error(`No shot ${id}; there are ${Object.keys(SHOTS).join(', ')}`)
    // Pilots write to pilot/<id>_<slug>/; storyboard shots to footage/<Drive folder>/, by shot ID.
    // The R-series (additional.mjs) to final-review/additional-footage/.
    const dir = shot.out ? join(OUT, shot.out) : shot.folder ? join(OUT, 'footage', shot.folder) : join(OUT, 'pilot', `${id}_${shot.slug}`)
    const runs = shot.segments ? [[null, null]] : Object.entries(shot.takes).filter(([v]) => !variants.length || variants.includes(v))
    for (const [variant, take] of runs) {
      const t0 = Date.now()
      // A fresh browser per take (per session, for a shot recorded as consecutive segments).
      const s = await openPlay({ base, fps: FPS, scale, gl, ...(shot.session ?? {}) })
      try {
        const ctx = await shot.setup.call(shot, s, take ?? {})
        if (shot.segments) {
          let reached = !from
          for (const seg of shot.segments) {
            reached ||= seg.file === from
            // `dry` segments always replay unrecorded: a session reproduced (H's playthrough, to its win) before what is new.
            // So does a segment not asked for when others are (`run.mjs RH1 <segment>`): skipped
            // outright, every later segment would start that many seconds early in the simulation.
            if (!reached || seg.dry || (variants.length && !variants.includes(seg.file))) {
              s.dry = true
              await s.record(null, seg.seconds, (t, i) => seg.frame.call(shot, s, ctx, t, i, seg))
              s.dry = false
              console.log(`${seg.file}: replayed dry, not recorded`)
              if (seg.after) await seg.after.call(shot, s, ctx)
              continue
            }
            await recordOne(s, ctx, { id, variant: seg.file, dir, stem: seg.file, describe: seg.describe, seconds: seg.seconds, frame: seg.frame, take: seg, shot, t0, section: seg.section, technique: seg.technique, edit: seg.edit })
            if (seg.after) await seg.after.call(shot, s, ctx)
          }
        } else {
          await recordOne(s, ctx, { id, variant, dir, stem: take.file ?? `${id}_${shot.slug}_${variant}`, describe: take.describe, seconds: take.seconds ?? shot.seconds, frame: shot.frame, take, shot, t0, section: take.section, technique: take.technique, edit: take.edit ?? shot.edit })
        }
      } catch (e) {
        failed++
        console.log(`  FAILED ${id} ${variant ?? ''}: ${e.message}`)
      } finally {
        const errors = s.logs.filter((l) => /^(error|exception)/.test(l))
        if (errors.length) console.log(`  page errors:\n  ${errors.slice(-5).join('\n  ')}`)
        await s.close()
      }
    }
  }
} finally {
  buildGallery(OUT)
  if (server) server.kill()
}
process.exit(failed ? 1 : 0)
