# Debug layers

How the simulations were kept track of: every place in the app that draws a
system's own data over the scene, what each shows, and the rules they all
follow. Each section links to the chapter that documents it in full.

## Contents

- [Why they exist](#why-they-exist)
- [Three rules every debug layer follows](#three-rules-every-debug-layer-follows)
- [Play → Debug](#play--debug) — the game's panel, nine sections
- [The studios](#the-studios) — Lab, Inhabitants, Architecture
- [The Site](#the-site) — the campus, by field
- [The Playground](#the-playground) — the topics' own debug views
- [What they caught](#what-they-caught)

## Why they exist

A procedural system decides things nobody sees: which of eight neighbours a
growth tip scored highest, why a structure formed here and not there, why an
inhabitant turned back. When the result looks wrong, the picture alone can't
say which rule is responsible. Every debug layer here answers one question:
*what did the simulation actually decide, and from what?*

They are also how the project is presented. A critique can pause the game,
step it one tick, and point at the number that decided an outcome.

## Three rules every debug layer follows

1. **Read, never compute for display.** Each view reads the data the
   simulation itself holds — the scored neighbours, the candidate list, the
   agent's route. If the debug layer computed its own answer, it could
   disagree with the simulation and nobody would know.
2. **Reading changes nothing.** No view draws a random number or mutates
   state. `tests/review.test.ts` checks that a world grows cell-for-cell the
   same with the growth trace on, and a test reads every view's data at every
   step for 500 steps and gets the same growth and the same structures, born
   at the same steps, as a game never read.
3. **The candidate shown is the one that forms.** Play's *Mutation points*
   view and the game's own `findNode` share their code; a test checks, at every
   one of 420 steps of the bridge fixture, that the candidate marked *next to
   form* is exactly the node the game forms.

## Play → Debug

Under the season card in [Play](https://procedural-world-buildin-df6c4.web.app/play),
collapsed by default, every view off. **Pause**, **Step 1 tick** and a
**speed** of 0.25× to 4× drive growth, inhabitants, weather and water
together, so a moment can be held and examined.

![Play with the Debug panel open and paused at step 380: growth nodes dotted over the tower in each plant's colour, the walkway labelled with its combination and how far it is from maturing, two gathering Climber + Spreader clusters labelled with their cell and age counts, and inhabitants labelled with their state](../images/play-debug.png)

| Section | What it draws | Reads |
| --- | --- | --- |
| **Site generation** | terrain mesh, elevation with contours, the stream and paths with their samples, forest / moisture / fertility fields, every tree, shrub, rock and flower candidate by verdict | the landscape's own fields; `scatter` with a recorder |
| **Buildings** | blocks by role, bounds, roof kind by neighbours, surface kinds, normals; Guided Start's candidate layouts with their failures and scores | `town`, `roofKind`, the Guided Start plan |
| **Vegetation** | growth nodes, tip directions, surface suitability (green ≥ 0.6, yellow 0.3–0.6, red > 0.1, grey never entered); each tip's eight neighbours scored or refused; a plant inspector with the score table | `WildGrowth.trace`, `world.suitability` |
| **Living architecture** | mutation points by status — gathering, qualifies, next to form, too near, formed — with cells and age against what's needed; structure skeletons; new walkable surfaces | `nodeCandidates()`, `game.living` |
| **Inhabitants** | state and goal, A\* route, navigation graph by region, headroom, body radius, settlement sites by verdict; an inspector with the goals weighed and why | the agent's `behavior`, `path`, `NavGraph` |
| **Environment** | sunlight and moisture fields; live rain, sun direction and warmth, and what each feeds | `world.sun`, `world.moisture`, `game.env` |
| **Generation & variation** | world, land and layout seeds; generate, randomize, next layout | `planGuidedStart`, `newWorld` |
| **Simulation** | pause, step, speed, a bounded history | the shared time value |
| **Presentation** | recording views, saved cameras, hide UI, seven demonstration presets | the viewport |

<p><img src="../images/review-growth-candidates.jpg" width="49%" alt="Debug → Vegetation: each growth tip's eight neighbours drawn as spokes, scored or refused"> <img src="../images/settlement-debug.jpg" width="49%" alt="Debug → Inhabitants → Settlement sites: sites along the buildings' walls ringed by verdict, the best site's crowd radius drawn"></p>

Two systems needed a recorder before they could be seen at all, because the
data they decide on was thrown away: the growth's per-tip decision
(`WildGrowth.trace`) and the scatter's refused candidates. Both recorders are
optional, draw no random numbers, and are tested to change nothing.

Full account: [Play → The Debug layer](play.md#the-debug-layer) ·
[the systems audit the panel was built on](../analysis/final-review-procedural-systems.md) ·
[Starting layout](guided-start.md#debug-and-the-lab) ·
[Settlement sites](settlement.md#12-debugging-and-experiments).

## The studios

The Project's other pages take one system out of the game to watch it in
isolation, each built on the game's own code rather than a copy.

| Page | What it lets you watch |
| --- | --- |
| **Lab** | The game with every control and number showing: rain, sun direction, growth rates, the Guided Start experiment's candidates. [build.md](build.md) |
| **Inhabitants** | Six test scenes and five rescue experiments, each a real game set up from a recipe and grown; every inhabitant's goals scored, its state machine, and its log. [inhabitants.md](inhabitants.md#the-studio) |
| **Architecture** | Each of the eight structures grown in a real game, with a Growth view of how it formed. [architecture.md](architecture.md#the-studio) |

![The Inhabitants studio's lower band in a rescue experiment: the state machine drawn from the code with the current state and the last move highlighted, the recent history from landing on the lawn through planting to the Return goal, and beside it the goal scores](../images/inhabitants-mind.png)

## The Site

The campus simulation is read through its views: species, hours of direct
sun, light, and a history of coverage through the year — each a field the
growth rule reads, painted on the buildings.

<p><img src="../images/project-site-sun-june.jpg" width="49%" alt="The campus painted by hours of direct sun on 21 June"> <img src="../images/project-site-sun-december.jpg" width="49%" alt="The same view on 21 December"></p>

Full account: [Roosevelt Island](roosevelt-island.md).

## The Playground

Each topic shows its own working, with the same rule: the view evaluates what
the system used.

| Topic | Debug view |
| --- | --- |
| [2 — Maps](../topics/topic-2-maps.md#inspecting) | Click a cell: its exact value, outlined on the map and marked at the same point on the 3D surface. |
| [5 — Distributions](../topics/topic-5-distributions.md#debug-views) | Each layer's probability and each input field painted on the terrain — the same function the scatter sampled, at all 16,641 vertices, so an instance off a lit patch would be a bug. |
| [8 — Branching](../topics/topic-8-branching.md) | The L-system skeleton and LOD levels coloured by distance. |
| [9 — Agent Systems](../topics/topic-9-agent-systems.md#inspecting-an-agent) | Click an agent: its state, its decision in words from the record the steering rule writes, its trip and speed. |
| [10 — City](../topics/topic-10-city.md) | Zoning and vegetation maps, a zoning probe, and the dynamics panel. |
| [11 — Creatures](../topics/topic-11-creatures.md#debug-overlays) | Skeleton, joints, attachment points, sensor radius, movement target, footprints. |

<p><img src="../images/topic-9-inspector.png" width="49%" alt="Topic 9: an agent selected, its state and decision in words"> <img src="../images/topic-11-life-debug.png" width="49%" alt="Topic 11: a creature with its skeleton, sensor radius and movement target drawn"></p>

## What they caught

- **Why nobody moved in.** The settlement view's verdict colours — not enough
  green, nowhere to step out, crowded — show *why* a world had no newcomers,
  rather than only that it had none. ([Settlement](settlement.md#12-debugging-and-experiments))
- **A view that doubles as a test.** Topic 5's probability mask evaluates the
  same function the scatter sampled, so an instance standing off a lit patch
  would be a bug, not an approximation.
  ([Topic 5](../topics/topic-5-distributions.md#debug-views))
- **A decision that looked arbitrary.** Play's growth candidates show a tip's
  eight neighbours with their scores; a refused one is labelled with its reason
  (*own species on top*), which is the layering rule working, not a bug.
  ([Play](play.md#final-review-the-extended-panel))
- **Some things the panel doesn't show**, because the data isn't there:
  a perception radius the inhabitants don't have, or a route search's open set
  that isn't kept. They are listed in the
  [audit](../analysis/final-review-procedural-systems.md#10-what-the-debug-panel-shows-now),
  not faked.

Not every problem was caught by a debug layer. Some of the most useful
catches came from plain measurement or a screenshot instead: see
[What went wrong](learning-journey.md#what-went-wrong).
