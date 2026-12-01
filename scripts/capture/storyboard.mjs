// The final review's storyboard shots (phase 2), by the master shot list's IDs. Same rule as the
// pilots: a shot sets up *conditions* through Play's own paths — demonstration presets, the
// Architecture page's recipe worlds loaded the way the panel loads a preset (`loadWorld`), seeds
// handed to BuildGame.plant, the toolbar and Photo Mode clicked — and then only watches. Growth,
// mutation, navigation, seasons and postcards are the game's. Each writes to its Drive folder's
// mirror in final-review/footage/.
import { aim, isometric, lowAngle, ease, move, orbit, fixed, dolly } from './camera.mjs'

const FOLDER = {
  A: 'A - Intro & Cinematics', B: 'B - Site Generation', C: 'C - Building Generation', D: 'D - Vegetation Growth', E: 'E - Living Architecture',
  F: 'F - Inhabitants', G: 'G - World Variants', H: 'H - Gameplay & Ending', I: 'I - Seasons & Atmosphere', J: 'J - Postcards',
}
const once = () => {
  const done = new Set()
  return (k) => (done.has(k) ? false : (done.add(k), true))
}
/** Steps a second at Play's speed (×1/×4/×16) and the Debug time scale. */
const rate = (speed, scale = 1) => 8 * speed * scale
const clean = (s) => s.set((r) => r.actions.setRecording({ hideUI: true, hidePanel: true }))

// ---------------------------------------------------------------- worlds

/** A world from the Architecture page's recipes (specimens.ts), loaded as the panel loads a preset: detached, never saved. */
async function recipe(s, expr, name = 'Specimen') {
  await s.freeze()
  await s.eval(`(async () => {
    const { RECIPES, recipeGame } = await import('/src/architecture/specimens.ts')
    const { serializeWorld, deserializeWorld } = await import('/src/build/worldState.ts')
    const r = window.__review
    const R = ${expr}
    await r.loadWorld(${JSON.stringify(name)}, () => { const { head, body } = serializeWorld(recipeGame(R)); r.game.load(deserializeWorld(JSON.parse(JSON.stringify(head)), body)); return null })
  })()`)
  await s.eval(`new Promise((r) => setTimeout(r, 800))`)
  await s.set((r) => r.setRunning(false))
  await s.advance(30)
  return s.run((r, g) => ({ step: g.sim.step, seed: g.seed, kind: 'recipe' }))
}
/** The species stage of presets 3a/3b (demoPresets.ts SPECIES_STAGE): one tower, four seeds at the foot of its south face, seed 3. */
const STAGE = (sow) => `({ kind: 'balcony', label: 'Species comparison', columns: [[6, 6, 3]], plant: [[6, 6, 0, 1]], sow: ${JSON.stringify(sow)}, seed: 3, rain: 0.55 })`
/** The same tower with a Draper hung from its top south edge instead (the Draper is planted on edges, not wall feet). */
const DRAPER_STAGE = `({ kind: 'balcony', label: 'Species comparison', columns: [[6, 6, 3]], plant: [], drape: [[6, 2, 6, 0, 1, 'top']], seed: 3, rain: 0.55 })`

async function growTo(s, n) {
  return s.eval(`(() => { const g = window.__buildGame; while (g.sim.step < ${n}) window.__buildGrowTo(Math.min(${n}, g.sim.step + 25)); return g.sim.step })()`)
}
/** Sows a world (sowing.ts) and grows it in 25-step chunks, so Play's seasons set the weather as it goes. */
async function sowAndGrow(s, sow, until, drapers = 0) {
  return s.eval(`(async () => {
    const { sowFacing } = await import('/scripts/capture/sowing.ts')
    const g = window.__buildGame
    const list = sowFacing(g, ${JSON.stringify(sow)})
    const planted = list.filter((x) => g.plant(x.species, x.cell)).length
    // Drapers: hung from the top edge of the tallest columns' outward faces, as a player clicks an edge.
    let drapes = 0
    const tops = []
    for (let z = 0; z < 14; z++) for (let x = 0; x < 14; x++) { let h = 0; for (let y = 0; y < 8; y++) if (g.town.filled(x, y, z)) h = y + 1; if (h) tops.push([x, h - 1, z, h]) }
    tops.sort((a, b) => b[3] - a[3] || a[0] - b[0] || a[2] - b[2])
    for (const [x, y, z] of tops) {
      if (drapes >= ${drapers}) break
      for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) if (!g.town.filled(x + dx, y, z + dz) && window.__buildDraper(x, y, z, dx, dz, 'top', 0.5)) { drapes++; break }
    }
    window.__buildRefresh()
    while (g.sim.step < ${until}) window.__buildGrowTo(Math.min(${until}, g.sim.step + 25))
    return { seeds: list.length, planted, drapers: drapes, step: g.sim.step, structures: g.living.map((l) => l.kind + (l.matured ? '' : ' (growing)')), joined: g.joined }
  })()`)
}
/** Preset 7 (seed 7, layout 3) sown on every wall foot and grown: the developed town of P01. */
async function developed(s, until = 2700, sow = { outer: true }, drapers = 0) {
  const preset = await s.preset('complete')
  const grown = await sowAndGrow(s, sow, until, drapers)
  return { preset: 'complete (7): world seed 7, layout seed 3', sowing: `sowFacing(${JSON.stringify(sow)})${drapers ? ` + ${drapers} Drapers on top edges` : ''}`, ...preset, ...grown }
}
const SEASON_AT = { summer: 2750, autumn: 3250, winter: 3750, spring: 4250 }

// The developed town's framings (its blocks span x −5.5…5.5, z −4.5…2.5, four storeys; target (0, 1.6, −1)).
const T = [0, 1.6, -1]
const VIEW = {
  wide: isometric(T, 26, 30),
  iso: isometric(T, 21, 30),
  hero: lowAngle([0, 1.3, -1], 17, -5, 8),
  heroHigh: aim([0, 1.4, -1], { bearing: 15, elevation: 16, distance: 19 }),
  west: aim([-3.8, 1.8, -1.8], { bearing: 20, elevation: 13, distance: 12.5 }),
  east: aim([3.4, 1.6, -1.5], { bearing: 35, elevation: 12, distance: 9.5 }),
  middle: aim([0.2, 1.4, 0.5], { bearing: 10, elevation: 10, distance: 6.5 }),
}

// ---------------------------------------------------------------- the shots

