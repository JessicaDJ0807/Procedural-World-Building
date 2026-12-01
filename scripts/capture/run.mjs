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
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { openPlay } from './session.mjs'
import { SHOTS } from './shots.mjs'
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
const [which = 'all', ...variants] = args
const ids = which === 'all' ? Object.keys(SHOTS) : [which.toUpperCase()]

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

function previews(file, dir, name, duration) {
  const at = { begin: 0.25, middle: duration / 2, end: Math.max(0, duration - 0.25) }
  const out = {}
  for (const [k, t] of Object.entries(at)) {
    const f = join(dir, `${name}_${k}.jpg`)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-q:v', '2', f])
    out[k] = relative(OUT, f)
  }
  const sheet = join(OUT, 'previews', `${name}_sheet.jpg`)
  mkdirSync(join(OUT, 'previews'), { recursive: true })
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(OUT, out.begin), '-i', join(OUT, out.middle), '-i', join(OUT, out.end), '-filter_complex', '[0]scale=640:-1[a];[1]scale=640:-1[b];[2]scale=640:-1[c];[a][b][c]hstack=3', '-q:v', '3', sheet])
  return { ...out, sheet: relative(OUT, sheet) }
}

const server = await devServer()
try {
  for (const id of ids) {
    const shot = SHOTS[id]
    if (!shot) throw new Error(`No shot ${id}; there are ${Object.keys(SHOTS).join(', ')}`)
    const dir = join(OUT, 'pilot', `${id}_${shot.slug}`)
    mkdirSync(dir, { recursive: true })
    for (const [variant, take] of Object.entries(shot.takes)) {
      if (variants.length && !variants.includes(variant)) continue
      const stem = `${id}_${shot.slug}_${variant}`
      const name = `${stem}_take${nextTake(dir, stem)}`
      const file = join(dir, `${name}.mp4`)
      console.log(`${name}: ${take.describe}`)
      const t0 = Date.now()
      // A fresh browser per take: nothing carried over, the same world from the same preset.
      const s = await openPlay({ base, fps: FPS, scale, gl })
      let log, ctx
      try {
        ctx = await shot.setup.call(shot, s, take)
        log = await s.record(file, shot.seconds, (t, i) => shot.frame.call(shot, s, ctx, t, i, take))
      } finally {
        const errors = s.logs.filter((l) => /^(error|exception)/.test(l))
        if (errors.length) console.log(`  page errors:\n  ${errors.slice(-5).join('\n  ')}`)
        await s.close()
      }
      const check = validate(file, log, FPS)
      const pv = previews(file, dir, name, check.probe.duration)
      const entry = {
        clip: id,
        variant,
        take: name.slice(-2),
        title: shot.title,
        describe: take.describe,
        file: relative(OUT, file),
        previews: pv,
        duration: check.probe.duration,
        resolution: `${check.probe.width}×${check.probe.height}`,
        fps: check.probe.fps,
        encoding: `${check.probe.codec} ${check.probe.profile} ${check.probe.pixFmt}, CRF 14, ${check.probe.bitrateMbps} Mb/s, ${check.probe.sizeMB} MB`,
        scenario: ctx.config,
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
        regenerate: `node scripts/capture/run.mjs ${id} ${variant}${scale !== 2 ? ` --scale ${scale}` : ''}${gl !== 'metal' ? ` --gl ${gl}` : ''}`,
      }
      writeFileSync(join(dir, `${name}.json`), JSON.stringify(entry, null, 2) + '\n')
      writeFileSync(join(dir, `${name}.frames.json`), JSON.stringify(log) + '\n')
      console.log(`  ${check.probe.duration} s · ${entry.resolution} · ${entry.fps} fps · ${check.ok ? 'checks passed' : 'ISSUES: ' + check.issues.join('; ')}`)
      for (const e of check.timing.events) console.log(`    ${e}`)
    }
  }
} finally {
  buildGallery(OUT)
  if (server) server.kill()
}
