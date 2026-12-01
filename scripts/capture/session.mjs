// A capture session: headless Chrome on Play (/play) in the dev build, with the virtual clock
// injected, driven through the Debug panel's own actions (window.__review, GamePage) and Play's
// dev hooks (__buildGame, __buildCamera — BuildViewport). Frames go straight from the screenshot
// into ffmpeg's stdin: no frame sequence on disk.
import { spawn } from 'node:child_process'
import { readFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { launch } from './cdp.mjs'

const CLOCK = readFileSync(fileURLToPath(new URL('./page-clock.js', import.meta.url)), 'utf8')

/** Onboarding already seen, every hint shown: a capture opens on the world, not the welcome story. */
/**
 * Each resident's state after a frame, for the motion review (motion.mjs): what inhabitantMesh.ts
 * draws it from — position, body offset and exit push, surface up, heading, height off the
 * surface — and the cell it stands on (what kind of surface, which structure). On with `s.track`.
 * Read after the tick, so it is the pose of the frame just captured.
 */
const AGENTS = `(() => {
  const P = window.__inhabitants, nav = P?.nav
  if (!P) return null
  const r = (v) => v.map((x) => Math.round(x * 1e4) / 1e4)
  return P.agents.map((a) => {
    const c = a.next >= 0 && a.t > 0.5 ? a.next : a.cell
    const pl = nav && c >= 0 && c < nav.building.count ? nav.placeOf(c) : null
    return { id: a.id, life: a.life, b: a.behavior, goal: a.goal, c: a.cell, n: a.next, p: r(a.pos), o: r(a.offset), e: r(a.exit), u: r(a.up), h: r(a.heading), s: Math.round(a.stand * 1e4) / 1e4, fallen: !!a.fallen,
      st: pl ? pl.structure : -1, kind: pl && pl.structure >= 0 ? nav.kinds.get(pl.structure) ?? null : null, mass: pl ? pl.mass : -1 }
  })
})()`

const PREFS = { v: 1, story: 'skipped', tutorial: 'skipped', hints: ['build', 'mutation', 'season', 'postcard', 'save'] }

/**
 * `path`: where the page opens. `/play` (the game) waits for Play's dev bridge and the new world's
 * setup card; anything else (the front door, `/project/play`) returns as soon as it loads.
 * `profileDir`: a browser profile kept between sessions (the journal lives in its IndexedDB).
 * `downloads`: a folder for files the page saves (a postcard's PNG export).
 */
export async function openPlay({ base = 'http://localhost:5199', fps = 30, scale = 1, gl = 'metal', width = 1920, height = 1080, path = '/play', profileDir, downloads } = {}) {
  const { browser, page, close } = await launch({ width, height, scale, gl, profileDir })
  if (downloads) {
    // Saved under the download's GUID, then renamed to the page's own name — numbered if taken.
    // With plain 'allow' every postcard titled “A day in Wildform” overwrote the last (five
    // exports, one file).
    const { renameSync, existsSync } = await import('node:fs')
    const { join } = await import('node:path')
    await browser.send('Browser.setDownloadBehavior', { behavior: 'allowAndName', downloadPath: downloads, eventsEnabled: true })
    const names = new Map()
    browser.on((m) => {
      if (m.method === 'Browser.downloadWillBegin') names.set(m.params.guid, m.params.suggestedFilename)
      if (m.method === 'Browser.downloadProgress' && m.params.state === 'completed') {
        const want = names.get(m.params.guid) ?? `${m.params.guid}.png`
        const [stem, ext] = want.includes('.') ? [want.slice(0, want.lastIndexOf('.')), want.slice(want.lastIndexOf('.'))] : [want, '']
        let to = join(downloads, want)
        for (let k = 2; existsSync(to); k++) to = join(downloads, `${stem}-${k}${ext}`)
        try { renameSync(join(downloads, m.params.guid), to) } catch { /* left under its GUID */ }
      }
    })
  }
  const logs = []
  await page.send('Runtime.enable')
  await page.send('Page.enable')
  page.on('Runtime.consoleAPICalled', (p) => logs.push(`${p.type}: ${p.args.map((a) => a.value ?? a.description ?? '').join(' ')}`))
  page.on('Runtime.exceptionThrown', (p) => logs.push(`exception: ${p.exceptionDetails.exception?.description ?? p.exceptionDetails.text}`))
  await page.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `${CLOCK}\ntry { localStorage.setItem('wildform.onboarding', ${JSON.stringify(JSON.stringify(PREFS))}) } catch {}\nwindow.__captureFps = ${fps};`,
  })
  await page.send('Page.navigate', { url: `${base}${path}` })
  const s = session(page, { fps, scale, gl, width, height, logs, close })
  if (path !== '/play') {
    await s.waitFor(`document.readyState === 'complete' && document.body.innerText.length > 0`, 60000)
    return s
  }
  await s.waitFor(`!!(window.__review && window.__review.api && window.__buildGame && window.__buildCamera)`, 60000)
  // /play opens a new world's setup (a Guided Start with a random layout seed) about half a second
  // in. A preset loaded before it is replaced by it — measured: two runs of one preset gave two
  // towns — so wait for that card; a preset then closes it.
  await s.waitFor(`window.__review.state.setup`, 20000)
  // …and for its plan: the card plans its Guided Start a moment after it opens (GamePage
  // chooseStart), and a preset loaded before that was overwritten by it (B02's close take).
  await s.waitFor(`!!window.__setup`, 20000)
  return s
}