export const SHOTS = {
  // ======================================================== B — site generation
  B01: {
    folder: FOLDER.B, title: 'Site layers revealed', section: '0:30–0:36 B01', seconds: 16,
    technique: 'Perlin + ridged terrain; the stream as the cheapest of 8 routes; A* paths + Chaikin; jittered-grid scatter (landscape.ts)',
    takes: {
      clean: { file: 'B01_site-layers_clean', describe: 'Preset 1 (land seed 7), whole site: all layers, then terrain only, and the layers revealed in generation order', debug: false },
      debug: { file: 'B01_site-layers_debug', describe: 'The same reveal with elevation contours over the bare terrain, the planned stream and path centrelines, and the generation bounds', debug: true },
    },
    async setup(s, take) {
      const p = await s.preset('site')
      await clean(s)
      await s.set((r) => r.setDebug({ siteLines: false, siteBounds: false }))
      const pose = await s.pose()
      return { pose, config: { ...p, preset: 'site (1): land seed 7, Minimal Start', camera: 'the panel’s Whole site view, fixed', layers: 'all → terrain only → water → paths → trees → ground cover', overlays: take.debug ? 'elevation (bare terrain), siteLines, siteBounds' : 'none' } }
    },
    async frame(s, ctx, t, i, take) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      const L = (on) => ({ terrain: true, water: on > 0, paths: on > 1, trees: on > 2, ground: on > 3 })
      if (t >= 2 && ctx.first('bare')) {
        await s.set((r, g, w, d) => r.setDebug({ layers: { terrain: true, water: false, paths: false, trees: false, ground: false }, ...(d ? { elevation: true, siteLines: true, siteBounds: true } : {}) }), take.debug)
        return { event: 'terrain only' + (take.debug ? ' · elevation, centrelines, bounds on' : '') }
      }
      for (const [k, at, name] of [[1, 4.5, 'water'], [2, 7, 'paths'], [3, 9.5, 'trees'], [4, 12, 'ground cover']]) {
        if (t >= at && ctx.first(name)) {
          await s.set((r, g, w, a) => r.setDebug({ layers: a.L, ...(a.k === 3 ? { elevation: false } : {}) }), { L: L(k), k })
          return { event: `reveal ${name}` }
        }
      }
    },
  },
  B02: {
    folder: FOLDER.B, title: 'Placement fields and candidates', section: '0:36–0:42 B02', seconds: 15,
    technique: 'Forest field sampled for groves; jittered-grid scatter kept by probability, spacing and a cap; candidates recorded at each refusal (siteDebug.ts)',
    takes: {
      wide: { file: 'B02_site-placement_debug', describe: 'Whole site: the forest field, then every tree candidate coloured by verdict, then shrubs', close: false },
      close: { file: 'B02_site-placement-close_debug', describe: 'The clearing at 45 units: forest field, tree candidates, shrub candidates — the refusals readable', close: true },
    },
    async setup(s, take) {
      const p = await s.preset('site')
      await clean(s)
      await s.set((r) => r.setDebug({ siteLines: false, siteBounds: false }))
      const pose = take.close ? aim([0, 0, 0], { bearing: 15, elevation: 52, distance: 46 }) : await s.pose()
      return { pose, config: { ...p, preset: 'site (1): land seed 7', overlays: 'siteField forest (1.5 s) → placement trees (5 s) → placement shrub (10 s)', camera: pose } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t >= 1.5 && ctx.first('field')) return (await s.set((r) => r.setDebug({ siteField: 'forest' })), { event: 'forest field' })
      if (t >= 5 && ctx.first('trees')) return (await s.set((r) => r.setDebug({ siteField: 'off', placement: 'trees' })), { event: 'tree candidates: green kept, violet spacing, red path/water, grey past the cap' })
      if (t >= 10 && ctx.first('shrub')) return (await s.set((r) => r.setDebug({ placement: 'shrub' })), { event: 'shrub candidates' })
    },
  },
  B03: {
    folder: FOLDER.B, title: 'Site variants from one camera', section: '0:42–0:48 B03', seconds: 17,
    technique: 'The same generator with a different land seed (Generation & variation → Land)',
    takes: {
      clean: { file: 'B03_site-variants_clean', describe: 'Land seeds 7 → 23 → 58 → 104, every 4 s, one fixed camera', debug: false },
      debug: { file: 'B03_site-variants_debug', describe: 'The same seeds with the planned stream and path centrelines and the bounds on', debug: true },
    },
    async setup(s, take) {
      const p = await s.preset('site')
      await clean(s)
      await s.set((r, g, w, d) => r.setDebug({ siteLines: d, siteBounds: d }), take.debug)
      const pose = await s.pose()
      return { pose, config: { ...p, preset: 'site (1)', landSeeds: [7, 23, 58, 104], switchAt: [0, 4, 8, 12], method: 'Regenerate (world seed 7, land seed n, Minimal Start), the site camera held', overlays: take.debug ? 'siteLines, siteBounds' : 'none' } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      // A whole world per land seed (the panel's Regenerate, Minimal Start): "New land only" changed
      // the land's data but the site view kept the first world's terrain and forest on screen.
      for (const [at, seed] of [[4, 23], [8, 58], [12, 104]]) {
        if (t >= at && ctx.first(seed)) {
          await s.set((r, g, w, n) => r.actions.regenerate({ world: 7, land: n, layout: null, params: {} }), seed)
          await s.eval(`new Promise((r) => setTimeout(r, 900))`)
          // A regenerated world glides to Isometric (0.8 s), and Isometric also sets the camera's
          // distance limit back to 45 — so the site pose (~110 out) came back clamped closer. The
          // panel's own Whole site view, at once: its limit and its pose.
          await s.run((r) => r.api.view('site', 0))
          return { event: `land seed ${seed}` }
        }
      }
    },
  },

  // ======================================================== C — building generation
  C01: {
    folder: FOLDER.C, title: 'Guided Start: candidates in place', section: '0:48–0:54 C01', seconds: 19,
    technique: 'Generate and test: 12 seeded grammar candidates, hard checks, the best four built and re-checked, scored (guidedStart.ts, layout.ts)',
    takes: { debug: { file: 'C01_guided-start-candidates_debug', describe: 'Preset 2 (seed 7, layout 3): grid and separations, the starting layout, then all 12 candidates drawn in place — cyan chosen, green passed, red refused with the failed check' } },
    async setup(s) {
      const p = await s.preset('guided')
      await clean(s)
      const pose = await s.pose()
      // The panel's own candidate view (DebugPanel showCandidate), from the same plan the preset made.
      await s.eval(`(async () => {
        const { planGuidedStart } = await import('/src/build/guidedStart.ts')
        const { CHECK_TEXT, VARIANTS } = await import('/src/build/layout.ts')
        const { REVIEW_COLOURS } = await import('/src/build/reviewOverlays.ts')
        const g = window.__buildGame
        const plan = planGuidedStart({ worldSeed: 7, layoutSeed: 3, landscape: { ...g.landscape, seed: 7 } })
        window.__ghosts = plan.candidates.map((c, k) => { const chosen = plan.chosen?.index === c.index; return { cells: c.cells, colour: chosen ? REVIEW_COLOURS.selected : c.failures.length ? REVIEW_COLOURS.refused : REVIEW_COLOURS.valid, label: 'candidate ' + (k + 1) + ' · ' + VARIANTS[c.variant].title + ' · ' + (c.failures.length ? 'refused: ' + c.failures.map((f) => CHECK_TEXT[f].toLowerCase()).join('; ') : chosen ? 'chosen' : 'passed') + ' · score ' + c.scores.total.toFixed(2) } })
      })()`)
      const n = await s.eval(`window.__ghosts.length`)
      return { pose, n, config: { ...p, preset: 'guided (2): world seed 7, layout seed 3', overlays: 'grid + separation (preset) → layout (1.5 s) → candidates 1–12 (from 3 s, 1.1 s each) → off', candidates: n } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t >= 1.5 && ctx.first('layout')) return (await s.set((r) => r.setDebug({ layout: true })), { event: 'starting layout: footprints, gaps, nests' })
      for (let k = 0; k < ctx.n; k++) {
        if (t >= 3 + k * 1.1 && ctx.first(`c${k}`)) {
          const label = await s.eval(`window.__ghosts[${k}].label`)
          await s.set((r, g, w, k) => r.setDebug({ layout: false, ghost: w.__ghosts[k] }), k)
          return { event: label }
        }
      }
      if (t >= 3 + ctx.n * 1.1 + 0.4 && ctx.first('off')) return (await s.set((r) => r.setDebug({ ghost: null })), { event: 'candidates off' })
    },
  },
  C02: {
    folder: FOLDER.C, title: 'Guided Start: layout variants', section: '0:54–1:00 C02', seconds: 17,
    technique: 'Same world seed and land, layout seeds 3 → 4 → 5 → 6: the generator’s valid outcomes from one camera',
    takes: {
      clean: { file: 'C02_layout-variants_clean', describe: 'Layout seeds 3, 4, 5, 6 (world seed 7), one camera, no overlays', debug: false },
      debug: { file: 'C02_layout-variants_debug', describe: 'The same with the grid, the separations and the starting layout drawn', debug: true },
    },
    async setup(s, take) {
      const p = await s.preset('guided')
      await clean(s)
      await s.set((r, g, w, d) => r.setDebug({ grid: d, separation: d, layout: d }), take.debug)
      const pose = await s.pose()
      return { pose, config: { ...p, preset: 'guided (2): world seed 7', layoutSeeds: [3, 4, 5, 6], switchAt: [0, 4, 8, 12], overlays: take.debug ? 'grid, separation, layout' : 'none' } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      for (const [at, n] of [[4, 4], [8, 5], [12, 6]]) {
        if (t >= at && ctx.first(n)) {
          await s.set((r) => r.actions.nextLayout(1))
          await s.eval(`new Promise((r) => setTimeout(r, 700))`)
          return { event: `layout seed ${n}` }
        }
      }
    },
  },
  C03: {
    folder: FOLDER.C, title: 'Blocks added and removed: roofs and surfaces follow', section: '1:00–1:06 C03', seconds: 15,
    technique: 'Each block’s roof from its neighbours at the same height (terrace / gable / hip); the plants’ surfaces rebuilt from the town (townBuilding.ts, surfaces.ts)',
    takes: {
      clean: { file: 'C03_block-edit_clean', describe: 'Build: the tutorial’s suggested block, a second beside it, then the second removed (right-click)', overlay: null },
      roofs: { file: 'C03_block-edit-roofs_debug', describe: 'The same clicks with Roof by neighbours on: the roof kinds and the neighbours each read', overlay: 'roofRules' },
      surfaces: { file: 'C03_block-edit-surfaces_debug', describe: 'The same clicks with Surface kinds on: the plantable surfaces rebuilt with the town', overlay: 'surfaceKinds' },
    },
    async setup(s, take) {
      const p = await s.preset('complete')
      await clean(s)
      await s.set((r, g, w, o) => { r.setTool('build'); if (o) r.setDebug({ [o]: true }) }, take.overlay)
      const a = await s.eval(`(async () => (await import('/src/game/onboarding.ts')).blockSuggestion(window.__buildGame))()`)
      // The second block: beside the first, empty, and not one the game would refuse (it may not join the homes).
      const b = await s.run((r, g, w, a) => {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = a[0] + dx, z = a[2] + dz; if (x > 0 && x < 13 && z > 0 && z < 13 && !g.town.filled(x, 0, z) && !g.wouldJoinHomes(x, 0, z)) return [x, 0, z] }
        return null
      }, a)
      const c = [(a[0] + b[0]) / 2 - 7 + 0.5, 0.8, (a[2] + b[2]) / 2 - 7 + 0.5]
      const pose = aim(c, { bearing: 32, elevation: 30, distance: 12.5 })
      await s.camera(pose)
      await s.advance(4)
      const pa = await s.project([a[0] - 7 + 0.5, 0.02, a[2] - 7 + 0.5])
      const pb = await s.project([b[0] - 7 + 0.5, 0.02, b[2] - 7 + 0.5])
      return { pose, a, b, pa, pb, config: { ...p, preset: 'complete (7)', blocks: { first: a, second: b }, clicks: ['2.5 s add first (left)', '6 s add second (left)', '10 s remove second (right-click)'], overlay: take.overlay ?? 'none', tool: 'Build (set with the UI hidden)', camera: pose } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      const path = [[0, [1500, 820]], [2.5, ctx.pa], [6, ctx.pb], [10, ctx.pb], [12.5, [1560, 860]]]
      let pos = path[0][1]
      for (let k = 1; k < path.length; k++) {
        const [t1, p1] = path[k], [t0, p0] = path[k - 1]
        if (t >= t1 - 1) { const u = ease.smoother(Math.min(1, (t - (t1 - 1)) / 1)); pos = [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u] }
      }
      for (const [at, p, btn, name] of [[2.5, ctx.pa, 'left', 'add a block'], [6, ctx.pb, 'left', 'add a block beside it'], [10, ctx.pb, 'right', 'remove it (right-click)']]) {
        if (t >= at && ctx.first(`d${at}`)) { await s.mouse('down', ...p, true, btn); return { event: `press: ${name}` } }
        if (t >= at + 0.12 && ctx.first(`u${at}`)) {
          await s.mouse('up', ...p, false, btn)
          const st = await s.run((r, g, w, ab) => [g.town.filled(...ab[0]), g.town.filled(...ab[1])], [ctx.a, ctx.b])
          return { event: `${name}: first ${st[0] ? 'in' : 'out'}, second ${st[1] ? 'in' : 'out'}` }
        }
      }
      await s.mouse('move', ...pos)
    },
  },

  // ======================================================== D — vegetation
  D01: {
    folder: FOLDER.D, title: 'Species compared on one tower', section: '1:06–1:13 D01', seconds: 19,
    technique: 'One scored tip walk, weighted per species (wildform/species.ts); the Draper a separate strand model hung from edges (draper.ts)',
    takes: {
      climber: { file: 'D01_climber_timelapse', describe: 'Presets 3a’s stage: one tower, four Climber seeds at the foot of its south face, seed 3', world: STAGE([0, 0, 0, 0]) },
      spreader: { file: 'D01_spreader_timelapse', describe: 'The same tower, cells, seed and weather sown with Spreader (preset 3b)', world: STAGE([1, 1, 1, 1]) },
      draper: { file: 'D01_draper_timelapse', describe: 'The same tower with one Draper hung from its top south edge', world: DRAPER_STAGE },
    },
    async setup(s, take) {
      const w = await recipe(s, take.world, 'Species comparison')
      await clean(s)
      await s.set((r) => { r.setSpeed(16); r.setDebug({ timeScale: 0.4 }) })
      // The tower at grid (6, 6): its south face at z = 0, x −1…0; three storeys. ~65% of the frame's height.
      const pose = aim([-0.5, 1.85, 0], { bearing: 22, elevation: 11, distance: 8.1 })
      await s.camera(pose)
      return { pose, until: 700, config: { ...w, world: take.world, simulation: 'stopped 2 s; ×16 × time scale 0.4 = 51.2 steps/s to step 700; held', overlays: 'none', camera: pose } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t >= 2 && ctx.first('run')) return (await s.set((r) => r.setRunning(true)), { event: 'growth starts (51 steps/s)' })
      const step = await s.run((r, g) => g.sim.step)
      if (step >= ctx.until && ctx.first('hold')) return (await s.set((r) => r.setRunning(false)), { event: `held at step ${step}` })
    },
  },
  D02: {
    folder: FOLDER.D, title: 'Growth decisions, tick by tick', section: '1:13–1:20 D02', seconds: 22,
    technique: 'Each tip scores its 8 surface neighbours; growth nodes are every layer linked to its parent, directions every tip’s heading (growth.ts)',
    takes: {
      nodes: { file: 'D02_growth-nodes_debug', describe: 'Preset 3a’s Climbers grown 110 steps, framed on the growth front: clean, then nodes and directions (outlined, ribbon arrows), six single ticks held 1.6 s each, slow running, overlays off', candidates: false },
      candidates: { file: 'D02_growth-candidates_debug', describe: 'Preset 4: one tip close up, its eight neighbours scored — refused red, lost yellow, runner-up green, chosen cyan — stepped five times', candidates: true },
    },
    async setup(s, take) {
      if (take.candidates) {
        const p = await s.preset('candidates')
        await clean(s)
        // The preset frames its close-up once a decision exists, retrying on a native timer that ran
        // out while the capture's clock was frozen (the first take filmed the opening view). Now
        // that the tick has run, the panel's own Close-up.
        await s.set((r) => r.setDebug((d) => ({ ...d, stepToken: d.stepToken + 1 })))
        await s.advance(5)
        await s.set((r) => r.actions.view('close'))
        await s.advance(45)
        const pose = await s.pose()
        return { pose, config: { ...p, preset: 'candidates (4): preset 3a’s Climber run to step 40, tip 1 selected', overlays: 'candidates, nodes, events (preset)', ticks: 'every 2.2 s from 2 s' } }
      }
      const w = await recipe(s, STAGE([0, 0, 0, 0]), 'Species comparison')
      await clean(s)
      await growTo(s, 110)
      // Framed on what has grown: the centroid of the grown cells, from 3.4 units off the wall.
      const c = await s.run((r, g) => {
        const b = g.building, d = g.sim.growth.depth
        let x = 0, y = 0, z = 0, n = 0, top = 0
        for (let i = 0; i < d.length; i++) if (d[i]) { x += b.px[i]; y += b.py[i]; z += b.pz[i]; n++; top = Math.max(top, b.py[i]) }
        return { c: [x / n / 3, y / n / 3, z / n / 3], top: top / 3, n }
      })
      const target = [c.c[0], Math.max(0.9, (c.c[1] + c.top) / 2), c.c[2]]
      const pose = { target, position: [target[0] + 0.9, target[1] + 0.5, target[2] + 3.4] }
      await s.run((r) => r.api.closeUps(true))
      await s.set((r) => { r.setSpeed(1); r.setRunning(true); r.setDebug({ paused: true }) })
      return { pose, config: { ...w, world: 'preset 3a’s stage', startStep: 110, grownCells: c.n, overlays: 'nodes + directions (recording mode: 5 px nodes with a dark ring, ribbon arrows)', timeline: ['0–1.5 s clean, paused', '1.5 s overlays on', 'ticks at 3.0, 4.6, 6.2, 7.8, 9.4, 11.0 s', '12.6 s running 8 steps/s', '17 s paused, held', '19 s overlays off'], camera: pose } }
    },
    async frame(s, ctx, t, i, take) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (take.candidates) {
        for (let k = 0; k < 5; k++) if (t >= 2 + k * 2.2 && ctx.first(`t${k}`)) return (await s.set((r) => r.setDebug((d) => ({ ...d, stepToken: d.stepToken + 1 }))), { event: `Step 1 tick (${k + 1}/5)` })
        return
      }
      if (t >= 1.5 && ctx.first('on')) return (await s.set((r) => r.setDebug({ nodes: true, directions: true })), { event: 'Growth nodes + Growth direction on' })
      for (let k = 0; k < 6; k++) if (t >= 3 + k * 1.6 && ctx.first(`t${k}`)) {
        await s.set((r) => r.setDebug((d) => ({ ...d, stepToken: d.stepToken + 1 })))
        return { event: `Step 1 tick (${k + 1}/6) → step ${await s.run((r, g) => g.sim.step)}` }
      }
      if (t >= 12.6 && ctx.first('run')) return (await s.set((r) => r.setDebug({ paused: false })), { event: 'running 8 steps/s' })
      if (t >= 17 && ctx.first('pause')) return (await s.set((r) => r.setDebug({ paused: true })), { event: `paused at step ${await s.run((r, g) => g.sim.step)}` })
      if (t >= 19 && ctx.first('off')) return (await s.set((r) => r.setDebug({ nodes: false, directions: false })), { event: 'overlays off' })
    },
  },
  D03: {
    folder: FOLDER.D, title: 'Surface suitability by species', section: '1:20–1:27 D03', seconds: 15,
    technique: 'suitability = env · (1 − support + support · geometry), env from moisture and sun (Lambert + shadow rays), banded with the growth’s own cut-off (fields.ts)',
    takes: {
      overlay: { file: 'D03_surface-suitability_debug', describe: 'Preset 7’s middle and east buildings: Surface suitability for the Climber (walls), then for the Spreader (roofs, ledges)', grow: false },
      growth: { file: 'D03_surface-growth_clean', describe: 'The same camera: every wall foot sown, growth following those surfaces from step 0 to 900', grow: true },
    },
    async setup(s, take) {
      const p = await s.preset('complete')
      await clean(s)
      const pose = aim([1.6, 1.4, -1.2], { bearing: 32, elevation: 30, distance: 13.5 })
      if (take.grow) {
        await s.eval(`(async () => { const { sowFacing } = await import('/scripts/capture/sowing.ts'); const g = window.__buildGame; sowFacing(g, { outer: true }).forEach((x) => g.plant(x.species, x.cell)); window.__buildRefresh() })()`)
        await s.set((r) => { r.setSpeed(16); r.setDebug({ timeScale: 0.55 }) })
      }
      return { pose, config: { ...p, preset: 'complete (7)', overlays: take.grow ? 'none' : 'suitability: Climber 1.5–7 s, Spreader 7–12.5 s', simulation: take.grow ? '×16 × 0.55 = 70 steps/s from 1 s to step 900' : 'stopped', camera: pose } }
    },
    async frame(s, ctx, t, i, take) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (take.grow) {
        if (t >= 1 && ctx.first('run')) return (await s.set((r) => r.setRunning(true)), { event: 'growth starts' })
        const step = await s.run((r, g) => g.sim.step)
        if (step >= 900 && ctx.first('hold')) return (await s.set((r) => r.setRunning(false)), { event: `held at step ${step}` })
        return
      }
      if (t >= 1.5 && ctx.first('c')) return (await s.set((r) => { r.setSpecies(0); r.setDebug({ suitability: true }) }), { event: 'suitability: Climber' })
      if (t >= 7 && ctx.first('s')) return (await s.set((r) => r.setSpecies(1)), { event: 'suitability: Spreader' })
      if (t >= 12.5 && ctx.first('off')) return (await s.set((r) => r.setDebug({ suitability: false })), { event: 'overlay off' })
    },
  },
  D04: {
    folder: FOLDER.D, title: 'Mixed species on one building', section: '1:27–1:34 D04', seconds: 24,
    technique: 'Climber, Spreader and Draper on one building: layered stacks, substrate bonuses (Climber onto Spreader ×1.6), Draper curtains',
    takes: { west: { file: 'D04_mixed-growth_clean', describe: 'Preset 7’s west building: every wall foot sown (Climber + Spreader pairs) and four Drapers on top edges; steps 0 → 1400, fixed camera' } },
    async setup(s) {
      const p = await s.preset('complete')
      await clean(s)
      const sown = await sowAndGrow(s, { outer: true }, 0, 4)
      await s.set((r) => { r.setSpeed(16); r.setDebug({ timeScale: 0.6 }) })
      return { pose: VIEW.west, config: { ...p, preset: 'complete (7)', ...sown, simulation: '×16 × 0.6 = 77 steps/s from 1 s to step 1400, held', camera: VIEW.west } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t >= 1 && ctx.first('run')) return (await s.set((r) => r.setRunning(true)), { event: 'growth starts' })
      const st = await s.run((r, g) => ({ step: g.sim.step, living: g.living.length }))
      if (st.living > (ctx.living ?? 0)) { ctx.living = st.living; return { event: `structure ${st.living} forms (step ${st.step})` } }
      if (st.step >= 1400 && ctx.first('hold')) return (await s.set((r) => r.setRunning(false)), { event: `held at step ${st.step}` })
    },
  },

  // ======================================================== E — living architecture
  E_BRIDGE: {
    folder: FOLDER.E, title: 'The bridge: technical and cinematic', section: '1:34–1:52 E01–E03', seconds: 40,
    technique: 'Rule table on stacked cells: Climber + Spreader, 6 cells within 1.2, ≥25 steps old, ≥1.8 up, ≥5 from another structure → Bridge when findTarget finds a building within 15; quadratic Bézier deck, frame rails, root fans; matures at born + 300 (living.ts)',
    takes: {
      closer: { file: 'E01-E03_bridge-closer_clean', describe: 'Preset 5’s gap, closer and fixed: growth, the node, the frame and deck growing, maturity, held', mode: 'closer' },
      staged: { file: 'E01-E03_bridge-staged_debug', describe: 'Four stages, one overlay set each: contacts and gather radius → paused, mutation points stepped to formation → skeleton through growth, new surfaces at maturity → clean reveal', mode: 'staged' },
      closeup: { file: 'E03_bridge-closeup_clean', describe: 'Medium close-up on the gap from step 50: the deck and frame growing to maturity and leafing out', mode: 'closeup' },
      orbit: { file: 'E03_bridge-orbit_clean', describe: 'The mature bridge (step 560) from 8° up, a slow 40° eased orbit', mode: 'orbit' },
    },
    async setup(s, take) {
      const w = await recipe(s, `RECIPES.bridge[0]`, 'Two-column gap')
      await clean(s)
      const { target } = await s.town()
      const c = [target[0], 1.35, target[2]]
      const poses = {
        closer: aim(c, { bearing: 8, elevation: 14, distance: 7.6 }),
        staged: aim(c, { bearing: 8, elevation: 14, distance: 7.6 }),
        closeup: aim([c[0], 1.5, c[2]], { bearing: 18, elevation: 9, distance: 4.6 }),
      }
      await s.run((r) => r.api.closeUps(true))
      let path
      if (take.mode === 'orbit') {
        await growTo(s, 560)
        path = orbit(lowAngle([c[0], 1.4, c[2]], 7.5, -15, 8), 40, 0, 16)
        await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
        // The structure notes from the instant growth (3.6 s each) fade before the take.
        await s.camera(path(0))
        await s.advance(130)
      } else {
        if (take.mode === 'closeup') await growTo(s, 50)
        path = fixed(poses[take.mode])
        await s.set((r, g, w, sp) => r.setSpeed(sp), take.mode === 'closeup' ? 4 : 1)
      }
      await s.camera(path(0))
      await s.advance(4)
      return { path, mode: take.mode, config: { ...w, world: 'RECIPES.bridge[0] (preset 5): two columns two apart, Climber + Spreader on both inner faces, seed 4, rain 0.55', mode: take.mode, camera: take.mode === 'orbit' ? 'low angle 8°, 7.5 out, 40° eased orbit over 16 s' : poses[take.mode], timeline: { closer: '×1 to formation, ×4 to maturity, ×1 held 4.5 s', staged: 'radius + contacts (×1) → at step 50 pause, mutation points, single ticks to formation → skeleton, ×4 → maturity: new surfaces 3 s → all off, held', closeup: '×4 from step 50 to step 540, held', orbit: 'mature, ×1' }[take.mode] } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.path(t))
      const st = await s.run((r, g) => ({ step: g.sim.step, b: g.living[0] ? { born: g.living[0].born, matured: g.living[0].matured } : null, n: g.living.length }))
      if (ctx.mode === 'orbit') return t >= 16 ? { stop: true } : undefined
      if (ctx.mode === 'closeup') {
        if (t === 0) await s.set((r) => r.setRunning(true))
        if (st.b && ctx.first('formed')) return { event: `bridge node at step ${st.b.born}` }
        if (st.b?.matured && ctx.first('mat')) return { event: `matured at step ${st.step}` }
        if (st.step >= 540 && ctx.first('hold')) { ctx.heldAt = t; await s.set((r) => r.setRunning(false)); return { event: `held at step ${st.step}` } }
        if (ctx.heldAt !== undefined && t >= ctx.heldAt + 3.5) return { stop: true }
        return
      }
      if (ctx.mode === 'closer') {
        if (t === 0) await s.set((r) => r.setRunning(true))
        if (st.b && ctx.first('formed')) { ctx.formedAt = t; return { event: `bridge node at step ${st.b.born}` } }
        if (ctx.formedAt !== undefined && t >= ctx.formedAt + 2 && ctx.first('fast')) return (await s.set((r) => r.setSpeed(4)), { event: '×4' })
        if (st.b?.matured && ctx.first('mat')) { ctx.matAt = t; await s.set((r) => r.setSpeed(1)); return { event: `matured at step ${st.step}` } }
        if (ctx.matAt !== undefined && t >= ctx.matAt + 4.5) return { stop: true }
        return
      }
      // staged
      if (t === 0) { await s.set((r) => { r.setRunning(true); r.setDebug({ radius: true }) }); return { event: 'stage 1: contacts and the 1.2 gather ring' } }
      if (st.step >= 50 && ctx.first('pause')) { await s.set((r) => r.setDebug({ paused: true, mutations: true })); ctx.pausedAt = t; return { event: `stage 2: paused at step ${st.step}; mutation points` } }
      if (ctx.pausedAt !== undefined && !st.b) {
        const k = Math.floor((t - ctx.pausedAt - 1.2) / 0.9)
        if (k >= 0 && ctx.first(`tick${k}`)) { await s.set((r) => r.setDebug((d) => ({ ...d, stepToken: d.stepToken + 1 }))); return { event: `Step 1 tick → ${st.step + 1}` } }
      }
      if (st.b && ctx.first('formed')) { ctx.formedAt = t; return { event: `node forms at step ${st.b.born}: Climber + Spreader → bridge` } }
      if (ctx.formedAt !== undefined && t >= ctx.formedAt + 2.5 && ctx.first('stage3')) { await s.set((r) => { r.setSpeed(4); r.setDebug({ paused: false, radius: false, mutations: false, skeleton: true }) }); return { event: 'stage 3: skeleton — deck centreline and edges, frame rails, anchors, bounds' } }
      if (st.b?.matured && ctx.first('mat')) { ctx.matAt = t; await s.set((r) => { r.setSpeed(1); r.setDebug({ livingSurfaces: true }) }); return { event: `matured at step ${st.step}: new surfaces` } }
      if (ctx.matAt !== undefined && t >= ctx.matAt + 3 && ctx.first('stage4')) { await s.set((r) => r.setDebug({ skeleton: false, livingSurfaces: false })); return { event: 'stage 4: clean reveal' } }
      if (ctx.matAt !== undefined && t >= ctx.matAt + 7) return { stop: true }
    },
  },
  E04: {
    folder: FOLDER.E, title: 'Other mutation outcomes', section: '1:52–1:58 E04', seconds: 40,
    technique: 'The same rule table’s other rows: Climber + Spreader without a target → balcony; Climber + Layered → scaffold; Spreader + Layered → terrace / canopy; Draper curtains → root column, suspended walkway, hanging pod',
    takes: Object.fromEntries(['balcony', 'scaffold', 'terrace', 'canopy', 'walkway', 'pod', 'column'].map((k) => [k, { file: `E04_${k}_staged`, kind: k, describe: `RECIPES.${k}[0]: mutation points while gathering, the skeleton from formation, clean from maturity (held 4.5 s)` }])),
    async setup(s, take) {
      const w = await recipe(s, `RECIPES.${take.kind}[0]`, `Specimen: ${take.kind}`)
      await clean(s)
      const { target, extent } = await s.town()
      const pose = aim([target[0], target[1] * 1.1, target[2]], { bearing: 24, elevation: 16, distance: Math.max(8.5, extent * 2) })
      await s.run((r) => r.api.closeUps(true))
      await s.set((r) => { r.setSpeed(16); r.setDebug({ timeScale: 0.375, events: true }) })
      const recipeText = await s.eval(`(async () => { const { RECIPES } = await import('/src/architecture/specimens.ts'); const R = RECIPES[${JSON.stringify(take.kind)}][0]; return R.label })()`)
      return { pose, kind: take.kind, config: { ...w, world: `RECIPES.${take.kind}[0] — “${recipeText}” (the Architecture page’s specimen)`, simulation: '×16 × 0.375 = 48 steps/s', overlays: 'mutations until formation; skeleton until maturity; then none', camera: pose } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t === 0) { await s.set((r) => { r.setRunning(true); r.setDebug({ mutations: true }) }); return { event: 'mutation points on' } }
      const st = await s.run((r, g, w, k) => { const l = g.living.find((x) => x.kind === k); return { step: g.sim.step, l: l ? { born: l.born, matured: l.matured } : null, kinds: g.living.map((x) => x.kind) } }, ctx.kind)
      if (st.l && ctx.first('formed')) { await s.set((r) => r.setDebug({ mutations: false, skeleton: true })); return { event: `${ctx.kind} node at step ${st.l.born}; skeleton on` } }
      if (st.l?.matured && ctx.first('mat')) { ctx.matAt = t; await s.set((r) => r.setDebug({ skeleton: false })); return { event: `${ctx.kind} matured at step ${st.step}; clean` } }
      if (ctx.matAt !== undefined && t >= ctx.matAt + 4.5) return { stop: true }
    },
  },

  // ======================================================== F — inhabitants
  F01: {
    folder: FOLDER.F, title: 'Inhabitants exploring', section: '1:58–2:04 F01', seconds: 16,
    technique: 'Utility-scored goals (explore, rest, shelter, observe) over A* routes on the walkable growth (agent.ts, mind.ts, nav.ts)',
    takes: { a3: { file: 'F01_inhabitant-follow_clean', describe: 'The developed town (step 2700), the first awake resident followed close, the camera smoothing after it', agent: 0, dist: 4.6, overlays: null }, a4: { file: 'F01_inhabitant-follow-2_clean', describe: 'The second awake resident, the same follow camera', agent: 1, dist: 4.6, overlays: null } },
    setup: followSetup,
    frame: followFrame,
  },
  F02: {
    folder: FOLDER.F, title: 'State, target and route', section: '2:04–2:10 F02', seconds: 22,
    technique: 'A declared state machine (TRANSITIONS, audited at runtime); A* with a binary heap over walkable cells; the decision scored on 28 candidate cells',
    takes: { a3: { file: 'F02_navigation_debug', describe: 'One resident selected and followed: its state, target and A* route drawn (State & target, Navigation paths, Body bounds)', agent: 0, dist: 6.2, overlays: { inhabitants: true, paths: true, bodies: true } } },
    setup: followSetup,
    frame: followFrame,
  },
  F03: {
    folder: FOLDER.F, title: 'Behaviour transitions', section: '2:10–2:15 F03', seconds: 30,
    technique: 'State transitions logged by the simulation (idle, exploring, discovering, travelling, resting, observing, no-route): each one an event here',
    takes: { east: { file: 'F03_behaviour-transitions_debug', describe: 'The east building where both residents roam, fixed: State & target and Navigation paths on; every logged transition an event', overlays: { inhabitants: true, paths: true, events: true } } },
    async setup(s, take) {
      const w = await developed(s)
      await clean(s)
      await s.set((r, g, w, o) => { r.setSpeed(1); r.setRunning(true); r.setDebug(o) }, take.overlays)
      await s.advance(150)
      return { pose: VIEW.east, config: { ...w, simulation: '×1 (8 steps/s), 5 s warm-up for residents to wake', overlays: 'inhabitants (State & target), paths, events', camera: VIEW.east } }
    },
    async frame(s, ctx) {
      await s.camera(ctx.pose)
      const ag = await s.eval(`(window.__inhabitants?.agents ?? []).filter((a) => a.life !== 'dormant').map((a) => [a.id, a.behavior])`)
      ctx.prev ??= Object.fromEntries(ag)
      for (const [id, b] of ag) if (ctx.prev[id] !== b) { const was = ctx.prev[id]; ctx.prev[id] = b; return { event: `resident ${id}: ${was} → ${b}` } }
    },
  },
  F04: {
    folder: FOLDER.F, title: 'Navigation before and after a bridge', section: '2:15–2:20 F04', seconds: 75,
    technique: 'The navigation graph rebuilt from walkable cells; a matured structure’s deck becomes surface; flood-fill regions merge (nav.ts)',
    takes: { graph: { file: 'F04_navigation-before-after_debug', describe: 'Preset 6: both towers homes, 60 steps before the bridge matures, 0.25×; the graph coloured by region, the skeleton; until the regions merge and 20 s after' } },
    async setup(s) {
      const p = await s.preset('navigation')
      await clean(s)
      const { target } = await s.town()
      const pose = aim([target[0], 1.3, target[2]], { bearing: 10, elevation: 22, distance: 9 })
      await s.set((r) => { r.setSpeed(1); r.setDebug({ inhabitants: true }) })
      return { pose, config: { ...p, preset: 'navigation (6): RECIPES.bridge[0] with both towers homes, run to 60 steps before maturity', overlays: 'navGraph, skeleton, events (preset) + State & target', simulation: '×1 × 0.25 = 2 steps/s', camera: pose } }
    },
    async frame(s, ctx, t) {
      ctx.first ??= once()
      await s.camera(ctx.pose)
      if (t === 0) await s.set((r) => r.setRunning(true))
      const st = await s.run((r, g) => ({ step: g.sim.step, m: g.living[0]?.matured ?? false, joined: g.joined }))
      if (st.m && ctx.first('mat')) { ctx.matAt = t; return { event: `bridge matured at step ${st.step}` } }
      const ev = await s.eval(`(window.__debugLayer?.history?.events ?? []).filter((e) => e.kind === 'navigation' && /through structure/.test(e.text)).at(-1)?.text ?? null`)
      if (ev && ctx.first('nav')) { ctx.navAt = t; return { event: ev } }
      if ((ctx.navAt ?? ctx.matAt) !== undefined && t >= (ctx.navAt ?? ctx.matAt) + 20) return { stop: true }
    },
  },

  // ======================================================== G — world variants
  G: {
    folder: FOLDER.G, title: 'One system, different initial conditions', section: '2:20–2:30 G01–G03', seconds: 10,
    technique: 'The same town and weather, different sowings (or layouts), grown the same 2,700 steps: what grows differs',
    takes: {
      g01: { file: 'G01_world-layout3-sow-all_clean', describe: 'Layout seed 3, every wall foot sown (104 seeds)', layout: 3, sow: { outer: true } },
      g02: { file: 'G02_world-layout3-sow-facing_clean', describe: 'Layout seed 3, only the walls facing another building (32 seeds)', layout: 3, sow: {} },
      g03: { file: 'G03_world-layout3-sow-alternate_clean', describe: 'Layout seed 3, every other facing wall (16 seeds)', layout: 3, sow: { every: 2, offset: 1 } },
      g04: { file: 'G04_world-layout4-sow-all_clean', describe: 'Layout seed 4: different starting architecture, every wall foot sown', layout: 4, sow: { outer: true } },
      g05: { file: 'G05_world-layout5-sow-all_clean', describe: 'Layout seed 5: different starting architecture, every wall foot sown', layout: 5, sow: { outer: true } },
    },
    async setup(s, take) {
      const p = await s.preset('complete')
      if (take.layout !== 3) {
        await s.set((r, g, w, n) => r.actions.regenerate({ world: 7, land: 7, layout: n, params: {} }), take.layout)
        await s.eval(`new Promise((r) => setTimeout(r, 1500))`)
      }
      await clean(s)
      const grown = await sowAndGrow(s, take.sow, 2700)
      await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
      await s.camera(VIEW.iso)
      await s.advance(150)
      return { config: { ...p, worldSeed: 7, layoutSeed: take.layout, sowing: `sowFacing(${JSON.stringify(take.sow)})`, ...grown, camera: VIEW.iso, season: 'summer, year 2 (steps 2700–2780)' } }
    },
    frame: (s) => s.camera(VIEW.iso),
  },

  // ======================================================== I — seasons
  I01: {
    folder: FOLDER.I, title: 'A year in one shot', section: 'intro montage / 2:46–3:06', seconds: 36,
    technique: 'Seasons are a function of the step (500 each, blended over 150): rain, sun azimuth and warmth reach the growth; leaf tint, sky, lawn, rain, snow and falling leaves are drawn from them (seasons.ts, seasonLook.ts, seasonFx.ts)',
    takes: { hero: { file: 'I01_seasonal-cycle_fixed-camera', describe: 'The developed town from step 2700 (summer) to 4700 (summer again): autumn, winter, spring, one fixed hero camera, 64 steps/s' } },
    async setup(s) {
      const w = await developed(s)
      await clean(s)
      await s.set((r) => { r.setSpeed(16); r.setDebug({ timeScale: 0.5 }); r.setRunning(true) })
      await s.camera(VIEW.heroHigh)
      await s.advance(30)
      return { config: { ...w, simulation: '×16 × 0.5 = 64 steps/s', camera: VIEW.heroHigh, seasons: 'summer → autumn (3000) → winter (3500) → spring (4000) → summer (4500)' } }
    },
    async frame(s, ctx) {
      await s.camera(VIEW.heroHigh)
      const step = await s.run((r, g) => g.sim.step)
      const season = ['spring', 'summer', 'autumn', 'winter'][Math.floor(step / 500) % 4]
      if (season !== ctx.season) { ctx.season = season; return { event: `${season} (step ${step})` } }
    },
  },
  I02: {
    folder: FOLDER.I, title: 'Four seasons, one camera', section: 'intro montage, match cuts', session: {},
    technique: 'The same world and camera in each season, grown forward between clips (real steps, not a filter)',
    async setup(s) {
      const w = await developed(s, SEASON_AT.summer)
      await clean(s)
      await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
      await s.camera(VIEW.hero)
      await s.advance(60)
      return { config: (o) => ({ ...w, camera: VIEW.hero, simulation: '×1 (8 steps/s) for the clip; grown between clips in 25-step chunks', clip: o.stem }) }
    },
    segments: ['summer', 'autumn', 'winter', 'spring'].map((season, k) => ({
      file: `I02${'bcda'[k]}_${season}_fixed-camera`,
      describe: `${season[0].toUpperCase() + season.slice(1)} (from step ${SEASON_AT[season]}), the hero camera, 12 s at 8 steps/s`,
      seconds: 12,
      frame: (s) => s.camera(VIEW.hero),
      async after(s) {
        const next = ['autumn', 'winter', 'spring'][k]
        if (next) { await growTo(s, SEASON_AT[next]); await s.advance(45) }
      },
    })),
  },
  I03: {
    folder: FOLDER.I, title: 'Autumn cinematics', section: 'intro montage', session: {},
    technique: 'Autumn: rain 0.72, sun −62°, warmth 0.8; warm leaf tint and falling leaves (seasonLook.ts, seasonFx.ts)',
    async setup(s) {
      const w = await developed(s, SEASON_AT.autumn)
      await clean(s)
      await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
      await s.camera(VIEW.wide)
      await s.advance(60)
      return { config: (o) => ({ ...w, season: 'autumn', clip: o.stem, simulation: '×1' }) }
    },
    segments: cinematicSet('I03', 'autumn'),
  },
  I04: {
    folder: FOLDER.I, title: 'Winter cinematics', section: 'intro montage', session: {},
    technique: 'Winter: rain 0.5, sun −70°, warmth 0.15 (tips idle); snowfall and the winter look are visual (seasonFx.ts)',
    async setup(s) {
      const w = await developed(s, SEASON_AT.winter)
      await clean(s)
      await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
      await s.camera(VIEW.wide)
      await s.advance(60)
      return { config: (o) => ({ ...w, season: 'winter', clip: o.stem, simulation: '×1' }) }
    },
    segments: cinematicSet('I04', 'winter'),
  },

  // ======================================================== A — intro
  A01: {
    folder: FOLDER.A, title: 'Two buildings that won’t talk', section: '0:00–0:08 A01', seconds: 14,
    technique: 'Guided Start’s town before anything is planted',
    takes: {
      low: { file: 'A01_disconnected-buildings_low-angle', describe: 'Preset 7 at step 0 (nothing planted), low angle, 30° eased orbit', at: (t) => orbit(VIEW.hero, 30, 0, 14)(t) },
      high: { file: 'A01_disconnected-buildings_establishing', describe: 'The same town from high and wide, a slow dolly in', at: (t) => dolly(VIEW.wide, 0.82, 0, 14)(t) },
    },
    async setup(s) {
      const p = await s.preset('complete')
      await clean(s)
      await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
      await s.advance(30)
      return { config: { ...p, preset: 'complete (7) at step 0', simulation: '×1 (the meadow, sleepers in their nests)' } }
    },
    frame: (s, ctx, t, i, take) => s.camera(take.at(t)),
  },
  A02: {
    folder: FOLDER.A, title: 'Before and after, matched', section: '0:08–0:18 A02', seconds: 10,
    technique: 'The same town and camera: step 0, and 2,700 steps after every wall foot was sown',
    takes: {
      before: { file: 'A02_matched-before_clean', describe: 'Preset 7 at step 0, the hero camera, fixed', until: 0 },
      after: { file: 'A02_matched-after_clean', describe: 'The same town after 2,700 steps of growth (six structures), the hero camera, fixed', until: 2700 },
    },
    async setup(s, take) {
      const w = take.until ? await developed(s, take.until) : { ...(await s.preset('complete')), step: 0 }
      await clean(s)
      await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
      await s.camera(VIEW.hero)
      await s.advance(150)
      return { config: { ...w, camera: VIEW.hero } }
    },
    frame: (s) => s.camera(VIEW.hero),
  },
}

