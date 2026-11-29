# Final review: the procedural systems, audited

An inventory of every procedural system that runs on Play, written from the code rather than from
earlier design notes. It covers what each one actually does, what it is given, what it produces,
where its randomness comes from, and what the Debug panel could show before the final-review work
and what it shows now. It was written to plan the final-review debug system; the recording recipes
built on it are in [final-review-recording-guide.md](../project/final-review-recording-guide.md).

Paths are under `src/`. "Growth units" are the plant model's: a block is 3 of them. "Town units" are
the scene's: a block is 1.

Where an earlier document or a name suggests more than the code does, the code is what's described
here, and the gap is noted in **Corrections**.

---

## 1. Site and terrain — `build/landscape.ts`, `build/features.ts`, `build/lawn.ts`

**What it is.** An analytic terrain with a planned stream and footpaths around the town grid, decorated
by seeded scatter. Nothing stores the terrain as a height-field array: `Landscape.height(x, z)` is a
function evaluated wherever it's needed — by the lawn mesh's 301 × 301 vertices, the scatter, and the
camera floor.

| Stage | Function | Technique | Produces |
|---|---|---|---|
| Fields | `new Landscape(seed, lines)` (landscape.ts:200) | Six classic 2-D Perlin fields (8 gradients, quintic fade, permutation shuffled by mulberry32), seeds `seed·7919 + 1…6`: hills, wet, rich, cluster, woods, meadow | Field methods: `height`, `forest`, `moisture`, `fertility`, `slope`, `mask`, `corridor` |
| Terrain | `hillsAt` (:319), `landforms` (:406) | Domain warp, then 2 octaves (frequencies 0.028, 0.08); ridged noise `(1 − |n|)²` for a ridge, a spur and troughs; a valley corridor; tanh cap above 4. Flattened near the town by `mask` = smoothstep(3, 14) of distance outside the grid | `height(x, z)` |
| Stream | `planStream` (:1380–1560) | Eight spring bearings tried, uniform in 295–320°. Each route is built in three runs (spring descent, a margin at the set distance, out the valley to radius 155). Meander is a Perlin offset plus a low-ground search over ±6 samples. Smoothed (moving average, Chaikin ×2, resample 0.6). Water level is non-increasing downstream. Lowest score `maxCut + self-proximity + 0.2·squeeze` wins | `L.stream`: a `Line` (parallel arrays `x, z, s, half`, plus bank/level/pool data) |
| Pools | `streamShape` (:1294) | Pools at the sharpest bends, at least 16 apart | Widened `half` along the line |
| Paths | `planPaths` (:1796), `route` (features.ts:144) | **A\*** on a 1-unit grid, 8-connected, Euclidean heuristic, binary heap. Cell cost `1 + slope_k·slope² + 3·corridor`; infinite within 3.5 of the grid or 1.6 of the stream's edge. Smoothed by Chaikin ×3, resample, Perlin wander, keep-clear, Chaikin ×1 | `L.paths`: up to three `Line`s (main, branch, east trail) |
| Ground decoration | `scatter` (:991) | **Jittered grid** visited in Fisher–Yates order. Each candidate kept with probability `suit · density · (1 − onPath) · wet`; optional minimum spacing by hash grid; capped per kind | `Placement[]` per kind (10 kinds) |
| Forest | `scatterTrees` (:1122) | Three phases: edge groups, up to 7 accents, then grove centres on an 8-unit jittered grid, nearest-first, each kept with p = forest·1.4·density, with Gaussian-spread trees inside. `tryTree` enforces spacing 1.3, ≥ 6 outside the grid, ≤ 140 from the centre, forest ≥ 0.05, ≥ 1 from a path's edge, ≥ 1.3 from the stream's, ≥ 2.2 from an accent | `Tree[]` |

**Inputs.** `LandscapeSettings = { seed, density, stream?, paths? }` (:102). Stream settings are width,
meander, distance and pools; path settings are count, width, slope and wear. All are clamped. The Lab's
`LandLinesPanel` exposes them as sliders.

