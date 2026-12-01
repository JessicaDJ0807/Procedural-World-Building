// Injected into the page before any of the app's scripts (Page.addScriptToEvaluateOnNewDocument).
//
// A virtual clock for frame-by-frame capture. Until `__clock.freeze()` everything is native: the
// app loads, presets set up, and timers run in real time. After it, `performance.now`, `Date.now`
// and requestAnimationFrame belong to the capture: each `__clock.tick(ms)` moves time on by exactly
// `ms` and runs the frame callbacks once. So the game's own render loop (renderLoop.ts) gets a
// delta of exactly 1/fps every video frame, however long the GPU and the screenshot take, and the
// simulation, the camera glides and the overlays all advance on that one time basis.
//
// CSS transitions and animations run on the compositor's clock, not JS's; they are paused and
// stepped by hand (Web Animations API), so a card that slides in takes its real duration in the
// video rather than finishing between two slow captured frames.
;(() => {
  const nativeRaf = window.requestAnimationFrame.bind(window)
  const nativeCaf = window.cancelAnimationFrame.bind(window)
  const nativeNow = performance.now.bind(performance)
  const nativeDateNow = Date.now
  let virtual = false
  let vNow = 0
  let dateOffset = 0
  let nextId = 1
  /** Callbacks waiting for the next virtual frame. */
  const queue = new Map()
  /** Callbacks requested before the freeze, still waiting on a native frame: id → [handle, cb]. */
  const pendingNative = new Map()

  window.requestAnimationFrame = (cb) => {
    const id = nextId++
    if (virtual) {
      queue.set(id, cb)
      return id
    }
    const h = nativeRaf((t) => {
      pendingNative.delete(id)
      if (virtual) queue.set(id, cb)
      else cb(t)
    })
    pendingNative.set(id, [h, cb])
    return id
  }
  window.cancelAnimationFrame = (id) => {
    queue.delete(id)
    const p = pendingNative.get(id)
    if (p) {
      nativeCaf(p[0])
      pendingNative.delete(id)
    }
  }
  performance.now = () => (virtual ? vNow : nativeNow())
  Date.now = () => (virtual ? Math.round(dateOffset + vNow) : nativeDateNow())

  const held = new WeakSet()
  const stepAnimations = (ms) => {
    for (const a of document.getAnimations()) {
      if (a.playState === 'running') {
        a.pause()
        held.add(a)
      }
      if (!held.has(a) || a.currentTime === null) continue
      const end = a.effect?.getComputedTiming().endTime
      const t = Number(a.currentTime) + ms
      if (Number.isFinite(end) && t >= end) {
        held.delete(a)
        a.finish()
      } else a.currentTime = t
    }
  }

  window.__clock = {
    get virtual() {
      return virtual
    },
    now: () => vNow,
    /** From now on, time moves only on `tick`. */
    freeze() {
      if (virtual) return
      vNow = nativeNow()
      dateOffset = nativeDateNow() - vNow
      virtual = true
      for (const [id, [h, cb]] of pendingNative) {
        nativeCaf(h)
        queue.set(id, cb)
      }
      pendingNative.clear()
      stepAnimations(0)
    },
    /** Time on by `ms`, then one frame: every callback waiting runs once, with the new time. */
    tick(ms) {
      vNow += ms
      stepAnimations(ms)
      const cbs = [...queue.values()]
      queue.clear()
      for (const cb of cbs) cb(vNow)
      return cbs.length
    },
    /** Back to real time (for setting up the next shot interactively). */
    release() {
      if (!virtual) return
      virtual = false
      const cbs = [...queue.values()]
      queue.clear()
      for (const cb of cbs) window.requestAnimationFrame(cb)
      for (const a of document.getAnimations()) if (held.has(a)) a.play()
    },
  }

  // A drawn cursor for gameplay clips: a headless screenshot has no system pointer. The capture
  // moves it to where it sends each mouse event, so it is exactly where the click lands.
  window.__cursor = (x, y, down = false) => {
    let el = document.getElementById('__capture-cursor')
    if (!el) {
      el = document.createElement('div')
      el.id = '__capture-cursor'
      el.style.cssText = 'position:fixed;left:0;top:0;width:28px;height:28px;pointer-events:none;z-index:2147483647;will-change:transform'
      el.innerHTML =
        '<svg width="28" height="28" viewBox="0 0 28 28"><path d="M3 2 L3 22 L8.2 17.2 L11.6 25 L15 23.6 L11.7 16 L19 16 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>'
      document.documentElement.appendChild(el)
    }
    if (x === null) {
      el.style.display = 'none'
      return
    }
    el.style.display = 'block'
    el.style.transform = `translate(${x - 3}px, ${y - 2}px) scale(${down ? 0.88 : 1})`
  }
})()