// ---------------------------------------------------------------- shared shot builders

/** Four cinematic clips in one season: wide establishing, medium architectural, close detail, slow orbit. */
function cinematicSet(id, season) {
  const close = season === 'autumn' ? aim([-3.9, 1.2, 0.4], { bearing: 20, elevation: 6, distance: 4.2 }) : aim([3.2, 2.6, -0.6], { bearing: 40, elevation: 18, distance: 4.4 })
  return [
    { file: `${id}_${season}_wide`, describe: `${season}: wide establishing, slow dolly in`, seconds: 12, frame: (s, ctx, t) => s.camera(dolly(VIEW.wide, 0.85, 0, 12)(t)) },
    { file: `${id}_${season}_medium`, describe: `${season}: the west building, medium, a gentle 12° drift`, seconds: 12, frame: (s, ctx, t) => s.camera(orbit(VIEW.west, 12, 0, 12)(t)) },
    { file: `${id}_${season}_closeup`, describe: `${season}: close on ${season === 'autumn' ? 'leaves at the west building’s foot' : 'snow on the east terraces'}, fixed`, seconds: 10, frame: (s) => s.camera(close) },
    { file: `${id}_${season}_orbit`, describe: `${season}: low hero angle, 35° eased orbit`, seconds: 16, frame: (s, ctx, t) => s.camera(orbit(VIEW.hero, 35, 0, 16)(t)) },
  ]
}

