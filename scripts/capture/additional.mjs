// The supplementary R-series for the final review's V02/V03 (handoff: final-review/handoff/
// recording-status.md). Same rules as the storyboard: conditions are set through Play's own paths
// and the game is only watched. Every clip goes to final-review/additional-footage/ (`out`), and the
// manifest there is rebuilt after each one (additional-manifest.mjs).
import { aim, ease, move, orbit } from './camera.mjs'
import { SHOTS as SB, clean, developed, recipe, growTo, cursor } from './storyboard.mjs'

const OUT = 'additional-footage'
const H = SB.H

// ---------------------------------------------------------------- cameras

/**
 * A follow for one or two residents: aimed at their midpoint from a held bearing (so the shot keeps
 * one side of the architecture: the open side, chosen by a framing scout), pulled back as they
 * separate so both stay well inside the frame, and smoothed — target 6% a frame, distance 4%.
 * `drift` turns the bearing slowly over the clip, so a long follow isn't static.
 */
function pairFollow(ids, { bearing, elevation = 16, near = 4.2, drift = 0, seconds = 20, lift = 0.25, avoid = false }) {
  return async (s, ctx, t, i) => {
    // With `avoid`, the town's blocks are tested against the line from the camera to the residents
    // every 5 frames; when they hide it, the bearing turns to the nearest clear one (in 15° steps,
    // up to 165° either way), eased at 5% a frame. R02's first take held one bearing and lost the
    // resident behind the tower for its last 12 s.
    if (avoid && !ctx.solid) {
      const blocks = await s.run((r, g) => { const f = []; for (let y = 0; y < 8; y++) for (let z = 0; z < 14; z++) for (let x = 0; x < 14; x++) if (g.town.filled(x, y, z)) f.push([x, y, z]); return f })
      ctx.solid = new Set(blocks.map((b) => b.join(',')))
    }
    const got = await s.eval(`window.__inhabitants.agents.filter((a) => ${JSON.stringify(ids)}.includes(a.id)).map((a) => ({ id: a.id, p: a.pos.map((v) => v / 3), b: a.behavior, life: a.life }))`)
    if (!got.length) return { event: 'MISSING: residents' }
    const mid = [0, 1, 2].map((k) => got.reduce((m, a) => m + a.p[k], 0) / got.length)
    let sep = 0
    for (const a of got) for (const b of got) sep = Math.max(sep, Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]))
    const want = Math.max(near, near * 0.7 + sep * 1.6)
    const goal = [mid[0], mid[1] + lift, mid[2]]
    const first = !ctx.ft
    ctx.ft = first ? goal : ctx.ft.map((v, k) => v + (goal[k] - v) * 0.06)
    ctx.fd = first ? want : ctx.fd + (want - ctx.fd) * 0.04
    let b = bearing + drift * ease.inOutSine(Math.min(1, t / seconds))
    if (avoid) {
      const blocked = (bb) => {
        const cam = aim(ctx.ft, { bearing: bb, elevation, distance: ctx.fd }).position
        return got.some((a) => {
          for (let k = 2; k < 120; k++) {
            const u = k / 120, p = [a.p[0] + (cam[0] - a.p[0]) * u, a.p[1] + 0.15 + (cam[1] - a.p[1] - 0.15) * u, a.p[2] + (cam[2] - a.p[2]) * u]
            if (ctx.solid.has([Math.floor(p[0] + 7), Math.floor(p[1]), Math.floor(p[2] + 7)].join(','))) return true
          }
          return false
        })
      }
      if (first) ctx.bw = ctx.bc = b
      if (first || i % 5 === 0) {
        if (blocked(ctx.bw)) {
          for (const off of [15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90, 105, -105, 120, -120, 135, -135, 150, -150, 165, -165]) if (!blocked(ctx.bw + off)) { ctx.bw += off; break }
        } else if (!blocked(b)) ctx.bw = b
        if (first) ctx.bc = ctx.bw
      }
      ctx.bc += (ctx.bw - ctx.bc) * 0.05
      b = ctx.bc
    }
    await s.camera(aim(ctx.ft, { bearing: b, elevation, distance: ctx.fd }))
    // Behaviour changes, for the previews and the edit's in/out.
    const now = got.map((a) => `${a.id}:${a.b}`).join(' ')
    if (now !== ctx.fb) {
      const was = ctx.fb
      ctx.fb = now
      if (was) return { event: `residents ${now}` }
    }
  }
}

// ======================================================== R01 (+ R02c) — after the win
//
// H's playthrough replayed dry to its genuine win (the won world is byte-identical to the recorded
// take's: a deterministic replay), the card closed with its own "Keep growing", then the session
// carries on at 1× and is filmed. Timings come from a dry probe of the same session (every resident
// logged every 0.5 s for 120 s after the win): through the rest of winter both residents shelter on
// a wall; when the weather clears (step ~1980, as spring arrives) they explore together across the
// living bridge (54–72 s); then Blossom (4) goes to see the balcony and finds it (83–104 s).
// Seconds below are counted from the card closing; `dry` gaps keep the clock running unfilmed.

