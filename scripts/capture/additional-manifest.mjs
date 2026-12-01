#!/usr/bin/env node
// The R-series manifest: final-review/additional-footage/manifest.json and manifest.md, rebuilt after
// every clip (run.mjs calls it), so the editing agent can use a clip as soon as it validates.
//
// Each clip's sidecar (written by run.mjs) is merged with notes.json — the review: recommended take,
// in/out, intended section, limitations — and with the season *measured* from its frame log (Play's
// seasons are 500 steps, blended over 150 steps at each boundary: seasons.ts), never from the name.
// Both files are written to a temporary name and renamed, so a reader never sees half a manifest.
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const NAMES = ['Spring', 'Summer', 'Autumn', 'Winter']
const LENGTH = 500
const HALF_BLEND = 75

/** The season a step shows: one name, or the two being blended between. */
export function seasonOf(step) {
  const i = Math.floor(step / LENGTH) % 4
  const off = step % LENGTH
  if (off < HALF_BLEND && step >= LENGTH) return `${NAMES[(i + 3) % 4]}→${NAMES[i]} blend`
  if (off >= LENGTH - HALF_BLEND) return `${NAMES[i]}→${NAMES[(i + 1) % 4]} blend`
  return NAMES[i]
}

function measuredSeason(framesFile) {
  if (!existsSync(framesFile)) return null
  const log = JSON.parse(readFileSync(framesFile, 'utf8'))
  const steps = log.map((f) => f.step).filter((x) => typeof x === 'number')
  if (!steps.length) return null
  const first = steps[0], last = steps.at(-1)
  const a = seasonOf(first), b = seasonOf(last)
  return { steps: [first, last], season: a === b ? a : `${a} → ${b}`, stable: a === b && !a.includes('blend') }
}

const write = (file, text) => {
  writeFileSync(file + '.tmp', text)
  renameSync(file + '.tmp', file)
}