/** The developed town, residents awake, one followed by a smoothed camera. */
async function followSetup(s, take) {
  const w = await developed(s)
  await clean(s)
  await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
  await s.advance(150)
  const awake = await s.eval(`(window.__inhabitants?.agents ?? []).filter((a) => a.life === 'awake').map((a) => a.id)`)
  const id = awake[take.agent] ?? awake[0]
  if (id === undefined) throw new Error('No resident awake after the warm-up')
  if (take.overlays) await s.set((r, g, w, a) => r.setDebug({ ...a.o, select: { kind: 'inhabitant', id: a.id } }), { o: take.overlays, id })
  await s.run((r) => r.api.closeUps(true))
  return { id, dist: take.dist, config: { ...w, resident: id, camera: `follows resident ${id}: ${take.dist} units out, a little above, exponentially smoothed (8% a frame)`, overlays: take.overlays ?? 'none' } }
}
async function followFrame(s, ctx) {
  const a = await s.eval(`(() => { const a = window.__inhabitants.agents.find((x) => x.id === ${ctx.id}); if (!a) return null; const b = window.__buildGame.building, c = a.cell; return { p: a.pos.map((v) => v / 3), b: a.behavior, n: c >= 0 ? [b.nx[c], b.ny[c], b.nz[c]] : [0, 1, 0] } })()`)
  if (!a) return
  const goal = [a.p[0], a.p[1] + 0.35, a.p[2]]
  // Out along the surface the resident stands on (away from its wall, up from its roof), turned a
  // little and lifted: the building stays behind it. Out from the town's middle (the first take)
  // put the camera inside walls and behind corners.
  const h = Math.hypot(a.n[0], a.n[2])
  const out = h > 0.3 ? [a.n[0] / h, 0, a.n[2] / h] : [a.p[0] - T[0], 0, a.p[2] - T[2]].map((v, i, o) => v / (Math.hypot(o[0], o[2]) || 1))
  const side = [out[2], 0, -out[0]]
  const want = [goal[0] + out[0] * ctx.dist + side[0] * ctx.dist * 0.35, goal[1] + ctx.dist * 0.55, goal[2] + out[2] * ctx.dist + side[2] * ctx.dist * 0.35]
  const k = ctx.tgt ? 0.08 : 1
  ctx.tgt = (ctx.tgt ?? goal).map((v, i) => v + (goal[i] - v) * k)
  ctx.pos = (ctx.pos ?? want).map((v, i) => v + (want[i] - v) * k * 0.6)
  await s.camera({ position: ctx.pos, target: ctx.tgt })
  if (a.b !== ctx.b) { const was = ctx.b; ctx.b = a.b; if (was) return { event: `resident ${ctx.id}: ${was} → ${a.b}` } }
}