const BRIDGE = [1.15, 0.95, -1.1]
const WON_T = [0.3, 1.2, -0.6]
const won = (o) => (ctx) => {
  ctx.config = { world: 'H’s playthrough (world seed 1, Guided Start layout 15), replayed to its win; card closed by Keep growing', speed: '1×, running', ui: 'hidden (cinematic)', ...o }
}

export const SHOTS = {
  R01: {
    out: OUT,
    title: 'After the win: the joined town, its bridge, its residents',
    section: 'Act III 3:06–3:21 (explore, success), Act I montage',
    session: H.session,
    setup: H.setup,
    segments: [
      ...H.segments.filter((g) => /^H0[1-5]/.test(g.file)).map((g) => ({ ...g, dry: true })),
      {
        // Blossom's wake glitch (homes.ts advanceWaking snaps it back into the nest when the green
        // under its step withers) falls in these first 7.2 s: none of it is filmed.
        file: 'R01_lead', dry: true, seconds: 8,
        async frame(s, ctx, t, i) {
          if (i) return
          const keep = await s.centre('.game-celebrate button', 'Keep growing')
          if (keep) {
            await s.mouse('down', ...keep, true)
            await s.mouse('up', ...keep, false)
            await s.waitFor(`!document.querySelector('.game-celebrate')`, 5000)
          }
          await s.hideCursor()
          await clean(s)
          await s.run((r) => r.api.closeUps(true))
        },
      },
      {
        file: 'R01_winning-world_wide', seconds: 16, section: 'Act III success / closing; Act I reveal',
        describe: 'The winning world, wide: the three building masses joined by the living bridge, snow falling; a slow 26° eased orbit and a slight push in',
        async frame(s, ctx, t, i) {
          if (!i) won({ camera: 'aim (0.3, 1.2, −0.6), bearing 204° → 178°, elevation 22°, distance 19.5 → 17.5, eased (inOutSine)', season: 'winter (measured from the step log)' })(ctx)
          const a = aim(WON_T, { bearing: 204, elevation: 22, distance: 19.5 })
          const b = aim(WON_T, { bearing: 178, elevation: 20, distance: 17.5 })
          await s.camera(move(a, b, 0, 16, ease.inOutSine)(t))
        },
      },
      {
        file: 'R01_living-bridge_medium', seconds: 16, section: 'Act III success; Act II living architecture',
        describe: 'The living bridge, medium: its deck between the two houses it joins, from the open side; a slow 20° drift and a gentle push in',
        async frame(s, ctx, t, i) {
          if (!i) won({ camera: 'aim (1.15, 0.95, −1.1), bearing 214° → 194°, elevation 11° → 13°, distance 8.2 → 7.2, eased', season: 'winter (measured)' })(ctx)
          const a = aim(BRIDGE, { bearing: 214, elevation: 11, distance: 8.2 })
          const b = aim(BRIDGE, { bearing: 194, elevation: 13, distance: 7.2 })
          await s.camera(move(a, b, 0, 16, ease.inOutSine)(t))
        },
      },
      { file: 'R01_gap1', dry: true, seconds: 12, frame: () => {} },
      {
        file: 'R01_residents-explore-bridge', seconds: 24, section: 'Act III 3:06–3:17 explore (replaces H07)',
        describe: 'Both residents (Bark and Blossom) leave their shelter as the weather clears and explore across the living bridge together; the camera holds the bridge’s open side and keeps both in frame',
        frame: (s, ctx, t, i) => {
          if (!i) { delete ctx.ft; won({ camera: 'follows residents 3 and 4: their midpoint from bearing 200° (+16° drift), elevation 17°, 4.2 units out plus 1.6× their separation, smoothed', residents: 'Bark (3), Blossom (4)', season: 'winter→spring blend (measured)' })(ctx) }
          return pairFollow([3, 4], { bearing: 200, elevation: 17, near: 4.2, drift: 16, seconds: 24 })(s, ctx, t, i)
        },
      },
      { file: 'R01_gap2', dry: true, seconds: 6, frame: () => {} },
      {
        file: 'R02_resident-finds-balcony', seconds: 24, section: 'Act II inhabitants (exploring living architecture)',
        describe: 'Blossom sets off “to see the balcony” — a structure it hasn’t visited — walks the joined town to it and finds it (“Found the new structure”), then rests there',
        frame: (s, ctx, t, i) => {
          if (!i) { delete ctx.ft; won({ camera: 'follows resident 4 from bearing 210°, elevation 18°, 4.0 units, smoothed; turns (eased) to the nearest bearing the town’s blocks don’t hide it from', residents: 'Blossom (4)', season: 'spring (measured)' })(ctx) }
          return pairFollow([4], { bearing: 210, elevation: 18, near: 4.0, seconds: 24, avoid: true })(s, ctx, t, i)
        },
      },
    ],
  },
}

