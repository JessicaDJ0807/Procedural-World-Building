// The final review's pilot shots. Each sets up *conditions* through Play's own paths — a
// demonstration preset (demoPresets.ts), seeds handed to BuildGame.plant, the Debug panel's
// toggles, the toolbar's buttons clicked — and then only reads the simulation: what grows, forms
// and matures is advance()'s. Shots that wait for an event (P04) watch the game's own state each
// frame (game.living) rather than guessing a time, and stop a set hold after it.
//
// A shot: { id, slug, title, takes: { [variant]: options }, setup(s, take) → context,
//           seconds (max), frame(s, ctx, t, i, take) → note | { stop: true } }
import { aim, closeUp, ease, isometric, lowAngle, move, orbit, fixed } from './camera.mjs'

// ---------------------------------------------------------------- scenes shared between shots

/** Preset 7 (seed 7, layout seed 3), every wall foot sown (sowing.ts), grown to `until` in 25-step chunks so Play's seasons set the weather as they would. */
async function developedTown(s, until = 2700) {
  const preset = await s.preset('complete')
  const grown = await s.eval(`(async () => {
    const { sowFacing } = await import('/scripts/capture/sowing.ts')
    const g = window.__buildGame
    const sow = sowFacing(g, { outer: true })
    const planted = sow.filter((x) => g.plant(x.species, x.cell)).length
    window.__buildRefresh()
    while (g.sim.step < ${until}) window.__buildGrowTo(g.sim.step + 25)
    return { seeds: sow.length, planted, step: g.sim.step, structures: g.living.map((l) => l.kind + (l.matured ? '' : ' (growing)')) }
  })()`)
  return { preset, ...grown }
}

/** Preset 7 and the Climber's stage (sowing.ts climberStage): not planted yet. */
async function climberScene(s) {
  const preset = await s.preset('complete')
  const stage = await s.eval(`(async () => {
    const { climberStage } = await import('/scripts/capture/sowing.ts')
    const { serializeWorld, deserializeWorld } = await import('/src/build/worldState.ts')
    const { BuildGame } = await import('/src/build/game.ts')
    const g = window.__buildGame
    const copy = () => { const { head, body } = serializeWorld(g); const t = new BuildGame(); t.load(deserializeWorld(JSON.parse(JSON.stringify(head)), body)); return t }
    const r = climberStage(g, copy)
    const b = g.building, c = r.best.cell
    return { ...r, p: [b.px[c] / 3, b.py[c] / 3, b.pz[c] / 3], n: [Math.round(b.nx[c]), Math.round(b.ny[c]), Math.round(b.nz[c])] }
  })()`)
  const [x, , z] = stage.p
  const [nx, , nz] = stage.n
  const side = [nz, 0, -nx]
  // Framed for a plant that climbs about two storeys and a half (9.5 growth units in 600 steps):
  // the near limit lifted as the Debug panel's own close-up does.
  const framing = {
    close: { target: [x, 0.25, z], position: [x + nx * 1.6 + side[0] * 0.5, 0.75, z + nz * 1.6 + side[2] * 0.5] },
    mid: { target: [x - side[0] * 0.3, 1.4, z - side[2] * 0.3], position: [x - side[0] * 0.3 + nx * 4.9 + side[0] * 1.3, 2.3, z - side[2] * 0.3 + nz * 4.9 + side[2] * 1.3] },
  }
  await s.run((r) => r.api.closeUps(true))
  return { preset, stage: { cell: stage.best.cell, grew: stage.best, tried: stage.tried.length, p: stage.p, n: stage.n }, framing }
}

const plant = (s, species, cell) => s.run((r, g, w, a) => { const ok = g.plant(a[0], a[1]); w.__buildRefresh(); return ok }, [species, cell])
const once = () => {
  const done = new Set()
  return (key) => (done.has(key) ? false : (done.add(key), true))
}

// ---------------------------------------------------------------- the shots