// ======================================================== H + J — one player session
//
// From the front door to a postcard, in one browser and one world, recorded as consecutive clips
// so the edit has continuity. World seed 1 (what /play makes) with layout seed 5 (the dev hook
// `__layoutSeed`, read by the setup card); the tutorial's suggested block; Climber + Spreader pairs
// at the foot of every wall facing another building, clicked one by one through the toolbar. Chosen by
// a Node search over layouts, then confirmed by a browser dry run (dry-h.mjs). The camera moves between plantings stand in for the player's own
// orbiting; every planting and build is a click.

const clamp01 = (u) => Math.max(0, Math.min(1, u))
/**
 * A cursor script: each step moves the drawn cursor to a target (a selector + text, a fixed point,
 * or a function resolved when the move starts, after any camera move) over `move` seconds, then
 * presses and releases there. `check` reads the game after the release, for the log.
 */
function cursor(steps) {
  // Each script keeps its own progress: one shared between a session's segments let a segment's
  // first steps read as already done (H03's Build and H04's first species were never pressed).
  // Only the cursor's position carries over, so it doesn't jump between clips.
  const state = new WeakMap()
  return async (s, ctx, t) => {
    let c = state.get(ctx)
    if (!c) {
      const at = ctx.cursorAt ?? [1520, 820]
      c = { pos: at, from: at, to: null, t0: 0, t1: 1, done: new Set() }
      state.set(ctx, c)
    }
    const out = await step(c)
    ctx.cursorAt = c.pos
    return out
  async function step(c) {
    for (const [k, st] of steps.entries()) {
      const move = st.move ?? 0.7
      if (t >= st.at - move && !c.done.has(`r${k}`)) {
        c.done.add(`r${k}`)
        st.p = st.point ? (typeof st.point === 'function' ? await st.point(s, ctx) : st.point) : await s.centre(st.sel, st.text ?? '')
        if (!st.p) return { event: `MISSING: ${st.name}` }
        Object.assign(c, { from: c.pos, to: st.p, t0: st.at - move, t1: st.at })
      }
      if (st.click === false || !st.p) continue
      if (t >= st.at && !c.done.has(`d${k}`)) {
        c.done.add(`d${k}`)
        c.pos = st.p
        await s.mouse('down', ...st.p, true, st.button ?? 'left')
        return { event: `press: ${st.name}` }
      }
      if (t >= st.at + 0.12 && !c.done.has(`u${k}`)) {
        c.done.add(`u${k}`)
        await s.mouse('up', ...st.p, false, st.button ?? 'left')
        const r = st.check ? await st.check(s, ctx) : null
        return { event: `${st.name}${r ? ` — ${r}` : ''}` }
      }
    }
    if (c.to) {
      const u = ease.smoother(clamp01((t - c.t0) / Math.max(0.01, c.t1 - c.t0)))
      c.pos = [c.from[0] + (c.to[0] - c.from[0]) * u, c.from[1] + (c.to[1] - c.from[1]) * u]
    }
    await s.mouse('move', Math.round(c.pos[0]), Math.round(c.pos[1]))
  }
  }
}
/** A camera path from timed eased moves: [{ at, to, seconds }], holding between them. */
function cameraPlan(start, moves) {
  return (t) => {
    let pose = start
    for (const m of moves) {
      if (t < m.at) break
      pose = move(m.from ?? pose, m.to, m.at, m.at + m.seconds)(t)
      m.from ??= m.fromFixed
    }
    return pose
  }
}
const wallView = (p, n, distance = 8.5, elevation = 24) => aim(p, { bearing: (Math.atan2(n[0], n[2]) * 180) / Math.PI, elevation, distance })
/** The plan H plays: chosen by dry runs (dry-h.mjs) — H_LAYOUT / H_SOW override it for a search. */
// Layout 15 joined the homes in the browser dry run (step 780; 13 of 32 clicks on their planned
// cells, the rest refused or neighbouring — the dry run replays exactly what the take does). Layout 5,
// found first in Node, did not: Node plants exact cells, clicks don't, and that win was fragile.
const H_PLAN = { layout: +(process.env.H_LAYOUT ?? 15), sow: JSON.parse(process.env.H_SOW ?? '{}') }
// Fresh per run: a profile kept from an earlier run holds its saved world and journal, which change
// the front door H01 clicks through — a retake must start where take01 did, as a first visit.
const HJ_PROFILE = decodeURIComponent(new URL(`../../final-review/.profiles/hj-${Date.now()}-${process.pid}/`, import.meta.url).pathname)
// decodeURIComponent: a URL's pathname keeps %20 — the first exports landed in a folder named “J%20-%20Postcards”.
const PNGS = decodeURIComponent(new URL('../../final-review/footage/J - Postcards/png/', import.meta.url).pathname)

