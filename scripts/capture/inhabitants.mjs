// R11–R16: the inhabitant session for V05 (brief: final-review/handoff/recording-status.md, "Inhabitant
// session"). The residents' movement is not changed or smoothed: windows where it is already calm
// are found by scouting (scout.mjs + motion.mjs, every resident logged every frame of a dry run)
// and only those are filmed. Every world here is set up through Play's own paths, as the
// storyboard's are, and runs at 1× from a deterministic start, so a scouted window replays frame
// for frame when it is recorded.
import { readFileSync } from 'node:fs'
import { aim, ease } from './camera.mjs'
import { clean, developed, recipe } from './storyboard.mjs'
import { SHOTS as ADD } from './additional.mjs'

const OUT = 'additional-footage'

// ---------------------------------------------------------------- worlds

/**
 * The developed town (preset 7, every wall foot sown, grown from step 0) at `start`, then run at 1×
 * with the UI hidden. `drapers` hangs Drapers from the tallest tops first (more structures).
 */
function town(start, { drapers = 0, warm = 150 } = {}) {
  return async (s) => {
    const w = await developed(s, start, { outer: true }, drapers)
    await clean(s)
    await s.run((r) => r.api.closeUps(true))
    await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
    await s.advance(warm)
    return { config: { world: `preset 7 (world seed 7, layout seed 3) sown on every wall foot (sowFacing outer)${drapers ? `, ${drapers} Drapers` : ''}, grown from step 0 to ${start}`, ...w, speed: '1×, running (weather moving)', ui: 'hidden', warmUp: `${warm} frames at 1×` } }
  }
}

/** A recipe world (specimens.ts), grown to `until`, then run at 1× with the UI hidden. */
function specimen(expr, until, { warm = 150 } = {}) {
  return async (s) => {
    const r = await recipe(s, expr)
    const grown = await s.eval(`(() => { const g = window.__buildGame; while (g.sim.step < ${until}) window.__buildGrowTo(Math.min(${until}, g.sim.step + 25)); return { step: g.sim.step, structures: g.living.map((l) => l.kind + (l.matured ? '' : ' (growing)')) } })()`)
    await clean(s)
    await s.run((r) => r.api.closeUps(true))
    await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
    await s.advance(warm)
    return { config: { world: `recipe ${expr}, grown from step 0 to ${until}`, ...r, ...grown, speed: '1×, running', ui: 'hidden', warmUp: `${warm} frames at 1×` } }
  }
}

// ---------------------------------------------------------------- cameras from a scouted path
//
// The world replays frame for frame (checked per clip: the recording's resident log against the
// scout's), so a camera can be planned from the whole path at once. A follow then needs no
// feedback: its target is the resident's drawn position averaged over a Gaussian window *around*
// each frame (σ in seconds) — no lag behind a turn, no correction after it, and the body's own
// small shoves left visible rather than chased. The residents themselves are only watched.

const SCOUT = new URL('../../final-review/scout/', import.meta.url).pathname
const tracks = new Map()
/**
 * Resident `id`'s drawn position per frame of a scout log (town units: the simulation's ÷ 3). A
 * segmented scout (the winning world: R01's replay, then the tail) is indexed within `seg` — R12
 * medium take 1 indexed the whole log and followed where Blossom was 14 s into the playthrough.
 */
