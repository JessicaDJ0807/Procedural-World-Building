# Final review: recording guide

Recipes for the final-review video (3:30, about two minutes of it technical), one per procedural
system. Each is recorded on **Play** with the Debug panel, at 1920 × 1080. Every overlay draws the
running simulation's own data; nothing here is staged. What each system actually does, and what it
doesn't, is in [the audit](../analysis/final-review-procedural-systems.md). Read it before writing
narration, so that no line claims more than the code does.

## Before recording

- **Open Play** (`/play`), then open **Debug** under the season card. Each section folds; open only
  the one you're recording.
- **Load a preset.** Use **Presentation → Demonstration presets**. A preset loads a *temporary*
  world, detached from any saved one: **Save** makes it a new world and never writes over the one
  that was open. To get an identical retake, load the same preset again.
- **Clean the frame.** Use **Presentation → Recording**:
  - **Hide game UI** removes the HUD, toolbar, goal and cards, and keeps the scene, the overlays and
    the panel. The overlay labels go up a size for 1080p, and the growth nodes go from 3 px to 5,
    so they read against green leaves. The other markers keep their size: doubled, the contacts
    covered a tower and the mutation points became blocks. Point markers are sized in CSS pixels
    everywhere; on a Retina screen a 3 px node used to draw at 1.5.
  - For footage made by script rather than by hand, see the
    [automated capture](final-review-capture.md).
  - **Hide this panel** keeps the overlays. Press <kbd>`</kbd> (backquote) to bring the panel back.
  - **Hide all overlays** hides every overlay but keeps its setting, for a cinematic shot.
- **Cameras.**
  - **Top**, **Isometric** and **Whole site** frame the town's blocks from a distance set by their
    extent.
  - **Close-up** frames the selected tip, structure or inhabitant.
  - **Save 1–3 / ↺** stores up to three exact cameras in the browser. Save one before changing seeds,
    and the variants are recorded from the same frame.
- **Orbit.** **Presentation → Orbit** turns the camera round the town's middle at a set rate,
  keeping the distance, height and tilt you framed. This is the establishing shot, or the B-roll
  under narration.
  - **Rate** runs from 2°/s (a lap in 180 s) to 30°/s (a lap in 12 s). The note under it gives the
    lap time; 6°/s, a lap a minute, is the default. **Turning clockwise / anticlockwise** sets the
    direction, as seen from above.
  - The rate is in real time, measured at 6.0°/s for the 6°/s setting. It stays the same while
    paused and at any simulation speed, so a paused world can be filmed all the way round.
  - Starting the orbit swings the view onto the town's middle first, over 0.8 s.
  - Dragging or scrolling holds the turn while your hand is on the camera. It then carries on from
    the new height and zoom, so you can set the framing mid-take.
  - A view button, a preset or a saved camera re-centres the orbit on what that view looks at: the
    town for Top and Isometric, the selected tip for Close-up.
  - With **Hide game UI** or **Hide this panel** on, <kbd>O</kbd> starts and stops the orbit. Outside
    recording mode, O can only stop an orbit, so a stray key press never sets the camera turning.
  - Each frame's turn is capped at a tenth of a second's worth. Below 10 fps (a background tab, a
    software renderer), the orbit slows down rather than jumping.
- **Time.**
  - **Pause** freezes growth, inhabitants and weather. The camera still moves while paused.
  - **Step 1 tick** advances one growth step.
  - **Speed** scales all simulated time, on top of the toolbar's ×1 / ×4 / ×16.
- **History.** **Simulation → Record history** keeps the last 120 events: worlds made, growth
  decisions (while paused), the species meeting, nodes formed, structures matured, navigation
  joined, and state changes. Filter it by kind, and click an entry to select what it's about.

## Colours

The same meaning in every overlay:

| Colour | Means |
|---|---|
| Green | Valid: kept, walkable, the runner-up |
| Yellow | Lower priority, or refused by chance (it could have been chosen) |
| Red | Refused by a rule, or obstructed |
| Cyan | Selected or chosen |
| Pink | Living architecture |
| White | Anchors, bounds, the static town |

---

## 1. Site generation

- **Technique.**
  - Terrain: domain-warped two-octave Perlin plus ridged-noise landforms, flattened near the grid by
    a smooth mask.
  - Stream: the lowest-cost of eight candidate routes, meandered and Chaikin-smoothed.
  - Paths: A\* on a 1-unit grid, with slope and corridor costs, then Chaikin-smoothed.
  - Ground cover: jittered-grid scatter, kept by probability with spacing and a cap.
  - Forest: groves seeded on a jittered grid, with Gaussian trees inside each.
- **Preset.** **1 · Site generation** (land seed 7, Minimal Start). The camera is **Whole site**.
- **Overlays.**
  - Stream & paths, and Generation bounds (both on from the preset).
  - Then **Elevation**.
  - Then **Placement → trees** or **shrubs**.
- **Actions.**
  1. Press **Terrain only**, then **Reveal next** four times: stream, paths, forest, ground cover.
  2. Turn **Elevation** on over the bare terrain: the contours show the valley the stream cut and the
     flat ring around the grid.
  3. Turn **Placement → trees** on. The panel's legend counts every candidate.
- **Capture.**
  - The bare terrain with contours.
  - The planned centrelines and their samples.
  - The bounds: the grid, flat to 3, fully shaped from 14, the forest's reach of 140.
  - The candidates: green kept, violet spacing, red path or water, grey past the budget.
- **Numbers (land seed 7, medium density).** 2,600 trees kept (the medium cap), 1,444 refused for
  spacing, 66 for a path or the water, and 8,697 refused because the budget was full.
- **Variants.** **Generation & variation → Land**, enter another seed, then **New land only**. The
  town and the plants are untouched; the land is scenery to them, except that Guided Start keeps
  blocks off the paths.
- **On-screen labels.** "Perlin terrain + ridged landforms", "Stream: cheapest of 8 routes",
  "Paths: A\* + Chaikin", "Scatter: jittered grid × probability × spacing".

## 2. Guided Start (building generation)

- **Technique.**
  1. Generate and test: 12 seeded candidates from a grammar (archetypes vertical, terraced and link;
     Staggered Row or Compact Pair).
  2. Hard checks on the grid.
  3. The best four are built and checked again.
  4. Scored: composition 0.3, growth 0.25, habitability 0.2, flexibility 0.25.
- **Preset.** **2 · Guided Start variants** (world seed 7, layout seed 3). The camera is
  **Isometric**.
- **Overlays.**
  - **Grid & buildings** and **Separations** (on from the preset).
  - Add **Starting layout** for the footprints, the gaps and the nests.
- **Actions.**
  1. **Buildings → Guided Start candidates ▶** steps through all 12 candidates in place, as boxes:
     cyan for the chosen one, green for one that passed but scored lower, red for a refused one, with
     its failed check in the label. For example, candidate 1, "too few or too many volumes in a
     group", scored 0.77.
  2. **Save 1** the camera, then press **◀ ▶** beside preset 2. Each press regenerates with the next
     layout seed, keeping the same world seed, land and camera.
- **Capture.**
  - The refused candidates' ghosts over the chosen town.
  - The **StartSummary** text: seeds, scores, failures tallied.
  - Three or four layout-seed variants from one camera.
- **Reproducibility.** The same world seed, layout seed and land give the same town every time
  (tested in `tests/review.test.ts` and `guidedStart.test.ts`).
- **On-screen labels.** "Grammar → 12 candidates", "Hard checks", "Built & re-checked",
  "Scored: composition · growth · homes · flexibility".

## 2b. Modular geometry from neighbours

- **Technique.** Each block's roof is chosen from its neighbours at the same height:
  - neighbours along both axes → terrace;
  - along one axis → a gable along it;
  - none → hip.

  Parapets, windows, arches and stilts follow the same kind of local rule.
- **Where.** Any world (preset 2 or 7). Use **Isometric**, or **Top**.
- **Overlays.** **Roof by neighbours.** Its ticks show which neighbours each roof read.
- **Actions.**
  1. Choose **Build** in the toolbar and place a block beside a roof.
  2. The neighbours' roofs change kind; their tiles and labels update.
  3. **Remove** it and they change back.
- **Capture.** A hip turning into a gable, and a gable turning into a terrace.
- **On-screen label.** "Roof = f(neighbours)".

## 3. Species comparison

- **Technique.**
  - A greedy, stochastic tip walk over the surface graph.
  - Each species weights the same score differently. The Climber has vertical 0.85, lateral 0 and
    straightness 0.45; the Spreader's weights are in its inspector.
  - Their light and moisture preferences differ too.
- **Presets.** **3a · Species: Climber** and **3b · Species: Spreader**. Both use the same tower,
  the same four cells at the foot of its south face, seed 3 and the same weather.
- **Overlays.** Growth nodes and Growth direction (on from the preset). The camera is
  **Isometric**; **Save 1** it.
- **Actions.**
  1. Record 3a for about 20 s at ×4.
  2. Load 3b, **↺ 1**, and record the same span.
- **Capture.** The Climber's vertical stems against the Spreader's lateral mat on identical
  conditions.
- **On-screen label.** "Same wall, seed and weather — different rule".

## 4. Growth candidate evaluation

- **Technique.** Each tip scores its 8 neighbours:

  `1.4·suit′ + rise + lateral + straightness + ledge − crowding − diagonal + jitter`

  Some neighbours are refused before scoring (ungrowable, stack full, own species on top, a ground
  boundary, unsuitable). The tip enters the best one if suit′ > 0.1, with chance
  0.05 + 0.95·suit′².
- **Preset.** **4 · Growth candidate evaluation**: the Climber of 3a run forward to step 40, paused,
  one tick taken, and the close-up framed on tip 1.
- **Overlays.** Growth candidates and Growth nodes (from the preset). **Vegetation → Plant
  inspector** shows the full score table.
- **Actions.**
  1. Press **Step 1 tick** a few times. The selected tip is followed into the cell it entered.
  2. Use **◀ ▶** to switch tips.
- **Capture.** The spokes:
  - red refused, stopping short;
  - yellow scored and lost;
  - green the runner-up;
  - cyan the best (dimmer if the entry roll failed).

  Plus the score labels, the table with each term, and the outcome. At step 41, tip 1 waited with
  entry chance 0.62 on a best score of 2.38.
- **Honesty note.** The table is `WildGrowth.trace`, recorded inside `advance` itself. Recording
  draws no random numbers, and the world grows identically with it on (tested).
- **On-screen labels.** "8 neighbours scored", "Refused before scoring", "Best → enter with
  p = 0.05 + 0.95·s²".

## 5. Plant interaction → living architecture

- **Technique.** A rule table on the growth's cell stacks:

  | Combination | Needs | Grows |
  |---|---|---|
  | Climber + Spreader | 6 cells within 1.2 | a bridge if `findTarget` finds a building within 15, else a balcony |
  | Climber + Layered | 2 cells | a scaffold |
  | Spreader + Layered | 2 cells | a terrace or canopy |

  Every node must also be ≥ 25 steps old, ≥ 1.8 up and ≥ 5 from another structure. The structure
  is planned as curves (quadratic Bézier decks, helices, root fans) and grown in stages. At step 300
  it matures, and its deck becomes new building surface.
- **Preset.** **5 · Interaction → architecture** (the Architecture page's two-column gap), running
  at ×16.
- **Overlays.**
  - Mutation points, Interaction radius, Structure skeleton (from the preset).
  - Add **New surfaces** after maturity.
- **Actions.**
  1. Watch the yellow "gathering" markers turn orange "qualifies", then "forms at step N".
  2. A node forms, and the skeleton appears: the deck centreline and edges, frame rails, root fans,
     white anchor boxes on the two blocks it joins, and its bounds.
  3. **Living architecture → Structure inspector** shows the rule's evidence, read when the node
     formed: count/need, age, height, distance to the nearest structure.
- **Capture.**
  - Before: the overlapping contacts (white).
  - During: the 1.2 gather ring (blue) and the 5 spacing ring (violet).
  - The node forming, and the frame growing.
  - At maturity, **New surfaces** turning green.

  In one take the history read: bridge #1 matured at step 360 with 398 new surface cells, and the
  navigation joined through it at step 386.
- **On-screen labels.** "Climber × Spreader overlap", "Rule: 6 cells · 25 steps · 1.8 up · 5
  apart", "Bézier deck between anchors", "Matured → walkable surface".

## 6. Inhabitant navigation, before and after

- **Technique.**
  - The navigation graph is the growth cells that are walkable (grown, not facing down; living decks
    always), joined by their 8 surface neighbours.
  - Regions are found by flood fill; routes by A\*.
  - Inhabitants choose goals by utility scoring, inside a declared state machine.
- **Preset.** **6 · Navigation before / after**. Both towers are homes, run forward to 60 steps
  before the first bridge matures, then slowed to 0.25×.
- **Overlays.** Navigation graph and Structure skeleton (from the preset). Add **Body bounds** and
  **State & target**.
- **Actions.**
  1. Record the graph before: one tower's growth is one coloured region, and the bridge isn't in it.
  2. Wait about 30 s, until the bridge matures. The deck joins the graph, the two towers become one
     colour, and the history logs "Navigation rebuilt: one region reaches 1 → 2 buildings, through
     structure #1".
  3. As residents wake and leave Idle for Exploring, select one in the **Inhabitant inspector** and
     use **Close-up**.
- **Capture.**
  - The colour change across the bridge.
  - The inhabitant walking the deck with its capsule.
  - The inspector: its state, the previous state, why it changed, its goal, the goals it weighed
    with their scores, and "region 1,221 cells · reaches 2 buildings".
- **Honesty notes.**
  - The inhabitants' walks depend on frame timing, so a retake repeats the world and their natures,
    not their exact steps.
  - Rescue and emergency planting run in the Inhabitants studio, not in Play, so don't record them
    here.
- **On-screen labels.** "Walkable cells → graph", "Flood fill → regions", "Bridge matures → regions
  merge", "A\* route".

## 7. Environment

- **Technique.** Three values reach the growth:
  - **rain** → moisture;
  - **sun azimuth** → the sunlight field (Lambert light plus shadow rays);
  - **warmth** → tips idling a step.

  Moisture and sunlight make suitability. The seasons set all three.
- **Where.** Any growing world.
- **Overlays.** **Environment → Sunlight field** or **Moisture field**. The section lists the live
  values and what each one feeds.
- **Capture.** The lit and shadowed faces, and the damp foot of the walls. Record a season change
  (the step counter crossing 500) to show the fields shift.
- **Honesty note.** Rain lines, snow, leaves and the sky are drawn from these values and feed
  nothing back. Don't narrate the particles as an input.

## 8. Complete world

- **Preset.** **7 · Complete world** (seed 7, layout 3, the opening camera).
- **Recording.** **Hide all overlays** and **Hide game UI**, or keep the UI for a gameplay shot.
- **Use.** For the closing shot, and as the "gameplay-ready" variant of the generators shown above.

---

## Suggested running order (about 2 min technical)

| Time | Preset | Shot |
|---|---|---|
| 0:00–0:20 | 1 | Terrain only → reveal layers → elevation → tree placement legend |
| 0:20–0:40 | 2 | Candidates in place, refused ones red; two layout variants from one saved camera |
| 0:40–0:50 | 2 / 7 | A block placed: neighbours' roofs change kind |
| 0:50–1:00 | 3a / 3b | The two species on one wall |
| 1:00–1:20 | 4 | Step 1 tick: spokes, scores, the table |
| 1:20–1:45 | 5 | Gathering → node → skeleton → matured surface |
| 1:45–2:05 | 6 | Graph before and after; an inhabitant crossing |

## External assets and borrowed implementations

- **three.js 0.185** for rendering, `OrbitControls`, instanced meshes and points.
- **React 19, Vite, TypeScript** for the app.
- **Algorithms used by name, implemented here:**
  - Perlin gradient noise
  - mulberry32 PRNG
  - Chaikin corner cutting
  - A\* with a binary heap (paths, navigation)
  - flood fill for regions
  - quadratic Bézier curves
  - Lambert lighting

  None of them is imported from a library.
- **No external models, textures or animation assets** in Play's procedural systems. The
  inhabitants' looks come from the project's own Creature Design page.
