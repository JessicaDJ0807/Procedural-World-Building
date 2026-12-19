# Design position and precedents

What Wildform argues, what it learned from, and the familiar moves it tried
and deliberately left behind. The decisions are argued in full, with their
evidence and open questions, on **Project → Decisions** in the app.

## Contents

- [Position](#position)
- [Precedents, and what changed in each](#precedents-and-what-changed-in-each)
- [Read alongside, in retrospect](#read-alongside-in-retrospect) — living root bridges, Baubotanik, the Garden in Movement
- [Moves left behind](#moves-left-behind)
- [Where the position is weakest](#where-the-position-is-weakest)

## Position

**Architecture as something negotiated with growth, not decorated with it.**
Images of green architecture usually show a building already covered — a
finished state, green everywhere. Wildform is about the process instead: which
walls green, why, and what the plants build when they meet. The plants are
not ornament applied to a building; they are a second designer whose rules
the player has to read.

Three commitments follow from that:

1. **The environment decides where, not just how fast.** Sun, water and
   something to hold are multiplied, so a plant grows only where every
   condition is acceptable. If the vine ends up on the sunny walls, it is
   because the sun is there.
2. **The player designs conditions, not outcomes.** The player builds and
   plants; the plants grow the bridge. *The player can make a bridge likely,
   not draw one.*
3. **The connection has to be living.** No block may join the two homes. The
   only way across is something grown — the game's goal and its argument in
   one rule.

## Precedents, and what changed in each

| Precedent | What Wildform took | What it changed, and why |
| --- | --- | --- |
| **Townscaper** (Oskar Stålberg, 2020) — a toy where the player only places and removes blocks, and the rules work out walls, roofs and arches | The interaction: blocks that resolve themselves by reading their neighbours, so a click is predictable and the player never edits geometry. | Townscaper is unlimited and has no goal; nothing in it changes unless you do. Wildform adds a second, non-player author — growth — and a constraint: the connection between buildings must be living. Its first palette was Townscaper's sun-faded pastels; after the Site it moved to the campus's neutrals — off-white, sandstone, pale limestone — with muted terracotta roofs instead of Townscaper's orange. |
| **Cornell Tech, Roosevelt Island** — a real campus, from NYC Open Data | A test of the growth model against real buildings, a real sun path and real façades — whether it says something true about which walls green. | A real site was too large and too fixed to learn a game on. It stayed as the model's real-world application (the Site page), and the game moved to a lawn where every effect is readable. |
| **Procedural city generation** (Parish & Müller, 2001: roads grown rather than drawn, studied in [Topic 10](../topics/topic-10-city.md)) | Generate, check and score: Guided Start makes candidate starting towns, refuses the ones that break a rule, and scores the rest. | Topic 10 grows a city outward from its roads; Guided Start composes the opposite — two homes and one building between, every gap within a living bridge's reach by the game's own bridge search, so the plants can make the connection and no block can. |
| **Agent-based growth and L-systems** (studied in [Topics 8](../topics/topic-8-branching.md) and [9](../topics/topic-9-agent-systems.md)) | Growth as agents: tips that score their neighbours and move, rather than a shape drawn by a grammar. | An L-system's branching is decided by its rules; Wildform's tips are decided by the building and the weather, so the same seed on a different building grows differently. |

## Read alongside, in retrospect

The precedents above shaped the work. These three did not: they were read at
the end of the project, after Wildform's rules were built. They are here
because each is a real practice of what Wildform simulates — architecture
grown rather than built — and each tests one of its commitments. Where a
precedent agrees with the game, that is a check on the idea; where it
disagrees, it is a question the game hasn't answered.

### Living root bridges, Meghalaya

In the Khasi and Jaintia Hills of north-east India, communities grow bridges
from the aerial roots of the rubber fig, *Ficus elastica*. Roots are "wound
onto and directed across a deadwood framework (mainly bamboo)"; where they
are pressed together they inosculate — graft into one another — and the
bridges "strengthen themselves over time due to adaptive secondary growth". A
field survey of 76 bridges measured lengths from 2 to 52.7 m, and found some
several hundred years old (Ludwig et al., 2019).

**What it confirms.** Wildform's goal exists outside the game: two banks too
far apart, and the only crossing a grown one. It is the strongest real case
for *the connection has to be living*.

**Where it pushes back.** The builders do not wait for a bridge to emerge.
They tie young roots to older ones, knot and twist roots together at chosen
points, and keep pruning and tying — much closer to drawing the bridge than
Wildform's *make a bridge likely, not draw one*. It is also slow: the survey
records one bridge still not fully functional after 66 years of growth, and
says the data cannot yet say how long a bridge takes. That bears directly on
the walkway result below (10 of 10 seeds against the bridge's 4 of 10). Read
one way, a reliable grown crossing in practice comes from steering, so the
walkway's reliability is realistic. Read the other way, Wildform's whole
claim is that the player steers only the conditions — so the walkway should
reach less far, and the game should be harder than the real practice, not
easier.

### Baubotanik: the Plane-Tree-Cube, Nagold

Ferdinand Ludwig and Daniel Schönle, for the 2012 Regional Horticultural Show
in Nagold. Young plane trees were set in plant containers on six levels of a
steel structure, to fuse — "plant addition" — into a green cube with a 10 m
edge, the size of a full-grown tree from the start. An assessment in summer
2023 found that all the trees have grown together. The steel scaffolding is
to be removed gradually as the trees take over the load; a 2016 account
estimated the process would finish in 2028.

**What it confirms.** A rigid frame plus growth, with the grown part taking
over: Wildform's player-placed blocks, and its mature living architecture
that becomes support and new ground for what grows next.

**The difference.** Baubotanik's frame is temporary; Wildform's blocks are
permanent, and nothing the plants grow ever makes a block unnecessary. That
suggests a mechanic the game doesn't have: a block the plants have grown
round enough could be taken away with nothing falling. *The connection has to
be living* would then become true of the whole structure over time, not only
of the gap between the homes.

### The Garden in Movement — Gilles Clément

From 1977, at La Vallée in Crozant (Creuse), the landscape designer Gilles
Clément made a garden "fabriqué à partir des espèces qui viennent s'installer
toutes seules … en plus de celles que l'on rajoute" — made from the species
that settle on their own, in addition to those one adds — managed by taking
note of the logic of the plants that occupy the space. A fixed management
plan, he says, is an absurdity in a garden. He sets it against his *tiers
paysage*, the third landscape left to nature: "dans le jardin en mouvement,
on intervient, dans le tiers paysage, on ne fait rien" — in the garden in
movement one intervenes; in the third landscape one does nothing. The rule:
"faire avec le plus possible et contre le moins possible" — work with as much
as possible, against as little as possible.

**What it confirms.** It is the design-theory form of *the player designs
conditions, not outcomes*, and of Wildform's loop: act, watch what the plants
did over a season, act again. Winter takes about a third of the plants and
spring grows them back; the player responds to what grew, as the gardener
does.

**Where it goes further.** For Clément, "le centre de gravité du métier n'est
pas le projet, ni la forme, mais la relation au vivant et la durée" — the
centre of gravity of the work is not the project, nor the form, but the
relationship to the living, and time. Wildform still sets a form as the goal:
a bridge between two homes. The goal is where the game is least like
Clément's garden — and a goal-less mode, where only the relationship
matters, is the version of Wildform he would recognise.

### Sources

- Ludwig, F., Middleton, W., Gallenmüller, F., Rogers, P. and Speck, T.
  (2019). [Living bridges using aerial roots of *Ficus elastica* – an
  interdisciplinary perspective](https://www.nature.com/articles/s41598-019-48652-w).
  *Scientific Reports* 9, 12226.
- TUM, Green Technologies in Landscape Architecture:
  [Plane-Tree-Cube, Regional Horticultural Show Nagold 2012](https://www.arc.ed.tum.de/en/gtla/research/experimental-buildings/plane-tree-cube)
  — the containers, six levels, 10 m, and the 2023 assessment.
- Designboom (2016): [Ferdinand Ludwig's Baubotanik](https://www.designboom.com/architecture/egger-ferdinand-ludwig-baubotanik-nature-11-10-2016/)
  — the scaffolding's planned removal and the 2028 estimate.
- La Vie des idées: [Leçons du jardin en mouvement](https://laviedesidees.fr/Lecons-du-jardin-en-mouvement),
  an interview with Gilles Clément — every quotation above.
- Centre Pompidou: [Gilles Clément, un jardinier en mouvement](https://www.centrepompidou.fr/en/magazine/article/gilles-clement-un-jardinier-en-mouvement).
- Bosco Verticale (below): [Boeri Studio, ArchDaily](https://www.archdaily.com/777498);
  [Dezeen, 2025](https://www.dezeen.com/2025/01/20/bosco-verticale-stefano-boeri-21st-century-architecture/).

## Moves left behind

Each was built first, then replaced when it didn't hold up. All are recorded
with their evidence in the [learning journey](learning-journey.md).

| The familiar move | Why it was left behind |
| --- | --- |
| **The building covered in green** — every surface evenly planted | The first growth rule did exactly this: 94% of the wall by step 600, the grown cells no different from average. That image hides the point. Multiplying the fields makes growth selective: 15.7% at step 300, all of it in the shade and along edges. The best-known built example of the image is Stefano Boeri's Bosco Verticale in Milan (2014): two towers planted with about 800 trees, a planting designed and placed balcony by balcony. Wildform asks a different question — not how much green a building can hold, but where green would take hold by itself. |
| **The simulation as a screensaver** — beautiful, watched, nothing to decide | The campus answered real questions but gave a visitor nothing to do. Growth became the mechanism under a build → plant → grow → adapt loop. |
| **The prefab structure** — the same platform wherever plants meet | The midterm's Living Platform was one slab everywhere. Structures are now derived from what met, where and how, so no two come out alike. |
| **The open sandbox** — unlimited freedom | With unlimited blocks there was no decision. A budget didn't fix it (three blocks of thirty won); the rule that the connection must be living did. |
| **The weather slider** — set once to the best value | Sliders changed the simulation a great deal and reached the player barely at all. Seasons the player has to respond to replaced them. |

## Where the position is weakest

- **Emergence versus control.** A suspended walkway reached the goal on 10 of
  10 seeds, against the bridge route's 4 of 10. If one structure always wins,
  the player is choosing a recipe, not designing conditions.
- **The coefficients are design choices, not measurements.** The species'
  needs and the surface multipliers were set by judgement, not by
  horticultural data. The model makes plausible claims, not verified ones.
- **One environment.** Every game happens on a lawn. Mountain, beach, wetland
  and dense urban conditions are named as next steps and not built.
- **The architectural precedents came late.** The root bridges, Baubotanik
  and the Garden in Movement were read after the rules were built, so they
  test the design rather than having shaped it. The precedents that did shape
  it are a game and the course's own techniques.