SHOTS.H = {
  folder: FOLDER.H, title: 'One playthrough: front door to postcard', section: '2:30–3:30 H01–H09 + J01–J03',
  technique: 'The real game: Guided Start, Build, Plant, the simulation, the goal check (union-find over homes and mature structures), Photo Mode and the postcard system',
  session: { path: '/project/play', profileDir: HJ_PROFILE, downloads: PNGS },
  async setup(s) {
    const { mkdirSync } = await import('node:fs')
    mkdirSync(PNGS, { recursive: true })
    await s.eval(`window.__layoutSeed = ${H_PLAN.layout}`)
    await s.freeze()
    await s.advance(20)
    return { config: (o) => ({ clip: o.stem, worldSeed: 1, layoutSeed: `${H_PLAN.layout} (window.__layoutSeed: the setup card’s dev hook)`, start: 'Guided Start', session: 'one browser session, front door → postcard; continuous world', planting: 'tutorial’s suggested block + Climber/Spreader pairs at every wall foot facing another building (sowFacing({})), clicked through the toolbar', overlays: 'none; gameplay UI visible' }) }
  },
  segments: [
    {
      file: 'H01-H02_start-guided', describe: `The front door: Begin a New World → the setup card’s Guided Start (layout seed ${H_PLAN.layout}) → Begin`, seconds: 13, section: '2:30–2:41 H01–H02',
      frame: cursor([
        { at: 2.2, sel: '.play-button.is-primary', text: 'Begin a New World', name: 'Begin a New World' },
        { at: 9.5, move: 1.0, sel: '.play-button.is-primary', text: 'Begin', name: 'Begin (Guided Start)', check: (s) => s.eval(`JSON.stringify(window.__buildGame?.start ?? null)`) },
      ]),
      async after(s, ctx) {
        await s.advance(30)
        ctx.pose = await s.pose()
      },
    },
    {
      file: 'H03_build-block', describe: 'The camera turned to the gap; Build; the tutorial’s suggested block placed on the lawn', seconds: 9, section: '2:41–2:48 H03',
      async frame(s, ctx, t) {
        if (!ctx.h3) {
          const b = await s.eval(`(async () => (await import('/src/game/onboarding.ts')).blockSuggestion(window.__buildGame))()`)
          const at = [b[0] - 7 + 0.5, 0.4, b[2] - 7 + 0.5]
          ctx.block = b
          ctx.h3 = {
            cam: cameraPlan(ctx.pose, [{ at: 0.3, to: aim(at, { bearing: 25, elevation: 30, distance: 11 }), seconds: 1.6 }]),
            cur: cursor([
              { at: 2.8, sel: '.game-tool', text: 'Build', name: 'Build tool' },
              { at: 5.0, move: 0.9, point: (s) => s.project([b[0] - 7 + 0.5, 0.02, b[2] - 7 + 0.5]), name: `block at ${b.join(', ')}`, check: (s) => s.run((r, g, w, b) => (g.town.filled(...b) ? 'placed' : 'NOT placed'), b) },
            ]),
          }
        }
        await s.camera(ctx.h3.cam(t))
        return ctx.h3.cur(s, ctx, t)
      },
      async after(s, ctx) {
        // The plantings, now that the block is in: the same sowing rule the search used.
        ctx.sow = await s.eval(`(async () => { const { sowFacing } = await import('/scripts/capture/sowing.ts'); const g = window.__buildGame, b = g.building; return sowFacing(g, ${JSON.stringify(H_PLAN.sow)}).map((x) => ({ ...x, p: [b.px[x.cell] / 3, b.py[x.cell] / 3, b.pz[x.cell] / 3], n: [Math.round(b.nx[x.cell]), 0, Math.round(b.nz[x.cell])] })) })()`)
        ctx.pose = await s.pose()
      },
    },
    {
      file: 'H04_plant-seeds', describe: 'Wall by wall: Climber, then Spreader, a seed clicked at each foot; the camera turned to each wall as a player would', seconds: 60, section: '2:41–2:56 H04',
      async frame(s, ctx, t) {
        if (!ctx.h4) {
          const blocks = await s.run((r, g) => { const f = []; for (let y = 0; y < 8; y++) for (let z = 0; z < 14; z++) for (let x = 0; x < 14; x++) if (g.town.filled(x, y, z)) f.push([x, y, z]); return f })
          const solid = new Set(blocks.map((b) => b.join(',')))
          const blocked = (a, b) => {
            for (let k = 1; k < 140; k++) {
              const u = k / 140, p = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]
              if (solid.has([Math.floor(p[0] + 7), Math.floor(p[1]), Math.floor(p[2] + 7)].join(','))) return true
            }
            return false
          }
          ctx.clearView = (c, list) => {
            const n = list[0].n, base = (Math.atan2(n[0], n[2]) * 180) / Math.PI
            for (const off of [0, 25, -25, 40, -40, 55, -55, 65, -65, 75, -75]) for (const dist of [6.5, 4.5, 3]) {
              const v = aim(c, { bearing: base + off, elevation: 10, distance: dist })
              if (list.every((x) => !blocked([x.p[0] + x.n[0] * 0.06, x.p[1] + 0.05, x.p[2] + x.n[2] * 0.06], v.position))) return v
            }
            return wallView(c, n, 3, 10)
          }
          // Group by wall facing; for each group: turn the camera, choose Climber, click its cells, choose Spreader, click its.
          const groups = new Map()
          for (const x of ctx.sow) { const k = x.n.join(','); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x) }
          const moves = [], steps = []
          let at = 0.4
          for (const list of groups.values()) {
            const c = list.reduce((a, x) => [a[0] + x.p[0] / list.length, 0.6, a[2] + x.p[2] / list.length], [0, 0, 0])
            // A view with nothing in the way: these walls face each other across gaps of one to
            // three blocks, so a camera straight out along the normal sits behind the opposite
            // building and every click lands on that (measured: 24 of 24). Turned toward the open
            // end of the gap until the town's blocks clear every planned cell's line of sight.
            moves.push({ at, to: ctx.clearView(c, list), seconds: 1.3 })
            at += 1.6
            for (const sp of [0, 1]) {
              const mine = list.filter((x) => x.species === sp)
              if (!mine.length) continue
              at += 0.7
              steps.push({ at, sel: '.game-tool.is-plant', text: sp ? 'Spreader' : 'Climber', name: sp ? 'Spreader' : 'Climber' })
              for (const x of mine) {
                at += 0.55
                steps.push({ at, move: 0.4, point: (s) => s.project([x.p[0] + x.n[0] * 0.02, x.p[1] + 0.03, x.p[2] + x.n[2] * 0.02]), name: `seed (${sp ? 'Spreader' : 'Climber'}) at cell ${x.cell}`, check: (s) => s.run((r, g, w, c) => { const d = g.sim.growth.depth; if (d[c]) return 'planted there'; const seeds = g.seeds; return `MISSED: tool ${r.state.tool}, species ${r.state.species}, seeds so far ${seeds}` }, x.cell) })
              }
            }
            at += 0.6
          }
          ctx.h4 = { cam: cameraPlan(ctx.pose, moves), cur: cursor(steps), end: at + 1.5 }
        }
        if (t >= ctx.h4.end) return { stop: true }
        await s.camera(ctx.h4.cam(t))
        return ctx.h4.cur(s, ctx, t)
      },
      async after(s, ctx) {
        ctx.planted = await s.run((r, g) => ({ seeds: g.seedsPlanted, mine: g.sim.growth.grown }))
        ctx.pose = await s.pose()
      },
    },
    {
      file: 'H05-H08_grow-connect-win', describe: 'The town from above; ▶ and ⏩ 16×; growth through the seasons, structures forming, the homes joined — “They’re holding hands!”', seconds: 60, section: '2:56–3:24 H05–H08',
      async frame(s, ctx, t) {
        if (!ctx.h5) {
          const { target } = await s.town()
          ctx.h5 = {
            cam: cameraPlan(ctx.pose, [{ at: 0.2, to: isometric(target, 23, 25), seconds: 1.8 }]),
            cur: cursor([
              { at: 2.8, sel: '.game-play', name: '▶ Play', check: (s) => s.run((r) => (r.state.running ? 'running' : 'not running')) },
              { at: 4.0, move: 0.6, sel: '.game-speed', name: '⏩ speed', check: (s) => s.run((r) => `${r.state.speed}×`) },
              { at: 4.8, move: 1.0, point: [1560, 900], click: false, name: 'rest' },
            ]),
          }
        }
        await s.camera(ctx.h5.cam(t))
        const ev = await ctx.h5.cur(s, ctx, t)
        if (ev) return ev
        const st = await s.run((r, g) => ({ step: g.sim.step, n: g.living.length, kinds: g.living.map((l) => l.kind), won: g.goalComplete }))
        const season = ['spring', 'summer', 'autumn', 'winter'][Math.floor(st.step / 500) % 4]
        if (season !== ctx.season) { const first = !ctx.season; ctx.season = season; if (!first) return { event: `${season} (step ${st.step})` } }
        if (st.n > (ctx.n ?? 0)) { ctx.n = st.n; return { event: `${st.kinds.at(-1)} forms (step ${st.step})` } }
        if (st.won && ctx.wonAt === undefined) { ctx.wonAt = t; return { event: `goal complete: the homes joined (step ${st.step})` } }
        if (ctx.wonAt !== undefined && t >= ctx.wonAt + 6) return { stop: true }
      },
      async after(s, ctx) {
        // Slow down for the inhabitants and the photo, and keep the world (as JSON, not a save).
        await s.set((r) => r.setSpeed(1))
        const { writeFileSync, mkdirSync } = await import('node:fs')
        const json = await s.eval(`(async () => { const { serializeWorld } = await import('/src/build/worldState.ts'); return JSON.stringify(serializeWorld(window.__buildGame)) })()`)
        const dir = new URL('../../final-review/worlds/', import.meta.url).pathname
        mkdirSync(dir, { recursive: true })
        writeFileSync(dir + 'h-session-won.json', json)
        ctx.pose = await s.pose()
        ctx.state = await s.run((r, g) => ({ step: g.sim.step, won: g.goalComplete, structures: g.living.map((l) => l.kind + (l.matured ? '' : ' (growing)')) }))
      },
    },
    {
      file: 'H07_inhabitants-explore', describe: 'After the win: a resident followed as it explores the joined town (whether it crosses a bridge is up to it)', seconds: 18, section: '3:06–3:17 H07',
      async frame(s, ctx, t) {
        if (ctx.id === undefined) {
          // take01 kept the goal card up, and it sat over the resident at the centre of frame. From
          // take02 the card is closed before the first frame by its own "Keep growing" button — a
          // player's click (it only hides the card; the world keeps running as before).
          const keep = await s.centre('.game-celebrate button', 'Keep growing')
          if (keep) {
            await s.mouse('down', ...keep, true)
            await s.mouse('up', ...keep, false)
            await s.waitFor(`!document.querySelector('.game-celebrate')`, 5000)
            // The pointer rests on the season panel rather than over the 3D view. (The "A living
            // balcony" label in the first second of take02 and take03 is not a hover: it is the game's
            // own announcement of a structure maturing — BuildViewport's note() — at that very step.)
            const panel = await s.centre('.game-season')
            if (panel) await s.mouse('move', ...panel)
            await s.hideCursor()
          }
          const awake = await s.eval(`(window.__inhabitants?.agents ?? []).filter((a) => a.life === 'awake').map((a) => a.id)`)
          ctx.id = awake[0] ?? null
          ctx.dist = 4.2
          await s.run((r) => r.api.closeUps(true))
          if (ctx.id === null) return { event: 'no resident awake yet' }
        }
        if (ctx.id === null) return s.camera(ctx.pose)
        return followFrame(s, ctx)
      },
    },
    {
      file: 'J01_postcard-capture', describe: '📷 Photo: time stops, the Architecture preset frames a structure, the shutter, the postcard editor; Nature journal chosen', seconds: 14, section: '3:21–3:24 J01',
      frame: cursor([
        { at: 1.5, sel: '.game-chip', text: 'Photo', name: '📷 Photo' },
        { at: 3.6, sel: '.photo-presets button', text: 'Architecture', name: 'Architecture preset' },
        { at: 7.2, move: 1.0, sel: '.photo-shutter', name: 'shutter' },
        { at: 10.6, move: 0.9, sel: '.postcard-styles button', text: 'Nature journal', name: 'style: Nature journal' },
      ]),
    },
    {
      file: 'J02_postcard-reveal', describe: 'The postcard held; Save to journal; Download PNG (the export kept as an asset)', seconds: 10, section: '3:24–3:30 J02',
      frame: cursor([
        { at: 5.0, move: 1.0, sel: '.postcard-actions button', text: 'Save to journal', name: 'Save to journal' },
        { at: 7.0, move: 0.8, sel: '.postcard-actions button', text: 'Download PNG', name: 'Download PNG' },
      ]),
    },
    {
      file: 'J01b_postcard-inhabitant', describe: 'A second postcard: Photo, the Inhabitant preset, shutter, Polaroid, Save', seconds: 15, section: 'J03 album material',
      frame: cursor([
        { at: 1.2, sel: '.game-chip', text: 'Photo', name: '📷 Photo' },
        { at: 3.2, sel: '.photo-presets button', text: 'Inhabitant', name: 'Inhabitant preset' },
        { at: 6.6, move: 1.0, sel: '.photo-shutter', name: 'shutter' },
        { at: 9.8, move: 0.9, sel: '.postcard-styles button', text: 'Polaroid', name: 'style: Polaroid' },
        { at: 12.4, move: 0.9, sel: '.postcard-actions button', text: 'Download PNG', name: 'Download PNG' },
        { at: 13.6, move: 0.6, sel: '.postcard-actions button', text: 'Save to journal', name: 'Save to journal' },
      ]),
    },
    {
      file: 'J01c_postcard-world', describe: 'A third: the World preset, Classic', seconds: 14, section: 'J03 album material',
      frame: cursor([
        { at: 1.2, sel: '.game-chip', text: 'Photo', name: '📷 Photo' },
        { at: 3.2, sel: '.photo-presets button', text: 'World', name: 'World preset' },
        { at: 6.4, move: 1.0, sel: '.photo-shutter', name: 'shutter' },
        { at: 9.6, move: 0.9, sel: '.postcard-styles button', text: 'Classic', name: 'style: Classic' },
        { at: 11.6, move: 0.9, sel: '.postcard-actions button', text: 'Download PNG', name: 'Download PNG' },
        { at: 12.8, move: 0.6, sel: '.postcard-actions button', text: 'Save to journal', name: 'Save to journal' },
      ]),
    },
    {
      file: 'J03_postcard-album', describe: '📖 Journal → Postcards: the world’s postcards, browsed', seconds: 14, section: '3:24–3:30 J03',
      frame: cursor([
        { at: 1.4, sel: '.game-chip', text: 'Journal', name: '📖 Journal' },
        { at: 3.6, sel: '.journal-tabs button', text: 'Postcards', name: 'Postcards' },
        { at: 6.5, move: 1.2, sel: '.journal-card', name: 'a postcard', click: true },
        { at: 10.5, move: 1.2, point: [1600, 860], click: false, name: 'rest' },
      ]),
    },
  ],
}