export function track(file, id, seg = null) {
  const key = `${file}#${id}#${seg}`
  if (!tracks.has(key)) {
    let log = JSON.parse(readFileSync(SCOUT + file, 'utf8'))
    if (seg) log = log.filter((f) => f.seg === seg)
    tracks.set(key, log.map((f) => {
      const a = f.agents?.find((x) => x.id === id)
      if (!a) return null
      const k = a.s
      return { t: f.t, b: a.b, up: a.u, pos: [0, 1, 2].map((j) => (a.p[j] + a.o[j] + a.e[j] + a.u[j] * k) / 3) }
    }))
  }
  return tracks.get(key)
}
/** The path's position at scout time `t`, Gaussian-averaged over ±2σ. */
export function smoothAt(path, t, sigma) {
  const fps = 30, c = Math.round(t * fps), r = Math.ceil(2 * sigma * fps)
  let w = 0
  const m = [0, 0, 0]
  for (let k = c - r; k <= c + r; k++) {
    const q = path[Math.max(0, Math.min(path.length - 1, k))]
    if (!q) continue
    const g = Math.exp(-(((k - c) / fps) ** 2) / (2 * sigma * sigma))
    for (let j = 0; j < 3; j++) m[j] += q.pos[j] * g
    w += g
  }
  return m.map((v) => v / w)
}
/**
 * A follow from a scouted path: aimed `lift` above the smoothed position, from `bearing` (eased
 * through `drift` degrees over the clip), `elevation`, `distance`. `at`: the clip's start in scout
 * time. Returns the frame function; logs where the resident is on screen, for the framing check.
 */
export function follow({ scout, seg = null, id, at, seconds, bearing, elevation = 14, distance = 3, drift = 0, sigma = 1.2, lift = 0.08, push = 0, show = [id] }) {
  return async (s, ctx, t) => {
    const path = track(scout, id, seg)
    const g = smoothAt(path, at + t, sigma)
    const u = ease.inOutSine(Math.min(1, t / seconds))
    const pose = aim([g[0], g[1] + lift, g[2]], { bearing: bearing + drift * u, elevation, distance: distance * (1 - push * u) })
    await s.camera(pose)
    return onScreen(s, show)
  }
}
/**
 * A camera standing still and turning to keep the resident in frame: placed at `position`, aimed at
 * the smoothed path (Gaussian σ) `lift` above it. Nothing about it can pass into a wall mid-shot —
 * the follow that does (R12 close-up take 1, 3.6 s in) tracks the walk sideways into a building.
 */
export function pan({ scout, seg = null, id, at, position, sigma = 1.2, lift = 0.08, show = [id] }) {
  return async (s, ctx, t) => {
    const g = smoothAt(track(scout, id, seg), at + t, sigma)
    await s.camera({ position, target: [g[0], g[1] + lift, g[2]] })
    return onScreen(s, show)
  }
}
/** A fixed (or slowly drifting) camera: `from` → `to` poses eased over the clip. */
export function hold(from, to = from, seconds = 16, id = null) {
  return async (s, ctx, t) => {
    const u = ease.inOutSine(Math.min(1, t / seconds))
    const mix = (a, b) => a.map((v, k) => v + (b[k] - v) * u)
    await s.camera({ position: mix(from.position, to.position), target: mix(from.target, to.target) })
    return id === null ? undefined : onScreen(s, id)
  }
}
/** Where residents `ids` are drawn on screen (fractions of the frame; null if not awake), for the framing check. */
async function onScreen(s, ids) {
  const list = Array.isArray(ids) ? ids : [ids]
  const at = await s.eval(`(() => { const P = window.__inhabitants; return ${JSON.stringify(list)}.map((id) => { const a = P.agents.find((x) => x.id === id); if (!a || a.life !== 'awake') return null; const k = a.stand; const q = [0, 1, 2].map((j) => (a.pos[j] + a.offset[j] + a.exit[j] + a.up[j] * (k + 0.1)) / 3); const [x, y] = window.__project(...q); return [+(x / innerWidth).toFixed(3), +(y / innerHeight).toFixed(3)] }) })()`)
  return { screen: at }
}

// A wide fixed view while scouting (nothing is recorded; the camera only keeps the page drawing).
const WIDE = aim([0, 1.6, -1], { bearing: 20, elevation: 30, distance: 24 })
const scoutFrame = async (s, ctx, t, i) => { if (!i) await s.camera(WIDE) }

/**
 * A session of clips from one scouted world: `lead` is replayed dry up to each clip, so clip k
 * starts at scout time `at` exactly. Each clip: { file, at, seconds, frame, describe, section,
 * use: [in, out] in clip seconds (the scouted clean window), glitches: [[from, to, what]], quality }.
 */
