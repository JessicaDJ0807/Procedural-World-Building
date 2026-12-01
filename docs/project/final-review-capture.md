# Final review: automated footage capture

Jessica Hsiao · Procedural World Building

*Footage for the final-review video, captured from Play itself, frame by frame, by scripts — so a
clip can be made again, the same, after a change.* The recipes a person follows by hand are in the
[recording guide](final-review-recording-guide.md); what each system really does is in
[the audit](../analysis/final-review-procedural-systems.md). This chapter is the machine version of
the first, and claims nothing the second doesn't.

## Contents

- [How it works](#how-it-works)
- [The pilot clips](#the-pilot-clips)
- [Phase 2: the storyboard](#phase-2-the-storyboard)
- [Supplementary footage: the R-series](#supplementary-footage-the-r-series)
- [Inhabitant session (R11–R16)](#inhabitant-session-r11r16)
- [Running it](#running-it)
- [Validation](#validation)
- [What changed in the app](#what-changed-in-the-app)
- [Limitations](#limitations)
- [Notes](#notes)

## How it works

    headless Chrome (CDP) ── Play's dev build (/play)
        │  page-clock.js, injected before the app: a virtual clock
        │  window.__review: the Debug panel's own actions (GamePage, dev only)
        ▼
    per video frame:  shot script (camera, toggles, clicks) → tick 1/30 s → screenshot → ffmpeg stdin

- **The real game, driven.** No recording build and no copy of any algorithm. A shot loads a
  demonstration preset through the Debug panel's own `preset` action, sets overlays with the same
  `setDebug` the panel calls, sows seeds through `BuildGame.plant`, and clicks the toolbar where a
  player would. Growth, formation, maturity and the inhabitants are the simulation's.
- **One time basis.** `page-clock.js` takes over `requestAnimationFrame`, `performance.now` and
  `Date.now` once a take begins (and steps CSS animations through the Web Animations API). Each
  video frame advances them by exactly 1/30 s and runs the game's frame callbacks once, so the
  render loop sees a delta of 33.333 ms every frame however long the GPU and the screenshot take.
  The simulation, the camera glides and the overlays all advance on that one clock.
- **GPU rendering.** Headless Chrome renders with ANGLE on Metal: the same Apple GPU the
  interactive game uses. SwiftShader is the fallback (`--gl swiftshader`).
- **2× supersampling, then 1080p.** The page is 1920 × 1080 CSS pixels at device scale 2, so the
  game renders 3840 × 2160 (its pixel ratio is capped at 2, as on a Retina screen). Every frame is
  Lanczos-downscaled to 1920 × 1080 in ffmpeg. Downscaled, never up. `--scale 1` renders native
  1080p, about twice as fast.
- **Straight into ffmpeg.** Screenshots are piped to `libx264` (High profile, CRF 14, preset slow,
  yuv420p, BT.709 tagged, faststart). No frame sequence is written to disk.
- **Cameras are functions of time** (`camera.mjs`): fixed, isometric, top-down, low-angle and
  close-up framings; eased moves, orbits about a pivot and dollies; framings saved by name. The
  camera is placed every frame with `__buildCamera`, which applies the game's own limits, and its
  actual pose is logged.
- **Events, not timestamps.** A shot that waits for something (a structure forming, maturing)
  reads `game.living` every frame and changes phase when it changes. The sim is deterministic per
  frame under the fixed clock, so a clean and a debug take of the same run match frame for frame.

## The pilot clips

Five pilots, eight takes, each 1920 × 1080 at 30 fps, H.264 High. In the table, *Steps* is the
growth step at the first frame and at the last.

| Clip | Take | Length | Steps | What happens, as the simulation logged it |
|---|---|---|---|---|
| P01 cinematic orbit | isometric | 14 s | 2740 → 2852 | Preset 7 with every wall foot sown (104 seeds), grown 2,700 steps in Play: six matured structures (a scaffold helix, three balconies, a canopy, a bridge). 55° eased orbit, ×1 running, no overlays or UI |
| | low-angle | 14 s | 2740 → 2852 | The same world from 8° up, 45° orbit |
| P02 growth timelapse | close-to-mid | 18 s | 0 → 600 | One Climber on the sunlit wall chosen by trial. Close on the seed, one eased dolly out as growth starts, stopped at step 600 (13.7 s) and held |
| | fixed-mid | 18 s | 0 → 600 | The same, camera fixed |
| P03 debug reveal | nodes-direction | 15 s | 70 → 135 | P02's framing. Clean, then Growth nodes and Growth direction with Debug Pause, eight single ticks, running at 16 steps/s, then overlays off |
| P04 mutation | debug | 22.9 s | 0 → 396 | Preset 5's two-column gap. Interaction radius and Mutation points from 1.5 s; the bridge forms at step 60 (7.5 s), skeleton on; ×4 from 9.5 s; matured at step 360 (18.4 s), New surfaces on; held 4.5 s |
| | clean | 22.9 s | 0 → 396 | The same run with every overlay hidden: the same step on all 687 frames |
| P05 gameplay | ui | 19 s | 0 → 1077 | Build, then a block on the lawn at the tutorial's suggested cell; then Climber, then a seed on the wall; then Play and 4× → 16×. Each click is confirmed in the log by the game's state |

Known issues per take are in the gallery, from `final-review/manifests/known-issues.json`. The ones
worth deciding on:
- P05 reaches autumn at 16×, and a postcard card and a toast arrive.
- P03's direction arrows are faint 1 px lines.
- P01's isometric orbit lets the outer buildings drift to the frame edges near its end.

## Phase 2: the storyboard

`scripts/capture/storyboard.mjs` films the master shot list (A–J) the same way: each shot sets
conditions through Play's own paths and then only watches. The world sources are:

- **Presets.** The Debug panel's demonstration presets.
- **Recipe worlds.** The Architecture page's recipe worlds, loaded through the panel's own
  `loadWorld`, so they are detached and never saved. These give the eight mutation outcomes and the
  species tower.
- **The developed town.** Preset 7 with every wall foot sown, grown in 25-step chunks so Play's
  seasons set the weather as they go.

H is one browser session from the front door to the postcard album. Every block, seed, Play press,
photo and postcard in it is a click on the real interface. The runner writes into mirrors of the
Drive folders (`final-review/footage/<A–J folder>/`). Preview frames are taken at the events the
shot logged, not at even intervals. `pending-uploads.mjs` lists what isn't on Drive yet.

What it took, measured:

- **One cursor state per script.** H's segments shared one cursor state, so each segment's first
  steps read as already done. H03's Build and H04's first species were never pressed. Each
  script now keeps its own progress.
- **Clicks land where the ray meets the mesh.** `pickCell` takes the cell nearest to where the
  click's ray meets the wall mesh. The planted walls face each other across gaps of one to three
  blocks, so a camera straight out along a wall's normal sits behind the opposite building, and
  every click planted there (24 of 24). Each wall is now filmed from a bearing that the town's
  blocks leave clear for every planned cell.
- **A Node win is not a browser win.** Node plants exact cells; clicks pick neighbours, and some
  are refused (a plant is already on top). The layout that joined the homes in Node (layout 5,
  step 1210) didn't in the browser. `dry-h.mjs` replays the session with the same clicks and no
  screenshots, then advances the world in the recording's own step pattern. Layout 15 joined the
  homes there at step 780. Only then was H recorded.
- **The preset's view arrives late under load.** A preset's view glide starts on a native timer.
  With six browsers running it fired late and held C03's camera for 41 frames. `preset()` now
  waits until the camera has been still for ten frames.
- **The setup card's plan comes after the card.** `/play`'s setup card plans its Guided Start a
  moment after it opens, and overwrote a preset loaded in between (B02's first close take).
  `openPlay` now waits for the plan (`window.__setup`).
- **"New land only" left the site view stale.** It changes the land's data, but the site view
  kept the first world's terrain and forest on screen. B03 regenerates whole worlds per land seed
  instead.
- **Drive's connector takes about 7 MB.** The file travels base64-encoded in a 10 MB request.
  Larger takes are staged in `final-review/drive-upload/` to be dragged in.

Further display changes, all for readability, none to behaviour:

- **Recording mode (debugLayer.ts):** growth nodes get a dark ring, and tip directions are drawn
  as ribbons with width instead of 1 px lines.
- **Site placement candidates (siteDebug.ts):** sized in CSS pixels, as the debug markers are.

## Supplementary footage: the R-series

`scripts/capture/additional.mjs` reshoots the weakest shots of the first edit (V01) for V02/V03.
It writes to `final-review/additional-footage/`, and `additional-manifest.mjs` rebuilds the
manifest there after every clip, so the editor can use a clip as soon as it validates. Clips render
to `<name>.rendering.mp4` and are renamed when ffmpeg finishes. The handoff file is
`final-review/handoff/recording-status.md`.

- **R01–R03 replay the winning playthrough.** `dry` segments replay H's clicks and ticks without
  filming. Repeated replays saved a byte-identical winning world, and the residents' events landed on
  the same frames. The card is closed with the game's own Keep growing button, and then only the new
  shots are filmed. `run.mjs --from <segment>` retakes a late segment the same way.
- **Post-win timing came from a probe, not a guess.** A dry replay logged every resident every
  0.5 s for 120 s after the win:
  - Through the rest of winter, both residents shelter.
  - When the weather clears (step ~1980), they explore across the bridge together (54–72 s).
  - Then one goes "to see the balcony" (83–104 s).

  R01 and R02 film those windows. R02's debug take films R01's moment again with overlays, which
  gives a matched clean/debug pair.
- **Seasons are measured, not named.** The manifest reads each clip's season from its frame log
  (500-step seasons, 150-step blends). The I03/I04 seasonal sets drifted, and the autumn orbit ends
  in winter: their four clips ran one after another in one world at 1×. R04/R05 grow each shot's
  world to 175 steps into its season and film at most 160 steps. Weather only animates while the
  simulation runs, so they run at 1×.
- **A follow camera that avoids walls.** The town's blocks are tested against the line from the
  camera to the resident every five frames, and the bearing eases to the nearest clear one. R02's
  first take held one bearing and lost the resident behind a tower for 12 s. Plants are not tested,
  and its second take passes through foliage for about 2 s.
- **The opening avoids Guided Start.** The playthrough's layout has a third block between the two
  homes. R07–R09 use the bridge recipe "Three columns, to a taller tower" instead.
- **Form provenance.** The R10 forms are actual simulation from step 0. Their recipes were found by
  the Architecture page's seed search, and no geometry is placed. E04's column recipe forms its
  column only at step 1070 (grown in Node, where a recipe takes milliseconds). That is why that clip
  ran into winter. R10 uses `RECIPES.column[2]` instead (forms at 410, matures at 710).
- **One specimen per browser.** Loading a second recipe world in the same session stalls, so R10's
  recipes are separate takes.
- **R17: the meeting itself, from where it happens.** E01–E03 watched the bridge-gap world from the
  front (bearing 8–18°). Its node forms at step 60 low on the right tower's *inner* wall, where Climber
  and Spreader stack on the face that looks across the two-block gap, so from the front the meeting
  was edge-on. A probe (`meet-probe.mjs`) photographed steps 50, 60 and 360 from 300–330°, and from
  330°, through the gap, the wall fills the frame. R17 uses the same world and E01–E03's own frame code
  (clean and staged), with only the camera changed. Also learned: a structure's `node` is in simulation
  units, a third of the town's, and the first probe aimed at the roofs.
- **A game bug, filmed around.** In H07 the pink resident vanishes and reappears. When the green
  under a waking resident's step withers, `advanceWaking` (homes.ts) settles it back into its nest
  in one frame, from three-quarters of the way out. It was not fixed for the video; R01 starts after
  the wake.

## Inhabitant session (R11–R16)

The drafts' inhabitant shots shook, so `scripts/capture/inhabitants.mjs` re-shot them, and the movement
code was left as it is. The method:

1. **Find calm windows instead of making them.** Each candidate world is replayed dry at 1× for 150–180 s
   (`scout.mjs`). `session.mjs`'s `s.track` logs every resident's drawn pose each frame, and
   `motion.mjs` flags about-faces, wobble, shoves, steep tilts, flip-flops, snaps, bounces, stuck and
   vanishing. `motion.mjs --rank` lists every clean window of six seconds or more. The thresholds, and
   what they found in V03's shots, are in [Inhabitant motion](../analysis/inhabitant-motion.md).
2. **Look before rendering.** `framing-scout.mjs` runs a world to a window and photographs the resident
   from eight bearings. One sheet per window showed which side is open, what is in the way, and whether
   the resident stands upright. Several "clean" windows had it resting on a wall or sideways on a post,
   and those were dropped.
3. **Plan the camera from the whole path.** The worlds replay exactly, so the camera can be computed
   ahead of time. A follow aims at the resident's position averaged over a Gaussian window *around*
   each frame, so it neither lags nor corrects. A pan stands still and turns. A hold is fixed or
   drifts slowly. The residents are only watched.
4. **Prove the replay.** Every recording logs its residents too. `motion.mjs --check` compares that log
   with the scout's, frame by frame. Every clip matched with a worst difference of 0. Each clip was then
   reviewed by the same flags, and by eye.

Findings along the way:

- **The winning world has to be scouted at recording size.** H's playthrough plants seeds by clicking
  projected points. At 960 × 540 a click lands on a neighbouring cell often enough to grow a different
  world: the first scout had the wrong residents on the bridge. Worlds built in code (the developed
  town) don't depend on the viewport.
- **A segmented scout is indexed within its segment.** R12 medium's first take read the winning world's
  log from its start, the playthrough, so it followed where Blossom had been 14 s into H01 and framed
  a wall. `track()` now takes the segment.
- **`run.mjs <shot> <segment>` replays the other segments dry.** It used to skip them, which would start
  every later segment that many seconds early in the simulation.
- **Followers walk into walls; a fixed point can't.** R12 close-up's first take followed alongside and
  entered a building 3.6 s in. Take 2 pans from a fixed point on the open side.
- **The second resident decides the range.** In several clips the subject is clean throughout, but the
  other resident wobbles in view. R11 close-up's first take had it walk past the lens and fill the
  frame. The in/out points avoid those moments.

The clips, their ranges, and which V03 shot each replaces are in the handoff
(`final-review/handoff/recording-status.md`) and the manifest (`additional-footage/manifest.md`).

## Running it

```bash
npm run dev -- --port 5199                     # optional: run.mjs starts one if none is up
node scripts/capture/run.mjs P01               # every take of a clip
node scripts/capture/run.mjs P04 clean         # one take
node scripts/capture/run.mjs all               # the five pilots
node scripts/capture/run.mjs P02 --scale 1     # native 1080p, faster
node scripts/capture/compare.mjs               # capture vs the interactive game
node scripts/capture/gallery.mjs               # rebuild the gallery and manifest
```

Output goes to `final-review/` (git-ignored):

```
final-review/
├── index.html                 the review gallery: videos, thumbnails, metadata
├── pilot/P0n_<slug>/          per take: .mp4, _begin/_middle/_end.jpg, .json, .frames.json
├── previews/                  a contact sheet per take
└── manifests/                 pilot-manifest.json, known-issues.json, render-comparison/
```

A take is never overwritten: each run of a variant is the next take number. The `.json` sidecar
is the take's manifest entry (scenario, camera, speeds, overlays, method, validation, the command
that regenerates it). The `.frames.json` file logs every frame: the camera's actual pose, the
growth step, the virtual time and what the shot did.

The files:

| File | What it is |
|---|---|
| `scripts/capture/cdp.mjs` | Launches headless Chrome and speaks CDP over Node's own WebSocket |
| `scripts/capture/page-clock.js` | The virtual clock and the drawn cursor, injected before the app loads |
| `scripts/capture/session.mjs` | Opens Play, loads presets, places the camera, sends mouse events, records into ffmpeg |
| `scripts/capture/camera.mjs` | Easing, framings, moves, orbits, dollies, saved framings |
| `scripts/capture/sowing.ts` | Where developed worlds are sown, and the trial that picks a Climber's wall |
| `scripts/capture/shots.mjs` | The five pilot shots |
| `scripts/capture/storyboard.mjs` | The storyboard shots A–J, by the master shot list's IDs |
| `scripts/capture/dry-h.mjs` | Replays the H session without recording, to confirm it reaches the goal |
| `scripts/capture/inhabitants.mjs` | R11–R16: the scouting worlds, cameras planned from a scouted path, and the sessions |
| `scripts/capture/scout.mjs` | Replays a shot or world dry with every resident logged per frame |
| `scripts/capture/motion.mjs` | The motion review: flags, clean windows (`--rank`), the replay check (`--check`), in-frame test |
| `scripts/capture/framing-scout.mjs` | Photographs a resident from eight bearings at a scouted moment |
| `scripts/capture/meet-probe.mjs` | R17's probe: the bridge-gap world photographed at chosen steps from chosen bearings |
| `scripts/capture/pending-uploads.mjs` | What isn't on Drive yet, and what's too large for the connector |
| `scripts/capture/run.mjs` | The command line: takes, previews, sidecars, validation |
| `scripts/capture/validate.mjs` | ffprobe, black and freeze detection, timing and camera checks |
| `scripts/capture/gallery.mjs` | The manifest and the local review page |
| `scripts/capture/compare.mjs` | Capture against the interactive game, GPU against software |

## Validation

Every take passed the automatic checks. The numbers:
- **Stream.** h264 High, yuv420p, BT.709, 30.000 fps. Every file holds exactly the frames
  captured. The eight pilots total 67 MB.
- **Time basis.** On every frame of every take, the virtual clock stepped 33.333 ms. The game's
  own loop drew one frame, told exactly 1/30 s had passed: 0 frames off, from `__debugTiming`,
  not assumed.
- **Camera.** Read back from the page each frame, after the game's limits: no jolts. The largest
  frame-to-frame change in velocity was 0.0072 units/frame² (P02's eased dolly), and 0.0004 on
  the orbits.
- **Black frames.** None.
- **Low-motion spans.** These are not defects, and the gallery lists them. Holds show up as
  expected. So do small changes over a still frame: P03's ticks and overlays read as one 8 s
  span, because freezedetect averages over the whole frame. Looked at directly, the overlays and
  the ticks are there.
- **Determinism.** P04's clean and debug takes have the same growth step on all 687 frames. The
  bridge forms at 7.5 s and matures at 18.4 s in both.

**Capture against the interactive game** (`compare.mjs`). One world, one camera, one browser:
- **Interactive frame.** The clock released, so native animation frames ran Play's loop for
  2.5 s.
- **Captured frame.** The clock frozen and the game stepped by ticks.

They match at SSIM 0.99992 (PSNR 58.6 dB). Amplified ×12, the only pixels that differ are the two
sleeping residents in their nests: they breathe with time, and 2.5 s passed between the frames.
The software renderer against the GPU is SSIM 0.9934 (42.5 dB): close, not the same. That is why
Metal is the default.

**Cost.** 2.8–3.7 frames a second at 2× supersampling, so a 15 s take is two to four minutes. All
eight took about 25 minutes.

## What changed in the app

Three changes, the first two dev only (`import.meta.env.DEV`, so a production build never reads
them; checked: the built bundle has no `__review`, `__captureFps` or `__clock`):

- **`window.__review`** (GamePage): the Debug panel's own actions, Play's state setters and the
  viewport API, read through a ref. Nothing new is done through it; it's the panel's buttons
  without the panel. It counts committed renders (`commits`), so a capture waits for a state
  change to be committed rather than for a timer.
- **`window.__captureFps`** (renderLoop.ts): while a capture runs, every loop draws every tick,
  and every frame's delta is exactly 1/30 s.
  - Play idles at 15 fps when paused with overlays on, and at 8 or 10 with only sleepers. At 30 fps
    of video those caps would have repeated every second or third frame.
  - A loop that had idled, and was woken by a press of Play, took the idle gap (clamped to 0.1 s)
    as its first frame's time. Measured: P04's clean take ran two frames ahead of its debug twin,
    because only the clean one, with nothing on screen moving, had idled.
- **Debug markers sized for the screen** (debugLayer.ts). This one is not dev only.
  - With `sizeAttenuation` off, a point's size is in drawing-buffer pixels, so every marker drew
    at half size on a Retina screen. Point markers now scale by the pixel ratio.
  - In recording mode the growth nodes get a floor of 5 px. At 3 px, pale green on green leaves,
    they read as nothing at a medium framing.
  - A first try doubled every marker in recording mode. The hundreds of 3 px contact points then
    became a white wall over the tower, and the 13–14 px mutation markers became pink blocks.
    Those already read at their own size and keep it.
  - Lines stay 1 px: WebGL ignores `linewidth`.

## Limitations

- **Dev build only.** The bridge, the frame-rate switch and the clock hooks are stripped from
  production builds by design, so captures run on `npm run dev`.
- **A drawn cursor.** Headless Chrome has no system pointer. P05's cursor is a small arrow the
  capture draws exactly where each mouse event goes. Hover styles are the browser's own.
- **Rendered as a 2× screen.** The game sees a Retina-like display. At `--scale 1` it renders
  native 1080p with smaller markers and labels in proportion, and nothing is upscaled either way.
- **The inhabitants.** Their walks depend on frame timing, which is fixed here, so a retake
  repeats them. They will not match a take recorded by hand.
- **CSS animations are stepped by hand** through the Web Animations API. CSS that animates
  without it (a GIF, a video element) would run in real time. Play has none on screen.
- **Not done yet.** The full shot list and any editing wait for the pilot review.

## Notes

- **The setup race.** `/play` opens a new world's setup about 0.5 s after load, with a random
  layout seed. A preset loaded before it is then replaced by it. Measured: two runs of preset 7
  gave two different towns. The session now waits for that setup card, and the preset closes it.
- **The clock is frozen before a preset loads.** Preset 5 runs at ×16. In the 1.5 s it takes to
  load it would have grown about 190 steps in real time, a different start every take. Frozen
  first, it starts at step 0; its own timers (overlays, view) are native and still fire.
- **The brightest wall is not the best one.** The Climber's stage for P02 and P03 is chosen by
  trial: ten sunlit outer wall feet, each planted on a copy of the world and grown 600 steps. The
  seven sunniest (sun 0.87) grew 6 cells each. The winner, at sun 0.6, grew 646 cells, 9.5 growth
  units up. Suitability and light alone would have picked a seed that never grows, as onboarding's
  `firstSpot` notes found for its own search.
- **The seasons change what grows.** Sowing every facing wall of preset 7 and growing 2,700 steps
  made two bridges and a balcony in Node, and one bridge and a balcony in Play. Play's seasons set
  the rain and sun as the steps pass, and a bare `BuildGame` keeps its start weather. The
  developed world is therefore grown in Play, 25 steps at a time, so `applyWeather` runs as it
  would.
- **Rejected: Playwright and screen recording.** Playwright would drive the same CDP for a
  100 MB download. Real-time screen recording ties the simulation to the machine's frame rate:
  `__buildAdvanceFrame` exists because a headless GIF captured in real time showed the weather
  barely moving. It also bypasses the debug layer's `prepare`, the glides and the orbit, so the
  virtual clock runs the real frame instead.