// ======================================================== J04 — postcards from other worlds
//
// The same Photo Mode → shutter → style → Download PNG → Save as J01, in other worlds, for the
// closing montage's stills. Each world goes in through the panel's loadWorld under its seeds' name
// ("Seed 7 · layout 3", as the panel's Regenerate names one), not as "Demo: Complete world": the
// postcard can print the world's name.

/** Preset 7's town under a seed name, sown on every wall foot (or `sow`) and grown to `until`. */
async function namedTown(s, name, until, layout = 3, sow = { outer: true }) {
  await s.freeze()
  await s.eval(`(async () => {
    const { buildPreset } = await import('/src/game/demoPresets.ts')
    const r = window.__review
    await r.loadWorld(${JSON.stringify(name)}, () => buildPreset(r.game, 'complete', ${layout}).plan)
  })()`)
  await s.eval(`new Promise((r) => setTimeout(r, 800))`)
  await s.set((r) => r.setRunning(false))
  await s.advance(10)
  return sowAndGrow(s, sow, until)
}
const postcard = (preset, style) => cursor([
  { at: 1.2, sel: '.game-chip', text: 'Photo', name: '📷 Photo' },
  { at: 3.0, sel: '.photo-presets button', text: preset, name: `${preset} preset` },
  { at: 6.0, move: 1.0, sel: '.photo-shutter', name: 'shutter' },
  { at: 9.2, move: 0.9, sel: '.postcard-styles button', text: style, name: `style: ${style}` },
  { at: 11.4, move: 0.9, sel: '.postcard-actions button', text: 'Download PNG', name: 'Download PNG' },
  { at: 12.8, move: 0.7, sel: '.postcard-actions button', text: 'Save to journal', name: 'Save to journal' },
  // Saving leaves the editor open ("Saved to your journal."); Back returns to Photo Mode, which
  // stays until Done. Without both, the next segment's Photo chip is hidden behind the editor.
  { at: 14.0, move: 0.6, sel: '.postcard-actions button', text: 'Back', name: 'Back' },
  { at: 15.1, move: 0.6, sel: '.photo-mode button', text: 'Done', name: 'Done' },
])