function session(setup, clips, base = {}) {
  const segments = []
  let now = 0
  for (const c of clips) {
    if (c.at > now) segments.push({ file: `lead→${c.file}`, dry: true, seconds: +(c.at - now).toFixed(4), frame: scoutFrame })
    segments.push({
      ...c,
      // A technical clip switches the game's own overlays on at its first frame (and the next clip off).
      frame: c.debug !== undefined || c.clean ? async (s, ctx, t, i, seg) => {
        if (!i) await s.set((r, g, w, d) => r.setDebug(d ?? { inhabitants: false, paths: false, select: null }), c.debug ?? null)
        if (!i && c.debug) ctx.config = { ...ctx.config, overlays: 'State & target, Navigation paths; resident selected' }
        return c.frame(s, ctx, t, i, seg)
      } : c.frame,
      edit: () => ({ in: c.use[0], out: c.use[1] }),
    })
    now = c.at + c.seconds
  }
  return {
    out: OUT, ...base, segments,
    async setup(s) {
      const ctx = await setup(s)
      // Every frame of every clip logs each resident (session.mjs): the motion review runs on the
      // recording itself, and its path is compared with the scout's to prove the replay matched.
      s.track = true
      return ctx
    },
  }
}

/** The winning world: R01's whole replay dry, then `clips` scheduled from the tail's start. */
function winning(clips, title) {
  const tail = session(async () => ({}), clips)
  return {
    ...ADD.R01, out: OUT, title,
    segments: [...ADD.R01.segments.map((g) => ({ ...g, dry: true })), ...tail.segments],
    async setup(s, take) {
      const ctx = await ADD.R01.setup.call(ADD.R01, s, take)
      s.track = true
      return ctx
    },
  }
}