export function buildAdditional(OUT) {
  const dir = join(OUT, 'additional-footage')
  if (!existsSync(dir)) return null
  const notesFile = join(dir, 'notes.json')
  const notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : {}
  const clips = []
  for (const f of readdirSync(dir).sort()) {
    const m = f.match(/^(R\d\d[^.]*_take\d\d)\.json$/)
    if (!m || !existsSync(join(dir, `${m[1]}.mp4`))) continue
    const side = JSON.parse(readFileSync(join(dir, f), 'utf8'))
    const n = notes[m[1]] ?? {}
    const season = measuredSeason(join(dir, `${m[1]}.frames.json`))
    clips.push({
      clip: m[1],
      id: m[1].slice(0, 3),
      path: relative(join(OUT, '..'), join(dir, `${m[1]}.mp4`)),
      recommended: n.recommended ?? null,
      in: n.in ?? side.edit?.in ?? 0.5,
      out: n.out ?? side.edit?.out ?? null,
      section: n.section ?? side.section,
      describe: n.describe ?? side.describe,
      season: n.season ?? season?.season ?? null,
      seasonMeasured: season,
      camera: side.scenario?.camera ?? null,
      cameraPoses: side.camera,
      simulation: side.scenario ?? null,
      duration: side.duration,
      format: `${side.resolution}, ${side.fps} fps, ${side.encoding}`,
      validation: side.validation?.ok ? 'passed' : side.validation?.issues ?? null,
      limitations: n.limitations ?? [],
      // The inhabitant session (R11–R16) adds its motion review: what moves well, where it doesn't.
      ...(n.movement ? { movement: n.movement, glitches: n.glitches ?? [], composition: n.composition ?? null, v05: n.v05 ?? null, replay: n.replay ?? null, also: n.also ?? null } : {}),
      drive: n.drive ?? null,
      previews: side.previews,
      regenerate: side.regenerate,
    })
  }
  // Existing footage chosen instead of a retake (R06's four seasons): listed with the same fields,
  // its season measured the same way, its path in footage/.
  for (const r of notes._reuse ?? []) {
    const stem = r.path.replace(/\.mp4$/, '')
    const sideFile = join(OUT, `${stem}.json`)
    const side = existsSync(sideFile) ? JSON.parse(readFileSync(sideFile, 'utf8')) : {}
    const season = measuredSeason(join(OUT, `${stem}.frames.json`))
    clips.push({
      clip: r.clip, id: r.clip.slice(0, 3), path: `final-review/${r.path}`, reused: true, recommended: r.recommended ?? true,
      in: r.in, out: r.out, section: r.section, describe: r.describe, season: season?.season ?? null, seasonMeasured: season,
      camera: side.camera ?? null, simulation: side.scenario ?? null, duration: side.duration, format: side.resolution ? `${side.resolution}, ${side.fps} fps, ${side.encoding}` : null,
      validation: side.validation?.ok ? 'passed' : side.validation?.issues ?? null, limitations: r.limitations ?? [], drive: r.drive ?? null, previews: side.previews, regenerate: side.regenerate,
    })
  }
  write(join(dir, 'manifest.json'), JSON.stringify({ updated: new Date().toISOString(), clips }, null, 2) + '\n')
  const md = [
    '# R-series manifest (generated)',
    '',
    `Updated ${new Date().toISOString()}. Built by scripts/capture/additional-manifest.mjs from each clip's sidecar and notes.json; the season is measured from the clip's frame log (game step per frame), not taken from its name.`,
    '',
    '| Clip | ★ | In–out (s) | Section | Season | What is seen | Limitations |',
    '|---|---|---|---|---|---|---|',
    ...clips.map((c) => `| \`${c.clip}\`${c.reused ? ' (reused)' : ''} | ${c.recommended ? '★' : c.recommended === false ? '–' : ''} | ${c.in}–${c.out ?? c.duration} of ${c.duration} | ${c.section ?? ''} | ${c.season ?? 'n/a'} | ${(c.describe ?? '').replace(/\|/g, '/')} | ${c.limitations.join(' ').replace(/\|/g, '/')} |`),
    '',
    // The inhabitant session's clips in full: the brief asks for each one's movement review.
    ...(clips.some((c) => c.movement) ? ['## Inhabitant session (R11–R16): motion review', '', 'Every resident logged every frame of the recording (frames.json `agents`), reviewed by scripts/capture/motion.mjs; flagged intervals are listed only when the resident is in frame. "Replay" compares the recording with its scout, frame by frame.', ''] : []),
    ...clips.filter((c) => c.movement).flatMap((c) => [
      `### ${c.recommended ? '★ ' : c.recommended === false ? '– ' : ''}\`${c.clip}.mp4\``,
      '',
      `- **Duration:** ${c.duration} s · **use ${c.in}–${c.out} s**${c.also ? ` (also ${c.also})` : ''} · ${c.season ?? ''}`,
      `- **Seen:** ${c.describe}`,
      `- **Camera:** ${c.composition ?? c.camera ?? ''}`,
      `- **World:** ${c.simulation?.world ?? ''}${c.simulation?.speed ? ` · ${c.simulation.speed}` : ''}${c.simulation?.ui ? ` · UI ${c.simulation.ui}` : ''}`,
      `- **Movement:** ${c.movement}`,
      `- **Glitches:** ${c.glitches.length ? c.glitches.join('; ') : 'none in frame'}`,
      `- **Replay:** ${c.replay ?? ''}`,
      `- **V05:** ${c.v05 ?? ''}`,
      ...(c.limitations.length ? [`- **Notes:** ${c.limitations.join(' ')}`] : []),
      '',
    ]),
  ].join('\n')
  write(join(dir, 'manifest.md'), md)
  return clips.length
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const n = buildAdditional(fileURLToPath(new URL('../../final-review/', import.meta.url)))
  console.log(`${n} clips in the R-series manifest`)
}