**Randomness.** Only mulberry32, seeded from the land seed: scatter `seed·104729 + kind·7907 + 1`,
trees `seed·15485863 + 77`, stream `seed·7727 + 3`, paths `seed·104729 + 11`. Deterministic for the
same seed and settings. `Math.random` appears only in `newLandscape` (to pick a fresh seed) and the
weather particles.

**What reads it.** Mostly scenery, but not entirely. Guided Start bans the grid cells under the paths
(`pathCells`, guidedStart.ts:46), so the land shapes the town. The camera floor uses the height. The
growth, the inhabitants and the creatures never read it.

**Rejections.** Scatter and trees discard rejected candidates with a bare `continue` / `return null`.
Rejected candidates are retained nowhere.

**Objects.** The `lawn` mesh (terrain and ground colour in one mesh) and `decor.group`, which holds
unnamed instanced meshes per kind, three ribbons (bank strip, water, paths) and the contact shadows.
They could only be toggled as a whole.

**Debug coverage before.** None in Play. There were dev-only window handles (`__landscape`).

**Gaps.** Terrain wireframe or elevation; stream and path centrelines and their control samples; field
heat maps; grid and protected-zone bounds; accepted and rejected scatter candidates; per-layer
visibility.

---

## 2. Modular buildings — `build/town.ts`, `townMesh.ts`, `townBuilding.ts`, `surfaces.ts`

**Grid.** 14 × 14 × 8 cells (`W, D, H`), index `(y·D + z)·W + x`. One cell is one block (1 town unit
wide, one storey high), scaled ×3 into growth units. `cells` holds 0 for empty, otherwise palette + 1.
`locked` holds roles (`LOCK.home = 1`, `LOCK.intermediate = 2`); 0 means a player block.
`Town.masses()` is a 6-neighbour flood fill that gives each connected building an id.

**Neighbour-selected geometry.** This one is real, and it's the clearest local rule in the project
(`buildTown`, townMesh.ts:171):

| Piece | Rule (neighbours of cell x, y, z) |
|---|---|
| Roof kind (`roofKind`, :154) | Cell above filled → no roof. Else, at the same height: neighbours along both X and Z → **terrace**; only X → **gable-x**; only Z → **gable-z**; none → **hip** |
| Gable end wall | Where the ridge's end has no neighbour |
| Parapet | Terrace side whose neighbour is empty |
| Window | Each side whose same-height neighbour is empty; one door at y = 0 by `hash(x, 0, z)` |
| Arch | y > 0, nothing below, filled on both sides along X or Z |
| Stilts | y > 0, nothing below, not an arch; posts down to the next filled cell or the ground |
| String course | Cell above filled; side neighbour and side-up neighbour both empty |

**Growth surface.** `townToBuilding` turns blocks into the plant model's `Building`. Each vertical run
becomes a volume, and each run with an open face becomes a wall segment. It adds ledges at storey lines,
windows (glass, `GLASS` flag, ungrowable), outside and inside corners, and terrace roofs.
`assembleBuilding` samples every surface into cells with position, normal, flags and 8 neighbours.
`appendSurfaces` (surfaces.ts:457) adds pitched-roof and living patches, stitched to the base within
0.45. Every cell gets a `SURFACE` kind: wall, flat roof, roof slope, ridge, eave, gable end, deck top,
deck rim, underside, support, junction or ground. Each kind also gets a slope, an attachment, a
retention and a per-species affinity.

**Debug coverage before.** Suitability tiles (which fold in the surface kind), and the Starting
layout's footprints. Surface kinds, normals, the grid and roof kinds were never drawn.

---

## 3. Guided Start — `build/layout.ts`, `build/guidedStart.ts`

**Technique.** Generate-and-test with scoring. A seeded grammar composes candidate towns, hard
constraints reject them, the best survivors are built for real and checked again, and the top score
wins. There's a fallback chain.

1. **Seeds.** `candidateSeed(worldSeed, layoutSeed, k, variant)` hashes in `GENERATOR_VERSION = 3`.
   Each candidate is composed by `mulberry32(seed)`.