// ======================================================== R04 / R05 — autumn and winter heroes
//
// Preset 7's town (seed 7, layout 3), sown on every wall foot and grown — the developed town the
// storyboard's seasonal sets used — but each shot from its own world, started 175 steps into the
// season: 4.3 s run unfilmed (the game's maturity label, 3.6 s, fades), then ≤ 20 s at 1× = 160
// steps. Autumn ends by step ~3370, winter by ~3870: inside the season, clear of the 150-step blend
// at each boundary (seasons.ts). The I03/I04 sets drifted because their four clips ran one after
// another in one world. Running at 1× is what moves the weather: paused, leaves and snow hold still.

const SEASON_START = { summer: 2500, autumn: 3000, winter: 3500 }
const TOWN = [0, 1.4, -1]
const EAST = [3.2, 1.6, -1.2]
const TERRACES = [3.2, 2.6, -0.6]

async function seasonSetup(s, take) {
  const start = SEASON_START[take.season] + 175
  const w = await developed(s, start)
  await clean(s)
  await s.run((r) => r.api.closeUps(true))
  await s.set((r) => { r.setSpeed(1); r.setRunning(true) })
  await s.advance(130)
  const awake = await s.eval(`window.__inhabitants.agents.filter((a) => a.life === 'awake').map((a) => a.id)`)
  return { awake, config: { world: 'preset 7 (world seed 7, layout seed 3) sown on every wall foot (sowFacing outer), grown from step 0', grownTo: start, ...w, speed: '1×, running (weather moving)', ui: 'hidden', camera: take.cameraText } }
}
const between = (a, b, seconds, e = ease.inOutSine) => (s, ctx, t) => s.camera(move(a, b, 0, seconds, e)(t))
const seasonShot = (season) => ({
  out: OUT,
  title: `${season[0].toUpperCase() + season.slice(1)} hero footage`,
  section: season === 'autumn' ? 'Act I montage (autumn); Act III seasons' : 'Act I montage (winter); Act III seasons',
  setup: seasonSetup,
  frame(s, ctx, t, i, take) {
    return take.cam(s, ctx, t, i)
  },
})

