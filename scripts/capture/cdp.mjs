// A minimal Chrome DevTools Protocol client: launch headless Chrome, open one page, send commands.
// Node 22's global WebSocket — nothing to install. Playwright would do the same with a 100 MB download.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

/**
 * GPU first: on this Mac, new headless with ANGLE on Metal renders with the same GPU the
 * interactive game uses. `--gl=swiftshader` is the fallback (software, slow, slightly different
 * rasterisation) for machines without one.
 */
const GL_FLAGS = {
  metal: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  swiftshader: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
}

export async function launch({ width = 1920, height = 1080, scale = 1, gl = 'metal', profileDir } = {}) {
  const dir = profileDir ?? mkdtempSync(join(process.env.CAPTURE_TMP ?? tmpdir(), 'wildform-capture-'))
  const proc = spawn(CHROME, [
    '--headless=new',
    `--user-data-dir=${dir}`,
    '--remote-debugging-port=0',
    `--window-size=${width},${height}`,
    `--force-device-scale-factor=${scale}`,
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    // A hidden or occluded page would be throttled; the capture drives frames itself anyway.
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    ...GL_FLAGS[gl],
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = ''
    const t = setTimeout(() => reject(new Error('Chrome did not start')), 20000)
    proc.stderr.on('data', (d) => {
      buf += d
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) {
        clearTimeout(t)
        resolve(m[1])
      }
    })
    proc.on('exit', (c) => reject(new Error(`Chrome exited ${c}: ${buf.slice(-400)}`)))
  })
  const browser = await connect(wsUrl)
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const page = browser.session(sessionId)
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false })
  const close = async () => {
    const exited = new Promise((r) => (proc.exitCode !== null ? r() : proc.once('exit', r)))
    try { await browser.send('Browser.close') } catch { /* already gone */ }
    await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))])
    proc.kill()
    // Chrome may still be flushing its profile for a moment; a leftover temp dir is harmless.
    if (!profileDir) try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* left in tmp */ }
  }
  return { browser, page, close }
}

function connect(url) {
  const ws = new WebSocket(url)
  let id = 0
  const waiting = new Map()
  const listeners = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && waiting.has(msg.id)) {
      const { resolve, reject } = waiting.get(msg.id)
      waiting.delete(msg.id)
      msg.error ? reject(new Error(`${msg.error.message} ${msg.error.data ?? ''}`)) : resolve(msg.result)
    } else if (msg.method) for (const l of listeners) l(msg)
  }
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const m = ++id
      waiting.set(m, { resolve, reject })
      ws.send(JSON.stringify({ id: m, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
  const ready = new Promise((r) => (ws.onopen = r))
  const api = {
    send: async (method, params) => (await ready, send(method, params)),
    on: (fn) => listeners.push(fn),
    session: (sid) => ({
      send: async (method, params) => (await ready, send(method, params, sid)),
      on: (method, fn) => listeners.push((m) => m.sessionId === sid && m.method === method && fn(m.params)),
      /** Evaluates an expression in the page, awaiting a promise; returns its JSON value. */
      eval: async (expression) => {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sid)
        if (r.exceptionDetails) throw new Error(`page: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`)
        return r.result.value
      },
    }),
  }
  return api
}
