# Learning journey

Where I started, what I learned, what went wrong, and where I ended up. This
page tells the story; each step links to the chapter that holds its evidence,
and the git history has the dates (`git log --reverse main`).

Jessica Hsiao · Procedural World Building · September – December 2026

## Contents

- [At a glance](#at-a-glance)
- [Where I started](#where-i-started)
- [Phase 01 — Procedural foundations](#phase-01--procedural-foundations)
- [Phase 02 — Site simulation](#phase-02--site-simulation)
- [Phase 03 — Living architecture](#phase-03--living-architecture)
- [Phase 04 — Wildform](#phase-04--wildform)
- [What went wrong](#what-went-wrong)
- [What I learned](#what-i-learned)
- [How I worked](#how-i-worked)
- [Where I ended up](#where-i-ended-up)

## At a glance

```mermaid
flowchart LR
    A["<b>Start</b><br/>2 Sep<br/>a 3D object viewer"] --> B["<b>01 Foundations</b><br/>Sep – Oct<br/>technique studies,<br/>three generated worlds"]
    B --> C["<b>02 Site simulation</b><br/>14 Oct<br/>plants on buildings,<br/>then a real campus"]
    C --> D["<b>03 Living architecture</b><br/>21 Oct · midterm<br/>plants that build"]
    D --> E["<b>04 Wildform</b><br/>28 Oct – Dec<br/>a game"]
    B -. "lesson: no goal" .-> C
    C -. "lesson: interesting ≠ engaging" .-> D
    D -. "lesson: a grammar, not a prop" .-> E
```

Each phase ended with a lesson, and the lesson is why the next phase exists.
The same story is told with figures in the app, **Project → Progress**, and
the decisions behind each pivot are on **Project → Decisions**.

## Where I started

The first commit, on 2 September, was a 3D object viewer: five primitives,
lit materials and a rotation gizmo — now [Topic 1](../topics/topic-1-objects.md).
The course then went one technique per topic: noise and erosion, voxels,
shaders, scattering, paths, vector fields, branching. Each became a page in the
[Playground](../../README.md#the-playground) that takes the idea apart with
every parameter on screen.

For the final project I kept an
[idea notebook](final-project-ideas.md) of four directions — contrails, the
northern lights, buildings taken over by plants, colourful skies — each with
what changes over time, the systems it would need, a smallest prototype and
its main risk. Of green architecture I wrote:

> I like the visual idea of vines and plants growing over buildings, but I
> think the more interesting part is the growth process itself.

and of the project as a whole:

> The project should not only answer: *What can I generate?* It should also
> explore: *What happens when the generated world is allowed to change?*

That second question is the one the whole project ended up answering.

## Phase 01 — Procedural foundations

**Tried.** Technique studies in the Playground, then three generated worlds
built from them — Volcanic Inferno, Frozen Archipelago and Verdant River
Valley — with terrain from layered noise, rivers as drainage, and scatter
solved against what was drawn.

**Learned.** Procedural generation could create environments, but the project
still lacked a clear player goal. The worlds were something to look at, and
nothing in them changed or asked anything of a visitor.

**Evidence.** The topic chapters, [Topics 1–8](../README.md#topics); the three
worlds are removed from the app and kept in history (`git show d52c0de^`).

## Phase 02 — Site simulation

**Tried.** The notebook chose green architecture for its balance of meaning,
dynamics and scope. I built one invented L-shaped building cut into 15,792
cells, three fields — sunlight, moisture, geometry — and three species with
one growth rule. Then the same model on a real place: Cornell Tech on
Roosevelt Island, 68 buildings from NYC Open Data, the real sun path at
40.76° N, procedural façades and a simulated year with die-back.

**How it was tested.** One rule at a time, from the same seed and step, so each
figure shows what that rule alone contributes:

| Run (seed 1, step 300) | Covered | What it shows |
| --- | --- | --- |
| No environmental rules | 93.5% | a race: every cell equally good |
| + moisture | 73.1% | keeps ivy off the dry, sunny roofs |
| + sunlight | 43.6% | ivy fills the shadow of the inside corner |
| + geometry | 60.3% | growth follows ledges, frames and roof edges |
| All three, multiplied | 15.7% | only cells acceptable on every count |

<p><img src="../../public/green/exp-1-none.jpg" width="49%" alt="The invented building almost entirely covered in an even layer of ivy: no environmental rules"> <img src="../../public/green/exp-5-combined.jpg" width="49%" alt="A few strands of ivy in the shaded inside corner, most of the building bare: all three rules multiplied"></p>

*Left: no rules, 93.5%. Right: all three multiplied, 15.7%, all of it in the
shade and along edges.*

**Learned.** A technically interesting simulation was not automatically an
interesting experience. The site answered real questions — which walls green,
and why — but there was nothing for a visitor to decide.

**Evidence.** [Overgrowth](green-architecture.md) (the invented building) and
[Roosevelt Island](roosevelt-island.md) (the campus).

## Phase 03 — Living architecture

**Tried.** Plants that change the building rather than only covering it. Two
species growing over each other in layers; where they met, a **Living
Platform** grew out of the wall, and its shade changed where each could grow.
That was the midterm prototype.

**What the midterm showed.** It looked prefab: the same rectangular slab
wherever it formed. And it was unreliable — 4 random runs in 20 built a
platform in 4,000 steps, and in 9 of 20 one species ended below 1%. The
midterm demo used a chosen seed, and said so.

**Changed.** Architecture is now derived from the meeting: which behaviours
met and how deep their layers are, the geometry where they collided, the
direction they were growing, the architecture in reach and the free space in
front. A bridge reaches for another building, a balcony curls out from a wall,
a scaffold climbs past the roof — each a set of curves, so no two come out
alike.

**Learned.** Plant interactions could become a procedural architectural
grammar.

**Evidence.** [Wildform midterm](wildform.md) (archived, with its Limitations),
[Architecture](architecture.md) (the eight structures).

## Phase 04 — Wildform

**Tried.** A game: build with blocks, plant growth behaviours, let the seasons
turn, and adapt the building to what grows. A goal — join two buildings too
far apart for plants alone — and inhabitants who can only walk on the green,
so the two buildings are separate worlds to them until the plants join them.

**What changed while building it** — each a measurement that overturned a
first design:

- **The block budget rationed nothing.** With the buildings four columns
  apart, the plants joined them without a block spent; at eight apart the
  player had to choose — but three blocks of thirty won. The budget went, and
  the rule it stood in for stayed: no block may join the two homes, so the
  connection has to be living.
- **Weather sliders barely reached the player.** At 5% rain nothing grew past
  2.8% coverage, and at four sun directions other than the default the goal
  never came — yet rain had no visual, and a change took hundreds of steps to
  show. In Play the year now turns on its own: four seasons, tuned over ten
  seeds so the goal rate stayed at 4 of 10.
- **The plants alone weren't a story.** Inhabitants, Guided Start (a
  generated starting town, checked and scored), a tutorial that teaches by
  playing, settlement, Photo Mode and the World Journal came from asking what
  a player needs to care about the outcome.

**Learned — and still open.** How much control should the player have over a
system whose value comes from emergence? The answer so far: *the player
controls the conditions, but not the exact final form.*

**Evidence.** [Play](play.md), [the Lab](build.md), [How it works](how-it-works.md),
[Inhabitants](inhabitants.md), [Settlement](settlement.md),
[Guided Start](guided-start.md).

## What went wrong

The ones that taught me something. Each was found by a measurement or by
looking — almost none by the compiler.

| What went wrong | How it was found | What it cost | What changed |
| --- | --- | --- | --- |
| **Growth ignored the environment.** A tip entered a cell with a chance that rose linearly with suitability; a tip that fails tries again, so any chance became a certainty. | Measuring the cells grown into: they had exactly the façade's average moisture, light and geometry. 94% filled by step 600. | Every figure from the first rule. The environment changed the speed, never the pattern. | Entry gated on suitability *squared*, with a hard cutoff; a stalled tip can give up. |
| **Moss took over.** It branched freely with 32 tips. | 43.5% of the wall, ivy pushed down to 11.9% — not what moss does. | A species balance that contradicted the subject. | A third of the branching, 16 tips, a higher water need: 13%. |
| **A setting wiped out species.** Edge preference 0.9. | Counting runs: a species died out in 9 of 30. | — | 0.7, which lost none in 30. Small counts, so recorded as a setting that held, not a threshold. |
| **Façade coefficients too harsh.** | The vine fell from 29.6% of the campus to 3.5%. | A species nearly vanished. | Softened; it holds about a quarter. |
| **The flowers were invisible.** Sized like leaf details: 4–6 pixels from the default camera. | A screenshot. Typecheck, lint and build were all clean. | A feature that existed only in the code. | Flowers 0.26–0.36 units across. |
| **Topic 8 deleted by the pivot.** The Green Architecture commit was built from a branch that never had Topic 8. | Noticed after two more commits; the build passes without a topic. | Every file of a topic — modules, page, chapter, 16 figures. | Restored from history and re-verified in headless Chrome. Now: land with a tree check. |
| **The midterm structure looked prefab.** | Seen in the midterm demo: the same slab wherever it formed. | The midterm's central image. | Structures derived from what met, where, and the space around. |
| **The block budget and weather sliders didn't make decisions.** | Goal-rate measurements over seeds (above). | Two mechanics rebuilt. | A rule instead of a budget; seasons instead of sliders. |
| **Inhabitants jittered on camera.** | Filming the final review footage frame by frame. | Retakes. | Measured and documented; the cause (headings snapping on an eight-direction grid) is a known limitation, not yet changed. |

## What I learned

**About procedural design**

1. **A world that changes needs someone to decide something.** Generation
   gave me environments; simulation gave me answers; only a goal and a
   constraint gave a visitor a reason to act. Each pivot was this lesson at a
   larger scale.
2. **Multiply, don't add.** When the fields were combined so a cell has to be
   acceptable on every count, the environment started deciding *where* a plant
   grows, not just how fast. Territories emerged instead of being drawn.
3. **The right constraint is not the obvious one.** A budget looked like the
   constraint and wasn't; the rule that the connection must be living was.
4. **Design conditions, not outcomes.** The player can make a bridge likely,
   not draw one. That is both the game's idea and its open question.

**About method**

5. **Measure, and look.** Numbers caught the growth rule that ignored the
   environment; only a screenshot caught the invisible flowers. Neither alone
   would have caught both.
6. **Keep the record.** Topic 8 came back because the history kept it. Docs
   that record a wrong assumption next to the correction turned out to be the
   most useful ones.

## How I worked

Each system went through the same loop:

```mermaid
flowchart LR
    Q["A question<br/>(does sunlight decide<br/>where ivy grows?)"] --> P["Smallest prototype<br/>in the Playground<br/>or the Lab"]
    P --> M["Measure<br/>same seed, one rule<br/>changed at a time"]
    M --> L["Look<br/>headless Chrome<br/>screenshots, Debug layer"]
    L --> R["Record<br/>the number, the figure,<br/>the decision and why"]
    R --> Q
```

What makes that loop possible in the code:

- **Seeds and determinism.** Every world comes from a seed and replays the same
  every time, so a change can be compared with the run before it, and a saved
  world loads as the same simulation.
- **Debug layers** that draw the simulation's own data and change nothing —
  see [Debug layers](debug-layers.md).
- **Tests** on Node's own runner (`npm test`), including checks that reading
  the simulation for the Debug layer leaves it cell-for-cell identical.
- **Figures captured from the running app**, never mocked up, so a figure and
  the numbers beside it describe the same run.
- **Decisions written next to the feature they explain**, in each chapter's
  *Notes*, and gathered for critique on the Decisions page.

## Where I ended up

**[Wildform](https://procedural-world-buildin-df6c4.web.app/play)**, a
procedural building game: the player builds and plants, the plants grow by
sun, water and what they can hold, and where they meet they grow living
architecture — bridges, balconies, scaffolds, terraces, canopies, walkways,
pods and root columns — that becomes new ground for the next growth.
Inhabitants live on it; seasons turn it; Debug shows all of it. Behind it,
eleven Playground topics, each still running.

**What I would do next, and what is still unresolved:**

- **Emergence versus control.** A suspended walkway reached the goal on 10 of
  10 seeds against the bridge route's 4 of 10. Should it count, or reach less
  far?
- **First come, first served.** A species keeps a cell forever once it arrives.
  Should a better-suited species be able to take it over?
- **Only direct sun counts**, under a clear sky, so a north wall reads zero
  light. When does diffuse light have to come in?
- **The coefficients are design choices, not measurements.** Which would a
  horticulturist argue with first?
- **Inhabitants** can't leave a building on foot until growth reaches it, hug
  walls sideways, and are specks in the whole-game view.
- **One environment.** Everything happens on a lawn; mountain, beach, wetland
  and dense urban conditions are named on the Decisions page and not built.

Each chapter keeps its own *Limitations* section with the rest.