SHOTS.R04 = {
  ...seasonShot('autumn'),
  takes: {
    wide: { season: 'autumn', file: 'R04_autumn-hero_wide', seconds: 20, describe: 'Autumn, wide: the town in orange woods, the stream curving behind; a slow eased push in', cameraText: 'aim (0, 1.4, −1), bearing −35° → −27°, elevation 15° → 14°, distance 22 → 18.5',
      cam: between(aim(TOWN, { bearing: -35, elevation: 15, distance: 22 }), aim(TOWN, { bearing: -27, elevation: 14, distance: 18.5 }), 20) },
    medium: { season: 'autumn', file: 'R04_autumn-hero_medium', seconds: 18, describe: 'Autumn, medium: the east building’s terraces, its leaf-covered decks and the bridge to the tower; a gentle 15° drift', cameraText: 'aim (3.2, 1.6, −1.2), bearing −25° → −10°, elevation 14°, distance 9.5 → 8.8',
      cam: between(aim(EAST, { bearing: -25, elevation: 14, distance: 9.5 }), aim(EAST, { bearing: -10, elevation: 14, distance: 8.8 }), 18) },
    orbit: { season: 'autumn', file: 'R04_autumn-hero_orbit', seconds: 20, describe: 'Autumn, low hero orbit: past the helix scaffold and the bridge, 45° eased', cameraText: 'aim (0, 1.3, −1), bearing −20° → 25°, elevation 9°, distance 15',
      cam: (s, ctx, t) => s.camera(orbit(aim([0, 1.3, -1], { bearing: -20, elevation: 9, distance: 15 }), 45, 0, 20)(t)) },
    closeup: { season: 'autumn', file: 'R04_autumn-hero_closeup', seconds: 14, describe: 'Autumn, close: fallen leaves on the east terraces, more falling, the bridge beyond; a slow drift', cameraText: 'aim (3.2, 2.6, −0.6), bearing 40° → 28°, elevation 18° → 16°, distance 4.4 → 3.9',
      cam: between(aim(TERRACES, { bearing: 40, elevation: 18, distance: 4.4 }), aim(TERRACES, { bearing: 28, elevation: 16, distance: 3.9 }), 14) },
  },
}
SHOTS.R05 = {
  ...seasonShot('winter'),
  takes: {
    wide: { season: 'winter', file: 'R05_winter-hero_wide', seconds: 20, describe: 'Winter, wide: the town under falling snow, muted woods, the stream behind; a slow eased push in from the south', cameraText: 'aim (0, 1.4, −1), bearing 15° → 4°, elevation 18° → 16°, distance 23 → 19.5',
      cam: between(aim(TOWN, { bearing: 15, elevation: 18, distance: 23 }), aim(TOWN, { bearing: 4, elevation: 16, distance: 19.5 }), 20) },
    medium: { season: 'winter', file: 'R05_winter-hero_medium', seconds: 18, describe: 'Winter, medium: the east building’s living terraces and bridge in the snow; a gentle drift', cameraText: 'aim (3.2, 1.6, −1.2), bearing −40° → −22°, elevation 13°, distance 9.5 → 8.6',
      cam: between(aim(EAST, { bearing: -40, elevation: 13, distance: 9.5 }), aim(EAST, { bearing: -22, elevation: 13, distance: 8.6 }), 18) },
    orbit: { season: 'winter', file: 'R05_winter-hero_orbit', seconds: 20, describe: 'Winter, low hero orbit: the same path as the autumn orbit, for a match cut', cameraText: 'aim (0, 1.3, −1), bearing −20° → 25°, elevation 9°, distance 15 (as R04 orbit)',
      cam: (s, ctx, t) => s.camera(orbit(aim([0, 1.3, -1], { bearing: -20, elevation: 9, distance: 15 }), 45, 0, 20)(t)) },
    // The resident follow (closeup) was busy — vines across half the frame, its resident gone by 10 s — so
    // this second close-up takes the autumn close-up's exact path: a match cut, autumn leaves to snow.
    terraces: { season: 'winter', file: 'R05_winter-hero_closeup-terraces', seconds: 14, describe: 'Winter, close: snow falling on the east terraces’ living roof, the bridge beyond — the autumn close-up’s exact path, for a match cut', cameraText: 'aim (3.2, 2.6, −0.6), bearing 40° → 28°, elevation 18° → 16°, distance 4.4 → 3.9 (as R04 close-up)',
      cam: between(aim(TERRACES, { bearing: 40, elevation: 18, distance: 4.4 }), aim(TERRACES, { bearing: 28, elevation: 16, distance: 3.9 }), 14) },
    closeup: { season: 'winter', file: 'R05_winter-hero_closeup', seconds: 16, describe: 'Winter, close: a resident out in the snow, followed close; the camera keeps clear of walls', cameraText: 'follows the first awake resident, 3.2 units, elevation 14°, occlusion-aware',
      cam: (s, ctx, t, i) => (ctx.awake.length ? pairFollow([ctx.awake[0]], { bearing: 30, elevation: 14, near: 3.2, seconds: 16, avoid: true })(s, ctx, t, i) : s.camera(aim(TERRACES, { bearing: 40, elevation: 18, distance: 4.4 }))) },
  },
}

// ======================================================== R07 / R08 / R09 — two towers, joined
//
// The Architecture page's bridge recipe “Three columns, to a taller tower” (RECIPES.bridge[1]): a
// four-storey and a two-storey tower three columns apart, a Climber and a Spreader sown twice at each
// facing foot, world seed and rain as recorded — nothing else in the world, so the opening's two
// buildings can't be confused with a third mass (Guided Start's layouts have an intermediate block).
// The recipe was found by the Architecture page's seed search for runs where a bridge forms first;
// grown in Node, its bridge's node forms at step 60 and matures at 360, and it is the only structure
// by then. One session: R07 the bare pair (simulation paused), R08 the bridge growing (fixed camera),
// then the world grown on into summer for R09's hero shots.

const PAIR_MID = [-0.5, 1.3, -0.5]
const PAIR_BRIDGE = [0.96, 0.95, -0.46]
const specimen = (o) => (ctx) => { ctx.config = { world: 'RECIPES.bridge[1] “Three columns, to a taller tower” (specimens.ts): towers of 4 and 2 storeys, 3 columns apart; seeds sown at both facing feet at step 0', ui: 'hidden', ...o } }

