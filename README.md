# Wildform

*Grow architecture by shaping how plants behave.*

**[▶ Play Wildform](https://procedural-world-buildin-df6c4.web.app/play)** ·
[The project](https://procedural-world-buildin-df6c4.web.app/project) ·
[The Playground](https://procedural-world-buildin-df6c4.web.app/playground)

Jessica Hsiao · Procedural World Building — coursework for a weekly design
course, built with React, TypeScript and Three.js.

![Wildform's welcome page: a world grown in the game — clusters of buildings covered in Climber and Spreader, with a spiralling scaffold, balconies, a bridge and a suspended walkway — beside the title, "Buildings that won't talk to each other. Time to send in the plants.", "Help their little inhabitants find their way together.", and the buttons Begin a New World and How to Play](docs/images/onboarding-welcome.jpg)

**Wildform** is a procedural building game. You build — rigid blocks, as many
as you like, but never joining the two homes — and you plant: **Climber**,
which climbs and follows edges; **Spreader**, which spreads toward the light;
and **Draper**, which hangs from edges and falls with gravity. Where the plants
meet and pile up, they grow **living architecture** nobody draws: bridges,
balconies, scaffolds, terraces, canopies, suspended walkways, hanging pods and
root columns. Each becomes new ground for the next round of growth. The goal:
get two buildings that stand too far apart for plants alone *holding hands*.

**You control the conditions, but not the exact final form.**

    build → plant → grow → interact → mutate → adapt

## Contents

**A reading path.** Ten minutes, in this order, covers the project; each step
links to the depth behind it.

| | Page | What it contains |
| --- | --- | --- |
| 1 | **[▶ Play Wildform](https://procedural-world-buildin-df6c4.web.app/play)** | The game itself, in the browser. A tutorial teaches it by playing. |
| 2 | [How it plays](#how-it-plays) · [How it works](#how-it-works) | Below: the game in five images, then every system in one loop and a table of algorithms. |
| 3 | [Learning journey](docs/project/learning-journey.md) | Where I started, the four phases, what went wrong (with what each cost), what I learned, where I ended up. |
| 4 | [How Wildform works](docs/project/how-it-works.md) | Every mechanism in the order the data flows, with its formulas and key parameters. |
| 5 | [Debug layers](docs/project/debug-layers.md) | How the simulations are kept track of: every debug view in the app, what it reads, and the rules that keep it honest. |
| 6 | [Design position and precedents](docs/project/design-position.md) | What Wildform argues, what it learned from Townscaper and a real campus, how it compares with living root bridges, Baubotanik and Clément's Garden in Movement, and the familiar moves it left behind. |
| 7 | [The Playground](#the-playground) | The course, topic by topic: eleven technique studies, each still running, with where the game uses each. |
| 8 | [Study notebook](docs/README.md) | The index of every document: one chapter per topic, one per game system, and the measurement reports. |
| 9 | [Disclosure](docs/project/disclosure.md) | Downloaded data, fonts and libraries, and how AI was used to build the project. |

**In this README:** [How it plays](#how-it-plays) · [How it works](#how-it-works) ·
[Debug layers](#debug-layers) · [Learning journey](#learning-journey) ·
[Design position](#design-position) · [Explore the app](#explore-the-app) ·
[The Playground](#the-playground) · [Study notebook](#study-notebook) ·
[Disclosure](#disclosure) · [Getting started](#getting-started) ·
[Keyboard](#keyboard) · [Project structure](#project-structure) ·
[Conventions](#conventions) · [Built with](#built-with)

## How it plays

**Build, plant, grow.** Two buildings stand in a clearing in the forest, too
far apart for a living bridge to reach. So you choose what to build — a
stepping-stone tower, a wing pushed out — and where to plant, then let the
plants do the rest. Blocks place themselves Townscaper-style: walls, roofs,
arches and ledges work themselves out, and editing the town mid-growth carries
every plant onto the new building.

![The game in its first summer, goal complete: a three-block stepping-stone tower between the two buildings, a living walkway from the west building to it and a bridge on to the east, both grown over with Climber and Spreader, inhabitants on the walkway and the east wall — and behind, the clearing's meadow, a stream coming down out of mixed forest, and the ridge beyond; the goal, the season, the Debug toggle and the toolbar counting 27 blocks left and 8 seeds](docs/images/readme-play.jpg)

**Three plants, three directions.** The Climber goes up, following window
frames, string courses and corners. The Spreader goes sideways toward the
light, in bands along each floor. The Draper goes down: strands fall from an
edge under gravity until they gather into a curtain and root in the lawn. Each
below grew from a single seed on the same wall, over 400 steps.

<p><img src="docs/images/readme-plant-climber.gif" width="33%" alt="A Climber growing from one seed at the foot of a three-storey wall: thin vines rise, branch, and work across the façade along the window frames and corners"><img src="docs/images/readme-plant-spreader.gif" width="33%" alt="A Spreader growing from one seed at the foot of the same wall: leafy growth spreads sideways in bands along each floor"><img src="docs/images/readme-plant-draper.gif" width="33%" alt="A Draper planted on the same wall's roof edge: strands hang down and lengthen, gathering into a curtain"></p>

**Living architecture.** What met decides a structure's kind — Climber and
Spreader, a plant over layered growth, a Draper's curtain over the others — and
the walls, the plants' headings and the space around decide its shape. It grows
in stages, matures, then shades the plants under it, supports climbers, and
becomes a surface they grow on in turn.

![All eight living structures from the Architecture page, each a specimen grown in a real game: a bridge between two towers, a balcony braced out from a wall, a scaffold spiralling up beside a tower, a terrace on columns, a canopy held out from a wall, a suspended walkway slung between two towers, a hanging pod under an eave, and a root column holding up a walkway](docs/images/readme-architecture.jpg)

**Seasons and the land.** The town sits in a generated clearing — a meadow, a
stream at the foot of a ridge, footpaths in from a mixed forest — and the year
turns on its own. Four seasons set the real rain, sun and warmth the plants
grow by; winter costs about a third of the plants and spring grows them back.

![One world in its four seasons, from the same view across the clearing to the stream and the forest: fresh green in spring with flowers in the meadow, warmer green in summer, the forest and the plants on the buildings orange under a warm sky in autumn with leaves falling, a cool cast with snow and a frosted stream in winter — inhabitants on the structures in each](docs/images/readme-seasons.jpg)

**Inhabitants.** Small creatures live on the green. A world begins with four
asleep in nests, each woken when the green round its nest is somewhere it can
live, and newcomers settle as the world develops room for them
([settlement](docs/project/settlement.md)). They walk only where plants grow or
on mature living architecture, so the two buildings are separate worlds to them
until the plants join them. Each has needs and a nature, and picks its own goal
— explore, rest, seek shelter, look out — from them and the weather: a curious
one goes to see a new bridge first; in rain they make for a canopy.

<p><img src="docs/images/readme-inhabitants-animations.gif" width="100%" alt="The four coats, each in one of the four animations: Moss idle, Lichen walking, Blossom discovering, Bark puzzled"></p>

Worlds save as state rather than a picture: a loaded world carries on growing
as the same simulation, the same every time. Photo Mode turns a moment into a
postcard, and the World Journal keeps them.

## How it works

Everything in the game is generated by rules, in one loop:

```mermaid
flowchart LR
    B["<b>Blocks</b><br/>the player's town"] --> R["<b>Building rules</b><br/>walls, roofs, arches<br/>from neighbours"]
    R --> C["<b>Growth cells</b><br/>every surface,<br/>0.25-unit cells"]
    C --> F["<b>Fields</b><br/>sun · water ·<br/>something to hold"]
    F --> G["<b>Growth</b><br/>Climber · Spreader ·<br/>Draper"]
    G --> M["<b>Meetings</b><br/>where plants<br/>layer and gather"]
    M --> GR["<b>Grammar</b><br/>what met decides<br/>the structure"]
    GR --> L["<b>Living architecture</b><br/>bridge · balcony · scaffold ·<br/>walkway · pod …"]
    L -- "a mature structure becomes<br/>new cells, shade and support" --> C
    S(["Seasons: rain, sun, warmth"]) -.-> F
    L -. "new ground" .-> I(["Inhabitants walk the green"])
```

| Stage | Technique | In one line |
| --- | --- | --- |
| **Blocks and buildings** | Voxel grid · flood fill · adjacency rules | A 14 × 14 × 8 grid; each block reads its neighbours for walls, windows, roofs and arches — one answer per neighbourhood, so a click is predictable. |
| **Growth** | Agent-based growth on a surface graph · seeded RNG | Walls and roofs sampled into 0.25-unit cells; tips walk them, scoring sun (shadow rays), moisture (runoff) and something to hold. |
| **Living architecture** | Rule grammar · Bézier, helix and catenary curves | What met in a cell decides the structure; it's planned as curves, swept into decks and tubes, and grown in stages. |
| **Inhabitants** | Walkable graph · A* · utility AI · state machine | Needs, nature and weather pick a goal; A* routes over the growth; one transition table drives — and checks — every change. |
| **Landscape** | Warped Perlin terrain · A* paths · jittered scatter | A clearing, a stream, footpaths and a mixed forest from one seed, never touching the town's ground. |
| **Seasons and rendering** | Step-derived weather · instancing · age shaders | 500-step seasons set rain, sun and warmth; instanced leaves open with age; nothing is drawn while nothing moves. |

The full account, with every formula and constant, is
[How Wildform works](docs/project/how-it-works.md) — in the app, **Project → How
it works**. Every system is also read straight from the code, with its
parameters and what each decides, in
[the procedural systems audit](docs/analysis/final-review-procedural-systems.md).

## Debug layers

To watch the simulation think, open **Debug** in Play. It draws the
simulation's own data over the scene, in nine sections from the land to the
inhabitants: each growth tip's eight neighbours with their scores, every
surface's suitability, the next structure to form and what it still needs,
each inhabitant's goal, route and reasons. **Pause**, **Step** and a time
scale hold a moment still.

The views follow three rules: they **read** the simulation's data rather than
compute their own; reading **changes nothing** (tested: a world read by every
view for 500 steps grows cell-for-cell the same); and the candidate marked
*next to form* is **exactly** the one that forms (tested at every one of 420
steps). The studios — Lab, Inhabitants, Architecture — and most Playground
topics have debug views of their own. All of them, in one guide:
**[Debug layers](docs/project/debug-layers.md)**.

![Play with the Debug panel open and paused at step 380: growth nodes and mutation points drawn on the stepping-stone tower and the east building, labelled with what met and how close each is to forming, a walkway 40% to mature, and two inhabitants tagged with their states](docs/images/play-debug.png)

## Learning journey

Wildform was not the plan from the start. It began as a 3D object viewer on
2 September and emerged through four phases, each started by the lesson the
one before it left:

```mermaid
flowchart LR
    A["<b>01 Foundations</b><br/>technique studies,<br/>three generated worlds"] -- "no player goal" --> B["<b>02 Site simulation</b><br/>plants on buildings,<br/>then a real campus"]
    B -- "interesting ≠ engaging" --> C["<b>03 Living architecture</b><br/>plants that build<br/>(the midterm)"]
    C -- "a grammar, not a prop" --> D["<b>04 Wildform</b><br/>a game"]
```

Along the way: a growth rule that ignored the environment it was meant to
model (found by measuring, not looking), flowers that were in the scene and
four to six pixels across (found by looking, not measuring), a midterm structure that
looked prefab, a block budget and weather sliders that turned out to decide
nothing, and a whole topic lost in a merge and restored from history. The
full story — what I tried, what went wrong, what each cost, and what I
learned — is the **[Learning journey](docs/project/learning-journey.md)**.

## Design position

**Architecture negotiated with growth, not decorated with it.** The familiar
image of green architecture is a finished building smothered in green.
Wildform is about the process: the environment decides *where* plants grow,
not just how fast; the player designs conditions, not outcomes; and the
connection between the buildings has to be living — no block may join the two
homes. What it took from Townscaper and from a real campus, what it changed,
how it holds up against grown architecture in the world — Meghalaya's living
root bridges, Baubotanik's Plane-Tree-Cube, Gilles Clément's Garden in
Movement — and the moves it tried and left behind:
**[Design position and precedents](docs/project/design-position.md)**. The
decisions themselves, each with its evidence and the question still open, are
on **Project → Decisions** in the app.

## Explore the app

The app has two halves. **Project** is Wildform:

| Page | What it is |
| --- | --- |
| **[Play](https://procedural-world-buildin-df6c4.web.app/play)** | The game, full-screen — start here. Guided Start, a tutorial that teaches by playing, seasons, inhabitants, Photo Mode and the World Journal. [`play.md`](docs/project/play.md) |
| **Overview** | What Wildform is, in one page. |
| **Lab** | The same game with every control and number showing, for taking it apart. [`build.md`](docs/project/build.md) |
| **How it works** | Every mechanism in the order the data flows. [`how-it-works.md`](docs/project/how-it-works.md) |
| **Architecture** | An atlas of the eight structures, each grown in a real game. [`architecture.md`](docs/project/architecture.md) |
| **Inhabitants** | A studio for the creatures: test scenes, their goals scored, their state machine, settlement and rescue experiments. [`inhabitants.md`](docs/project/inhabitants.md) |
| **Creature Design** | Design the inhabitants' colours, eyes and crowns on the game's own model. [`creature-design.md`](docs/project/creature-design.md) |
| **Progress · Decisions** | How the project evolved, and the design decisions behind its pivots. |

Two earlier stages are archived out of the tabs, still at their addresses and
linked from Progress: the **[Site](https://procedural-world-buildin-df6c4.web.app/project/site)**,
phase 02's growth model on a real campus — Cornell Tech on Roosevelt Island,
from NYC Open Data under the real sun
([`roosevelt-island.md`](docs/project/roosevelt-island.md)) — and **Explore**,
the midterm prototype ([`wildform.md`](docs/project/wildform.md)).

**[Playground](https://procedural-world-buildin-df6c4.web.app/playground)** is
the other half: the course itself.

## The Playground

The course, one technique at a time: each topic takes a single idea apart with
every parameter on screen, and every one still runs. The Playground opens on a
page of cards, one per topic. *In Wildform* marks where the game uses the same
technique — written again for the game, not shared code.

<table>
<tr>
<td width="50%" valign="top"><a href="docs/topics/topic-1-objects.md"><img src="docs/images/readme-topic-1-objects.png" alt="Topic 1: a torus knot at high metalness in the object viewer"></a><br><b><a href="docs/topics/topic-1-objects.md">1 · Objects</a></b> — a WebGL object viewer: five primitives, a quaternion gizmo that never gimbal-locks, materials lit by a generated environment.</td>
<td width="50%" valign="top"><a href="docs/topics/topic-2-maps.md"><img src="docs/images/readme-topic-2-noise.png" alt="Topic 2: the Noise tab on the Mountains preset"></a><br><b><a href="docs/topics/topic-2-maps.md">2 · Maps</a></b> — noise into ground: layered noise shaped and warped, then an automaton and droplet erosion. The default stack measures a Hurst exponent of 0.75.<br><i>In Wildform:</i> the land round the town — warped Perlin hills and a ridged ridge.</td>
</tr>
<tr>
<td valign="top"><a href="docs/topics/topic-3-voxels.md"><img src="docs/images/readme-topic-3-gyroid.png" alt="Topic 3: a gyroid intersected with a sphere, its tunnels opening all over the surface, in the Magma palette"></a><br><b><a href="docs/topics/topic-3-voxels.md">3 · Voxels</a></b> — solids as distance fields joined by CSG, meshed four ways; dual contouring cuts corner error from 23.8% of a cell to 1.2%.<br><i>In Wildform:</i> the town is a 14 × 14 × 8 grid of blocks.</td>
<td valign="top"><a href="docs/topics/topic-4-shaders.md"><img src="docs/images/readme-topic-4-shaders.png" alt="Topic 4: a matte eroded terrain with the strategy selector"></a><br><b><a href="docs/topics/topic-4-shaders.md">4 · Shaders</a></b> — eight surface shaders on one terrain, and four GPU simulations: ripples, reaction–diffusion, pipe erosion, fish schooling.<br><i>In Wildform:</i> leaves a shader opens with age, and the seasons' tint.</td>
</tr>
<tr>
<td valign="top"><a href="docs/topics/topic-5-distributions.md"><img src="docs/images/readme-topic-5-distributions.png" alt="Topic 5: trees, bushes and rocks around a lake, with the hover probe"></a><br><b><a href="docs/topics/topic-5-distributions.md">5 · Distributions</a></b> — trees, bushes and rocks placed by rules a hover probe explains; over four terrains, slope always orders trees &lt; bushes &lt; rocks.<br><i>In Wildform:</i> the forest and the meadow, scattered on a jittered grid by rules.</td>
<td valign="top"><a href="docs/topics/topic-6-paths.md"><img src="docs/images/readme-topic-6-paths.png" alt="Topic 6: roads and rivers over the terrain in debug view"></a><br><b><a href="docs/topics/topic-6-paths.md">6 · Paths</a></b> — roads graded into the terrain, rivers carved by it; the default road's steepest stretch falls from 73% to 26%.<br><i>In Wildform:</i> the stream and the footpaths, routed by A* and smoothed by Chaikin.</td>
</tr>
<tr>
<td valign="top"><a href="docs/topics/topic-7-vector-fields.md"><img src="docs/images/readme-topic-7-vector-fields.jpg" alt="Topic 7: particle trails curling around six vortices"></a><br><b><a href="docs/topics/topic-7-vector-fields.md">7 · Vector Fields</a></b> — eighteen thousand particles following a divergence-free field of current, vortices and curl noise.</td>
<td valign="top"><a href="docs/topics/topic-8-branching.md"><img src="docs/images/readme-topic-8-branching.png" alt="Topic 8: an oak grove from above with LOD rings"></a><br><b><a href="docs/topics/topic-8-branching.md">8 · Branching</a></b> — from an L-system to an instanced forest with levels of detail: 76–85% fewer triangles in each preset's opening view.<br><i>In Wildform:</i> the forest round the clearing, drawn as instanced trees.</td>
</tr>
<tr>
<td valign="top"><a href="docs/topics/topic-9-agent-systems.md"><img src="docs/images/readme-topic-9-agent-systems.jpg" alt="Topic 9: an amber trail network worn by agents across a walled field, one agent selected with its senses drawn"></a><br><b><a href="docs/topics/topic-9-agent-systems.md">9 · Agent Systems</a></b> — a state machine and a shared trail: agents nobody routes wear paths 8–17% longer than shortest, against 33–38% walking alone.<br><i>In Wildform:</i> the inhabitants — a state machine choosing, A* routes walking.</td>
<td valign="top"><a href="docs/topics/topic-10-city.md"><img src="docs/images/readme-topic-10-city.jpg" alt="Topic 10: a generated town beside a lake, towers in the centre, houses at the edges, a planted countryside around it"></a><br><b><a href="docs/topics/topic-10-city.md">10 · City</a></b> — roads grown three ways, blocks read off the graph, plots zoned by continuous maps, parametric buildings; then set running, with inhabitants, water and energy.<br><i>In Wildform:</i> Guided Start's town layouts, generated, checked and scored.</td>
</tr>
<tr>
<td valign="top"><a href="docs/topics/topic-11-creatures.md"><img src="docs/images/readme-topic-11-creatures.jpg" alt="Topic 11: six creatures rolled from seeds — branching quadrupeds with fronds and forked toes, a winged legless slug, a six-legged lizard, a horned eight-legged walker"></a><br><b><a href="docs/topics/topic-11-creatures.md">11 · Creatures</a></b> — a creature lab: a genome grows a skinned body on a spine, gaits are tables of phases with two-bone IK, senses come from the anatomy; planted feet stay exactly put for all 277 random legged creatures tested.<br><i>In Wildform:</i> the inhabitants' look, studied at the game's own camera.</td>
<td valign="top"><a href="docs/topics/topic-11-creatures.md#f-design-lab"><img src="docs/images/readme-topic-11-design-lab.jpg" alt="Topic 11 Design Lab: six small forest creatures of one species in a row, each one continuous body — a sprout, a mushroom stalk under a cap, a crooked trunk, a teardrop, a root, a flat pod — each with a different botanical crown"></a><br><b><a href="docs/topics/topic-11-creatures.md#f-design-lab">11 · Creatures — Design Lab</a></b> — a look for Wildform's inhabitants: one species, six continuous bodies and six botanical crowns, compared in silhouette from the game's camera; then a garden where they play, camouflage when shy, and grow a structure where two meet.</td>
</tr>
</table>

## Study notebook

The write-ups are the coursework, not a side effect of it — every number in
them was measured by running the code. Start at the index,
**[`docs/README.md`](docs/README.md)**:

| Area | Contains |
| --- | --- |
| [`docs/topics/`](docs/topics/) | One chapter per topic: what it does, how it works, and the decisions behind it |
| [`docs/project/`](docs/project/) | Wildform, page by page, and the infrastructure under the app |
| [`docs/analysis/`](docs/analysis/) | Measurement and comparison reports that outgrew their chapter |
| [`docs/images/`](docs/images/) | Screenshots, all captured from the running app |

## Disclosure

No 3D models, textures, sounds or images were downloaded: every mesh is
generated in code, and every figure is a capture of the running app. The Site
page uses NYC Open Data and OpenStreetMap (© OpenStreetMap contributors,
ODbL); the app loads two Google Fonts; the code runs on three.js, React and
Firebase. The project was built with an AI coding assistant, Claude Code. What
it did and what I did are set out in
**[Disclosure](docs/project/disclosure.md)**.

## Getting started

```bash
npm install
npm run dev
```

Then open the URL Vite prints (default `http://localhost:5173`).

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server with hot module replacement |
| `npm run build` | Typecheck and produce a production build in `dist/` |
| `npm run lint` | Run ESLint |
| `npm test` | Run `tests/*.test.ts` on Node's own test runner (bundled with rolldown first; no test framework) |
| `npm run preview` | Serve the production build locally |

Firebase is optional. Without a `.env` everything runs; with one you can sign
in and save worlds to your account — a topic's parameters or a game's state,
never geometry, because the generators are deterministic. See
[`docs/project/firebase-setup.md`](docs/project/firebase-setup.md).

## Keyboard

| Key | Effect |
| --- | --- |
| `H` | Hide every panel and give the whole window to the view. Press again to bring them back |
| `Esc` | Always restores the panels, never hides them |
| `F` | In the game: full screen. `F` again or `Esc` gives the page back |

## Project structure

```
src/
├── game/          Play — Wildform as a game, full-screen
├── build/         The Lab and the game's world: town, growth, living architecture, landscape, debug
├── inhabitants/   The creatures: walking, minds, homes, settlement, their studio and Creature Design
├── architecture/  The atlas of living structures
├── journal/       Photo Mode, postcards and the World Journal
├── project/       The Project's reading pages: Overview, How it works, Progress, Decisions
├── site/          Roosevelt Island from NYC Open Data
├── pages/         The Playground: its front page and one page per topic
├── …              Each topic's own modules (noise, voxels, gpu, paths, branching, agents, city, creatures)
└── routes.ts      Every page and its card, and how each maps to a URL
docs/              The study notebook
public/            Figures, the site snapshot and the Playground's card thumbnails
tests/             tests/*.test.ts on node:test
```

Every file, with a line on what it does: [the source tree](docs/project/source-tree.md).
Adding a topic is one page in `src/pages/`, one entry in `PLAYGROUND` in
`routes.ts` (which is also its card), one line in `App.tsx`, and one chapter in
`docs/topics/`.

## Conventions

The ones that hold across the whole app, in a line each — the reasoning and
the measurements behind them are in [Conventions](docs/project/conventions.md):

- **Chrome is neutral so the worlds don't have to be** — interface colours are tokens; generated colour is governed separately.
- **One mouse convention in every 3D view**, and **one font family**, with hierarchy from size and weight.
- **Two sections, not peers**: the Playground takes techniques apart, the Project puts them together.
- **Every topic has the same three columns**, and **controls are placed by what they change**: the sidebar for how it's made, View for how you look at it.
- **A step advances state; a draw presents it.** Scenes are built once and mutated in place; values are routed by how they behave.
- **Viewports stop drawing when nothing moves**, and a resize draws at once rather than waking the loop.
- **Claims are measured, not estimated**, and **screenshots are captured from the running app**.
- **Each topic is built on its own branch** and lands on `main` as one to three commits.

## Built with

React 19 · TypeScript · Vite · Three.js
