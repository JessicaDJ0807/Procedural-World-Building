// The pilot manifest and a local review page, rebuilt from the per-take sidecars in
// final-review/pilot/*/. Known issues found by looking at a take are written by hand in
// final-review/manifests/known-issues.json ({ "<take name>": ["…"] }) and merged in here.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function buildGallery(out) {
  const pilot = join(out, 'pilot')
  if (!existsSync(pilot)) return
  const notesFile = join(out, 'manifests', 'known-issues.json')
  const notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : {}
  const entries = []
  for (const d of readdirSync(pilot).sort())
    for (const f of readdirSync(join(pilot, d)).sort())
      if (f.endsWith('.json') && !f.endsWith('.frames.json')) {
        const e = JSON.parse(readFileSync(join(pilot, d, f), 'utf8'))
        const name = f.replace(/\.json$/, '')
        e.knownIssues = [...(e.knownIssues ?? []), ...(notes[name] ?? [])]
        entries.push({ name, ...e })
      }
  mkdirSync(join(out, 'manifests'), { recursive: true })
  writeFileSync(join(out, 'manifests', 'pilot-manifest.json'), JSON.stringify(entries, null, 2) + '\n')

  const byClip = Map.groupBy(entries, (e) => e.clip)
  const card = (e) => `
    <article class="take" id="${esc(e.name)}">
      <header>
        <h3>${esc(e.variant)} <span class="take-n">take ${esc(e.take)}</span></h3>
        <span class="badge ${e.validation.ok ? 'ok' : 'warn'}">${e.validation.ok ? 'checks passed' : `${e.validation.issues.length} check${e.validation.issues.length === 1 ? '' : 's'} flagged`}</span>
      </header>
      <video src="${esc(e.file)}" poster="${esc(e.previews.begin)}" controls preload="metadata" playsinline></video>
      <div class="thumbs">${['begin', 'middle', 'end'].map((k) => `<a href="${esc(e.previews[k])}" target="_blank"><img src="${esc(e.previews[k])}" alt="${k}" loading="lazy"><span>${k}</span></a>`).join('')}</div>
      <p class="describe">${esc(e.describe)}</p>
      <dl class="facts">
        <dt>File</dt><dd><code>${esc(e.file)}</code></dd>
        <dt>Duration</dt><dd>${e.duration.toFixed(2)} s · ${esc(e.resolution)} · ${e.fps} fps</dd>
        <dt>Encoding</dt><dd>${esc(e.encoding)}</dd>
        <dt>Rendered</dt><dd>${esc(e.capture.renderer)}, ${esc(e.capture.rendered)}</dd>
        <dt>Steps</dt><dd>${e.validation.timing.steps.join(' → ')}</dd>
      </dl>
      ${e.validation.timing.events.length ? `<details open><summary>Events (from the simulation, per frame)</summary><ul>${e.validation.timing.events.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      ${e.knownIssues.length ? `<div class="issues"><strong>Known issues</strong><ul>${e.knownIssues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${e.validation.issues.length ? `<div class="issues"><strong>Automatic checks</strong><ul>${e.validation.issues.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <details><summary>Scenario</summary><pre>${esc(JSON.stringify(e.scenario, null, 2))}</pre></details>
      <details><summary>Validation detail</summary><pre>${esc(JSON.stringify({ timing: e.validation.timing, lowMotionSpans_s: e.validation.freezes, black: e.validation.black }, null, 2))}</pre></details>
      <p class="regen">Regenerate: <code>${esc(e.regenerate)}</code></p>
    </article>`
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Wildform · final review pilot clips</title>
<style>
  :root { color-scheme: light dark; --bg: #f6f5f1; --fg: #1d211c; --muted: #666b62; --card: #fff; --line: #dedbd2; --ok: #2e7d4f; --warn: #a65d00; }
  @media (prefers-color-scheme: dark) { :root { --bg: #151714; --fg: #e8e9e4; --muted: #9da297; --card: #1e211d; --line: #333830; --ok: #6fcf97; --warn: #f2b155; } }
  * { box-sizing: border-box; }
  body { margin: 0; font: 15px/1.5 system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--fg); }
  main { max-width: 1500px; margin: 0 auto; padding: 32px 24px 80px; }
  h1 { font-size: 26px; margin: 0 0 4px; } .lede { color: var(--muted); margin: 0 0 28px; max-width: 75ch; }
  nav { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 28px; } nav a { padding: 4px 10px; border: 1px solid var(--line); border-radius: 999px; color: inherit; text-decoration: none; font-size: 13px; }
  section { margin-bottom: 44px; } section > h2 { font-size: 19px; margin: 0 0 14px; } section > h2 span { color: var(--muted); font-weight: 400; }
  .takes { display: grid; grid-template-columns: repeat(auto-fit, minmax(620px, 1fr)); gap: 20px; }
  .take { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px; min-width: 0; }
  .take header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 10px; } .take h3 { margin: 0; font-size: 16px; } .take-n { color: var(--muted); font-weight: 400; }
  .badge { font-size: 12px; padding: 2px 8px; border-radius: 999px; border: 1px solid currentColor; } .badge.ok { color: var(--ok); } .badge.warn { color: var(--warn); }
  video { width: 100%; aspect-ratio: 16 / 9; background: #000; border-radius: 6px; display: block; }
  .thumbs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 8px 0; } .thumbs a { position: relative; display: block; } .thumbs img { width: 100%; display: block; border-radius: 4px; }
  .thumbs span { position: absolute; left: 6px; bottom: 6px; font-size: 11px; background: rgba(0,0,0,.6); color: #fff; padding: 1px 6px; border-radius: 4px; }
  .describe { margin: 6px 0 10px; } .facts { display: grid; grid-template-columns: max-content 1fr; gap: 2px 14px; margin: 0 0 10px; font-size: 13px; } .facts dt { color: var(--muted); } .facts dd { margin: 0; overflow-wrap: anywhere; }
  details { margin: 6px 0; font-size: 13px; } summary { cursor: pointer; color: var(--muted); } pre { overflow: auto; max-height: 340px; font-size: 12px; background: var(--bg); padding: 10px; border-radius: 6px; }
  .issues { font-size: 13px; border-left: 3px solid var(--warn); padding: 4px 10px; margin: 8px 0; } .issues ul { margin: 4px 0 0; padding-left: 18px; }
  .regen { font-size: 12px; color: var(--muted); margin: 10px 0 0; } code { font-size: 12px; }
</style></head><body><main>
<h1>Wildform — final review pilot clips</h1>
<p class="lede">Captured from Play itself, frame by frame at 30 fps, by <code>scripts/capture</code>. Each take lists the scenario that made it, what the simulation did while it ran, the automatic checks, and the command that makes it again. ${entries.length} takes; rebuilt ${esc(new Date().toLocaleString())}.</p>
<nav>${[...byClip.keys()].map((c) => `<a href="#${c}">${c} · ${esc(byClip.get(c)[0].title)}</a>`).join('')}</nav>
${[...byClip.entries()].map(([c, es]) => `<section id="${c}"><h2>${c} <span>· ${esc(es[0].title)}</span></h2><div class="takes">${es.map(card).join('')}</div></section>`).join('')}
</main></body></html>
`
  writeFileSync(join(out, 'index.html'), html)
}

if (import.meta.url === `file://${process.argv[1]}`) buildGallery(new URL('../../final-review', import.meta.url).pathname)