SHOTS.R07 = {
  out: OUT,
  title: 'Two disconnected buildings; the bridge that joins them',
  section: 'Act I 0:00–0:18 opening, transformation',
  async setup(s) {
    const w = await recipe(s, 'RECIPES.bridge[1]', 'Specimen: bridge')
    await clean(s)
    await s.hideCursor()
    await s.run((r) => r.api.closeUps(true))
    return { w }
  },
  segments: [
    {
      file: 'R07_two-buildings_low-angle', seconds: 16, section: 'Act I 0:00–0:08 opening',
      describe: 'Two buildings alone on the lawn, a gap between them: a slow, low lateral move from south-west to south, the gap held centre frame',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: 'paused at step ~30 (seeds just sown, nothing grown)', camera: 'aim (−0.5, 1.3, −0.5), bearing 222° → 196°, elevation 7° → 9°, distance 14.5 → 12.5, eased' })(ctx)
        await s.camera(move(aim(PAIR_MID, { bearing: 222, elevation: 7, distance: 14.5 }), aim(PAIR_MID, { bearing: 196, elevation: 9, distance: 12.5 }), 0, 16, ease.inOutSine)(t))
      },
    },
    {
      file: 'R07_two-buildings_high', seconds: 14, section: 'Act I 0:00–0:08 opening (alternative)',
      describe: 'The same pair from higher and wider: woods and stream around them, a slow push in',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: 'paused at step ~30', camera: 'aim (−0.5, 1.0, −0.5), bearing 160° → 172°, elevation 24° → 20°, distance 22 → 17, eased' })(ctx)
        await s.camera(move(aim([-0.5, 1.0, -0.5], { bearing: 160, elevation: 24, distance: 22 }), aim([-0.5, 1.0, -0.5], { bearing: 172, elevation: 20, distance: 17 }), 0, 14, ease.inOutSine)(t))
      },
    },
    {
      file: 'R08_bridge-grows_fixed', seconds: 22, section: 'Act I 0:08–0:18 transformation; Act II living architecture',
      describe: 'Fixed camera: the plants climb and spread up both towers, their meeting forms a node, the bridge grows across in stages and matures — then held',
      async frame(s, ctx, t, i) {
        const pose = aim(PAIR_MID, { bearing: 200, elevation: 9, distance: 12.5 })
        if (!i) {
          specimen({ simulation: 'running: ×16 × Debug time scale 0.25 = 32 steps/s; weather moving', camera: 'fixed: aim (−0.5, 1.3, −0.5), bearing 200°, elevation 9°, distance 12.5' })(ctx)
          await s.camera(pose)
          await s.set((r) => { r.setSpeed(16); r.setDebug({ timeScale: 0.25 }); r.setRunning(true) })
          return { event: 'growth on' }
        }
        await s.camera(pose)
        const st = await s.run((r, g) => { const l = g.living.find((x) => x.kind === 'bridge'); return { step: g.sim.step, born: l?.born ?? null, matured: !!l?.matured } })
        if (st.born !== null && !ctx.bornSeen) { ctx.bornSeen = true; return { event: `bridge node at step ${st.born}` } }
        if (st.matured && ctx.matAt === undefined) { ctx.matAt = t; return { event: `bridge matured (step ${st.step})` } }
        if (ctx.matAt !== undefined && t >= ctx.matAt + 4) return { stop: true }
      },
      async after(s, ctx) {
        // On into summer for R09: the bridge's deck grown over, the towers green.
        await s.set((r) => { r.setRunning(false); r.setSpeed(1); r.setDebug({ timeScale: 1 }) })
        ctx.grown = await growTo(s, 780)
        await s.set((r) => r.setRunning(true))
        await s.advance(130)
      },
    },
    {
      file: 'R09_bridge_low-angle', seconds: 16, section: 'Act II living architecture; Act I montage',
      describe: 'Under the matured bridge, low: its arch between the two towers against the sky; a slow push in and drift',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: `grown to step ${ctx.grown} (summer), then 1×`, camera: 'aim (0.96, 0.95, −0.46), bearing 204° → 186°, elevation 3° → 5°, distance 7 → 5.6, eased' })(ctx)
        await s.camera(move(aim(PAIR_BRIDGE, { bearing: 204, elevation: 3, distance: 7 }), aim(PAIR_BRIDGE, { bearing: 186, elevation: 5, distance: 5.6 }), 0, 16, ease.inOutSine)(t))
      },
    },
    {
      file: 'R09_bridge_detail', seconds: 14, section: 'Act II living architecture (detail)',
      describe: 'Close on the bridge: its deck, the frame’s curves and the growth along them; a slow drift along the span',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: `step ~${ctx.grown} (summer), 1×`, camera: 'aim along the deck, bearing 150° → 120°, elevation 22° → 18°, distance 3.4 → 3.0' })(ctx)
        await s.camera(move(aim([0.3, 1.0, -0.46], { bearing: 150, elevation: 22, distance: 3.4 }), aim([1.5, 1.0, -0.46], { bearing: 120, elevation: 18, distance: 3.0 }), 0, 14, ease.inOutSine)(t))
      },
    },
    {
      file: 'R09_connected-orbit', seconds: 20, section: 'Act II living architecture; closing',
      describe: 'A slow 70° orbit round the two towers and the bridge joining them',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: `step ~${ctx.grown} (summer), 1×`, camera: 'aim (−0.5, 1.2, −0.5), bearing 230° → 160°, elevation 12°, distance 11.5' })(ctx)
        await s.camera(orbit(aim([-0.5, 1.2, -0.5], { bearing: 230, elevation: 12, distance: 11.5 }), -70, 0, 20)(t))
      },
    },
  ],
}

