#!/usr/bin/env node
// What still has to go to Google Drive: every take in final-review/footage/<folder>/ that isn't in
// manifests/drive-links.json. The Drive connector takes files up to 10 MB: those are printed with
// their checksum and folder id for upload; larger ones are copied into final-review/drive-upload/,
// mirroring the Drive folders, to be dragged in by hand.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const OUT = new URL('../../final-review/', import.meta.url).pathname
const folders = JSON.parse(readFileSync(join(OUT, 'manifests/drive-folders.json'), 'utf8'))
const linksFile = join(OUT, 'manifests/drive-links.json')
const links = existsSync(linksFile) ? JSON.parse(readFileSync(linksFile, 'utf8')) : {}
// The connector base64-encodes the file into a 10 MB request: about 7 MB of file. Measured: 8.2 MB refused.
const LIMIT = 7_000_000
const pending = []
const dirs = readdirSync(join(OUT, 'footage')).flatMap((d) => [d, ...(d === 'J - Postcards' ? ['J - Postcards/png'] : [])])
for (const folder of dirs) {
  const dir = join(OUT, 'footage', folder)
  if (!existsSync(dir)) continue
  if (!statSync(dir).isDirectory()) continue
  for (const f of readdirSync(dir).sort()) {
    if (!/\.(mp4|png)$/.test(f) || links[f]) continue
    const path = join(dir, f)
    const size = statSync(path).size
    if (size > LIMIT) {
      const to = join(OUT, 'drive-upload', '02 - Raw Footage', f.startsWith('J') ? 'J - Postcards' : folder)
      mkdirSync(to, { recursive: true })
      copyFileSync(path, join(to, f))
      console.log(`MANUAL ${(size / 1e6).toFixed(1)} MB  ${folder}/${f}`)
      continue
    }
    const sha = createHash('sha256').update(readFileSync(path)).digest('hex')
    // The postcard clips are recorded in H's session (its folder locally) but belong in J on Drive.
    const target = f.startsWith('J') || folder.endsWith('png') ? 'J - Postcards' : folder
    pending.push({ file: f, folder: target, parentId: folders[target], sha, path, mb: +(size / 1e6).toFixed(1) })
  }
}
// The R-series (additional-footage/): only takes marked recommended in its notes.json, each to the
// Drive folder of the section it serves (the brief: “the appropriate Google Drive folders”).
const R_FOLDER = { R01: 'H - Gameplay & Ending', R02: 'F - Inhabitants', R03: 'J - Postcards', R04: 'I - Seasons & Atmosphere', R05: 'I - Seasons & Atmosphere', R07: 'A - Intro & Cinematics', R08: 'A - Intro & Cinematics', R09: 'E - Living Architecture', R10: 'E - Living Architecture', R11: 'F - Inhabitants', R12: 'F - Inhabitants', R13: 'F - Inhabitants', R14: 'F - Inhabitants', R15: 'I - Seasons & Atmosphere', R16: 'F - Inhabitants', R17: 'E - Living Architecture' }
// Where a clip belongs elsewhere than its R number's folder: the winning world's bridge walk is the
// gameplay act's Explore beat; the autumn two-shot is a seasonal shot.
const CLIP_FOLDER = { 'R12_bridge-exploration_medium': 'H - Gameplay & Ending', 'R13_autumn-pair_two-shot': 'I - Seasons & Atmosphere' }
const addDir = join(OUT, 'additional-footage')
const notesFile = join(addDir, 'notes.json')
const notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : {}
for (const sub of ['', 'png']) {
  const dir = join(addDir, sub)
  if (!existsSync(dir)) continue
  for (const f of readdirSync(dir).sort()) {
    if (!/^R\d\d.*\.(mp4|png)$/.test(f) || /\.rendering\.mp4$/.test(f) || links[f]) continue
    if (f.endsWith('.mp4') && notes[f.replace(/\.mp4$/, '')]?.recommended !== true) continue
    const path = join(dir, f)
    const size = statSync(path).size
    const target = CLIP_FOLDER[f.replace(/_take\d+\.(mp4|png)$/, '')] ?? R_FOLDER[f.slice(0, 3)]
    if (size > LIMIT) {
      const to = join(OUT, 'drive-upload', 'R-series', target)
      mkdirSync(to, { recursive: true })
      copyFileSync(path, join(to, f))
      console.log(`MANUAL ${(size / 1e6).toFixed(1)} MB  ${target}/${f}`)
      continue
    }
    const sha = createHash('sha256').update(readFileSync(path)).digest('hex')
    pending.push({ file: f, folder: target, parentId: folders[target], sha, path, mb: +(size / 1e6).toFixed(1) })
  }
}
for (const p of pending) console.log(JSON.stringify(p))