function session(page, o) {
  const { fps } = o
  const dt = 1000 / fps
  const s = {
    page,
    fps,
    logs: o.logs,
    info: { scale: o.scale, gl: o.gl, width: o.width, height: o.height },
    close: o.close,
    /** Runs `fn(review, game, window)` in the page and returns its JSON result. */
    run: (fn, ...args) => page.eval(`(${fn})(window.__review, window.__buildGame, window, ...${JSON.stringify(args)})`),
    eval: (expr) => page.eval(expr),
    async waitFor(expr, ms = 20000) {
      const t0 = Date.now()
      for (;;) {
        if (await page.eval(`(() => { try { return !!(${expr}) } catch { return false } })()`)) return
        if (Date.now() - t0 > ms) throw new Error(`Timed out waiting for ${expr}\n${o.logs.slice(-8).join('\n')}`)
        await new Promise((r) => setTimeout(r, 100))
      }
    },
    /** Lets React commit what was just set (its scheduler runs on native timers, not the virtual clock). */
    settle: () => page.eval(`new Promise((r) => setTimeout(() => setTimeout(r, 0), 0))`),
    /**
     * Loads a demonstration preset (demoPresets.ts) through the panel's own action. The clock is
     * frozen first: a running preset (5 runs at ×16) would otherwise grow in real time while it
     * loads — about 190 steps in the 1.5 s it takes — and every take would start somewhere else.
     * Its own timers (overlays, the view) are native and still fire; its glide waits for ticks.
     */
    async preset(id) {
      await s.freeze()
      await s.run((r, g, w, id) => r.actions.preset(id), id)
      await s.waitFor(`window.__review.state && !window.__review.state.setup`, 20000)
      await page.eval(`new Promise((r) => setTimeout(r, 1500))`)
      // The preset's view is a 1.2 s glide that runs on the first ticks; a camera placed before
      // it lands is overridden by it (measured: three pilot takes filmed the preset's view instead
      // of their own). Stopped, so the settling ticks grow nothing, and let it land.
      await s.set((r) => r.setRunning(false))
      // …and wait for it: under load (six browsers at once) the preset's own timer fired late, its
      // glide started during C03's take and held the camera for 41 frames. Until the camera has
      // been still for ten frames, at least 3 s of real time after the load.
      const t0 = Date.now()
      let last = '', still = 0
      while (still < 10 || Date.now() - t0 < 3000) {
        await s.advance(1)
        const p = JSON.stringify(await s.pose())
        still = p === last ? still + 1 : 0
        last = p
        if (Date.now() - t0 > 30000) break
      }
      return s.run((r, g) => ({ step: g.sim.step, seed: g.seed, start: g.start }))
    },
    /**
     * Sets Play's state through `fn(review, game, window, ...args)` and waits until React has
     * committed it (GamePage's `commits`), so it applies on the next tick every take. A change
     * that changes nothing commits nothing: the wait gives up after 300 polls (about 0.3–1 s).
     */
    async set(fn, ...args) {
      const before = await page.eval(`window.__review.commits`)
      await s.run(fn, ...args)
      // Counted in polls, not by the clock: Date.now and performance.now are the frozen virtual clock here.
      await page.eval(`new Promise((done) => { let n = 0; const poll = () => (window.__review.commits > ${before} || ++n > 300 ? done() : setTimeout(poll, 1)); poll() })`)
    },
    freeze: () => page.eval(`window.__clock.freeze()`),
    release: () => page.eval(`window.__clock.release()`),
    /** Advances `n` frames of virtual time without recording them (settling glides, warming up). */
    async advance(n) {
      for (let i = 0; i < n; i++) {
        await page.eval(`window.__clock.tick(${dt})`)
        await s.settle()
      }
    },
    /**
     * A mouse event where a player's would be (CDP Input, so the page sees real pointer events,
     * hover included), with the drawn cursor moved to the same point.
     */
    async mouse(type, x, y, down = false, button = 'left') {
      await page.eval(`window.__cursor(${x}, ${y}, ${down})`)
      const held = button === 'right' ? 2 : 1
      const base = { x, y, button, clickCount: 1 }
      if (type === 'move') await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: down ? button : 'none', buttons: down ? held : 0 })
      if (type === 'down') await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...base, buttons: held })
      if (type === 'up') await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...base, buttons: 0 })
    },
    /** Hides the drawn cursor (technical shots that click nothing). */
    hideCursor: () => page.eval(`window.__cursor(null)`),
    /** The centre of the first element matching `selector` whose text includes `text`, in CSS px. */
    centre: (selector, text = '') =>
      page.eval(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.textContent.includes(${JSON.stringify(text)})); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] })()`),
    /** A point in town units (a block is one) to client px: BuildViewport's own projection. */
    project: (p) => s.run((r, g, w, p) => w.__project(...p), p),
    /** Places the camera exactly (BuildViewport's dev hook: OrbitControls updated, world limits applied). */
    camera: (pose) => s.run((r, g, w, p) => w.__buildCamera(p.position, p.target), pose),
    pose: () => s.run((r, g, w) => w.__buildPose()),
    /** The town's blocks: middle and extent (the frame the app's own Top / Isometric views use). */
    town: () =>
      s.run((r, g) => {
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, top = 0
        const t = g.town
        for (let y = 0; y < 8; y++) for (let z = 0; z < 14; z++) for (let x = 0; x < 14; x++) if (t.filled(x, y, z)) {
          x0 = Math.min(x0, x - 7 + 0.5); x1 = Math.max(x1, x - 7 + 0.5); z0 = Math.min(z0, z - 7 + 0.5); z1 = Math.max(z1, z - 7 + 0.5); top = Math.max(top, y + 1)
        }
        return { target: [(x0 + x1) / 2, top * 0.4, (z0 + z1) / 2], extent: Math.max(x1 - x0 + 1, z1 - z0 + 1, top), box: { x0, x1, z0, z1, top } }
      }),
    async shot(path, file) {
      mkdirSync(dirname(file), { recursive: true })
      const { data } = await page.send('Page.captureScreenshot', { format: 'png' })
      const { writeFileSync } = await import('node:fs')
      writeFileSync(file, Buffer.from(data, 'base64'))
    },
    /**
     * Records `seconds` of video to `file`. Each frame: `onFrame(t, i)` (the shot's script —
     * camera, toggles, clicks — for time t), one tick of virtual time, a screenshot piped to
     * ffmpeg. Returns a per-frame log: the camera as the page has it after the frame (after its
     * own limits), the growth step, and what onFrame returned.
     */
    async record(file, seconds, onFrame) {
      // A dry run: the same frames, clicks and ticks, no screenshots and no file — to check that a
      // scripted session does what it should before spending a render on it.
      if (s.dry) {
        const log = []
        for (let i = 0; i < Math.round(seconds * fps); i++) {
          const note = onFrame ? await onFrame(i / fps, i) : undefined
          if (note?.stop) break
          await s.settle()
          await page.eval(`window.__clock.tick(${dt})`)
          if (s.track) log.push({ i, t: i / fps, step: await page.eval(`window.__buildGame?.sim.step ?? null`), agents: await page.eval(AGENTS), ...(note ? { note } : {}) })
          else if (note) log.push({ i, t: i / fps, note })
        }
        return log
      }
      mkdirSync(dirname(file), { recursive: true })
      const n = Math.round(seconds * fps)
      const { width, height } = o
      const ff = spawn('ffmpeg', [
        '-y', '-loglevel', 'error',
        '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
        // A supersampled capture (scale 2) is reduced to 1920 × 1080 here: downscaled, never up.
        '-vf', `scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709,format=yuv420p`,
        '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-profile:v', 'high',
        '-r', String(fps), '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
        '-movflags', '+faststart', file,
      ], { stdio: ['pipe', 'inherit', 'inherit'] })
      const done = new Promise((res, rej) => ff.on('exit', (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))))
      const log = []
      const t0 = Date.now()
      for (let i = 0; i < n; i++) {
        const t = i / fps
        const note = onFrame ? await onFrame(t, i) : undefined
        // A shot that ends on an event (a structure matured, and its hold) says so; the frame
        // that says it is not recorded.
        if (note?.stop) break
        await s.settle()
        const ran = await page.eval(`window.__clock.tick(${dt})`)
        const { data } = await page.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true })
        const state = await s.run((r, g, w) => ({ pose: w.__buildPose?.() ?? null, step: g?.sim.step ?? null, living: g?.living.length ?? null, now: w.__clock.now(), gameSeconds: w.__debugTiming?.seconds ?? null, gameFrames: w.__debugTiming?.frames ?? null }))
        log.push({ i, t: +t.toFixed(4), callbacks: ran, ...state, ...(s.track ? { agents: await page.eval(AGENTS) } : {}), ...(note ? { note } : {}) })
        if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise((r) => ff.stdin.once('drain', r))
        if (i % fps === 0) process.stdout.write(`\r  ${file.split('/').pop()}: ${i}/${n} frames, ${((Date.now() - t0) / 1000).toFixed(0)} s`)
      }
      ff.stdin.end()
      await done
      process.stdout.write(`\r  ${file.split('/').pop()}: ${log.length} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`)
      return log
    },
  }
  return s
}
