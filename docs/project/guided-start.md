# Guided Start: Procedural Architectural Generation

Jessica Hsiao · Procedural World Building — Wildform

A new world in Play starts on a small neighbourhood composed for it: two
**homes** — a tall one and a terraced one — and between them a smaller
**intermediate** building, in a loose row across the clearing. Every gap is
within a living bridge's reach, by the game's own bridge search, so the plants
can make the connection on their own; the player can build too, as much as
they like, but no block may join the two homes. The generator picks the
volumes; the game's own rules turn them into walls, roofs, ledges, stilts,
growth surfaces, homes and nests. Nothing about the plants was changed to suit it.

*The player shapes the buildings. The plants create the connections. The
inhabitants give those connections meaning.*

![A new world's setup over the real world: a terraced home to the west, a two-storey building between, and a four-storey home with a gabled porch to the east, in a loose row across the clearing, the forest and stream behind; the card at the top offers Guided Start (Recommended) or Minimal Start, Regenerate Buildings and Begin, and says "A tall home to the east, a terraced one to the west, and a smaller building between. Every gap is within a living bridge's reach — the plants can join them on their own, if they grow in the right places. 4 little inhabitants asleep in their nests."](../images/guided-setup.jpg)

## Contents

- [A. Design goals](#a-design-goals)
- [B. Architectural grammar](#b-architectural-grammar)
- [C. Generation algorithm](#c-generation-algorithm)
- [D. Validation](#d-validation)
- [E. Vegetation and growth feasibility](#e-vegetation-and-growth-feasibility)
- [F. Inhabitant integration](#f-inhabitant-integration)
- [G. Building: no budget, no shortcut](#g-building-no-budget-no-shortcut)
- [H. Tutorial integration](#h-tutorial-integration)
- [I. Determinism and persistence](#i-determinism-and-persistence)
- [J. Experiments](#j-experiments)
- [New World setup](#new-world-setup)
- [Debug and the Lab](#debug-and-the-lab)
- [Code](#code)
- [Tests](#tests)
- [Notes](#notes)
- [Limitations, and what is only proposed](#limitations-and-what-is-only-proposed)

## A. Design goals

The lawn scenario's two buildings are 2 × 2 blocks, eight columns apart, and
still exist as **Minimal Start**. The first Guided Start (version 1) composed
two richer buildings but kept them 6–8 apart, beyond any structure's reach —
joining them took blocks as well as plants, and in play that read as too far.
This version is a neighbourhood instead:

- **Two homes with characters.** A tall one, with height, ledges and roof edges
  for the Climber and the Draper; a wider, lower terraced one, with flat roofs
  at two or three heights for the Spreader.
- **Something between them.** One smaller building — a shed, a pavilion, a
  room on stilts — that is nobody's home: a stepping stone the plants can use.
- **A plant-only way across, checked.** A chain of gaps, home to home, every
  one of which the game's own bridge search can cross. Building is an option,
  not a requirement.
- **Never a shortcut.** Nothing touches at the start, and no block the player
  places may make the two homes one building: the final connection is living.

## B. Architectural grammar

The town is a 14 × 14 × 8 grid of one-storey blocks (town.ts). The grammar
places **modules** — boxes of blocks, on the ground or (a stilt) a storey up
beside one that is — in each group's own frame, *u* along the row and *v*
across it, and `compose` lays the frame onto the grid.

**What the town decides, not the generator.** A roof follows from the top
storey's shape (townMesh.ts' `roofKind`): two blocks or more across both ways,
or a strip against a taller wall, is a flat terrace; one block wide with a
neighbour along one axis, a gable; a lone block, a hip. Ledges are the string
courses at every storey line; a block with nothing under it stands on posts.

**The homes** (`vertical`, `terraced`, compact):

- *Vertical:* a primary 2 across × 2–3 along, three or four storeys — always
  rising to four, with a gabled setback on a three-storey one, so it is the
  tallest; one or two lower wings one block deep (never two at one height; a
  wing one block along its face is gabled, two or more a terrace); sometimes a
  one-storey gabled porch.
- *Terraced:* a primary 2 across × 3–4 along, two or three storeys; steps down
  a storey at a time toward the south (the side the opening view looks from);
  sometimes a step toward the gap; on a two-storey primary, sometimes a
  hip-roofed accent tower at a back corner, three storeys.

**The building between** (`link`): a core **two blocks across the row** (see
[Notes](#notes) for why never one) and two or three along it, one or two
storeys; sometimes a block raised a storey on stilts toward a neighbour, a
hip-roofed cottage a storey above a corner, or a gabled lean-to. One to four
modules, never taller than either home.

**One language for all.** Each layout draws one pair of stones (main and
accent) from six; the homes' primaries take the main stone, everything else the
accent, and the building between the other way round.

**Two variants** (`composeRow`, `composePair`):

- **Staggered Row** (preferred): west home, one building between (two when they
  fit), east home, laid west to east across the clearing on a **gentle
  diagonal** — west to the south, east to the north — each building's z on that
  axis nudged a row either way. Gaps of 3 blocks, narrowed one at a time to 2
  where the row would not otherwise fit the clearing.
- **Compact Pair** (the fallback): the two homes alone, 3–4 apart, on the same axis.

![Four layouts from the opening view, layout seeds 3, 8, 21 and 34 of world 1: each a terraced or tall home at either end and a lower building between, three blocks from each, in a loose diagonal row](../images/guided-layouts.jpg)

*Layout seeds 3, 8, 21 and 34 of world 1, from Play's opening view.*

## C. Generation algorithm

Inputs: the **world seed** (which also seeds the land), the **layout seed**,
the **generator version** (3), the land's settings (for its paths) and the
parameters (`LayoutParams`). Optionally, the last layout's blocks, when
regenerating.

```mermaid
flowchart TD
  A[world seed + layout seed + version] --> B[12 candidate seeds: 8 rows, 4 pairs]
  L[the land: paths onto the grid] --> F[forbidden cells: margin + paths]
  B --> C[compose: homes and buildings between, on the axis]
  C --> RG[reach graph: findTarget from every facing wall]
  RG --> D{grid checks: separate, a plant-only path, frame, slots, roofs, ...}
  F --> D
  D -- fails --> R[recorded, with why]
  D -- passes --> S[scored]
  S --> T[rows first, then pairs: the best 4 built as worlds]
  T --> U{world checks: planting floors, two ledge nests per home}
  U -- passes --> V[scored again with what the world counted]
  V --> W[the strongest row, or if none passed, the strongest pair]
  W -- none --> X[the hand-made row, then the hand-made pair, then the lawn]
```

In words (`planGuidedStart`):

```
seeds  ← candidateSeed(world, layout, k, variant) — k < 8 rows, else pairs
banned ← margin ring ∪ cells within a path's half-width + 0.7
for each seed: compose; read the reach graph; check on the grid; score
pool   ← passed, rows ahead of pairs, then by score
for c in pool (at most deepChecks, + 2 to reach a pair if no row passed):
    build a world from c; count surfaces per group; place the homes' nests
    keep c if it passes, rescored
chosen ← the strongest row kept, else the strongest pair
        else fallback('row'), else fallback('pair'), else the lawn
```

At most 12 + 6 + 2 builds, so nothing loops. Over 60 plans a plan took a
median of **499 ms** (at most 634) in Node.

**Parameters** (all of them in the Lab's experiment):

| Parameter | Default | What it moves |
| --- | --- | --- |
| `rowGap` | 3, 3 | the row's gaps, narrowed to 2 to fit |
| `pairGap` | 3, 4 | the pair's gap |
| `rows` | 8 of 12 | how many candidates are rows |
| `linkVariety` | 0.35 | a second building between (when it fits) |
| `heightVariation`, `roofVariation`, `density` | 0.5 | four storeys, wings two down, setbacks, pitched wings, accents, extra steps |
| `deepChecks` | 4 | how many of the best are built as worlds |
| `weights` | composition 0.3, growth 0.25, homes 0.2, flexibility 0.25 | the score's mix |

## D. Validation

### The reach graph

How hard a gap is, read with the game's own search for a bridge's far end
(living.ts' `findTarget`): from every block side of either group that faces
open air toward the other (within 70° of the way to it), at the upper part of
its storey (a node forms at least 1.8 units up), cast along that way, a little
either side of it and straight out, at a bridge's reach (5 blocks) and a storey
up or down. A side from which it lands on the other group is a **launch face**.

| Strength | Launch faces | What it means |
| --- | --- | --- |
| strong | 4 or more | a bridge has several places to start |
| weak | 1–3 | one or two places — or a block's help |
| closed | 0 | out of reach |

The gaps read are each group to the next along the row, and the two homes'
direct gap. A **plant-only way** is a chain of strong gaps home to home: along
the row (every gap of it strong), or directly (`plantPaths`).

### Hard constraints

A layout failing any of these is refused; no score buys it back.

| Check | Refuses |
| --- | --- |
| `bounds`, `protected` | a block outside the grid, on its margin ring or on a path |
| `overlap` | two modules sharing a cell (but a setback or accent on its own primary) |
| `unsupported` | a block with nothing under it that isn't a stilt beside a block of its own group standing on something |
| `groups` | any two groups touching (one building), or not exactly two homes, at either end |
| `crowded` | a gap under 2 blocks |
| `path` | no plant-only way home to home |
| `slot` | an empty cell between two blocks of one group, face to face |
| `roofSeams` | more than 6 places in a group where two kinds of roof meet at one height |
| `silhouette` | the tower not the tallest, or a building between taller than either home |
| `modules` | a home with fewer than 3 or more than 6 modules; a building between with more than 4 |
| `occlusion`, `frame` | from Play's opening camera, a group more than 35% hidden, or a block out of the frame (above the toolbar, inside the HUD's corners) |
| `surfaces` | a home below the planting floors (E) — on a built world |
| `nests` | a home without two nests on a ledge — on a built world |
| `similar` | when regenerating, 70% of the blocks shared with the last layout (passed over unless nothing else is left) |

### Scores

Each 0–1; they only rank candidates that passed.

- **Composition:** compact (span near 50 cells), a clear primary in each home,
  silhouettes that differ, a mix of roofs, a little irregular, not too busy;
  scaled down by occlusion.
- **Growth:** from the built world — the homes' Climber walls, every group's
  walls facing a neighbour, Spreader roofs and ledges, Draper edges, a pitched
  roof somewhere (each saturating).
- **Habitability:** nests on ledges, facing another group.
- **Flexibility — more than one way:** plant-only ways, launch faces to spare,
  storeys to bridge at, ground to build on — and **gaps of 3 over 2**, which
  were measured easier to cross (J).

### Fallbacks

`fallback('row')` and `fallback('pair')` are made by hand from the same
grammar — a three-storey tower with a gabled setback and a wing, a two-storey
terraced block with a step and an accent, and (row) a two-storey building on
stilts between — placed where they pass every check on the three world seeds
the tests try. In 60 plans neither was needed. If both fail, the world gets the
lawn's two blocks.

## E. Vegetation and growth feasibility

The blocks become a building for the growth model as the player's blocks do
(townBuilding.ts): wall segments, a ledge at every storey line, windows and
doors, flat roofs as surfaces, pitched roofs as roof patches. Each plant keeps
its rules.

**Floors, per home** (`SURFACE_FLOORS`, half of what the lawn's smaller
building has): 950 Climber wall cells, 215 facing a neighbour, 335 Spreader
flat-roof and ledge cells, 8 Draper edges. A building between is judged by its
gaps, not by floors.

**What the reach graph promises, and what growth does** — measured, not
assumed (J): the reach graph says a bridge *could* start; whether one *does*
depends on where the plants are put and how they meet. Grown one gap at a time
with two Climber + Spreader pairs either side for 3,000 steps, the generator's
strong gaps were crossed **18 times in 24**; whole rows, a gap after the other,
joined home to home **4 times in 12**. The setup card says what the checks
established — *every gap within a living bridge's reach* — and not that the
plants will cross.

## F. Inhabitant integration

`locked` now says what a starting block is (town.ts' `LOCK`): **1** a home's,
**2** an intermediate volume's. `homesOf` reads only 1s, so:

- the world has two homes — each gets two residents, nests on its own ledges
  (preferring the face toward another group), waking as before;
- the building between has no nests and no residents, but its blocks are free
  and can't be removed, like a home's;
- the goal (`goalEnds`) is the two homes, joined through anything between —
  living connections to the building between count toward it;
- navigation is unchanged: bare walls are walked by nobody, whoever made them.

In 60 chosen rows, all four nests faced another group in 58, three in two.

## G. Building: no budget, no shortcut

**No budget.** The 30-block budget is gone: `Town.set` takes any empty cell,
the HUD's *n blocks* counter and its *running low* lines are gone, and the Lab
shows *Blocks placed n*. Removing a block works as ever. The count is kept for
the win card, the Lab and Debug. The grid (14 × 14 × 8) is the only bound.

**Edits slow down as the town grows** — measured on a Guided Start: an edit's
rebuild took 115 ms with one of the player's blocks, 191 with 30, 465 with 100,
592 with 200, 771 with 400 (Node). Rather than a hidden cap, Play says once,
when a rebuild passes half a second: *Big town! Each block now takes 0.6 s to
rebuild the plants' surfaces* (`BuildGame.rebuildMs`).

**No shortcut.** `BuildGame.edit` refuses a block that would make the two homes
one building (`wouldJoinHomes`: the town's masses, with the block in and out).
A block may extend a home toward the other, or onto the building between; never
the one that closes the chain. The ghost turns red over such a cell; a click
says *Not with blocks — the homes have to be joined by something living. Build
toward each other; let the plants close the gap* — in Play as a line in the
game's voice, in the Lab beside the click. The win condition is unchanged (a
union–find over mature living connections between the homes' masses), and the
old guard against merged masses stays for worlds saved before the rule.

![Play with a row of the player's blocks from the west home to the building between and on toward the east home, the last cell's ghost red against the east tower, and the game's line "Not with blocks — the homes have to be joined by something living. Build toward each other; let the plants close the gap."](../images/guided-refusal.jpg)

## H. Tutorial integration

Five steps (onboarding.md). The fourth, **Build a little**: *Buildings shape
where plants can grow. Try adding a block to give them somewhere new to reach.*
Its block (`blockSuggestion`) is on the lawn against a starting building by the
**weakest gap** of the row (fewest launch faces), never one the game would
refuse, never in a nest's room; **Not now** passes it. On a Guided Start every
gap is already within reach, so the block is an offer, not a requirement.

![The tutorial's build step: the coach card in the left column reads "Step 4 of 5 — Build a little", "Buildings shape where plants can grow. Try adding a block to give them somewhere new to reach." and the instruction to click the glowing block, with Show me and Not now; the Build tool is ringed; on the lawn by a gap, a glowing pale block with the seedling pin above it](../images/onboarding-build.jpg)

## I. Determinism and persistence

    world seed + layout seed + land settings + variant + generator version → the same blocks and roles

Every random choice comes from a mulberry32 stream on the candidate's seed;
the path cells from the land. A world saves its blocks, not the recipe:

- `town`: a byte per cell, and `locked` as it is — 0 the player's, 1 a home's,
  2 an intermediate volume's. A world saved before intermediates holds only 0
  and 1, and reads as it did.
- `start`: `{ kind: 'guided', layoutSeed, version, candidate, fallback, variant }`
  (or `{ kind: 'minimal' }`; absent before Guided Start: the lawn's).
- **Loading never regenerates.** A version-3 world keeps its blocks whatever a
  later version does. Player blocks are saved however many there are.
- **Regenerating** (`setStart`) only in a world nothing has happened in; it
  keeps the seed and land and isn't an unsaved change.

## J. Experiments

**On the grid** (world 1, layout seeds 1–60, 12 candidates each): **376 of
480 rows** and **209 of 240 pairs** pass. Rows are refused for a path or margin
cell (48), module counts (45), silhouette (12), the frame (6); pairs for module
counts (22) and no plant-only way (9). Every seed had one that passed.

**Chosen, over 60 plans** (worlds 1, 7, 42 × layouts 1–20):

| | |
| --- | --- |
| Variant | Staggered Row 60 (fallback 0) |
| Groups | 3 (two homes, one between) in 60 |
| Gaps along the row | both ≈3 in 25 · one ≈3, one ≈2 in 30 · both 2 in 5 |
| Plant-only ways | 1 in 60; the homes' direct gap closed in 60 |
| Heights (west, between, east) | 4/2/3 in 29 · 4/3/3 in 15 · 3/2/4 in 7 · 3/3/4 in 5 · with a one-storey building between in 4 |
| Span | 12 columns wide in 58; 6–10 rows deep |
| Stilts between | 7 |
| Overlap between two layouts | median 0.41 · 90th percentile 0.57 · highest 0.93 |

**Growth, gap by gap and row by row** (world 1). Two Climber + Spreader pairs
at the foot of each side's walls facing across a gap, 3,000 steps:

| | Gaps crossed (alone) | Whole rows joined (a gap at a time) |
| --- | --- | --- |
| Row gaps drawn at 2 | 14 / 24 | 2 / 12 |
| Row gaps drawn at 3 | 13 / 16 | 1 / 8 |
| **The default (3, narrowed to fit; scored toward 3)** | **18 / 24** | **4 / 12** |

Where a whole row failed, one of its gaps failed alone too, in 5 of the 8
failures; in the other 3 both gaps crossed alone but not in sequence. That is
the planting, not only the layout: two pairs per side, fixed positions, no
Draper, no second try — a player does more.

**The mature world.** Layout 8, 39 seeds scattered along the walls, grown 2,400
steps: two bridges, two balconies; two living connections, the homes not yet
joined. The figure is that world, not a staged one.

![Layout 8 after 2,400 steps of scattered planting: green over the west home's terraces, a scaffold-like structure at its corner, a bridge from the building between to the east tower, balconies on the tower](../images/guided-mature.jpg)

![One layout (world 1, layout 3) from four views: from above to the south-east, at eye level, from the west along the row, from the north behind it](../images/guided-views.jpg)

*One layout from above, at eye level, from the west and from the north.* From
the west the row's own buildings stand one behind the other, as anything seen
along its axis would; the opening view is the one checked for occlusion.

## New World setup

**Begin a New World** opens on the setup card, over the world itself: **Guided
Start** (recommended) or **Minimal Start** (the lawn's two blocks), **Regenerate
Buildings** (a new layout seed, the same world seed and land; a near copy of the
last is passed over), **Begin**, **Leave**. The variants aren't on the card —
Play prefers a row and falls back to a pair itself; the Lab exposes both. The
text says only what the checks established: *Every gap is within a living
bridge's reach — the plants can join them on their own, if they grow in the
right places.* The scene is look-only until Begin; the sleepers lie in their
nests.

## Debug and the Lab

**Debug → Starting layout** (Play), read from the world itself: each group
labelled **G1, G2, …** with *west home*, *intermediate* or *east home*, blocks
and storeys, footprints outlined (homes blue and orange, the building between
violet); the margin and paths (red), open ground between neighbours (green);
each gap as a line in its strength's colour, labelled with its length, launch
faces and storeys; the walls facing a neighbour (gold); a ring at each nest;
and whether a plant-only way exists. The panel adds the seeds, version and
variant, the groups, the gaps as generated, scores, planting counts, and what
refused the other candidates.

![Play with Debug → Starting layout on: G1 west home, G2 intermediate and G3 east home labelled with blocks and storeys, the gaps "G1–G2 · 3.0 blocks · strong: 21 launch faces · storeys 1, 2, 3" and "G2–G3 · 3.0 blocks · strong: 16 launch faces", "1 plant-only way home to home", the nests, gold points on the facing walls, the margin in red and the ground between in green; the panel lists the seeds, variant, groups, gaps and scores](../images/guided-debug.png)

**The Lab's Guided Start experiment** (Project → Lab): the row's and pair's
gaps, how many candidates are rows, the chance of a second building between,
height, roof and density; **Generate candidates** lists every candidate — its
variant, heights, gaps and their strength, plant-only ways, score, why it was
refused, how wide it is, how much the opening view hides — and **Use** puts any
of them into an untouched Lab world.

<p><img src="../images/lab-guided-start.png" width="300" alt="The Lab's Guided Start panel: sliders for row gaps, pair gap, rows of the 12, two buildings between, height variation, roof variation and density; layout seed 1 with Generate candidates and New seed; the candidate list with the chosen one outlined in green"></p>

## Code

| File | What it holds |
| --- | --- |
| `src/build/layout.ts` | The grammar (`vertical`, `terraced`, `link`), `composeRow`, `composePair`, the fallbacks, the opening view, the reach graph (`hopBetween`, `plantPaths`), the grid checks (`inspect`), the scores, `candidates` |
| `src/build/guidedStart.ts` | The world check (`deepCheck`), the floors, path cells, `planGuidedStart`, `startGroups`, `worldHops`, the Debug view's reading (`startReport`) |
| `src/build/town.ts` | `LOCK` (home, intermediate), `build` with roles, `resetToStart`, `owner`; no budget |
| `src/build/game.ts` | `StartRecord`, `Start` (cells and roles), `setStart`, `pristine`, the goal's homes, `edit`'s rule and `wouldJoinHomes`, `rebuildMs` |
| `src/build/worldState.ts` | `start` (with its variant) saved and read back |
| `src/build/BuildViewport.tsx` | The red ghost and the refusal; the slow-town line; `markBlock` |
| `src/game/GamePage.tsx`, `Guide.tsx` | The setup card; the build step; no block counter |
| `src/game/onboarding.ts` | The build step's copy, `blockSuggestion` by the weakest gap |
| `src/build/debugLayer.ts`, `src/game/DebugPanel.tsx` | Debug → Starting layout |
| `src/build/GuidedStartPanel.tsx` | The Lab's experiment |

## Tests

`tests/guidedStart.test.ts`, over 33 plans (24 of Play's own, 9 pairs):

| # | Checks |
| --- | --- |
| 1 | Same seeds, same blocks, roles and record (variant, version 3) |
| 2 | Different seeds differ; the tall home on both sides; varied massings, stones, stilts |
| 3 | Play gets a row, a pair when asked; all passed every check; bounded; median under 2 s |
| 4 | Compact: inside the clearing's width, at most 10 rows deep; pairs at most 10 wide |
| 5 | Separate (nothing touching, no living connection), every gap ≥ 2, a plant-only way, the plan's reading = the built world's |
| 6 | The building between: no nests, no residents, locked as intermediate, not removable |
| 7 | No illegal overlap, nothing floating, off the paths; module counts; the tower tallest, nothing between taller than a home |
| 8 | Each home above the planting floors |
| 9 | Two ledge nests per home, open, the same after a save and load |
| 10 | No budget: 80 blocks placed, none refused for a count; removal; Restart keeps the starting buildings |
| 11 | No shortcut: a path of blocks home to home is refused at the joining cell (row, pair, lawn), with the reason, the ghost's red, no goal |
| 12 | The build step's block: by the weakest gap, taken by the game, no nest moved (rows, pairs, lawn) |
| 13 | Setup keeps the terrain, isn't an unsaved change, passes over a near copy, refused after planting |
| 14 | Save and load: blocks and roles, 40 player blocks, the variant; never regenerated |
| 15 | A world saved before Guided Start loads as the lawn's; a row of blocks stops one short of joining its homes |
| 16 | The hand-made row and pair pass every check; no candidates → the row's fallback; both broken → the lawn, bounded |

In the browser (headless Chrome): the setup card on four seeds; the full
tutorial on layout 3 (setup, story, plant, grow, the build step's block at
(10, 0, 5) placed with the Build tool, a Spreader, done); a path of blocks home
to home in Play, its last cell clicked — not placed, the ghost red, the line
said; the mature world above; Debug and the Lab. No errors.

**Minimal Start is unchanged** in its growth: a scripted lawn run hashes
`b7e25fc3` on `main` and here (growth, structures, goal flags, nests).

## Notes

- **Too far, the first time.** Version 1 kept the two buildings 6–8 apart,
  beyond any structure's reach, on the lawn's logic. In 8 layouts no plant-only
  planting joined them; a row of 4–6 blocks did in 6. That was a building
  puzzle with plants in it, and it read as too far.
- **A third home, then not.** A first neighbourhood (never shipped) made the
  building between a third home with its own sleepers. It is now nobody's home:
  the game is about two communities finding each other; the building between is
  the way.
- **One block wide blocked the second gap.** Grown a gap at a time, the first
  bridges of a row mostly started on the building between; with its core one
  block wide its far face was 3 units off, inside the 5 no node may form within
  (living.ts' SPACING), and in 3 of 8 rows nothing more formed after the first
  gap's bridges — though each of those gaps crossed alone. The core is two wide.
- **Two-block gaps were too tight.** 14 of 24 crossed alone, against 13 of 16
  at three. The row aims for three and narrows only to fit; the score prefers
  three. The cost: rows span the clearing's full width.
- **The frame decided where things sit.** The opening view looks from the
  south-east and the grid's south-east corner is out of its frame; the row runs
  on a diagonal from south-west to north-east.
- **Terraces facing away read as a box**: they always step down to the south.
- **The budget was the wrong rule.** It rationed blocks (three of thirty won)
  and left the goal to refuse to count a block bridge. The rule now is the goal's
  own: no block joins the homes.
- **The refusal note was invisible in Play.** The viewport's notes are styled
  by the Lab's stylesheet, which Play doesn't load; Play says it as a toast.

## Limitations, and what is only proposed

- **Reach is not growth.** Every chosen layout has a chain of strong gaps; with
  a simple scripted planting, 18 of 24 gaps crossed and 4 of 12 rows joined end
  to end. A player plants more, and more cleverly — but the game doesn't
  guarantee a crossing, and says so.
- **Two buildings between almost never fit.** With gaps of 3 and homes two or
  three across, a row fills 12 columns with one; a second appears only when
  everything is narrow (it was 1 in 480 rows even with gaps of 2).
- **Variety narrowed.** Full-width rows overlap more: median 0.41 between two
  layouts, against 0.26 with gaps of 2.
- **Rebuilds slow with the town** (G): said, not capped.
- **The landscape doesn't know the buildings**: the paths still lead to where
  the lawn's buildings stood; the generator keeps off them.
- **One camera** for occlusion and frame: the opening view at 16:9.
- **Proposed, not built:** a per-candidate growth trial (as the tutorial's first
  spot does) to rank gaps by real crossings rather than launch faces; layouts
  across a wider grid (a world-format change); paths that lead to the generated
  doors.