// ======================================================== R10 — architectural form diversity
//
// The E04 forms were reviewed (balcony, scaffold, terrace, canopy, walkway, pod, column). Scaffold,
// canopy and pod read clearly and are kept; walkway and balcony are usable. Retaken here: the terrace
// (E04 framed it small, beside a taller tower) and the root column (E04's recipe, “Holding up a
// walkway”, forms its column only at step 1070 — grown in Node — so the clip ran into autumn and
// winter and the column hid behind the Draper's curtain). RECIPES.column[2], “Onto a lower wing’s
// roof”, forms at step 410 and matures at 710. Every form here is actual simulation from step 0: the
// recipes (blocks, seeds, world seed, rain) were found by the Architecture page's seed search for
// runs where that form grows first; no geometry is placed. One recipe per browser (a second
// specimen loaded in the same session stalls), so each is a take.

SHOTS.R10 = {
  out: OUT,
  title: 'Architectural forms, retaken: terrace and root column',
  section: 'Act II living architecture — other forms',
  async setup(s, take) {
    const w = await recipe(s, `RECIPES.${take.kind}[${take.n}]`, `Specimen: ${take.kind}`)
    await clean(s)
    await s.hideCursor()
    await s.run((r) => r.api.closeUps(true))
    const label = await s.eval(`(async () => { const { RECIPES } = await import('/src/architecture/specimens.ts'); return RECIPES.${take.kind}[${take.n}].label })()`)
    return { config: { world: `RECIPES.${take.kind}[${take.n}] “${label}” (specimens.ts), grown from step 0 by the simulation`, provenance: 'actual simulation; recipe found by seed/layout search (432 runs, docs/project/architecture.md); no geometry placed', ...w, simulation: `×16 × Debug time scale ${take.scale} = ${128 * take.scale} steps/s; stops 4 s after the ${take.kind} matures`, ui: 'hidden', camera: take.cameraText } }
  },
  async frame(s, ctx, t, i, take) {
    await s.camera(take.pose)
    if (!i) {
      await s.set((r, g, w, k) => { r.setSpeed(16); r.setDebug({ timeScale: k }); r.setRunning(true) }, take.scale)
      return { event: 'growth on' }
    }
    const st = await s.run((r, g, w, k) => { const l = g.living.find((x) => x.kind === k); return { step: g.sim.step, born: l?.born ?? null, matured: !!l?.matured } }, take.kind)
    if (st.born !== null && !ctx.bornSeen) { ctx.bornSeen = true; return { event: `${take.kind} node at step ${st.born}` } }
    if (st.matured && ctx.matAt === undefined) { ctx.matAt = t; return { event: `${take.kind} matured (step ${st.step})` } }
    if (ctx.matAt !== undefined && t >= ctx.matAt + 4) return { stop: true }
  },
  takes: {
    terrace: { kind: 'terrace', n: 0, scale: 0.25, file: 'R10_terrace_growth', seconds: 22, describe: 'A terrace grows free on its own columns beside a small tower: the plants climb, the node forms, the deck and legs grow — fixed side-on camera', pose: aim([1.96, 0.8, -0.88], { bearing: -20, elevation: 15, distance: 8 }), cameraText: 'fixed: aim (1.96, 0.8, −0.88), bearing −20°, elevation 15°, distance 8' },
    column: { kind: 'column', n: 2, scale: 0.375, file: 'R10_root-column_growth', seconds: 24, describe: 'A root column grows down a tower onto its lower wing’s roof (a balcony forms first at its foot): fixed camera', pose: aim([-0.77, 1.9, 0.6], { bearing: 35, elevation: 10, distance: 8 }), cameraText: 'fixed: aim (−0.77, 1.9, 0.6), bearing 35°, elevation 10°, distance 8' },
  },
}

// ======================================================== R02 (debug) and R03 — the same replay, again
//
// The replay is deterministic (the won world byte-identical run to run; the residents' events land
// on the same frames), so a moment filmed clean in R01 can be filmed again with overlays: a matched
// clean/debug pair of one navigation decision. Overlays are drawn, not simulated.

const R01segs = SHOTS.R01.segments
const replayUntil = (file) => R01segs.slice(0, R01segs.findIndex((g) => g.file === file)).map((g) => ({ ...g, dry: true }))
const explore = R01segs.find((g) => g.file === 'R01_residents-explore-bridge')

SHOTS.R02 = {
  out: OUT,
  title: 'Navigation decisions, debug (matched to R01’s explore)',
  section: 'Act II inhabitants — state, target, route',
  session: H.session,
  setup: H.setup,
  segments: [
    ...replayUntil('R01_residents-explore-bridge'),
    {
      ...explore,
      file: 'R02_navigation-explore_debug',
      describe: 'R01’s explore, frame for frame, with the game’s own overlays: Blossom (4) selected — its state, its target and its A* route over the walkable growth — and both residents’ body bounds',
      section: 'Act II inhabitants — state, target, route (pair with R01_residents-explore-bridge)',
      async frame(s, ctx, t, i) {
        if (!i) await s.set((r) => r.setDebug({ inhabitants: true, paths: true, bodies: true, select: { kind: 'inhabitant', id: 4 } }))
        const out = await explore.frame(s, ctx, t, i)
        if (!i) ctx.config = { ...ctx.config, overlays: 'State & target, Navigation paths, Body bounds; resident 4 selected', pairedWith: 'R01_residents-explore-bridge (same replay, same camera code)' }
        return out
      },
    },
  ],
}