2. **Compose.** There are two variants: **Staggered Row** and **Compact Pair**. Groups are made from the
   archetypes `vertical`, `terraced` and `link` (a link is an intermediate, not a home).
   `DEFAULT_PARAMS`: 12 candidates (8 rows), deep-check 4, rowGap [3, 3], pairGap [3, 4],
   linkVariety 0.35, heightVariation 0.5, roofVariation 0.5, density 0.5.
3. **Hard checks on the grid** (`inspect`, :758): bounds, protected cells (the grid's edge and the
   paths), overlap, unsupported blocks, groups (masses = clusters, exactly two homes at both ends),
   crowded (gap < 2), no plant-only path, slot, roof seams > 6, occlusion > 0.35 and framing (on a
   192 × 108 raster of the camera's view), similar (IoU > 0.7 with the last layout when regenerating),
   silhouette, and module counts.
4. **Reach graph.** `hopBetween` casts the same `findTarget` the bridges use (reach 15). A hop is
   strong with ≥ 4 launch faces, weak with 1–3, closed with 0.
5. **Deep check** (guidedStart.ts:72). Builds a real `BuildGame`, then counts surfaces per group
   against floors (950 / 215 / 335 / 8) and ledge nests per home.
6. **Score.** composition 0.3, growth 0.25, habitability 0.2, flexibility 0.25.
7. **Select.** Rows first, then score. If nothing passes, it takes those that failed only `similar`.
   After that it falls back to a hand-made row, then a pair, then the Minimal lawn.

**Deterministic** for the same world seed, layout seed and version (layout.ts:40). The only
`Math.random` is `newLayoutSeed`. The `Plan` keeps every candidate's cells, roles, metrics, failures
and scores. It is not saved with a world.

**Debug coverage before.** The Starting layout overlay: footprints, banned and gap ground, gap lines,
gap walls and nests. `StartSummary` text: seeds, variant, the chosen candidate's scores and a tally of
failures. Rejected candidates' geometry was never drawn, and the layout seed couldn't be chosen on Play.

---

## 4. Vegetation growth — `wildform/growth.ts`, `wildform/world.ts`, `green/fields.ts`

**Technique.** A greedy, stochastic **tip walk over a surface graph**, with layered stacks. Each species
keeps a capped set of active tips. Each step, every tip scores its 8 surface neighbours and moves into
the best one:

```
suit′  = suitability[species][n] × SUBSTRATE[species][top of n]   (Climber onto Spreader 1.6, Spreader onto Climber 1.2, onto own 0)
score  = 1.4·suit′ + vertical·rise + lateral·(1 − |rise|) + straightness·(dir · step)
       + ledge bonus − crowding·(own neighbours) − 0.05 if diagonal + 1.6·0.25·(r − 0.5)
enter  if suit′ > 0.1, with chance 0.05 + 0.95·suit′²;  branch into the second-best with chance branch + branchPerEnv·env
```

Before scoring, a tip dies with p = 0.005 + 0.12·(1 − env)². Below warmth 1, it idles a step with
p = 1 − warmth. Side shoots revive stalled plants. There are up to three layers a cell. A layer covered
by another loses light (× 0.75 a layer), and if its env falls more than 0.12 below what it grew in, it
withers with p = 0.24·(stress − 0.12) a step.

**Inputs.** Per-cell suitability: `env · (1 − support + support · geometry)`, where
`env = smoothstep(moisture) · clamp(1 − 1.1·|sun − lightPref|)`, times the surface affinity. Sun comes
from Lambert lighting plus exact shadow rays against every volume. Moisture comes from rain, rising damp
and runoff, blurred. The species parameters are in `wildform/species.ts`: the Climber prefers light 0.5
and needs moisture 0.4; the Spreader prefers 0.85 and needs 0.3.

**There are no plant entities.** The model stores *entries* (layers) with a parent link, and *tips*. A
"plant" is the tree of entries under one root (parent = ROOT). Roots never wither, so a root's entry
index is a stable id while it lives.

**Randomness.** mulberry32, seeded `seed·2654435761`. It is re-seeded with `(seed + step)` on every
rebuild, so the same actions *at the same steps* reproduce a run, and an edit at a different step
diverges.

**The Draper** (`build/draper.ts`) is a separate model. Strands hang along a path off an edge, sprout
every 24 steps up to 9, with vigour from the sun and moisture where they hang.

**Debug coverage before.** Growth nodes (every layer, linked to its parent), Growth direction (every
tip's heading), and Surface suitability (bands from the same cut-off). **Missing:** the decision itself.
The 8 scored neighbours, why each was refused, the entry roll and its outcome were all computed inside
`advance` and thrown away.

---

## 5. Plant interaction and living architecture — `build/living.ts`, `build/draperLiving.ts`

**Technique.** A **rule table plus parametric curve planning** (quadratic Béziers, helices, swept
decks). No prefabs. Every 10 steps the game looks for one node:

| Rule | Detector | Combination | Structure |
|---|---|---|---|
| Stack has both species, 2 layers | `comboOf` + `gather` within 1.2 | Climber + Spreader, needs 6 cells | **Bridge** if `findTarget` finds another building within 15 (a Bézier arch), else **Balcony** (at most 3) |
| Climber on top of 3 layers | same | Climber + Layered, needs 2 | **Scaffold**: 3 helical rails, stair pads, an arm across if in reach |
| Spreader on top of 3 layers | same | Spreader + Layered, needs 2 | **Terrace** within a storey of the roof, else **Canopy** |
| Curtain from living architecture or over ≥ 3 layered cells, ≥ 3 strands rooted, drop ≥ 2.5 | `readCurtain` | Draper + Layered | **Root column** |
| Curtain over ≥ 4 Climber cells, ≥ 5.5 up, a building in reach | same | Climber + Draper | **Suspended walkway** |
| ≥ 3 Spreader cells along the curtain's top, ≥ 4.5 up, room below | same | Spreader + Draper | **Hanging pod** |

The gates on every wall node: average age ≥ 25 steps, ≥ 1.8 up, ≥ 5 from every structure, ≤ 8
structures. Draper nodes need a curtain ≥ 200 steps old with ≥ 5 strands. Draper meetings are checked
first. Layered combinations come before Climber + Spreader, highest cell first.

**Growth of a structure.** It grows in stages over steps after the node: node 0–30, frame 20–150,
surface 140–300, mature at 300, leaves 360–520. At maturity it becomes architecture:
`world.addLiving` makes it cast shade and support climbers, and `livingPatches` adds its deck top, rim,
underside and supports to the building as new cells (`SurfaceInfo.structure[i] = id`). The plants then
grow onto it.

**Data.** `Living` is plain data: `decks` (centreline, width and thickness per sample), `frame`
(rails, ribs, helices), `roots`, `trunks`, `cables`, `ends.from` / `ends.to` (the anchoring blocks),
`node`, `normal`, `born` and `seed`.

**Connectivity.** `updateConnections` counts mature structures whose two ends are in different masses,
and union-finds whether every home is joined.

**Debug coverage before.** Interaction radius (contacts, the 1.2 gather ring, the 5 spacing ring), and
Mutation points (candidates by status, the next to form, labels with count/need and age/min age).
`nodeCandidates` is tested to agree with `findNode`. **Missing:** the formed structure's skeleton
(centrelines, frames, anchors, bounds), which cells are new surface, what evidence triggered a node
once it formed (not kept), and a history.

---

## 6. Inhabitants — `inhabitants/nav.ts`, `agent.ts`, `mind.ts`, `space.ts`, `homes.ts`, `population.ts`

**Navigation graph.** The nodes are the growth cells. A cell is walkable if:

- it belongs to a living structure, and isn't its underside;
- or it's ground, with a mat ≥ 30 steps old and ≥ 3 grown neighbours;
- or it's anything else with growth on it and a slope < 135° (not facing down).

The edges are the building's 8 surface neighbours where both ends are walkable. The cost is Euclidean.
**A\*** has a Euclidean heuristic and a binary heap, and refuses at once across regions.
**Connected regions** come from a flood fill in the `NavGraph` constructor (`region`, `regionSize`,
`regionStructures`, `regionMasses`). The graph is rebuilt when the building changes, or every 10 growth
steps, at most twice a second.

**Body.** A capsule, radius 0.53, height 1.78. `fits(cell)` is headroom: no surface point within half
the radius of the axis between lift + 0.2 and the height. It's the only per-cell obstruction class, used
to choose rest and observe spots and the nest's clearance. `settle` pushes bodies apart and out of
walls, parapets and solids. It changes only where they are drawn.

**FSM.** The behaviours are idle, exploring, discovering, travelling, resting, observing, no-route,
stranded, recovering, planting and waiting. A declared `TRANSITIONS` table is audited at runtime. The
life stages are dormant, waking and awake. The goals are explore, rest, shelter and observe (`return`
is never scored).

Decisions are **utility-scored**: 28 random candidate cells in the region, scored per goal with named
factors. Each agent keeps `last {from, to, at}`, `why` (the state's reason), `reason` (the goal's), a
40-entry `log`, and `decision` (every option with its factors).

**Waking.** A dormant resident wakes when its nest passes six checks in order: greenery within 2.5;
≥ 6 mature cells; a walkable cell within 1.6; headroom; a region ≥ 30 cells; no one else there.

**Randomness.** Per-agent mulberry32 from the world seed. It advances with real frame time, so a run
repeats only for the same sequence of frame times.

**Not in Play.** Rescue (recovering, planting, waiting, emergency planting) is driven only by the
Inhabitants studio, so a stranded resident in Play just retries. There is no perception radius and no
social or chasing behaviour. `traits.sociability` is generated but unused.

**Debug coverage before.** State & target (labels and target line) and Navigation paths (the A\* route
and a trail). **Missing:** the walkable mask, regions, edges, headroom, body bounds, transition
history and decision factors.

---

## 7. Environment — `game/seasons.ts`, `wildform/world.ts`, `green/fields.ts`

**What reaches the growth.** Only three values do:

- **rain** (0–1): feeds moisture, and so suitability, entry and withering.
- **sun azimuth** (°; elevation fixed at 38°): feeds the sun field, the same.
- **warmth** (0–1): idles tips and scales side shoots. It never enters suitability or withering.

The seasons are a function of the step: 500 steps each, blended over 150.

| Season | Rain | Sun azimuth | Warmth |
|---|---|---|---|
| Spring | 0.55 | −58° | 1.0 |
| Summer | 0.45 | −58° | 1.0 |
| Autumn | 0.72 | −62° | 0.8 |
| Winter | 0.50 | −70° | 0.15 |

**Purely visual.** Rain lines, snow, autumn leaves, petals, leaf tint, sky colour and lawn tint
(`seasonLook.ts`, `seasonFx.ts`). The visible rain is drawn from the same `rain` value, but the
particles themselves feed nothing back.

**Debug coverage before.** The season card's words. Neither the sun or moisture fields nor the exact
values were shown.

---

## 8. Creatures

`src/creatures/*` (Topic 11's body plans, gaits and life) is **not imported by Play**. On Play,
inhabitants wear looks from Creature Design (`inhabitants/look.ts`, `lookStore.ts`): colours, eyes and
crowns. That's a visual layer over the inhabitant model above, with no behaviour of its own. Nothing
about creature generation is shown in Play's Debug panel. It belongs to the Topic 11 pages.

---

## 9. Corrections and limits found while auditing

- **"Plant entity"** isn't a concept in the growth model. The inspector names a plant by its root
  entry and counts the layers under it. That count is a walk over parent links, not a stored field.
- **"Forest regions"** aren't polygons. The forest is a continuous field (`L.forest`), sampled for
  groves. The overlay draws the field, not regions.
- **Noise isn't a height-field array.** The overlay samples `height()` and `forest()` on a grid for
  display.
- **Rejected candidates** were never kept. To show them, `scatter` and `scatterTrees` now take an
  optional recorder, called at each existing `continue`. The same seeded calls run, so the accepted set
  is identical (tested).
- **Growth decisions** weren't kept. `WildGrowth.trace` records the most recent step's decisions when
  set, drawing no random numbers (tested: identical growth with and without it).
- **Inhabitant determinism** depends on frame timing. The world seed reproduces the residents'
  natures, not their exact walks.
- **Growth determinism** depends on when actions happen. The same seed with the same plantings at the
  same steps reproduces a run.
- **Rescue and emergency planting** aren't wired into Play, so the panel doesn't claim them.
- **Species parameters and node thresholds** are module constants. Changing them live would change
  gameplay for every world, so they're shown, not exposed as sliders.

---

## 10. What the Debug panel shows now

Built on this audit (Play → Debug). Each item reads the system it names. The two new recorders are
optional arguments that draw no random numbers, and the tests show they change nothing.

| System | Overlays and inspectors | Reads |
|---|---|---|
| Site | Terrain mesh; elevation with contours; stream and paths with their samples; generation bounds; forest, moisture and fertility fields; placement candidates by verdict (trees, shrubs, rocks, flowers) with a tally; a progressive layer reveal | `lawn.geometry`, `L.height`, `L.stream`, `L.paths`, `L.forest/moisture/fertility`, `scatter` / `scatterTrees` with a recorder, `mesh.userData.layer` |
| Buildings | Grid and blocks by role; building bounds; separations; roof kind by neighbours; surface kinds; normals; Guided Start candidates drawn in place with their failures and scores; the starting layout | `town`, `Town.masses`, `roofKind`, `SurfaceInfo.kind`, `Plan.candidates` |
| Vegetation | Growth candidates (8 spokes per tip, scored or refused); a plant inspector with the score table, the plant traced to its root, and the local fields | `WildGrowth.trace` |
| Living architecture | Structure skeleton (deck centrelines and edges, frame, roots, cables, anchors, bounds); new surfaces by walkability; a structure inspector with the formation evidence; history | `game.living`, `game.formations` (new, unsaved), `SurfaceInfo.structure`, `nav.walkable` |
| Inhabitants | Navigation graph by region; headroom; body bounds and the taken radius; an inhabitant inspector (state, previous state, why, goal, goals weighed, region, headroom, log) | `NavGraph`, `nav.fits`, `Inhabitant.last/why/reason/decision/log` |
| Environment | Sunlight and moisture fields; live rain, azimuth and warmth with what each feeds | `world.sun`, `world.moisture`, `game.env`, `game.warmth` |
| Variation | World, land and layout seeds; Generate, Randomize, Reset world, New land only, Next layout; four Guided Start parameters | `planGuidedStart`, `BuildGame.newWorld`, `setLandscape` |
| Presentation | Recording views; three saved cameras; an orbit round the town at a set rate; hide UI, panel or overlays; seven presets | `ViewportApi.view/pose/setPose/orbit`, `demoPresets.ts` |

**Not built, and why.**

- **Perception radius, social behaviour, chasing.** Not in the inhabitants' code (§6).
- **Rescue and emergency planting.** Not wired into Play.
- **Sliders for species and node-rule constants.** Changed live, they would change every world.
- **Accepted and rejected candidates for the stream's and paths' route search.** The eight stream
  routes' scores and the A\* open set aren't retained. Exposing them would mean changing
  `planStream` and `route`, which wasn't needed to show the result.
- **Rejected candidates for the reeds' and the clearing accents' own placement.** They use separate
  loops without the recorder.

**Found while building it.**

- A paused world has no navigation graph until something steps: Population's rebuild timer runs on
  simulated time. The navigation preset therefore runs slowly instead of starting paused.
- A Step pressed in the same frame as the candidates were switched on ran untraced. The trace is now
  switched on before the frame's growth.
- A lone seed is too fragile to compare species with: a single Climber on the test tower grew 3
  cells and lost every tip. The species presets sow four seeds at the recipe's four spots.