export const SHOTS = {
  P01: {
    slug: 'cinematic-orbit',
    title: 'Cinematic world orbit',
    seconds: 14,
    takes: {
      isometric: { describe: 'Elevated isometric (35° down, 20 units out), 55° eased orbit', at: (t) => isometric(t, 20, 20), turn: 55 },
      'low-angle': { describe: 'Low cinematic angle (8° up, 16.5 units out), 45° eased orbit', at: (t) => lowAngle([t[0], 1.3, t[2]], 16.5, -5, 8), turn: 45 },
    },
    async setup(s, take) {
      const town = await developedTown(s)
      await s.set((r) => { r.actions.setRecording({ hideUI: true, hidePanel: true }); r.setSpeed(1); r.setRunning(true) })
      const { target } = await s.town()
      const start = take.at(target)
      await s.camera(start)
      // Five seconds of life before the take: the structure notes (3.6 s) fade, residents stir.
      await s.advance(150)
      return { town, path: orbit(start, take.turn, 0, this.seconds), config: { preset: 'complete (7)', worldSeed: 7, layoutSeed: 3, sowing: 'sowFacing({ outer: true }): a Climber + Spreader pair twice at every wall foot', grownTo: town.step, structures: town.structures, simulation: 'running ×1 (8 steps/s)', overlays: 'none', ui: 'hidden (Hide game UI + Hide this panel)', camera: { start, orbitDegrees: take.turn, easing: 'inOutSine over the whole take' } } }
    },
    frame: (s, ctx, t) => s.camera(ctx.path(t)),
  },

  P02: {
    slug: 'growth-timelapse',
    title: 'Vegetation growth timelapse',
    seconds: 18,
    takes: {
      'close-to-mid': { describe: 'Close on the seed, one eased dolly out to medium-close as growth starts, then fixed', moveIn: true },
      'fixed-mid': { describe: 'Fixed medium-close throughout (the seed is small at this distance)', moveIn: false },
    },
    async setup(s, take) {
      const scene = await climberScene(s)
      await s.set((r) => { r.actions.setRecording({ hideUI: true, hidePanel: true }); r.setRunning(false); r.setSpeed(16); r.setDebug({ timeScale: 0.4 }) })
      const planted = await plant(s, 0, scene.stage.cell)
      const path = take.moveIn ? move(scene.framing.close, scene.framing.mid, 2.2, 5.2, ease.smoother) : fixed(scene.framing.mid)
      await s.camera(path(0))
      await s.advance(60)
      return { ...scene, planted, path, until: 600, config: { preset: 'complete (7)', worldSeed: 7, layoutSeed: 3, seed: { species: 'Climber', cell: scene.stage.cell, chosenBy: 'climberStage: of 10 sunlit outer wall feet, the one whose Climber grew tallest in 600 steps on a copy of the world', grewInTrial: scene.stage.grew }, simulation: 'paused 2 s; then ×16 with Debug time scale 0.4 = 51.2 steps/s until step 600; then stopped (held)', overlays: 'none', ui: 'hidden', camera: take.moveIn ? { from: scene.framing.close, to: scene.framing.mid, move: '2.2–5.2 s, smootherstep' } : { fixed: scene.framing.mid } } }
    },
    async frame(s, ctx, t) {
      await s.camera(ctx.path(t))
      ctx.first ??= once()
      if (t >= 2 && ctx.first('run')) await s.set((r) => r.setRunning(true))
      const step = await s.run((r, g) => g.sim.step)
      if (step >= ctx.until && ctx.first('hold')) {
        await s.set((r) => r.setRunning(false))
        return { event: `growth stopped at step ${step}` }
      }
    },
  },

  P03: {
    slug: 'debug-reveal',
    title: 'Vegetation debug reveal',
    seconds: 15,
    takes: { 'nodes-direction': { describe: 'P02’s medium-close framing: clean → Growth nodes + direction → 8 single ticks → running → overlays off' } },
    async setup(s) {
      const scene = await climberScene(s)
      await s.set((r) => { r.actions.setRecording({ hideUI: true, hidePanel: true }); r.setRunning(false); r.setSpeed(4) })
      await plant(s, 0, scene.stage.cell)
      // The plant a little way up the wall before the take, so there are tips to show.
      await s.run((r, g, w) => w.__buildGrowTo(70))
      await s.camera(scene.framing.mid)
      await s.advance(60)
      return { ...scene, config: { preset: 'complete (7)', worldSeed: 7, layoutSeed: 3, seed: { species: 'Climber', cell: scene.stage.cell }, startStep: 70, timeline: ['0–1.5 s clean, stopped', '1.5 s Growth nodes + Growth direction on, Debug Pause on', '2.5–7.3 s Step 1 tick × 8 (one every 0.6 s)', '7.6 s Pause off: ×4 × time scale 0.5 = 16 steps/s', '11.2 s stopped; overlays off — the plant revealed', 'hold to 15 s'], overlays: 'nodes, directions (recording-mode markers: 2 × pixel ratio)', ui: 'hidden', camera: { fixed: scene.framing.mid } } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.framing.mid)
      if (t >= 1.5 && ctx.first('on')) {
        await s.set((r) => { r.setDebug({ nodes: true, directions: true, paused: true }); r.setRunning(true) })
        return { event: 'overlays on, paused' }
      }
      for (let k = 0; k < 8; k++) {
        if (t >= 2.5 + k * 0.6 && ctx.first(`tick${k}`)) {
          await s.set((r) => r.setDebug((d) => ({ ...d, stepToken: d.stepToken + 1 })))
          return { event: `Step 1 tick (${k + 1}/8)` }
        }
      }
      if (t >= 7.6 && ctx.first('run')) {
        await s.set((r) => r.setDebug({ paused: false, timeScale: 0.5 }))
        return { event: 'running 16 steps/s' }
      }
      if (t >= 11.2 && ctx.first('reveal')) {
        await s.set((r) => { r.setRunning(false); r.setDebug({ nodes: false, directions: false }) })
        return { event: 'stopped; overlays off' }
      }
    },
  },

  P04: {
    slug: 'mutation',
    title: 'Plant interaction → living bridge',
    seconds: 40,
    takes: {
      debug: { describe: 'Interaction radius + Mutation points while gathering, Structure skeleton from formation, New surfaces at maturity', hidden: false },
      clean: { describe: 'The same run, frame for frame, with every overlay hidden (Hide all overlays)', hidden: true },
    },
    async setup(s, take) {
      const preset = await s.preset('mutation')
      // The preset turns its overlays on and runs at ×16; the take starts stopped and clean.
      await s.set((r, g, w, hidden) => { r.actions.setRecording({ hideUI: true, hidePanel: true }); r.setRunning(false); r.setSpeed(1); r.setDebug({ mutations: false, radius: false, skeleton: false, livingSurfaces: false, events: true, hidden }) }, take.hidden)
      const { target } = await s.town()
      const pose = aim(target, { bearing: 14, elevation: 20, distance: 11.5 })
      await s.camera(pose)
      await s.advance(60)
      return { preset, pose, config: { preset: 'mutation (5): the Architecture page’s two-column gap, Climber + Spreader on both inner faces (recipe seed 4, rain 0.55)', start: preset, timeline: ['0 s ×1 (8 steps/s), clean', '1.5 s Interaction radius + Mutation points on', 'on formation (game.living gains one): Structure skeleton on; ×1 for 2 s more', 'then ×4 (32 steps/s) until the structure is matured', 'on maturity: New surfaces on, ×1, hold 4.5 s, stop'], overlays: take.hidden ? 'all hidden (same toggles, Hide all overlays on)' : 'radius, mutations, skeleton, livingSurfaces (by stage)', ui: 'hidden', camera: { fixed: pose } } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t === 0) await s.set((r) => r.setRunning(true))
      if (t >= 1.5 && ctx.first('gather')) {
        await s.set((r) => r.setDebug({ radius: true, mutations: true }))
        return { event: 'Interaction radius + Mutation points on' }
      }
      const st = await s.run((r, g) => ({ step: g.sim.step, living: g.living.map((l) => ({ kind: l.kind, born: l.born, matured: l.matured })) }))
      const first = st.living[0]
      if (first && ctx.first('formed')) {
        ctx.formedAt = t
        await s.set((r) => r.setDebug({ skeleton: true }))
        return { event: `${first.kind} formed at step ${first.born}` }
      }
      if (ctx.formedAt !== undefined && t >= ctx.formedAt + 2 && ctx.first('fast')) {
        await s.set((r) => r.setSpeed(4))
        return { event: 'speed ×4' }
      }
      if (first?.matured && ctx.first('matured')) {
        ctx.maturedAt = t
        await s.set((r) => { r.setDebug({ livingSurfaces: true }); r.setSpeed(1) })
        return { event: `${first.kind} matured at step ${st.step}` }
      }
      if (ctx.maturedAt !== undefined && t >= ctx.maturedAt + 4.5) return { stop: true }
    },
  },

  P05: {
    slug: 'gameplay',
    title: 'Gameplay: build, choose a plant, sow, grow',
    seconds: 19,
    takes: { ui: { describe: 'Play’s own interface: Build → a block on the lawn → Climber → a seed on the wall → ▶ → ⏩ 16×' } },
    async setup(s) {
      const scene = await climberScene(s)
      await s.set((r) => { r.actions.setRecording({ hideUI: false, hidePanel: true }); r.setRunning(false); r.setSpeed(4); r.setTool('plant'); r.setSpecies(0); r.api.closeUps(false) })
      // The game's own suggestion for a first block (the tutorial's glowing block).
      const block = await s.eval(`(async () => (await import('/src/game/onboarding.ts')).blockSuggestion(window.__buildGame))()`)
      // Closer than the opening (take 01 used 17 units out: a fresh seed was a pixel), between the
      // seed's wall and the suggested block, so both clicks and what follows read.
      const pose = { target: [1.6, 1.2, 0], position: [7.5, 6.5, 11.5] }
      await s.camera(pose)
      await s.advance(60)
      const [x, , z] = scene.stage.p
      const [nx, , nz] = scene.stage.n
      const targets = {
        build: await s.centre('.game-tool', 'Build'),
        lawn: await s.project([block[0] - 7 + 0.5, 0.02, block[2] - 7 + 0.5]),
        climber: await s.centre('.game-tool.is-plant', 'Climber'),
        wall: await s.project([x + nx * 0.02, 0.32, z + nz * 0.02]),
        play: await s.centre('.game-play'),
        speed: await s.centre('.game-speed'),
        rest: [1560, 640],
      }
      // Where the cursor goes and when (seconds): eased moves, a press held 0.12 s, a pause after.
      const keys = [
        { t: 0, at: [1500, 760] },
        { t: 0.9, at: targets.build, move: 1.1, click: 'Build' },
        { t: 2.7, at: targets.lawn, move: 1.2, click: 'block on the lawn' },
        { t: 5.0, at: targets.climber, move: 1.1, click: 'Climber' },
        { t: 6.8, at: targets.wall, move: 1.2, click: 'seed on the wall' },
        { t: 9.1, at: targets.play, move: 1.1, click: '▶ Play' },
        // The toolbar's speeds cycle 1 → 4 → 16: one press from 4× is 16×.
        { t: 10.9, at: targets.speed, move: 0.6, click: '⏩ 4× → 16×' },
        { t: 13.0, at: targets.rest, move: 1.3 },
      ]
      return { scene, block, pose, targets, keys, config: { preset: 'complete (7)', worldSeed: 7, layoutSeed: 3, block: { grid: block, chosenBy: 'onboarding blockSuggestion (the tutorial’s suggested block)' }, seedCell: scene.stage.cell, clicks: keys.filter((k) => k.click).map((k) => `${k.t.toFixed(1)} s ${k.click}`), overlays: 'none', ui: 'visible (Debug panel hidden)', cursor: 'drawn by the capture (headless has no system cursor) at each dispatched mouse event', camera: { fixed: pose } } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      // Position: the latest key reached, eased from the one before over its `move` seconds.
      let prev = ctx.keys[0].at
      let pos = prev
      for (const k of ctx.keys) {
        if (t < k.t - (k.move ?? 0)) break
        const u = k.move ? ease.smoother(Math.min(1, (t - (k.t - k.move)) / k.move)) : 1
        pos = [prev[0] + (k.at[0] - prev[0]) * u, prev[1] + (k.at[1] - prev[1]) * u]
        prev = k.at
      }
      const [x, y] = pos.map((v) => Math.round(v * 10) / 10)
      for (const [n, k] of ctx.keys.entries()) {
        if (!k.click) continue
        if (t >= k.t && ctx.first(`down${n}`)) {
          await s.mouse('down', ...k.at, true)
          return { event: `press: ${k.click}` }
        }
        if (t >= k.t + 0.12 && ctx.first(`up${n}`)) {
          await s.mouse('up', ...k.at)
          const st = await s.run((r, g, w, b) => ({ tool: r.state.tool, species: r.state.species, running: r.state.running, speed: r.state.speed, block: g.town.filled(b[0], b[1], b[2]), seeds: g.seedsPlanted, step: g.sim.step }), ctx.block)
          return { event: `release: ${k.click}`, state: st }
        }
      }
      await s.mouse('move', x, y, false)
    },
  },
}