const PNG_DIR = decodeURIComponent(new URL('../../final-review/additional-footage/png/', import.meta.url).pathname)
SHOTS.R03 = {
  out: OUT,
  title: 'Postcard in the winning world, concise',
  section: 'Act III 3:21–3:24 postcard capture',
  session: { ...H.session, downloads: PNG_DIR },
  async setup(s, take) {
    const { mkdirSync } = await import('node:fs')
    mkdirSync(PNG_DIR, { recursive: true })
    return H.setup.call(this, s, take)
  },
  segments: [
    ...replayUntil('R01_winning-world_wide'),
    // Both residents stand on the bridge 60.5–64 s after the card closed (the probe): the photo is taken then.
    { file: 'R03_gap', dry: true, seconds: 54, frame: () => {} },
    {
      file: 'R03_postcard-capture', seconds: 12, section: 'Act III 3:21–3:24 postcard capture and result',
      describe: '📷 Photo (time stops) → Architecture preset → shutter → Nature journal → Save to journal → Download PNG: the two residents on the bridge, in spring',
      frame: (s, ctx, t, i) => {
        if (!i) {
          ctx.config = { world: 'H’s winning world, 62 s after the card closed (spring, both residents on the bridge)', ui: 'visible (a player’s interaction)', speed: '1× until Photo stops time' }
          ctx.cursorAt = [1500, 760]
        }
        return (ctx.r03 ??= cursor([
          { at: 0.3, move: 0.3, sel: '.game-chip', text: 'Photo', name: '📷 Photo', pre: true },
          { at: 2.0, move: 0.8, sel: '.photo-presets button', text: 'Architecture', name: 'Architecture preset' },
          { at: 3.8, move: 0.9, sel: '.photo-shutter', name: 'shutter' },
          { at: 5.8, move: 0.8, sel: '.postcard-styles button', text: 'Nature journal', name: 'style: Nature journal' },
          { at: 7.6, move: 0.7, sel: '.postcard-actions button', text: 'Save to journal', name: 'Save to journal' },
          { at: 9.0, move: 0.7, sel: '.postcard-actions button', text: 'Download PNG', name: 'Download PNG' },
          { at: 10.6, move: 0.8, point: [1700, 960], click: false, name: 'rest' },
        ]))(s, ctx, t, i)
      },
    },
  ],
}
// The UI comes back for R03: R01's lead hid it for the cinematics.
const lead = SHOTS.R03.segments.find((g) => g.file === 'R01_lead')
SHOTS.R03.segments[SHOTS.R03.segments.indexOf(lead)] = {
  ...lead,
  async frame(s, ctx, t, i) {
    await lead.frame(s, ctx, t, i)
    if (!i) await s.set((r) => r.actions.setRecording({ hideUI: false, hidePanel: true }))
  },
}

// ======================================================== R09 wide — the developed world revealed

SHOTS.R09W = {
  ...seasonShot('summer'),
  title: 'A developed world, revealed',
  section: 'Act II close / Act III closing',
  takes: {
    reveal: { season: 'summer', file: 'R09_developed-world_reveal', seconds: 18, describe: 'Summer: a rising reveal — from low beside the east terraces up and back to the whole developed town, its bridge, scaffold, terraces and woods', cameraText: 'from aim (2.4, 1.2, −0.4) bearing 30°, elevation 4°, distance 5 → aim (0, 1.4, −1) bearing 10°, elevation 24°, distance 22, eased (smoother)',
      cam: (s, ctx, t) => s.camera(move(aim([2.4, 1.2, -0.4], { bearing: 30, elevation: 4, distance: 5 }), aim(TOWN, { bearing: 10, elevation: 24, distance: 22 }), 0, 18, ease.smoother)(t)) },
  },
}