SHOTS.J04 = {
  folder: FOLDER.J, title: 'Postcards from other worlds', section: '3:24–3:30 J04 (closing montage stills)', seconds: 16,
  technique: 'Photo Mode’s presets (clearest view by ray tests), capture(2400), composeCard (postcard.ts): the game’s own postcard system',
  session: { downloads: PNGS },
  takes: {
    autumn: { file: 'J04_postcard-autumn', describe: 'Seed 7 · layout 3 in autumn (step 3250): Architecture preset, Nature journal', world: 'town', until: 3250, preset: 'Architecture', style: 'Nature journal' },
    winter: { file: 'J04_postcard-winter', describe: 'The same town in winter (step 3750): World preset, Classic', world: 'town', until: 3750, preset: 'World', style: 'Classic' },
    inhabitant: { file: 'J04_postcard-inhabitant', describe: 'The town in summer (step 2700), residents awake: Inhabitant preset, Polaroid', world: 'town', until: 2700, preset: 'Inhabitant', style: 'Polaroid', warm: 150 },
    bridge: { file: 'J04_postcard-bridge', describe: 'The two-column gap’s bridge, matured (step 560): Architecture preset, Minimal', world: 'bridge', until: 560, preset: 'Architecture', style: 'Minimal' },
    layout5: { file: 'J04_postcard-layout5', describe: 'Seed 7 · layout 5, every wall foot sown, step 2700: World preset, Classic', world: 'town', layout: 5, until: 2700, preset: 'World', style: 'Classic' },
  },
  async setup(s, take) {
    const { mkdirSync } = await import('node:fs')
    mkdirSync(PNGS, { recursive: true })
    let w
    if (take.world === 'bridge') {
      w = await recipe(s, 'RECIPES.bridge[0]', 'Two-column gap')
      await growTo(s, take.until)
    } else w = await namedTown(s, `Seed 7 · layout ${take.layout ?? 3}`, take.until, take.layout ?? 3)
    await s.set((r) => { r.actions.setRecording({ hideUI: false, hidePanel: true }); r.setSpeed(1); r.setRunning(true) })
    // The structure notes from the instant growth (3.6 s) fade, and residents wake, before the take.
    await s.advance(take.warm ?? 130)
    return { config: { ...w, world: take.world === 'bridge' ? 'RECIPES.bridge[0]' : `Seed 7 · layout ${take.layout ?? 3}`, step: take.until, photo: `${take.preset} preset, ${take.style}`, export: 'Download PNG → footage/J - Postcards/png/' } }
  },
  frame(s, ctx, t, i, take) {
    ctx.script ??= postcard(take.preset, take.style)
    return ctx.script(s, ctx, t)
  },
}

// ======================================================== J — postcards and the album, in H's world
//
// The playthrough's own world, kept as JSON when it won (final-review/worlds/h-session-won.json),
// loaded through the panel's loadWorld: three postcards taken in it, then the journal's album. In
// the playthrough itself the second postcard's clicks found Photo Mode still covered by the first
// postcard's editor, mid-save; here each postcard waits for the editor to close.
const WON = decodeURIComponent(new URL('../../final-review/worlds/h-session-won.json', import.meta.url).pathname)
const editorClosed = (s) => s.waitFor(`!document.querySelector('.postcard-editor') && !document.querySelector('.photo-mode')`, 15000)
SHOTS.J = {
  folder: FOLDER.J, title: 'Postcards in the winning world, and the album', section: '3:21–3:30 J01–J03',
  technique: 'Photo Mode presets, capture(2400), composeCard (postcard.ts), the World Journal (IndexedDB)',
  // A fresh profile per run: the journal lives in IndexedDB, and the album must hold this run's three cards only.
  session: { profileDir: decodeURIComponent(new URL(`../../final-review/.profiles/j-${Date.now()}-${process.pid}/`, import.meta.url).pathname), downloads: PNGS },
  async setup(s) {
    const { readFileSync, mkdirSync } = await import('node:fs')
    mkdirSync(PNGS, { recursive: true })
    const world = readFileSync(WON, 'utf8')
    await s.freeze()
    await s.eval(`(async () => {
      const { deserializeWorld } = await import('/src/build/worldState.ts')
      const r = window.__review, w = ${world}
      await r.loadWorld('Untitled world', () => { r.game.load(deserializeWorld(w.head, w.body)); return null })
    })()`)
    await s.eval(`new Promise((r) => setTimeout(r, 800))`)
    await s.set((r) => { r.actions.setRecording({ hideUI: false, hidePanel: true }); r.setSpeed(1); r.setRunning(true) })
    const { target } = await s.town()
    await s.camera(isometric(target, 21, 25))
    await s.advance(150)
    return { pose: await s.pose(), config: (o) => ({ clip: o.stem, world: 'the H playthrough’s world, kept when it won (worlds/h-session-won.json)', ui: 'visible, Debug panel hidden' }) }
  },
  segments: [
    { file: 'J01b_postcard-inhabitant', describe: 'Photo → Inhabitant preset → shutter → Polaroid → Download PNG → Save', seconds: 16, section: 'J03 album material', frame: (s, ctx, t) => (ctx.p1 ??= postcard('Inhabitant', 'Polaroid'))(s, ctx, t), after: editorClosed },
    { file: 'J01c_postcard-world', describe: 'Photo → World preset → shutter → Classic → Download PNG → Save', seconds: 16, section: 'J03 album material', frame: (s, ctx, t) => (ctx.p2 ??= postcard('World', 'Classic'))(s, ctx, t), after: editorClosed },
    { file: 'J01d_postcard-architecture', describe: 'Photo → Architecture preset → shutter → Minimal → Download PNG → Save', seconds: 16, section: 'J03 album material', frame: (s, ctx, t) => (ctx.p3 ??= postcard('Architecture', 'Minimal'))(s, ctx, t), after: editorClosed },
    {
      file: 'J03_postcard-album', describe: '📖 Journal → Postcards: the world’s three postcards, one opened', seconds: 15, section: '3:24–3:30 J03',
      frame: (s, ctx, t) => (ctx.p4 ??= cursor([
        { at: 1.4, sel: '.game-chip', text: 'Journal', name: '📖 Journal' },
        { at: 3.6, sel: '.journal-tabs button', text: 'Postcards', name: 'Postcards' },
        { at: 7.0, move: 1.2, sel: '.journal-card', name: 'a postcard' },
        { at: 11.5, move: 1.2, point: [1620, 880], click: false, name: 'rest' },
      ]))(s, ctx, t),
    },
  ],
}

// The supplementary R-series (additional.mjs) builds on the same worlds, framings and scripts.
export { FOLDER, rate, clean, recipe, growTo, sowAndGrow, developed, SEASON_AT, T, VIEW, followFrame, cursor, cameraPlan, wallView, namedTown, postcard, PNGS }
