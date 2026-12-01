# Procedural Population & Habitat Settlement

Every Wildform world begins with four original inhabitants asleep in their
nests. Others can come to live there later, but only once the world has
somewhere for them to live. The player never makes an inhabitant. They make
the world, and settlement reads that world to decide whether someone new
moves in, and where.

Code: `src/inhabitants/settlement.ts` (where and whether),
`src/inhabitants/newcomers.ts` (who), `src/inhabitants/population.ts`
(when, and the arrival), `src/inhabitants/homes.ts` (records, nests, pods).

<p><img src="../images/settlement-arrival.jpg" width="100%" alt="Five moments of a newcomer's arrival in Play: a closed seed pod drifting down in front of a vine-covered wall; the pod landed on the lawn at the wall's foot with its green hood shut; the hood swinging open; a blue newcomer peeking out of the pod; the newcomer stepping out onto the green on the wall"></p>

## Contents

1. [Design motivation](#1-design-motivation)
2. [Initial population and original residents](#2-initial-population-and-original-residents)
3. [Creature identity and appearance generation](#3-creature-identity-and-appearance-generation)
4. [Name generation](#4-name-generation)
5. [Habitat suitability evaluation](#5-habitat-suitability-evaluation)
6. [Settlement eligibility](#6-settlement-eligibility)
7. [Population growth and cooldown](#7-population-growth-and-cooldown)
8. [Habitat creation](#8-habitat-creation)
9. [Arrival animation](#9-arrival-animation)
10. [Integration with autonomous inhabitant behaviour](#10-integration-with-autonomous-inhabitant-behaviour)
11. [Persistence and deterministic generation](#11-persistence-and-deterministic-generation)
12. [Debugging and experiments](#12-debugging-and-experiments)
13. [Tests and known limitations](#13-tests-and-known-limitations)

The whole pipeline, each stage a function you can find:

```
vegetation growth           the growth simulation; the walkable graph rebuilt from it (nav.ts)
        │
        ▼
habitat suitability         every candidate site scored (settlement.ts: evaluateSettlement)
        │
        ▼
settlement eligibility      cap · cooldown · nobody arriving · not winter · a valid site by someone awake
        │
        ▼
habitat allocation          the best site becomes a pod: a NestRecord of kind 'pod' (settle)
        │
        ▼
creature generation         look · name · nature from one seed (newcomers.ts: newcomer)
        │
        ▼
arrival                     the pod comes down, opens, the newcomer steps out (homes.ts: advanceArriving)
        │
        ▼
autonomous behaviour        the same mind, state machine, A*, bodies and rescues as everyone
```

## 1. Design motivation

Population should be a consequence of the player's decisions, not a counter.
A world with many buildings and little green attracts nobody. A world with a
large, connected, established green attracts newcomers to where that green is.
One small, well-grown patch fills up and stops. Each newcomer is someone
particular, with its own look, name and nature. It arrives in its own way, in
a pod, which is distinct from the originals waking up.

## 2. Initial population and original residents

A new world's residents are the four **originals**. They are made by
`residentsFor` in `homes.ts`, two to each home building, and placed in nests by
the same rule as before.

- **Who they are.** The originals wear Moss, Lichen, Blossom and Bark as the
  player has them on Creature Design (`originalsForGame`), renamed or restyled
  included. The four defaults are used if the page was never opened. The world's
  seed shuffles which two live on which building (`dress`). Each takes its
  design's name.
- **What a world keeps of each** (`ResidentRecord`): a stable number (1–4),
  home, nest, the step it woke, its look, the look it began with (`firstLook`),
  its name, `origin: 'original'` and its nature (`traits`). The traits are
  exactly the ones `spawn` has always made from the world's seed and the
  number (`natureOf`), now kept with the world.
- **Waking** is unchanged. An original wakes when the green round its nest is
  somewhere it can live ([inhabitants.md](inhabitants.md#homes-sleeping-nests-and-awakening)).

**Waking and settlement are separate.** Waking is an existing record whose
`awakenedAt` gets a step. Settlement is a *new* record, `origin: 'settler'`,
with a new number, a new pod and an `arrival`. No original becomes a settler,
and no settler wakes. The Journal records them as different events
(`inhabitant_awakened`, `inhabitant_settled`). A settler whose arrival is
interrupted sleeps in its pod and comes out by the waking rule; that is a
fallback ([§9](#9-arrival-animation)), not a change of kind.

## 3. Creature identity and appearance generation

`newcomer(seed, residents, designs, base)` in `newcomers.ts` builds a whole
identity from one seed:

```
rng ← seeded(seed)
traits ← drawTraits(rng, residents' traits)
if a design marked In the game is worn by nobody here:
    look ← that design; name ← its name                          (via 'design')
else:
    best ← argmax over 16 candidates c = drawLook(rng):
               min over residents r of lookDistance(c, r.look)   (best-candidate sampling)
    name ← pickName(residents' names, rng)                       (via 'generated')
```

**The grammar** is Creature Design's own. `drawLook` is `surpriseLook`, the
rule behind Surprise me and + New, plus a blush:

- a coat hue anywhere, at saturation 0.35–0.6 and lightness 0.5–0.62;
- a belly of the same hue at lightness 0.86, and feet of the same hue at 0.32;
- a crown that isn't "none", coloured 100–160° round the wheel from the coat;
- eyes and crown size from the middle of their ranges;
- cheeks from five blush colours (the game's pink and the defaults' peach,
  rose and dusty, plus a light pink), at 35–90% strength.

The result goes through `repairLook`, so a generated look is always one the
page could have made. Diversity comes from colour, crown, eyes and blush.
Body shape and animations are the same for every look, as for every design.

**Distinctness.** `lookDistance` weights what tells two creatures apart at
Play's camera distance:

| Part | Weight |
| --- | --- |
| Coat colour | 4 × RGB distance (0–1) |
| Crown type | 0.8 if different; else 0.2 × the crown colours' distance |
| Eyes | 0.4 × mean of size, spacing and height distance, each as a share of its range |
| Blush | 0.3 × (strength difference + colour distance) |

The first weighting had the coat at 2 and the crown at 1. In a Play run it
dealt two bright greens next to Moss, because sampling traded colour for a
different crown. Measured over 200 worlds (four originals and four
settlers), the closest pair of coats in each world:

| Weighting | Median closest coats | Worst world | Settlers sharing a crown with someone |
| --- | --- | --- | --- |
| No selection (1 candidate) | 0.068 | 0.018 | 0.89 per world |
| Coat 2, crown 1 | 0.096 | 0.011 | 0.38 |
| **Coat 4, crown 0.8** | **0.130** | **0.076** | 0.46 |

Nobody already living there is changed to make room.

**Nature.** `drawTraits` picks one of the three tempers the Journal names
(curious, cautious, easygoing). The world's rarest temper is the most likely,
weight 1 / (1 + 2 × count). Traits are drawn inside that temper's band:

| Temper | Curiosity | Caution |
| --- | --- | --- |
| Curious | 0.70–0.85 | 0.20–0.38 |
| Cautious | 0.25–0.42 | 0.62–0.80 |
| Easygoing | 0.46–0.63 | 0.42–0.58 |

All bands sit inside mind.ts' ranges (curiosity 0.25–0.85, caution 0.2–0.8),
so the temper `temperOf` reads off them is the one drawn. These are the traits
the mind uses: curiosity pulls toward exploring and the unseen, and caution
holds back and prefers the familiar. **Sociability** is drawn and kept but
nothing reads it, as for the originals. No social behaviour was invented for it.

## 4. Name generation

Names come from `CREATURE_NAMES` in `look.ts`: 48 short botanical names in
the originals' vein (Fern, Clover, Sprig, Bud, Maple, Nori, Dew, Wisp, Reed,
Bloom, Fennel, Thistle, Juniper…). Creature Design's + New uses the same list.
`pickName(taken, rng)` picks one seeded, never a name already in the world
(case and spaces ignored), never an original's. Once all 48 are taken, a
readable variant comes back with a number ("Fern 2"), never a failure.

A name is stored on the record (`name`). The player can rename anyone, an
original included, in the Journal ([§10](#10-integration-with-autonomous-inhabitant-behaviour)).
A world saved before names were kept has none, and `residentName` falls back
to the seeded name it always had.

## 5. Habitat suitability evaluation

`evaluateSettlement(game, nav, agents)` scores **sites**: every place on a
home's wall where a pod could hang (`sitesOf`). These are the cells the
originals' nests were chosen from (`nestSites`), plus the foot of the walls,
thinned to one per unit:

- on the storey line's ledge, not glass, off the corners;
- on the home's own blocks, open in front;
- with headroom for a body.

A Minimal Start world has 97 sites; the Guided Start world in the Play run had
192. Each site goes through nine checks. The first one that fails is its
verdict, in this order:

| Check | What it reads | Rule |
| --- | --- | --- |
| Spacing | every nest and pod | ≥ 3.0 units from the nearest |
| Crowd | nests within 6 units | fewer than 2 already |
| Growth near it | growth within 2.5 units (waking's `habitat`) | some |
| Established green | cells grown ≥ 40 steps within 2.5 | ≥ 12 (waking asks 6) |
| A walkable cell to step onto | the walkable graph, within 1.6 | one |
| Room for a body there | `nav.fits` at that cell | fits |
| Somewhere to explore | the cell's region | ≥ 30 cells |
| Nobody stepping out there | where everyone is or is stepping to | clear by 2 radii |
| Room on that green for one more | the exit's region | residents < ⌊size / 120⌋ |

The middle six are **waking's own check** (`habitat` in homes.ts), so a pod's
exit has the same guarantees as a waking original's. `habitat` now takes an
optional `cellIndex`, a spatial bucket of every cell with its age, so a few
hundred sites can be checked at once. The index changes the lookup and not the
answer: on a grown world the indexed and full scans agreed on 93 of 93 sites.

**Capacity.** Capacity counts who lives on each walkable region: awake
inhabitants where they stand, and the rest by their nest's exit. The rule of
120 walkable cells per resident is the one Play's first inhabitants arrived
by ("one for every 120 walkable cells"). It is what stops a small, highly
developed patch from filling forever. A big, connected green holds many: in
the Play run, the best site's region of 5,157 cells held 42.

**Score** (valid sites only), with each part shown in the debug view:

| Part | Value |
| --- | --- |
| Established green | min(1, mature / 30) |
| Room on its green | 0.6 × min(1, spare places / 4) |
| Space round it | 0.6 × min(1, nearest nest / 12) |
| Height | −0.1 × storey |
| This world's own | 0.15 × a hash of the world's seed and the cell |

The best valid site wins, whichever building it is on. Nothing forces the
population to be equal: the building where the player grew more attracts more.

**Stability** under current conditions is read as the world's warmth: nobody
moves house in winter ([§6](#6-settlement-eligibility)). Winter can still
wither the green under a settler later, as it can under anyone. It strands
them and never removes them. Settlement makes no prediction of future
seasons.

## 6. Settlement eligibility

Someone settles only when every rule allows it. The report lists every rule
that blocks it, not only the first:

| Blocker | When |
| --- | --- |
| The world is full | residents ≥ `maxPopulation` |
| Someone arrived recently | fewer than `cooldownSteps` since the last arrival (or the world's start, or the load) |
| Someone is arriving now | an arrival is under way |
| Too cold to move house | warmth < 0.5 (winter is 0.15, autumn 0.8) |
| No valid site | no site passes all nine checks |
| No valid site by anyone awake | valid sites only on a building where nobody is awake: newcomers join a community |

All of these are `SettlementConfig`, saved with each world:

| Setting | Play | Why this value |
| --- | --- | --- |
| `maxPopulation` | 8 | The brief's first design; a setting, not a constant elsewhere |
| `cooldownSteps` | 240 | 30 s at 1×, half a season: one at a time, never a burst |
| `cellsPerResident` | 120 | The rule Play's first arrivals used; the originals need 480 together |
| `matureNear` | 12 | Twice waking's 6: a habitat that has developed |
| `minSpacing` | 3.0 | The nests' 2.4 plus a body's width: two pods never read as one |
| `maxCrowd` / `crowdRadius` | 2 / 6 | Never a third pod beside an original pair on one wall |
| `minWarmth` | 0.5 | Between autumn (0.8) and winter (0.15) |

**When it is evaluated.** Settlement is looked at when the walkable graph is
rebuilt (every 10 growth steps or an edit, at most twice a second) and when
someone finishes waking or arriving. It never runs every frame.

- When a world-wide rule already says no (cap, cooldown, arriving, winter),
  the sites aren't scored unless something shows them (the debug overlay, the
  studio). That look costs well under 0.1 ms.
- A world waiting only for a site to develop is looked at every 40 growth
  steps, or at once if someone wakes, an edit is made, or someone arrives.

That last rule came from a bug. A paused world's steps don't move, so a
throttle that waited for steps never looked again after its sleepers woke.
Separately, a world that isn't growing has no graph rebuilds at all, so the
look after a waking was added. Both were found in Play, headless.

## 7. Population growth and cooldown

The cooldown runs from the world's start, so a new world can have no settler
before step 240. A world saved before settlement has no record, and its
cooldown runs from the load, so opening an old, green world never brings
someone at once. After that, arrivals come at most one per 240 steps.

Measured on Play's world grown by every nest (Inhabitants studio, seed 7): the
first settler arrived at step 295, then 535, 775 and 1015. That is eight
residents by step 1015, about two seasons, after which the cap held through
step 4000. In that richly planted world the cooldown was the limit. In
headless Play, planted every third foot: Yarrow at step 409 and Bracken at
650. A world planted on one building settles only that building (tested): the
other has no established green.

## 8. Habitat creation

There was already a procedural habitat: the nest, a husk with a leafy hood
and a lip of ivy leaves, placed by a deterministic rule. Settlement reuses it
rather than adding a generator. A settler's habitat is a `NestRecord` with:

- `id: pod-<n>` (stable);
- `home` (its building) and `pos` (the site's seat);
- `normal` (the wall's facing);
- `kind: 'pod'`, and `seed` (the settler's seed).

It is placed by the evaluation above, so it has a valid anchor and a
validated exit. Moving town (`carryResidents`) moves a pod as it moves a
nest, keeping its kind and seed.

**Its look** (`nestMesh.ts`) is the nest in a seed's colours:

- a paler husk (`#c2a26a`) and a fresher hood (`#86a852`);
- five to seven lip leaves, by its seed.

It is the same botanical language, arrived from elsewhere. It stays after its
newcomer steps out, as a nest does.

## 9. Arrival animation

`ARRIVE_BEATS` in homes.ts, 4.8 s in all:

| Seconds | The pod | The newcomer |
| --- | --- | --- |
| 0–1.6 | drifts down from 9 units above its seat, swaying and turning less as it slows, hood closed | inside, not drawn |
| 1.6–2.1 | lands with a squash and back | inside |
| 2.1–2.6 | hood swings open on a hinge at the cup's back | inside |
| 2.6–4.8 | open | waking's last beats: peek, step onto the green, look round |

It is distinct from waking. The originals stir, stretch and perk up in a nest
that was always there; a settler's pod comes from the sky.

**What it never does.**

- **No invalid placement.** The record is made only once a site passed every
  check. The pod's descent is drawn only; the newcomer is off the graph
  (`cell` −1) and takes no room until it steps out.
- **No fake route.** Stepping out is `advanceWaking`'s motion onto the exit
  cell that `habitat` found. Then `finishWaking` puts it on the graph.
- **A safe fallback.** If the exit cell stops being walkable mid-arrival
  (withered, built over), the newcomer settles asleep in its pod. The
  ordinary waking rule brings it out when there is green to step onto.
  Nothing is lost, and nobody is stuck in a wall.
- **On load.** A world saved mid-arrival has a settler with no `awakenedAt`.
  It loads asleep in its pod and comes out the same way.

The figure at the top was captured in Play, with the arrival's clock held at
0.7, 1.45, 2.3, 3.4 and 4.4 s so that each beat could be photographed.

## 10. Integration with autonomous inhabitant behaviour

Newcomers have no AI of their own. After `finishWaking` a settler runs on:

- the same `step` (state machine and mind), A*, and `settle` bodies (each
  with its own measured body, `bodyFor`);
- the same resting, shelter, rescues, winter stranding and Journal firsts.

The only differences are its record: identity, look, nature, home, pod and
arrival. Tested: newcomers decide, walk, rest when tired and weigh shelter.
In headless Play, a newcomer (Yarrow) made the world's first crossing.

**Crowding.** Measured over four minutes with four and with eight
inhabitants on two seeds, sampled 10 times a second:

| | Pairs within 3 units | Overlapping (closer than 0.8 × their radii) | Without a route | Falls |
| --- | --- | --- | --- | --- |
| Seed 7, four | 737 | 0 | 0% | 0 |
| Seed 7, eight | 10,927 | 11 (0.1%) | 0% | 0 |
| Seed 11, four | 895 | 3 (0.3%) | 0% | 0 |
| Seed 11, eight | 5,161 | 4 (0.1%) | 0% | 0 |

Close encounters are 6–15 times as common, as expected with twice the bodies
on the same green. The spacing `settle` already does keeps them apart, so no
crowd simulation was added and collisions were not loosened.

Measuring this found a test bug. The parapet test measured every body with
the default radius (0.53). The defaults' looks are narrower (0.49), so bodies
that `settle` had correctly kept clear were counted as inside a parapet. With
each body measured by its own size, the rate is 0.34% with the four defaults
and 1.04% with eight (0.91% with the original coats). The test now measures
each body as `settle` treats it.

**Cost.** Population update per frame at 30 fps in Node, growth held:

| Inhabitants | Median | 95th percentile |
| --- | --- | --- |
| Four | 0.13 ms | 0.25 ms |
| Eight | 0.21 ms | 0.45 ms |

A settlement look with every site scored was 12 ms on a grown world: 4.1 ms
finding the sites and 6.3 ms on habitat checks. It is now 3.3 ms, because
sites are cached on the building's revision and sites already failing spacing
or crowding are not read further.

**Seeing them.** When a newcomer is out, Play says "A new neighbour! Fern has
found a home in your world." with a **Look** button that glides the camera to
them. It is a toast, never a card that stops the game. It is said once: the
Journal keys the event by the resident's number, and a reopened world records
it quietly.

**Customising them.** The Journal's inhabitant book lists everyone; newcomers
are tagged "new" and show when and where they arrived. **Rename or restyle**
opens Creature Design's own controls (`LookControls.tsx`, shared with the
page) on that resident's record. Edits apply live: the agent is re-dressed,
its body re-measured and the world marked unsaved. **Restore** puts back the
look it began this world with (`firstLook`, a settler's generated look). That
is kept apart from the player's changes, so restoring is always possible.

![The World Journal's inhabitant book in Play: Moss, Lichen, Bark and Blossom, then Yarrow, Bracken, Primrose and Pebble tagged new; Yarrow's page saying it arrived in Spring, Year 1, in a seed pod on the east building, that it is curious and travelling, and the Rename or restyle panel open with the name, colour swatches, blush and eye sliders](../images/settlement-journal.png)

**Creature Design** keeps its job. Moss, Lichen, Blossom and Bark are marked as
the originals, which every new world begins with. They can't be deleted;
"Start over as" restores one. The other designs marked *In the game* are worn
by newcomers first, under their own names, before any look is generated.
See [creature-design.md](creature-design.md#in-the-game).

## 11. Persistence and deterministic generation

Saved with each world (`worldState.ts`):

- **every resident:** number, home, nest or pod (`kind`, `seed`), name,
  `origin`, look, `firstLook`, traits and `awakenedAt`;
- **a settler's arrival:** step, season, year, seed, `generator` version, the
  look it came with, and `via`;
- **settlement:** config and `since`.

Everything is checked field by field on load. A damaged look is repaired, and
a nature out of range is dropped and derived again.

**Nothing is regenerated on load.** The look, name and nature are read back,
never drawn again. The seed is `settlerSeed(world, number, step)`, and the
same seed with the same residents gives the same newcomer (tested).
`GENERATOR_VERSION` is saved with each settler, so a later change to the
grammar leaves earlier settlers as they were made.

**Older worlds.** A world saved with four residents and none of these fields
loads with four. Their names and natures come from the seed as before, and
the cooldown runs from the load. Nobody is added to a saved world except by
the ordinary rules, later.

**The Journal** records `inhabitant_settled` once per settler, keyed
`inh:<number>:settled`. The key uses the number, so renaming doesn't make it
new. The event carries the name at arrival, home, pod id (`nest`), step,
season and year. The world's first arrival is `first-settlement`, a milestone
that can be offered as a postcard ("Someone new has moved in!") under the
postcard cooldown; later arrivals are not. Reopening a world records its
settlers quietly: no notice, no postcard.

## 12. Debugging and experiments

**In Play, Debug → Inhabitants → Settlement sites** colours every site by
verdict:

- best: cyan, with a line to its exit and its 6-unit crowd radius;
- valid: green;
- not enough green: yellow;
- nowhere to step out: red;
- too close, crowded, or no room on its green: lilac.

Pods are ringed pink. A label gives the population, the cooldown and every
blocker, and another gives the best site's score. The panel's **Population &
settlement** section lists:

- the count by building and who is awake;
- what blocks settlement now, and the cooldown left;
- the rules in force;
- the sites by building, and how many fail at each check first;
- the best site's score broken into its parts, and its region's size,
  capacity and residents;
- how long the look took.

The debug history logs each settlement with its site's score.

![Play with Debug open: the Settlement sites overlay ringing sites along the buildings' walls, the best site's cyan crowd radius on the east building, the label 'best site · score 1.81 · 287 mature', and the panel's Inhabitants section with Settlement sites ticked and Population & settlement reading 8 of 8](../images/settlement-debug.jpg)

**In the Inhabitants studio, the Settlement plate** runs Play's world with
Play's population and rules. Every site is scored and drawn ("Sites"
overlay). Its controls:

- the world seed (− / +, reproducible);
- **Plant by** the west building, the east building, or both;
- sliders for the cap (4–12), the cooldown (0–600), green per resident
  (40–300), established green (0–30), crowding (1–5) and spacing (2.4–6),
  each marked where it is Play's value.

Below, it shows the verdict now and a roster: each resident's colour, name,
crown, temper, home, state, and whether they are an original or when they
came and how. It changes only the scene's own game, never a saved world.

![The Inhabitants studio's Settlement plate: Play's two buildings with settlement sites ringed, and below, the controls (world seed, plant by west, east or both, and sliders for population cap, cooldown, green per resident, established green, crowding and spacing), the verdict, and a roster: the four originals, and Rowan, generated, arriving at step 241 on the west building while the panel says someone arrived recently](../images/settlement-studio.png)

## 13. Tests and known limitations

`tests/settlement.test.ts`, 20 tests on Play's own world and population:

- **Initial state:** every new world (seeds 1–20) begins with exactly Moss,
  Lichen, Blossom and Bark, two to a building, asleep, with their designs and
  natures; the player's versions are used; waking still works.
- **Generation:** deterministic; 30 seeds give ≥ 28 coats, ≥ 5 crowns and
  ≥ 15 names, all within range, never an original's name; the most distinct
  candidate is kept; names never repeat, past the list included; player
  designs are worn first.
- **Settlement:**
  - an unplanted world attracts nobody;
  - a grown world attracts newcomers one at a time, ≥ 240 steps apart, never
    past the cap, with unique numbers and names;
  - a smaller cap and longer cooldown are kept;
  - pods are on their home's wall, open, ≥ 3.0 from every nest;
  - planting one building settles that building;
  - winter blocks settlement and deletes nobody;
  - a waiting world looks again when someone wakes, with no steps passing.
- **Gameplay:** arrivals are awake on walkable cells with their own bodies,
  decide and walk; a tired one rests, and shelter is weighed.
- **Persistence:** save and load restore everything, edits included, with
  nobody regenerated; a reopened world records settlements quietly and never
  twice; a four-inhabitant world from before loads as it was and gets nobody
  at once.
- **Rendering and customising:** eight models and eight pods drawn; an edit
  changes only the one meant.

The full suite: 237 passing. Checked in headless Chrome:
- Play with four asleep and with eight;
- an arrival at each beat, and the notice and its Look button;
- the debug overlay and panel;
- the Journal's customise panel;
- the studio plate.

**Limitations, as built:**

- **Body shape doesn't vary.** The brief's "small proportion variations",
  "eye expression" and blush size and position aren't parameters of the
  game's model or of Creature Design. Diversity is colour, crown, eyes and
  blush strength and colour.
- **Personality-driven motion** is the mind's: curiosity and caution change
  what an inhabitant does, not how its animations look. Sociability is stored
  and unused.
- **Sites are wall cells on the homes.** Settlers don't settle on the player's
  own blocks, roofs or living structures. Their home is always one of the two
  home buildings, and they may walk anywhere the graph reaches.
- **Notices are said in Play only.** The Lab settles too, but says nothing.
- **The studio's experiments are interactive**, not a batch: no sweep tables
  were generated from it.

**Future ideas, not built:** settling on roofs and living structures; social
behaviour that reads sociability (visiting, gathering); a newcomer arriving on
foot over a bridge from outside the town; moving house when a home's green is
lost.