export const SHOTS = {
  // Scouting worlds: 150 s each at 1×, from a start inside a season (seasons are 500 steps; 1× is 8 steps a second).
  W: {
    out: OUT, title: 'Scouting worlds (not recorded)', seconds: 150,
    takes: {
      summer: { file: 'W_town-summer', start: 2560 },
      autumn: { file: 'W_town-autumn', start: 3060 },
      winter: { file: 'W_town-winter', start: 3560 },
      spring: { file: 'W_town-spring', start: 4060 },
      drapers: { file: 'W_town-drapers', start: 2560, drapers: 6 },
      late: { file: 'W_town-late', start: 5060 },
      bridge: { file: 'W_bridge-recipe', recipe: "RECIPES.bridge[1]", start: 1110 },
    },
    async setup(s, take) { return take.recipe ? specimen(take.recipe, take.start)(s) : town(take.start, { drapers: take.drapers ?? 0 })(s) },
    frame: scoutFrame,
  },
  // The developed town with six Drapers (W drapers), autumn into winter: one roof the two residents share.
  RD: session(town(2560, { drapers: 6 }), [
    {
      file: 'R11_peaceful-walk_three-quarter', at: 83.2, seconds: 12,
      describe: 'The yellow resident walks the length of a leaf-covered roof in autumn, toward the camera; a soft three-quarter follow, the stream and the orange woods behind',
      section: 'V05 Act II inhabitants (peaceful walking); Act I/III autumn',
      use: [0.6, 10.1],
      frame: follow({ scout: 'W_drapers.frames.json', id: 3, at: 83.2, seconds: 12, bearing: 28, elevation: 11, distance: 1.9, drift: -14, sigma: 1.0 }),
    },
    {
      file: 'R13_multiple-inhabitants_fixed-camera', at: 104.5, seconds: 18,
      describe: 'Two residents on one autumn roof: Blossom walks over and they idle side by side; then the yellow one sets off across the roof and stops to look out; fixed camera, a slow push in',
      section: 'V05 Act II inhabitants (several at once)',
      use: [2.5, 6.7],
      frame: hold(aim([5.0, 3.22, -3.3], { bearing: 18, elevation: 14, distance: 4.3 }), aim([5.0, 3.22, -3.3], { bearing: 14, elevation: 13, distance: 3.9 }), 18, [3, 4]),
    },
    {
      file: 'R15_winter-inhabitants_resting', at: 127.5, seconds: 18,
      describe: 'Early winter: both residents rest on the roof they share, a little apart, as the season turns; fixed, a slow drift',
      section: 'V05 intro/ending (winter); Act II several at once',
      use: [0.5, 17.5],
      frame: hold(aim([5.0, 3.2, -3.45], { bearing: 335, elevation: 11, distance: 3.7 }), aim([5.0, 3.2, -3.45], { bearing: 322, elevation: 11, distance: 3.5 }), 18, [3, 4]),
    },
  ], { title: 'Inhabitants: the drapers town, one shared roof' }),
  // The spring town (W spring), two sessions: the same minutes hold both a bridge walk and a canopy visit.
  RS1: session(town(4060), [
    {
      file: 'R12_bridge-exploration_closeup', at: 14.8, seconds: 8,
      describe: 'Close on the yellow resident walking a living bridge in spring, side-on, the stream and meadow behind; the camera stands still and turns with it',
      section: 'V05 Act II living architecture (bridge exploration)',
      use: [0.55, 6.65],
      // Take 1 followed alongside (bearing 36°, 1.5 out) and went into a building 3.6 s in; take 2 pans from a fixed point on the open side.
      frame: pan({ scout: 'W_spring.frames.json', id: 3, at: 14.8, position: [3.0, 2.2, -1.0], sigma: 1.0, lift: 0.07, show: [3, 4] }),
    },
  ], { title: 'Inhabitants: the spring town, a bridge walk' }),
  RS2: session(town(4060), [
    {
      file: 'R14_architecture_canopy', at: 17.5, seconds: 18,
      describe: 'Blossom on a living canopy deck above the terraces in spring: it looks out, wanders a few steps toward the camera, settles; fixed, a slow drift',
      section: 'V05 Act II inhabitants and living architecture',
      use: [0.5, 17.5],
      frame: hold(aim([3.5, 3.24, -5.65], { bearing: 222, elevation: 15, distance: 3.2 }), aim([3.5, 3.22, -5.65], { bearing: 236, elevation: 14, distance: 2.9 }), 18, 4),
    },
  ], { title: 'Inhabitants: the spring town, a canopy' }),
  // The town in autumn (W autumn): both residents on one leaf-covered roof.
  RA: session(town(3060), [
    {
      file: 'R13_autumn-pair_two-shot', at: 22.9, seconds: 12,
      describe: 'Mid-autumn: Blossom and the yellow resident together on a roof deep in fallen leaves, looking out, resting, a few steps; a two-shot, fixed, drifting slowly round',
      section: 'V05 Act II several at once; intro/ending autumn',
      use: [0.47, 11.47],
      frame: hold(aim([4.28, 3.21, -3.0], { bearing: 52, elevation: 12, distance: 2.7 }), aim([4.28, 3.21, -3.0], { bearing: 36, elevation: 11, distance: 2.45 }), 12, [3, 4]),
    },
  ], { title: 'Inhabitants: an autumn roof, two residents' }),
  // The drapers town again: the yellow resident's walk across the shared roof (R13's wide) seen close.
  RD2: session(town(2560, { drapers: 6 }), [
    {
      file: 'R11_peaceful-walk_side-closeup', at: 112.4, seconds: 8,
      describe: 'Close, side-on: the yellow resident leaves Blossom’s side and walks across the leaf-covered roof in late autumn, the stream beyond; the camera stands still and turns with it',
      section: 'V05 Act II inhabitants (peaceful walking, close)',
      use: [0.47, 7.5],
      frame: pan({ scout: 'W_drapers.frames.json', id: 3, at: 112.4, position: [6.22, 3.56, -2.05], sigma: 1.0, lift: 0.07, show: [3, 4] }),
    },
  ], { title: 'Inhabitants: a roof walk, close' }),
  // The town scouted from winter (W winter), by now spring: Blossom's walk along a roof.
  RW: session(town(3560), [
    {
      file: 'R11_peaceful-walk_side-closeup', at: 136.7, seconds: 10,
      describe: 'Close on Blossom walking along a leafy roof in spring, from the side to three-quarters as she passes the camera; it stands still and turns with her',
      section: 'V05 Act II inhabitants (peaceful walking, close)',
      use: [0.57, 8.73],
      frame: pan({ scout: 'W_winter.frames.json', id: 4, at: 136.7, position: [4.05, 3.46, -3.5], sigma: 1.0, lift: 0.07, show: [4, 3] }),
    },
  ], { title: 'Inhabitants: a roof walk, close' }),
  // The genuine winning world, two sessions: H's playthrough replayed to its win (R01's segments,
  // dry, exactly as recorded — scouted at the recording's own size, see scout.mjs), then the tail.
  RH1: winning([
    {
      file: 'R12_bridge-exploration_medium', at: 14.1, seconds: 11,
      describe: 'The winning world: Blossom explores the living bridge the player grew, pausing midway; side-on medium follow, the meadow and stream beyond',
      section: 'V05 Act II/III bridge exploration (replaces C39’s R01 explore range)',
      use: [0.53, 9.77],
      frame: follow({ scout: 'WH.frames.json', seg: 'WH_tail', id: 4, at: 14.1, seconds: 11, bearing: 18, elevation: 9, distance: 2.3, drift: 14, sigma: 1.1, show: [4, 3] }),
    },
    {
      file: 'R14_architecture_balcony', at: 104.1, seconds: 10,
      describe: 'The winning world in autumn: Blossom steps along the living balcony, stops to look out over the town, and settles; a slow drift round her',
      // Take 1 sat low and level (bearing 296°, 6°) to keep Bark's climb below the frame, and looked through the balcony's root supports.
      section: 'V05 Act II inhabitants and living architecture (replaces C27’s R02 range)',
      use: [0.5, 9.1],
      frame: hold(aim([2.85, 2.68, -0.7], { bearing: 322, elevation: 16, distance: 2.15 }), aim([2.8, 2.68, -0.7], { bearing: 310, elevation: 15, distance: 2.0 }), 10, [4, 3]),
    },
  ], 'Inhabitants: the winning world'),
  RH2: winning([
    {
      file: 'R16_balcony-state_debug', at: 104.1, seconds: 10,
      describe: 'R14’s balcony visit, frame for frame, with the game’s own overlays: Blossom selected — its state and target, its route — through travelling → observing → idle',
      section: 'V05 Act II inhabitants — state, target, route (pair with R14_architecture_balcony)',
      use: [0.5, 9.1],
      debug: { inhabitants: true, paths: true, select: { kind: 'inhabitant', id: 4 } },
      frame: hold(aim([2.85, 2.68, -0.7], { bearing: 322, elevation: 16, distance: 2.15 }), aim([2.8, 2.68, -0.7], { bearing: 310, elevation: 15, distance: 2.0 }), 10, [4, 3]),
    },
  ], 'Inhabitants: the winning world, debug'),
  RS3: session(town(4060), [
    {
      file: 'R12_bridge-exploration_wide', at: 14.8, seconds: 8,
      describe: 'The spring town wide: the yellow resident crosses the living bridge between two buildings while Blossom looks out from the canopy above; fixed, a slow push in',
      section: 'V05 Act II living architecture (bridge, both buildings, both residents)',
      use: [0.55, 6.65],
      // Take 1 aimed past the bridge (bearing 28°) and framed one building's wall; take 2 is the framing sheet's 225° at 7.5 units.
      frame: hold(aim([3.08, 1.95, -2.74], { bearing: 226, elevation: 16, distance: 7.5 }), aim([3.08, 1.95, -2.74], { bearing: 219, elevation: 15, distance: 7.0 }), 8, [3, 4]),
    },
  ], { title: 'Inhabitants: the spring town, wide' }),
  // The genuine winning world: H's playthrough replayed to its win (R01's segments, all dry), then
  // watched for 180 s more after R02 — the residents' life in it after the bridge.
  WH: {
    ...ADD.R01, out: OUT, title: 'Scouting the winning world (not recorded)',
    segments: [...ADD.R01.segments.map((g) => ({ ...g, dry: true })), { file: 'WH_tail', seconds: 180, frame: scoutFrame }],
  },
}