// R09 retake (take02): the same session, the bridge grown into autumn (step 1110; 4.3 s unfilmed, then
// 26 s = 208 steps, ending ~1355, before the autumn→winter blend at 1425). Take01 grew to 780 and
// filmed 50 s straight: its detail crossed the summer→autumn blend; it also aimed at the node, by the
// short tower, so the span ran off frame and the detail drifted onto the tower's wall. Here both
// shots aim at the middle of the span (x −0.5) and stay clear of the towers.
const SPAN = [-0.5, 1.0, -0.46]
SHOTS.R09B = {
  ...SHOTS.R07,
  title: 'The joined towers’ bridge in autumn (R09 retake)',
  segments: [
    ...SHOTS.R07.segments.filter((g) => /^R0[78]/.test(g.file)).map((g) => ({ ...g, dry: true, ...(g.file.startsWith('R08') ? {
      async after(s, ctx) {
        await s.set((r) => { r.setRunning(false); r.setSpeed(1); r.setDebug({ timeScale: 1 }) })
        ctx.grown = await growTo(s, 1110)
        await s.set((r) => r.setRunning(true))
        await s.advance(130)
      },
    } : {}) })),
    {
      file: 'R09_bridge_low-angle', seconds: 14, section: 'Act II living architecture; Act I montage',
      describe: 'Autumn, low under the bridge: its arch spanning between the short and the tall tower against the sky; a slow push in',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: `grown to step ${ctx.grown} (autumn), then 1×`, camera: 'aim (−0.5, 1.2, −0.46), bearing 206° → 188°, elevation 3° → 6°, distance 9.5 → 7.8, eased' })(ctx)
        await s.camera(move(aim([-0.5, 1.2, -0.46], { bearing: 206, elevation: 3, distance: 9.5 }), aim([-0.5, 1.2, -0.46], { bearing: 188, elevation: 6, distance: 7.8 }), 0, 14, ease.inOutSine)(t))
      },
    },
    {
      file: 'R09_bridge_detail', seconds: 12, section: 'Act II living architecture (detail)',
      describe: 'Autumn, close above the bridge’s middle: the deck, its frame’s curve and the growth along it, leaves falling; a slow drift along the span',
      async frame(s, ctx, t, i) {
        if (!i) specimen({ simulation: `step ~${ctx.grown + 35} (autumn), 1×`, camera: 'aim along the span’s middle, (−1.1 → 0.1, 1.0, −0.46), bearing 176° → 160°, elevation 32° → 28°, distance 3.8 → 3.4' })(ctx)
        await s.camera(move(aim([-1.1, SPAN[1], SPAN[2]], { bearing: 176, elevation: 32, distance: 3.8 }), aim([0.1, SPAN[1], SPAN[2]], { bearing: 160, elevation: 28, distance: 3.4 }), 0, 12, ease.inOutSine)(t))
      },
    },
  ],
}

// ---------------------------------------------------------------- R17: the plants meeting, seen

// E01–E03 (V05's C22–C24) watch the bridge-gap world from the front, bearing 8–18°. Its node forms
// at step 60 low on the right tower's *inner* face — the two species stacked on the face that looks
// across the two-block gap — which from the front is edge-on: the meeting itself was out of view.
// Probed (meet-probe.mjs, steps 50 / 60 / 360 × bearings 300–330°): from 330°, through the gap,
// the inner face fills the right of the frame, the node's label appears where the plants stack, and
// the grown bridge spans to the left tower. The same world and the same timelines as E01–E03 — their
// own frame code, reused — so R17 cuts into that section without a change of world.
const MEET = [-0.45, 0.85, -0.5]
const meetPath = (t) => move(aim(MEET, { bearing: 332, elevation: 12, distance: 3.7 }), aim(MEET, { bearing: 326, elevation: 11, distance: 3.15 }), 0, 24, ease.inOutSine)(t)
SHOTS.R17 = {
  out: OUT, title: 'Two plants meet: the bridge-gap world seen through the gap', section: 'V05 Act II living architecture (C22–C24)', seconds: 40,
  technique: SB.E_BRIDGE.technique,
  takes: {
    clean: { file: 'R17_plants-meet_through-gap', mode: 'closer', describe: 'Through the gap between two towers: Climber and Spreader climb the inner wall and overlap; where they stack a mutation node forms, and a bridge grows across to the other tower and matures; a slow push in' },
    debug: { file: 'R17_plants-meet_through-gap_debug', mode: 'staged', describe: 'The same camera with E01–E03’s staged overlays: contacts and the 1.2 gather ring → paused, mutation points stepped to formation → skeleton through growth, new surfaces at maturity → clean' },
  },
  async setup(s, take) {
    const w = await recipe(s, `RECIPES.bridge[0]`, 'Two-column gap')
    await clean(s)
    await s.run((r) => r.api.closeUps(true))
    await s.set((r) => r.setSpeed(1))
    await s.camera(meetPath(0))
    await s.advance(4)
    return { path: meetPath, mode: take.mode, config: { ...w, world: 'RECIPES.bridge[0] (preset 5, as E01–E03): two columns two apart, Climber + Spreader on both inner faces, seed 4, rain 0.55', camera: 'through the gap from 332° → 326°, 12° → 11° up, 3.7 → 3.15 units, eased over 24 s, aimed at the right tower’s inner face', timeline: take.mode === 'closer' ? '×1 to formation (step 60) + 2 s, ×4 to maturity (step 360), ×1 held 4.5 s' : 'contacts + gather ring (×1) → at step 50 paused, mutation points, single ticks to formation → skeleton, ×4 → maturity: new surfaces 3 s → all off, held 4 s' } }
  },
  frame: SB.E_BRIDGE.frame,
}
