# Inhabitants

Jessica Hsiao · Procedural World Building

*The little lives of Wildform: small creatures that live on the green, walk
what the plants have grown, and discover new paths as living structures
emerge — in Play and the Lab, and in a studio of their own.*

**Project → Inhabitants** is the studio: a portrait of the creature, six test
scenes, five rescue experiments, a live inspector of what each one wants and why, its state machine
drawn from the code, and experiments with the weather, its nature and its
needs. In **Play** and the
**Lab** they live in the world itself, and **Show Inhabitants** hides them.

## Contents

- [The premise: they live on the green](#the-premise-they-live-on-the-green)
- [Navigation](#navigation)
- [Behavior](#behavior)
  - [In plain words](#in-plain-words)
  - [Two layers: what it wants, how it goes about it](#two-layers-what-it-wants-how-it-goes-about-it)
  - [Needs and nature](#needs-and-nature)
  - [Choosing a goal](#choosing-a-goal)
  - [What a place offers](#what-a-place-offers)
  - [The state machine](#the-state-machine)
  - [Seasons and weather](#seasons-and-weather)
  - [Not saved, but the same characters](#not-saved-but-the-same-characters)
- [Appearance](#appearance)
- [In Play and the Lab](#in-play-and-the-lab)
- [The studio](#the-studio)
- [Room for a body](#room-for-a-body)
- [Player-Assisted Rescue and Ground Vegetation](#player-assisted-rescue-and-ground-vegetation)
- [Code](#code)
- [Measured](#measured)
- [Limitations](#limitations)
- [Not built yet](#not-built-yet)

## The premise: they live on the green

There was no inhabitant system before this; it was designed from scratch,
small on purpose, so it could be shared by every page.

An inhabitant walks only where something grows, or on mature living
architecture. Bare wall, glass and the open lawn are off-limits. That one
rule is what makes them worth having: what an inhabitant can reach is the
plants' doing. Two buildings are separate worlds to it until growth or a
structure joins them; a bridge maturing opens a route it will go and
discover; winter's withering can strand one where it stood. They make the
consequences of growth visible without a number on screen.

## Navigation

`src/inhabitants/nav.ts`. The walkable graph is the plants' own: the cells
of the building — walls, roofs, and the decks, rims and supports of living
architecture — joined by the one neighbour table the growth uses
(`green/building.ts`), stitched across roofs and structure patches
(`build/surfaces.ts`). A cell is walkable if:

- it has plant growth and doesn't face down (no walking upside down under a
  soffit), or
- it belongs to a mature living structure and isn't its underside.

Connected walkable cells form **regions** (a flood fill over the neighbour
table); a route never leaves its region. Routes are A* by distance. Each
region records the buildings (town masses) and structures it touches, which
is how an inhabitant notices a new structure. Cells are a quarter-unit
across, twelve to a storey, so routes are fine-grained.

The graph is a snapshot: it is rebuilt as the world changes — when the
building is rebuilt (a block placed, a structure maturing) and as growth
spreads or withers — and inhabitants find their cells again by position.

## Behavior

### In plain words

*The idea first; the exact rules and numbers follow in the sections below.*

**Two questions.** Every inhabitant is always answering two:

1. **What do I want?** — its **goal**: explore, rest, seek shelter or observe.
   It picks one by scoring all four. (The studio's *What it wants* bars.)
2. **What am I doing right now?** — its **state**: idle, travelling,
   resting… (The boxes in the studio's state graph.)

A goal is the plan; a state is the current step of the plan. One goal passes
through several states. Getting out of the rain:

| | State | What's happening |
| --- | --- | --- |
| 1 | Idle | It stands and thinks. It's raining, so it picks the goal *seek shelter*. |
| 2 | Travelling | It walks to the canopy. |
| 3 | Resting | It arrives and stays put under it. |
| 4 | Idle | The rain stops; it decides what to do next. |

Every plan starts and ends at **Idle**.

**Reading the state graph.**
- **Boxes** are the states it can be in; the green one is where it is now.
- **Arrows** are the allowed ways to move from one state to another — no
  arrow, no direct jump.
- **The gold arrow** is the move it just made.
- **Click a box** to read what it means, what leads into it, and what leads
  out.
- **"Any state"** (dashed) is a shortcut for things that can happen whatever
  it's doing — the plants under it wither, say, and it's *Stranded*. Rather
  than an arrow from every box, those arrows come from "any state".

The states fall into four groups, and the whole graph is really
**think → walk → stay → think again**:

| Group | States | |
| --- | --- | --- |
| Thinking | Idle | standing still, deciding |
| Walking somewhere | Exploring, Discovering, Travelling | somewhere unfamiliar; to a new structure; to a chosen spot to rest, shelter or look out |
| Staying put | Resting, Observing | until its energy is back, or the weather clears; looking round from up high |
| Something went wrong | No route, Stranded | it can't reach where it wanted; the plants under it died, or it fell onto bare lawn |
| After a fall | Recovering, Planting, Waiting for growth | getting up; putting in the plant it was given; waiting for it to grow ([rescue](#player-assisted-rescue-and-ground-vegetation)) |

**How it picks a goal.** Whenever it's at Idle, it gives each of the four
goals a score — a few reasons for and against, added up — and picks the
highest.

| Goal | Pushes it up | Pulls it down |
| --- | --- | --- |
| Explore | feeling curious; a curious nature; something new nearby, especially a structure it hasn't seen | a cautious nature; tiredness; discomfort; bad weather or cold out there |
| Rest | tiredness; a cautious nature (a little); a comfortable spot nearby | — |
| Seek shelter | somewhere reachable feels much better than here (under a canopy in the rain); discomfort | the shelter being far |
| Observe | a good high lookout nearby (a balcony, a roof); a little curiosity | tiredness; discomfort; bad weather out there |

Two examples, the same inhabitant:
- **Rested, curious, a sunny spring day, a new bridge just matured nearby.**
  Explore scores high (curious, and something new in reach); Rest near zero
  (not tired); Seek shelter isn't possible (it's comfortable already); Observe
  middling (there's a balcony). It explores — and walks to the bridge.
- **Tired, in a downpour.** Explore drops (tired, and wet out there), Rest
  rises, and Seek shelter jumps (under the canopy is much drier). It seeks
  shelter.

What feeds the scores:
- **Needs, which change as it lives.** *Energy* falls while it walks and comes
  back while it rests. *Comfort* follows the place it stands — rain, cold and
  sun lower it, cover overhead raises it. *Curiosity* builds while it stays in
  one place, and new places use it up.
- **Nature, which never changes.** Each is born more or less *curious* and more
  or less *cautious*, so the same situation sends a curious one exploring and
  a cautious one to places it knows.
- **Only places it can actually reach.** It only considers places it can walk
  to over the plants. With no shelter in reach, *Seek shelter* is greyed out
  with the reason — never chosen and then failed.

**It doesn't flip-flop.** Once it has a goal it sticks with it: it looks again
every 1.5 seconds, but changes course only if something else is clearly better
(by 0.25), or it's exhausted (energy under 0.1 while exploring). And the goal
it has just finished is a little less appealing straight away, so it doesn't
do the same thing over and over.

**Seeing it happen.** On the Inhabitants page, click a goal under *What it
wants* to see exactly these reasons with their numbers; under *Try it*, change
its energy or curiosity, or make it rain, and watch the choice change.

### Two layers: what it wants, how it goes about it

`src/inhabitants/mind.ts` and `agent.ts`. They used to wander at random and
walk over to anything new. Now each has reasons:

    perception → needs + nature → goal (mind.ts) → state machine (agent.ts) → route (nav.ts) → walking

- **What it wants** — a *goal*: explore, rest, seek shelter or observe —
  chosen by a small utility system from its needs, its nature and the weather,
  over places it can actually reach.
- **How it goes about it** — a *state*: idle, exploring, travelling,
  resting… The state machine carries a goal out; one goal passes through
  several states (seek shelter: idle → travelling → resting).
- **Whether it can** — the navigation graph, unchanged: A* within a region,
  only where plants grow or on mature structures. A goal never overrides it.

### Needs and nature

**Needs** (0–1) change as it lives:

| Need | Falls | Rises |
| --- | --- | --- |
| Energy | 0.011 a second walking (a minute of walking tires it), half as much again in the cold; 0.0015 standing | 0.045 a second resting, a little less if uncomfortable — about twenty seconds back from tired |
| Comfort | — | follows how the place it stands feels, at 0.2 a second (below) |
| Curiosity | 0.12 on getting somewhere it explored, 0.35 on reaching a structure it hadn't seen, 0.03 for each new neighbourhood, a little while looking round | 0.006 a second otherwise, faster for a curious nature |

**Nature** (0–1) never changes: how *curious* it is, how *cautious*, and how
*sociable* — kept for later; nothing reads it, and nothing pretends to.

**Familiarity**: it counts its visits to 3-unit neighbourhoods; four visits
and a place is familiar. A cautious nature prefers the familiar and the near.

### Choosing a goal

`decide` scores the four goals over about thirty candidate places in its own
region — a random spread, one cell of each structure there, and where it
stands — by straight-line distance; only the winner is routed (falling back
to the next best if the graph has no way there). Each score is a sum of
named factors, which the studio shows:

| Goal | Up | Down | Only if |
| --- | --- | --- | --- |
| Explore | curiosity; a curious nature; something new in reach (an unseen structure above all), weighted by nature | caution; tiredness; discomfort; the weather out there; the cold | somewhere else in its region |
| Rest | tiredness; a cautious nature; a good spot in reach | — | — |
| Seek shelter | how much better somewhere reachable feels than here; discomfort; less if far | — | somewhere at least 0.12 more comfortable |
| Observe | a lookout in reach (less if it knows it well); a little curiosity | tiredness; discomfort; the weather out there | a lookout worth 0.35 |

An unavailable goal isn't scored, and the studio says why ("nowhere reachable
is more comfortable").

**It sticks to what it chose.** A goal is chosen when it is idle. While it
carries one out, the goal gets a small bonus (0.08) against near-equals, and
it looks again only every 1.5 s — and then changes course only if a rival is
better by 0.25, it has rested at least 4 s, or it's exhausted (energy under
0.1 while exploring). Choosing afresh, the goal it has just finished is a
little less appealing (−0.15), for variety.

How strongly a structure it hasn't seen draws it depends on its nature, both
in the score and in ranking places (0.3 + 1.2 × curious − 0.6 × cautious):
weighted only in the score, a cautious one still picked an unseen bridge as
the most novel place, and reached it as soon as a curious one.

Five things found by watching, not planned:
- *A balanced inhabitant looked out from the same balcony 69% of the time and
  never explored.* Looking round satisfied curiosity (−0.03 a second), so it
  never built up; and the goal it had just finished kept the "already doing
  it" bonus. Now looking round satisfies little (−0.01), a well-known lookout
  palls, and the bonus applies only while a goal is under way.
- *Sheltering, it walked straight back out into the rain.* Under cover its
  comfort is high, so exploring looked fine and shelter looked pointless. Now
  exploring and observing count the weather out there, sheltering lasts until
  the weather clears, and staying sheltered is worth how much worse it would
  be in the open.
- *One sheltered a step short of the canopy, in the rain:* "near enough" to
  the chosen place counted as there. Now only the chosen cell does.
- *In Play's autumn, five of six sheltered all season.* Rain counted from 0.45,
  so autumn's 0.72 felt like 85% of a downpour, and sheltering lasted until it
  cleared. Now rain counts from 0.6 (autumn's is a third of a downpour), and
  sheltering palls after half a minute or so, so a curious one goes out.
- *Winter had the most exploring of the year* in a world with nothing covered
  in reach: shelter wasn't possible, and nothing else held them back. Now cold
  weighs against exploring, and walking in it tires them faster.

### What a place offers

From the world's own data, not a new simulation:

- **Cover** — a horizontal surface (a roof, a deck, a structure's underside)
  0.8–10 units above, within 0.55 units of the point just in front of the cell
  (for a wall, 0.6 out from it: a wall is covered only by something
  projecting over it, an eave, a canopy, a bridge). A first version looked in
  1.2-unit grid squares and counted every wall as covered by its own roof —
  70% of walkable cells. Now a plain building's walls come out 0% covered, and
  the covered cells are under canopies, decks and pods.
- **Sun** — the growth model's own sunlight field, shadows included.
- **Height** — a lookout is 1.5–9 units up, open to the sky.
- **Comfort** = 1 − 0.55 × rain × exposure − 0.4 × cold × exposure −
  0.3 × summer heat × sun, where rain and cold come from the game's weather
  (below) and exposure falls with cover.
- **What living architecture is for** — a design intention by kind, applied
  only to cells the graph says are walkable (an underside never is):

  | Kind | Offers |
  | --- | --- |
  | Hanging pod | enclosure (+0.3 shelter — its hoops close round you), somewhere to settle |
  | Terrace | somewhere to settle |
  | Balcony | a lookout (+0.2), somewhere to settle |
  | Bridge, suspended walkway | passage: new ground beyond (+0.15 to exploring) |
  | Canopy | measured cover; somewhere to settle |

  Scaffolds and root columns are walked like any structure; their vertical
  climb is in the graph, nothing more is claimed of them.

### The state machine

`TRANSITIONS` in `agent.ts` is the machine: every change of state goes
through `enter`, which checks it against the table and counts any that isn't
there (the tests require none, after every scenario they run). The studio's
graph is drawn from the same table, so it can't drift from the code.

| State | Means |
| --- | --- |
| Idle | standing still, deciding: every goal starts here |
| Exploring | walking somewhere unfamiliar |
| Discovering | walking to a structure it hasn't seen |
| Travelling | walking to a chosen place — to rest, shelter, look out — or where it was sent |
| Resting | staying put while energy, or comfort, comes back |
| Observing | standing at a lookout, looking round (4–7 s) |
| No route | sent somewhere it can't reach |
| Stranded | nothing walkable underfoot or near: the growth under it withered, or it fell onto bare lawn |
| Recovering | getting up after a landing (1.6 s) |
| Planting | putting the plant it was given into the lawn (1.8 s) |
| Waiting for growth | by its plant while it grows toward the building |

The last three, and the *Return* goal, are the rescue's — see
[E. State machine](#e-state-machine). Resting and observing are new; the rest are the old machine's. Discovering is
now a decision — a curious inhabitant goes to see a new structure, a cautious
one may not — where before every inhabitant broke off whatever it was doing.
*Crossing* is still a fact read off where it stands, not a state.

### Seasons and weather

Nothing seasonal is scripted: the inhabitants read what the game already
has, and the goals follow.

- **Rain** — `game.env.rain`; it starts to matter at 0.6 and is full at 0.95
  (spring's 0.55 is dry to them, autumn's 0.72 a third of a downpour).
- **Cold** — `game.warmth`, 1 in spring and summer, 0.15 in winter.
- **Summer heat** — the seasons' summer weight, in Play only (the Lab's
  weather holds): sun becomes something to get out of.

So in autumn's rain and winter's cold, cover is worth more and going out
worth less; in summer a shaded pod is; and in winter, as growth withers,
routes go — they replan, give up or strand, as before. Measured on a grown
Play world (a tower between the two buildings, both planted, 1,800 steps),
six inhabitants, 150 s a season, by share of their time:

| Season | Explore | Observe | Rest | Seek shelter |
| --- | --- | --- | --- | --- |
| Spring | 53% | 32% | 14% | — |
| Summer | 38% | 29% | 21% | 13% (out of the sun, in the pod) |
| Autumn | 38% | 29% | 32% | 1% |
| Winter | 14% | 5% | 82% | — |

Winter's routes don't wither in that measurement (the world was held still);
in Play they do, and exploring falls further.

### Not saved, but the same characters

Inhabitants still aren't saved — nor where they stood — so saving their
needs alone would resume nothing coherent. Instead each one's **nature** is
seeded by the world's seed and its number, not the load: a reloaded world has
the same characters in it, with fresh needs (tested). The save format is
unchanged, so every older world loads as before.

## Appearance

`src/inhabitants/inhabitantMesh.ts`. A small round creature: a soft egg of a
body in its coat colour, a paler belly, dark eyes with a glint, rosy cheeks,
stubby feet, and a sprout from its head — the game's own ivy leaf — so it
reads as something that belongs to the plants. A handful of simple shapes
keeps it legible at the game's distance.

It was first a sixth of a storey tall, and in the game it was a speck lost
among the ivy, whose leaves stand further off a wall than it did. It is now
1.1 units — a third of a storey — and stands 0.3 units off the surface,
clear of the leaves. On a wall its "up" is the wall's outward direction, so
it hugs the surface like a gecko.

Four coats — Moss, Lichen, Blossom, Bark — tell them apart; all behave
alike. Four animations, chosen by behavior: a breathing **idle** with blinks
and glances; a bobbing **walk** with stepping feet and a swinging leaf; a
quicker, perkier walk when **discovering**; a **puzzled** head-tilt and
drooping leaf with no route, or stranded.

## In Play and the Lab

`src/inhabitants/population.ts`, through an optional `inhabitants` prop on
`BuildViewport`:

- **They arrive with the green:** one for every 120 walkable cells, up to six,
  each on a random cell of a region of at least 30 cells, the emptiest region
  first. None leave.
- **They follow the world:** the graph is rebuilt every 10 growth steps (at
  most twice a second) and whenever the building is.
- **They only read the game.** Nothing about them is saved; a loaded or new
  world gets new inhabitants (`game.epoch`) — with the same natures, which come
  from the world's seed and their number, but fresh needs and new places.
- **They are remembered.** Each has a name in the World Journal — from a list
  of 24 shuffled by the world's seed, so the same in a reloaded world — and a
  memory book of its firsts: each kind of structure walked onto, a crossing to
  another building, a rescue. They are read from where it stands on the
  walkable graph, never from its state machine's moment-to-moment states. See
  [journal.md](journal.md#f-inhabitant-memories).
- **Show Inhabitants** — in Play's Worlds menu, and a checkbox under the
  Lab's Growth controls — hides the models only: the inhabitants carry on
  walking underneath, and reappear where they have got to. It is a display
  preference kept in the browser (`localStorage`), shared by Play and the
  Lab, and never counted as a change, so it never marks a world unsaved.
- **In plain words — when and where one appears:**
  - *When.* They live only on walkable green — plants on walls and roofs, or
    a mature structure; never bare wall or the lawn. The game wants one for
    every 120 walkable cells, up to six, and checks each time it rebuilds its
    map of where they can walk (every 10 growth steps, or at once when
    something is built or a structure matures; at most twice a second). So a
    freshly planted world has none; as the plants spread, the first appears at
    120 walkable cells, the second at 240. They arrive with growth, never on a
    timer.
  - *Where.* Green that connects is one region (each building covered in
    plants is its own until a bridge joins them). A new one goes only to a
    region of at least 30 cells — never a scrap — and to the one with fewest
    inhabitants so far, the biggest among equals: two green buildings each get
    one before either gets a second. The cell in it is chosen from the world's
    seed, so it's repeatable. It already knows the structures in its region;
    what joins later is a discovery.
  - *How.* It appears on that cell, standing on the green, at Idle — no
    arrival animation yet.
  - *Never.* None leave or die: if the plants under one wither it is
    *Stranded* and waits. The count never goes down when the green shrinks.
- While they're alive the scene keeps drawing — at 30 frames a second when
  shown, 8 while hidden — since they move with the game paused.

## The studio

`src/inhabitants/InhabitantsPage.tsx`, `StudioViewport.tsx`, `scenarios.ts`.
The Architecture page's layout, warmer: Fredoka names, rounder plates.

- **Portrait:** one inhabitant on a plinth, to orbit and zoom; every coat and
  every animation.
- **Six scenes** and **five rescue experiments**
  ([I](#i-on-the-inhabitants-page)), each a real Build game set up from a recipe in the
  Architecture page's form — through the same `recipeGame` — and grown:

  | Scene | What it tests |
  | --- | --- |
  | Exploring | one building grown over: two inhabitants wander, rest, wander |
  | No way across | two buildings grown over by Climbers alone — no meeting, no structure; send one across and it has no route |
  | Joined by a bridge | the three-column bridge, mature: its deck is walkable, they cross |
  | A bridge forms | the two-column bridge before it forms; growth runs at 15 steps a second, the bridge matures at step 360, and their regions merge |
  | Shelter from rain | the low canopy in a downpour: under it is drier — who goes there, and when do they leave |
  | Winter dieback | a grown tower whose growth runs on at winter's warmth: routes wither under them |

- **Controls:** play/pause, reset the scene, pick an inhabitant, **Decides for
  itself** on or off, **Follow** (the camera stays close on the selected one
  — they're Play-sized, small in a whole scene), reset the view. **Click the
  scene to send** the selected inhabitant there: it goes, or says why it
  can't.
- **The inspector** reads the agent: its behavior and why; where it stands
  (which building, or which structure it's crossing); its destination;
  whether there is a route and how many cells remain; its speed; its region's
  size, buildings and structures. *Technical details* fold out the cell, the
  position, the time in its behavior, the structures it knows, distance
  walked and replans, and the graph's size and rebuilds.
- **What it wants and what it's doing**, side by side: its goal and the
  reason, its state and where it's going — the distinction the page is built
  round. Then its needs (bars that move) against its nature (that don't).
  ![The studio's lower band in rescue experiment A: the state machine drawn from the code, with its recovery row — Recovering, Planting, Waiting for growth — Travelling current and the move from Waiting for growth highlighted; the recent history from landing on the lawn through planting to the Return goal; beside it the goal scores, and the experiment controls for season, downpour, nature and needs](../images/inhabitants-mind.png)

- **How it goes about it:** the state machine, drawn from `TRANSITIONS`. Its
  current state is filled, the transition it last made flashes, and picking a
  state reads out what it means, how it's entered and left, and which goals
  lead to it. Under it, **Lately**: its recent goals and changes of state, as
  recorded (a repeat of the last entry isn't logged again).
- **What it wants:** each goal's score as it last weighed them — the real
  decision it acted on, or its 1.5-second check while busy, not a fresh
  calculation (that would draw on its random stream and change what it does).
  The chosen goal is marked; an impossible one says why instead of showing a
  score; picking one lists its factors. When it would now choose something
  else but is keeping to its goal, it says so.
- **Try it:** the season and a downpour (this scene's own game: a winter
  scene's growth really withers), the selected one's nature (its own, curious,
  balanced, cautious), and its energy and curiosity. Comfort isn't set by hand:
  it follows the place.
- **Overlays, off by default:** labels naming each one's behavior; the
  selected one's route and destination (red when it has no route); and the
  walkable cells, green where it can reach and red where it can't.

Each scene's game is its own, made fresh on every reset and never saved, and
the studio ignores Show Inhabitants: nothing done here reaches a player's
worlds or settings.

## Room for a body

`src/inhabitants/space.ts`. An inhabitant is a point on a cell — its route,
its choices and the graph are all about cells — and the model is drawn round
that point. Nothing knew how big the model is. In **Joined by a bridge** the
two stood inside each other on the deck, and heads went through walls.

**Measured first**, on the studio's own scenes, two minutes each, a sample
every half second: the body as a capsule standing on its surface, every
surface point of the building inside it counted (below its knees, a surface
facing its own way is floor).

| Scene | Two bodies overlapping | A body > 5 cm into the building (> half its width) |
| --- | --- | --- |
| Joined by a bridge | 29.6% → **4.6%** | 6.5% (4.0%) → **3.8% (2.3%)** |
| Exploring | 13.3% → **2.5%** | 6.0% (3.1%) → **1.3% (0.6%)** |
| A bridge forms | 15.0% → **0.0%** | 4.2% (2.3%) → **0.2% (0.2%)** |
| Shelter from rain | 0.0% → 0.3% | 34.9% (34.0%) → **0.1% (0.1%)** |
| Winter dieback | 1.3% → 0.4% | 33.8% (0.8%) → **0.4% (0.1%)** |

**The causes:** no personal space at all — both ranked the same lookout or
resting place best and walked to it; a body drawn round a point with no
thought for the wall beside it, the deck rising ahead or an inside corner; and
cover counted from 0.8 units overhead, so in rain they sheltered under decks at
half their height and stood through them.

**The body is the model's own**, measured, never assumed: `measureBody` takes
the model's bounds over the poses it spends its time in — idle, walking,
discovering — so a new model, of any shape, brings its own room (the brief
poses, puzzled and planting, reach further; a body the size of a bow would
keep them a body-width too far apart all the time). Today: radius 0.53, height
1.78. A test keeps the default the code starts with in step with the model.

**Three uses:**

- **Personal space** (`settle`, every frame, after they've moved): bodies
  closer than two radii are pushed apart along their surfaces, half each;
  surface points inside a body push it out (the deepest point in each
  direction, not the sum). The result is an **offset** on where it is drawn,
  eased in (14 a second) and relaxed back toward its cell (1.2 a second) only
  when it touches nothing — never more than 1.7 radii, and never where the
  shifted spot has no walkable cell under it (no stepping off a deck's edge
  to make room). Its cells, route and choices are untouched.
- **Places to stay** — rest, shelter, look out — skip cells where something
  overhead is lower than the body (`fits`), and a spot another is at or
  heading to costs 0.3 (`taken`): enough that a free one nearby wins.
- **Cover** counts only above the body's top (lift + height, 2.08).

**What didn't work, measured:**

- *Headroom as a walkable rule.* It cut the bridge off: its rails are surfaces
  above the deck, so 100 cells failed, and the inhabitants' building became a
  39-cell island; they never moved. It decides where to stay instead.
- *Relaxing while in contact.* Pulled back toward its cell against the push,
  a body settled into what pushed it: two side by side 0.95 apart for a body
  1.06 across, and one resting on a roof with its head in the wall beside it
  for a whole winter (232 of 235 samples). Contact now holds the shift.
- *Two on one spot apart along a fixed world axis* ran across the narrow
  bridge, into its rails. Now along the way it faces — on a deck, along the
  deck.
- *A deck rising ahead counted as a wall* pushed two on the bridge back
  together (0.77 apart). Below the knee, a surface facing its own way is floor.
- *A shift cap of 1.2 radii* left one on a sloped roof against a taller wall
  0.23 in it — its up tilted with the slope, so its head leaned in. 1.7.

**From a wall onto a bridge.** Walking up a wall to a bridge above, one would
sink into the building and come out on top of the deck. A bridge's support and
root plate are surfaces like any other — laid round with cells on **every
side**, including the side pressed against the wall, and some inside it where
the root goes into the building. Those cells are the bridge's join to the wall:
the nearest cells to the wall are the face against it, so that is where it is
stitched (`appendSurfaces`, within 0.45). Walkable, as every surface of a mature
structure is but its underside, one stood on them with its up pointing *into*
the wall. Measured (a sample every 0.05 s, two minutes; the body's middle inside
a block or a structure's slab):

| Scene | Before | After |
| --- | --- | --- |
| Joined by a bridge | 139 of 4,800 | **3** |
| Exploring | 55 of 4,800 | 2 |
| Shelter from rain | 107 of 7,200 | **0** |
| A bridge forms | 0 of 4,800 | 6 (walking a wall under a deck) |
| Winter dieback | 0 of 7,200 | 0 |

The fix is two parts, neither of which changes where they can go (the
numbers are after both, and after the turning fix below):

- **It keeps to the side it's on** (`facing` in `agent.ts`). Thin parts have
  cells on both sides, so a step can be to a cell facing the opposite way. If
  the next cell's normal would turn its up more than 120°, it stands on that
  cell's other side. A real corner — a wall to a deck, a deck over its rim — is
  90°, and turns as before.
- **Out of any solid, the shortest way.** `settle` checks the body's feet,
  middle and head against the solids themselves (blocks and structures' slabs —
  prisms, so exactly) and moves it out — over the top, under, or past the
  nearest side — eased, held while it would be inside without it, at most 1.5
  units. For the cells with a solid on *both* sides (26 in the bridge scene: a
  root inside the wall, wall cells behind a deck's root), reversing can't help;
  this does.

**Turning over.** A first version reversed each pressed cell's up in advance.
Pressed was tested cell by cell, so on one plate some cells were reversed and
their neighbours weren't, and a step between them turned the up 150–180°. The
up is a blend of the two cells' normals, and halfway between opposite normals
that blend is nearly nothing (measured 0.03). Its direction jumped, and the
body swung over through the bridge: 97 samples mid-flip in two minutes, and the
structure inside more than half the body's width in 60. Keeping to its side
instead: no flips, 8. A test holds both.

Two more ideas were measured and **not kept**, because each reshuffled where
they go without a net gain (five-minute runs of three scenes; samples with the
structure inside more than half the body's width):

| | Bridge | Exploring | A bridge forms | All |
| --- | --- | --- | --- | --- |
| Keeping to its side (kept) | 18 | 52 | 27 | **97** |
| … and tight cells cost a route 4× | 27 | 100 | 7 | 134 |
| … and destinations must be clear all round | 55 | 25 | 29 | 109 |

**What didn't work:** taking pressed cells out of the graph. It was the cure the
measurement suggested — and it cut the bridge from the building: those cells
were the only stitch between wall and bridge, and at the far end the root plate,
lying on the wall, was the only way onto the other building (its nearest growth
1.43 away). Joining the cells round a pressed group directly (steps of up to
0.6) put one end back but not the other. A test now holds both: under 1% inside
a solid, and the bridge's region still with both buildings in it.

**Standing on what's there.** From the side, the Spreader floated over the
bridge's deck and the creatures walked on air above it. The bridge's cells were
right — 0.03 over the deck as drawn, as meant. The gaps were two fixed numbers
meant for walls:

- **Leaves** sat 0.08–0.11 off every surface, "far enough to clear a ledge".
  That is what walls with string courses and frames need; a deck, a flat roof,
  a rescue's lawn has nothing to clear.
- **Creatures** stood a fixed 0.3 off every cell, "clear of the leaves" —
  whatever grew there, or nothing.

Measured against the deck as drawn (rays cast down onto the bridge's mesh):

| Over the bridge's deck | Before | After |
| --- | --- | --- |
| A leaf's lowest point | 0.148 | **0.050** (0.03 of it the cell's own lift) |
| A leaf's top | 0.207 | 0.108 |
| A creature's feet, on leaves | 0.33 | **0.097** — just under the leaves' tops: in the mat, not over it |

Now **leaves keep their clearance only where there is relief** — a ledge or a
frame on the cell or straight above or below it — and elsewhere sit a hair off
the surface (`wildform/leafPlacement.ts`, shared by the drawing and the
inhabitants so the two agree). **Feet rest on the top of what grows** on the
cell (its layers and a leaf's body), or on the bare surface, blended between
cells as it walks and eased, so new growth lifts it rather than pops it. Side-on
captures of the deck, a wall with a ledge and a flat roof, before and after,
showed the gap gone and no leaf through a ledge; Play, close and from its usual
distance, showed no flicker where leaves now sit 0.01 off a wall. Only the
drawing changed — the growth, and the game, are as they were.

**What remains** in Joined by a bridge: passing each other on the move (the
offset eases in, it doesn't anticipate), and two at its one narrow lookout. The
test holds both under a margin (`tests/space.test.ts`). It is a soft,
kinematic answer — no momentum, no bumping — and a step toward the physical
bodies proposed for collisions with character, not a replacement for them.

## Player-Assisted Rescue and Ground Vegetation

*An inhabitant that lands on bare lawn can't walk home. The player can give it
a plant: a Spreader grows across the lawn by Wildform's own growth rules, and
if it reaches growth at the foot of the building, it becomes a way home. The
mat stays in the world.*

    fall → recover → stranded → Give Plant → ground growth → a walkable join → return

<p><img src="../images/inhabitants-rescue.png" width="100%" alt="Rescue experiment A in the studio: Lichen walking home across a Spreader mat it planted on the lawn, the rescue overlay showing the landing point and seed, the mat's walkable cells, and the blue joins where the mat meets the growth at the tower's foot; the inspector's rescue card reads 'Lichen is heading home', its plant joined to the building, 213 of 244 cells of its strip grown"></p>

**What is built, and what isn't.** Built: the stranded state, the Give Plant
action, ground-rooted Spreader growth on a rescue's strip of lawn, the walkable
join to the building, the walk home, failure and retry, saving, five studio
experiments with debug overlays, and tests. **Not built: falling itself.** No
physics exists in the game yet, so nothing makes an inhabitant fall; the
experiments place each one on the lawn as if it had fallen (`land` in
`agent.ts`). **Play has no rescue UI** for the same reason — nothing there
falls — though everything underneath is the game's own and would carry over.

### A. Why

- **Why it can be stranded.** Inhabitants walk only on growth and mature
  structures ([The premise](#the-premise-they-live-on-the-green)). The lawn
  has no cells at all: the growth model knows walls, roofs and living
  architecture, nothing else. An inhabitant on the lawn is off the graph.
- **Why bare ground stays out of bounds.** It is the rule that makes the
  plants matter: two buildings are separate worlds until growth joins them.
  Letting a fallen one stroll home across the lawn would quietly break it; a
  teleport would break it loudly. So the only way home is the rule's own way:
  growth.
- **Why the player helps.** Planting is the player's verb, and a plant the
  player gives grows by the same rules as any other — so a rescue is a small,
  local version of the whole game: choose where something grows, then let it
  grow. It can fail, and the strip it grows stays, so an accident leaves a
  mark on the world: a path other inhabitants can use.

### B. System architecture

```mermaid
flowchart TD
    L[Landed on the lawn<br/><i>land — the studio places it</i>] --> R[Recovering<br/>1.6 s]
    R -->|walkable growth within a step| H[Travelling · goal: Return]
    R -->|none| S[Stranded<br/>help bubble]
    S -->|Give Plant| P{planRescue<br/>target · route · reasons}
    P -->|refused, with the reason| S
    P -->|plan| G[game.giveRescue<br/>record saved]
    G --> PATCH[ground patch appended<br/>and stitched — surfaces.ts]
    PATCH --> GROW[Spreader grows on it<br/>wildform/growth.ts]
    G --> PL[Planting → Waiting]
    GROW --> NAV[navFromGame<br/>mature mat is walkable]
    NAV --> T{tendRescues<br/>rescueStatus}
    T -->|a mat under it joins a network| H
    T -->|stalled · died back · seed didn't take| S
    T -->|growing| PL
    H -->|A* over the mat| HOME[Idle — home]
```

| Piece | Where | Role |
| --- | --- | --- |
| The record | `build/rescue.ts` `RescueRecord`, `BuildGame.rescues` | origin, seed, target, home, the route, the step it was planted. Saved. |
| The ground | `build/rescue.ts` `groundPatch`; `surfaces.ts` `SURFACE.ground` | the lawn cells along each rescue's route, appended to the building like a pitched roof's patch, stitched to the walls |
| The growth | `wildform/growth.ts` (`ground`, `groundPull`) | the ordinary Spreader, with three ground rules (below) |
| Walkability | `inhabitants/nav.ts` `groundWalkable` | a ground cell is walkable only as mature mat |
| Planning, status, tending | `inhabitants/rescue.ts` | where to plant and aim, or why not; whether it has joined or failed; moving fallen ones on |
| The states | `inhabitants/agent.ts` | Recovering, Planting, Waiting for growth; `land`, `startPlanting`, `returnHome`, `rescueFailed` |
| The studio | `scenarios.ts` (`RESCUES`, `StudioSim.give`, `reload`), `RescuePanel.tsx`, `StudioViewport.tsx` | five experiments, the rescue card, the overlay |

The utility AI is untouched: a fallen inhabitant makes no choices (it has no
goal to weigh until something joins it to the building), and once home it goes
back to choosing as before. *Return* is a goal, but a recovery goal: it is
never scored against the others.

### C. Growth algorithm

**Planting point.** The free ground cell under the landing point, on a
world-aligned 0.25 lattice (the building's own cell size), so every rescue's
cells fall on the same points and two rescues never put two cells in one place.

**Target.** Every walkable cell on a network worth returning to (a region with
building or structure cells, of at least 20 cells), within 12 units, whose
height above the lawn is under 0.5 — low enough that a ground cell can stitch
to it. A target's ground point is 0.15 out from its wall, along the wall's
normal. *(Measured, and a bug fixed: a wall cell lies on its face, so the lawn
cell under it is inside the building. A target on a face at x = −3 was always
"blocked"; one at z = 0 worked only because it fell on the right side of a
lattice line.)* The region it fell from is preferred; any other is the
fallback.

**Route.** A* over the lawn lattice from the seed to any target, eight
neighbours, a diagonal only where both its sides are free, round anything
standing on the ground (blocks, a structure's foot), **at most 12 units long**.
Shaded lawn costs 4× sunlit — the shadow test is the light field's own exact
ray against every solid. *(Measured: in Scenario C the first plan hugged the
shaded strip in front of the tower; there the mat's front stood at sunlight 0.20
and suitability 0.18, against 0.88 and 0.62 behind it, and stalled at 160 of 353
cells. Through the sun it joins in about 230 steps.)* The route is **saved with
the rescue**, so a change of season's sun can't re-route a strip that has
growth on it.

```
footprint(rescue) = every free lattice cell within 1.25 of its route
                  ∪ every free lattice cell within 1.0 of its seed
patch           = ⋃ footprints, appended to the building, stitched (≤ 0.45)
```

The footprint is the rescue's whole growth budget: a seed can't spread past its
strip. Its size for the experiments: 244 cells (4.5 units), 310 (6), 359 (C,
8.5 round a block).

**Growing on it.** The Spreader is the ordinary one — its tips score the eight
neighbours by suitability, rise, straightness and crowding, enter with chance
0.05 + 0.95·suitability², branch, and wither under stress. Three rules apply
only where ground cells exist, so a world without a rescue grows exactly as
before (its hash is unchanged, 320cd31d):

1. **Growth never steps between ground and anything else.** The mat doesn't
   climb the wall, and the building's plants don't spread onto the lawn.
2. **Ground tips have their own budget** (6 at a time), apart from the
   species' cap — counted with it, a rescue in a world full of Spreader would
   get none.
3. **The mat has its own side shoots**, from its own cells. *(Measured: drawn
   from all of the Spreader's cells, as the species' are, shoots went where its
   cells are — the walls — and a rescue stopped at 3 cells. And a shoot is
   placed on the grown cell it comes from, heading for a neighbour: placed on
   the neighbour, as the species' are, it was dropped whenever that cell wasn't
   grown, so a one-cell seedling never put out a shoot that lived — one seed in
   three never grew past its first cell.)*

**The lean toward the target** is in which cells shoot: of two of the mat's
cells drawn, the one further along toward the target (by distance across the
patch, which goes round an obstacle) puts out the shoot. *(Measured, and a first
design rejected: weighting the Spreader's suitability toward the target, as
surfaces weight theirs, made rescues slower the stronger the pull — tips enter
with chance ∝ suitability², so the cells away from the target lost their tips.
Steps to a join, over three seeds:)*

| Pull | 3 units | 4.5 units | 6 units | 9 units |
| --- | --- | --- | --- | --- |
| suitability × 0.6 → 1 | 120–400, one seed never | 360–700, one seed never | 540–1,140, one seed never | 1,080–1,520, one seed never |
| suitability × 0.25 → 1 | 900, two seeds never | 1,160–1,680, one never | never | never |
| shoots, none (1 cell) | 40–80 | 60–180 | 60–180 | 220–320 |
| **shoots, best of 2** (used) | 40–80 | 80–120 | 120–200 | 140–200 |
| shoots, best of 3 | 40–80 | 40–80 | 80–140 | 120–260 |

(The suitability rows are before the shoot fixes; the shoot rows after.) The
mat still fills 31–89% of its strip — a mat, not a line.

**Water.** The lawn soaks up rain and what runs off the walls: `rain × 0.9`
before evaporation, against a flat roof's `rain × 0.6 × retention` — at
spring's rain, moisture 0.34 against 0.24.

**When it stops.** Growth stops where the strip is full, where tips die out
(shade, drought), or in the cold (winter's warmth idles tips and all but ends
shoots). Nothing ends it on a timer.

**Connection.** See D.

### D. Navigation integration

| Surface | Walkable when |
| --- | --- |
| Bare lawn | never — landing, getting up, planting and waiting happen off the graph |
| A rescue's ground | its Spreader is **mature mat**: grown at least 30 steps ago, with at least 3 of its 8 neighbours grown |
| Walls and roofs | as before: anything grows there, not facing down |
| Living architecture | as before: mature, not an underside |

**A join is an edge, not an overlap.** The ground patch is stitched to the
cells beside it — wall cells at the foot of a building — through the same
stitching every patch uses: an edge cell of the patch joins the nearest cells of
another surface within 0.45 (measured 0.21–0.41 at the tower in Scenario A, 25
links). Navigation floods regions through those edges. So a mat joins the
building's network only where **both ends of a stitch are walkable**: the mat
mature, and growth on the wall cell beside it. A mat lying against a bare wall
looks joined and is stitched to it, and is still its own region — the test
lays one against Scenario B's bare plinth and checks that the rescue is
connected exactly when some stitch has walkable cells at both ends. In the
overlay, joins are blue when they are a way and red when they only touch.

Elevated growth — growth that starts higher up a wall — has no wall cell at its
foot with anything on it, so no stitch can be a way. Planning says so instead of
faking one: *"The growth nearby starts 3.2 units up the wall. A Spreader on the
lawn can't climb to it."* (Measured from the walls' own cells: counting every
cell, it first said 0.7 — a pitched-roof patch's cells at the plinth's
junction, not growth up a wall.)

**Connected** means: within a step (1 unit) of where it landed there is a
walkable cell on a network worth returning to. Then the inhabitant steps onto
it and walks home with A* — to the cell nearest where it fell from, in that
region — at ordinary walking speed over ordinary walkable cells. The graph is
rebuilt as the growth changes (four times a second in the studio), and
`tendRescues` reads it after every rebuild.

### E. State machine

Three new execution states, and one recovery goal:

| Phase | Goal | State | Kind |
| --- | --- | --- | --- |
| Getting up | — | **Recovering** (1.6 s) | physical: after a landing |
| Connected | Return | Travelling | the existing state, with a new goal |
| Stranded / awaiting help | — | Stranded | the existing state, now also "on the lawn"; the help bubble shows |
| Planting | — | **Planting** (1.8 s) | a bow to the ground |
| Waiting for growth | — | **Waiting for growth** | stays by its plant, turned toward the target |
| Returning | **Return** | Travelling | walks home over the mat |

Stranded is reused rather than adding *Awaiting assistance*: it already meant
"nothing walkable underfoot", and a fallen one is that; the rescue card and
the help bubble are what's new. Returning is Travelling with a new goal, as
going to rest or to shelter is. New rows in `TRANSITIONS`, so the studio's graph
draws them and `enter` checks them (the tests require none outside the table):

| From | To | When |
| --- | --- | --- |
| any | Recovering | it fell and landed on the lawn (the studio places it) |
| Recovering | Travelling | walkable growth within a step: connected, it walks back |
| Recovering | Stranded | bare lawn, nothing walkable within a step |
| Stranded | Planting | the player gave it a plant |
| Planting | Waiting for growth | planted |
| Waiting for growth | Travelling | its plant became a walkable way to the building |
| Waiting for growth | Stranded | its plant stopped short, or died back |
| Stranded | Travelling | someone else's plant became a way, under it |

Falling and recovering are the physical part — `land` sets it down; nothing
here simulates the fall. Goals and execution states stay separate: Return is
what it wants, Travelling is how.

### F. Player interaction: Give Plant

- **When it's offered:** the inhabitant is on the lawn after a fall, has got up,
  and has no plant growing. The card says "Moss is stranded!", the reason, and
  Give Plant · Spreader; a bubble with a sprout and "!" bobs over its head.
- **When it isn't, and why** (the button disabled, the reason beside it):
  still getting up; already has a plant growing; growth nearby starts *n*
  units up the wall; no growth reaches the ground within 12 units; growth
  reaches the ground, but there's no way across the lawn within 12 units;
  landed where nothing can be planted.
- **Accounting.** Each Give Plant is one rescue record and one Spreader seed,
  counted in `game.rescues` — **not** in the player's `seeds` (the win card's
  count), so a rescue is never counted as a planting, or twice. A second press
  while its plant grows is refused; after a failure it can be given another
  (another record, another seed; the strips overlap and share cells).
- **After planting** the card follows the plant, read off the world each time:
  growing, joined, or stopped and why; how many of its strip's cells have
  grown; how far it has left.
- **Feedback** is the card, the bubble, the pose and the mat itself — no
  popups.

### G. Technical decisions and limitations

**Reused:** the patch-and-stitch mechanism of pitched roofs and matured
structures (`appendSurfaces`); the Spreader and its growth model; the light
field's shadow rays; the walkable graph, regions and A*; the save format's
optional fields; the studio's scenes and overlays. **New rules:** the ground
surface kind and its water; the three ground growth rules; the ground's walkable
rule; the shade-weighted lawn route; the recovery states and Return goal.

**Status is never stored.** Whether a rescue has joined or failed is worked out
from the growth and the graph whenever it's asked (`rescueStatus`): it can't
disagree with the world, survives saving for free, and can change back — a
rescue that stalls in winter and grows again in spring is growing again.
*Failed* means: not connected, and either the seed never took (nothing grown
30 steps after planting) or no new ground cell for 300 steps.

**Cost**, measured in Node: planning 0.7–1.5 ms; Give Plant (plan, rebuild,
plant) 17–21 ms; a rebuild with a rescue 13–15 ms; the walkable graph
0.2–0.6 ms; `tendRescues` 0.01 ms; a growth step 0.05 ms. A rescue adds
244–359 cells to a building of 3,500–4,300.

**Limitations and edge cases:**

- **Falling isn't simulated**, and so Play has no rescue (above). The
  experiments' "fall" is a placement; the log shows *Idle → Recovering*.
- **Elevated growth can't be reached** with a Spreader. Planned, not faked.
- **Building over a strip** drops the growth on the covered cells (as a block
  drops the growth on a wall it covers); the rest of the strip stays.
- **The planting is instant**: the seed goes in when Give Plant is pressed,
  and the bow is played over the first 1.8 s of its growth.
- **Shade and cold** can stall a rescue; the route avoids shade where it can,
  but in front of a tower's shaded face there may be no other way.
- **A one-unit reach**: a fallen one takes a way home only within a step of
  where it landed. A mat that grows past it a little further off doesn't count.
- **Inhabitants aren't saved** (as before). A rescued world reloaded puts back
  the ones still waiting on a rescue where they landed, replaying a moment of
  planting; a fallen one that was never given a plant isn't in the save — the
  studio re-makes its fall.

**Future extensions** (ideas, not built): falling, from a real physics body
([the collision proposal](#not-built-yet)); a **Climber rescue** for elevated
growth — it climbs, so it could reach growth that starts up a wall; a
**Draper rescue** from a roof edge down to the lawn; ground growth spreading on
its own in Play; inhabitants that plant for each other.

### H. Testing and results

`tests/rescue.test.ts`, 13 tests on the experiments' own games, all passing
with the rest (113 in all, 8 s):

| Scenario / check | Expected | Result |
| --- | --- | --- |
| A · a ground gap, 4.5 units | grows across, joins, walks home | joined 112 steps after planting; home at step 1,185, walking (over 9 units, the test asserts); states recovering → stranded → planting → waiting → travelling → idle |
| Bare lawn | never walkable | no bare ground cell walkable; every walkable one ≥ 30 steps old with ≥ 3 grown neighbours |
| Touching isn't joining | a mat against a bare wall is no way | stitched, walkable mat against Scenario B's plinth; connected only when a stitch is walkable at both ends |
| B · growth starts higher up | refused, with the reason | refused: "starts 3.2 units up the wall" at step 917 (in the browser, a few seconds later, 2.2–2.4: the tower's plants creep onto the plinth while the scene runs) |
| C · a block in the way | route round it, plant follows | route 8.5 units, never through a block; joined 232 steps after planting; home |
| Out of reach | refused | 17 units out: "No growth reaches the ground within 12 units" |
| The mat stays | after the return | 243 of 244 cells grown and still connected 10 s later |
| E · two stranded, one plant | the mat can bring both | the second walked home on the first one's mat, no seed of its own |
| E · two plants | two records, one seed each | two records; a second press while growing refused; overlapping strips share cells |
| D · winter comes | stalls; state responds | failed 687 steps after planting, 136 of 310 grown: "It stopped growing in the cold"; stranded again, Give Plant offered again; in spring it grows again |
| Save and load | unfinished and finished rescues kept | records, ground and every grown ground cell as saved; the same save loaded twice plays out identically; a waiting one comes back where it landed and still gets home; a finished rescue loads connected; an older save loads with none |
| No rescue | the world as before | no ground cells, `ground` null; the game regression's hash unchanged (320cd31d) |
| Building on a rescued world | still works | a block placed, the structures still there |
| Determinism | the same rescue twice, the same outcome | identical |

All five experiments were also driven in the browser (headless Chrome): A home
17 s after heading back, C home after about 47 s, D stalled 41 s after planting,
E's second walked home on the first one's mat — no console errors.

**Remaining issues.** *A save's growth isn't the original's continuation.*
Found while testing, and not caused by rescues: every rebuild restarts the
growth's random stream at `seed + step`, and loading is a rebuild — so a loaded
world plays out the same every time it's loaded, but matches the original only
if it was saved straight after a rebuild (checked on unmodified code: the lawn
scenario saved at step 200 diverges within 400 steps; saved just after an edit,
it doesn't). The rescue tests check what holds: two loads of one save agree.
[Saving worlds](build.md#saving-worlds) is corrected.

### I. On the Inhabitants page

The page's **When one falls** panel explains it in a paragraph, and the five
experiments — **A · A ground gap**, **B · Growth starts higher up**, **C ·
Something in the way**, **D · Winter comes**, **E · Two stranded** — sit after
the six scenes. Each opens with an inhabitant just landed. Select it, read the
card, press **Give Plant**, and watch; **Rescue** (on by default in these
scenes) shows:

| Overlay | |
| --- | --- |
| Rescue ground, bare / grown / walkable mat | the strip, cell by cell |
| Join to the building: a way / touching, not a way | every stitch between the mat and the building |
| Landed · Seed · Target | where it landed, where its seed went in, what it's aiming for |
| Targets considered · growth too high to reach | for a stranded one: everything Give Plant weighed |

**Labels** shows each one's state, **Walkable** the regions. The state graph
draws the recovery row, and **Try it**'s seasons work here too (D's winter can
be turned back to spring). **Save & reload the world** puts the scene through a
real save and load.

## Code

`src/inhabitants/`:

| File | What it holds |
| --- | --- |
| `nav.ts` | The walkable rule, regions, A*, nearest cells; built from a game, never writing to it |
| `mind.ts` | Needs, nature, conditions; what a place offers (cover, comfort, lookout); scoring the goals |
| `agent.ts` | The inhabitant and its state machine (`TRANSITIONS`); coats; sending; finding its feet after a rebuild |
| `inhabitantMesh.ts` | The model, its animations, and the view that places and animates many |
| `population.ts` | Play's and the Lab's: when to rebuild the graph, when inhabitants arrive |
| `visibility.ts` | Show Inhabitants: the shared, stored display preference |
| `scenarios.ts` | The studio's scenes, the rescue experiments (`RESCUES`), and their runner (`give`, `reload`) |
| `space.ts` | Room for a body: the measured body, the surface index, `settle` (personal space and out of the walls), `fits` (headroom) |
| `rescue.ts` | Rescue: planning (target, route, reasons), status read off the world, `tendRescues`, `restoreFallen` |
| `RescuePanel.tsx` | The rescue card: stranded, Give Plant, its plant's progress, Save & reload |
| `StateGraph.tsx`, `MindPanel.tsx` | The studio's state machine drawing, and its goal, needs, utilities and history |
| `StudioViewport.tsx`, `InhabitantsPage.tsx`, `inhabitants.css` | The studio |

Elsewhere: `build/rescue.ts` (the record, the lawn lattice and route, the
ground patch, the pull); `BuildGame.giveRescue` and `rescues`;
`SURFACE.ground`; the ground rules in `wildform/growth.ts`; `BuildViewport` takes `inhabitants`; `WorldMenu` takes `display`
options; `architecture/specimens.ts` exports `recipeGame`, which `grow` now
uses too.

## Measured

**Decisions** (`tests/inhabitants.test.ts`, real scenes, by what they do):
- *Natures differ.* One inhabitant alone in the Exploring scene, three runs of
  150 s each:

  | Nature | Exploring | Observing | Places known | Walked |
  | --- | --- | --- | --- | --- |
  | Curious (0.9, cautious 0.1) | 47% | 7% | 43 | 207 units |
  | Balanced (0.5, 0.5) | 18% | 26% | 33 | 147 units |
  | Cautious (0.25, 0.9) | 0% | 38% | 29 | 121 units |

- *A new bridge:* from maturing to being on it, a curious one took 10.8–14.3 s
  over three runs; a cautious one never went, in all three.
- *Shelter:* in the Shelter scene's downpour, open ground feels 0.46; two of
  three went under the canopy within 5 s and the third at 25 s, to cells of
  cover 1.0 and comfort 1.0; they stayed while it poured, and left when it
  stopped ("the weather has cleared").
- *No shelter in reach* (two bare buildings, autumn, a downpour): seek shelter
  isn't possible, it says why, and they carry on with something else — at
  least three changes of state each in 60 s, none stuck.
- *Unreachable:* over 120 s in No way across, every place either set out for
  was in its own region.
- *Dieback:* 45 s of winter growth took the tower from 1,758 walkable cells to
  1,104; routes failed under them and they replanned; none ever stood on a
  cell that wasn't walkable.
- *Paused,* nothing changes; *reloaded,* a world's inhabitants have the same
  natures.
- *Every change of state* in every scene was in the table.
- **Cost:** a decision takes about 0.03 ms; it is made only when idle, or every
  1.5 s while resting or walking — not every frame.

**From before:**

- **The premise holds.** On the two-column bridge fixture, the towers are
  separate regions at steps 40–300 (one 690 cells, one 18 at step 300). At
  step 360 the bridge matures, its surfaces join the graph, and one region of
  1,018 cells spans both buildings and the bridge; a 60-cell route between the
  buildings goes over it.
- **A graph builds in 0.6–1.8 ms** on that fixture (3,936–4,334 cells); a scene
  sets up in 44–241 ms.
- **Behavior, traced in Node:** sent across before the bridge, an inhabitant
  says *no route*, waits 2.5 s, gives up; wanders until step 373, just after
  the bridge matures; *discovers* it, walks onto it, rests; sent across
  again, travels a 29-cell route and arrives on the far building. In the
  browser the same scene showed both inhabitants discovering at step 367 and
  on the bridge by step 433.
- **Show Inhabitants, in Play:** hidden, six inhabitants walked on (total
  distance 4.3 → 11.8 units over 3 s) with the same ids; shown again, they
  stood where they had got to; growth ran 100 steps and a planting counted
  while hidden; a just-saved world stayed saved, its change count unchanged.
- **No leaks:** the bridge scene held 27 GPU geometries after two full cycles
  of every scene and three resets.
- Explore's Midterm Demo hash and the Lab's goal regression are unchanged:
  inhabitants never write to the game.

## Limitations

- **No inhabitant can leave a building on foot** unless growth or a structure
  joins it to another — by design — so in a sparse world each stays put.
- **On a wall they hug it sideways.** "Up" is the surface normal, so on a
  vertical wall the figure sticks out from it; it reads as clinging, but it
  isn't how a person would stand.
- **They are small in the whole game view** — legible up close, specks across
  the lawn. The studio has Follow for that; Play doesn't.
- **At phone width Play hides the world menu, and with it Show Inhabitants.**
- **Room for a body is soft** ([Room for a body](#room-for-a-body)): they slide
  apart and out of walls, but don't bump or push each other; passing on the
  move, two still pass through each other for a moment.
- **Structures are stitched to buildings through their hidden faces.** The
  creatures are drawn clear of them now, but the cells are still there and
  plants grow on them too; laying structures' patches without the faces against
  the wall, and stitching their open faces instead, would be the fix at the
  source — it changes the growth, so the game's regression with it.
- **Falling isn't simulated** — the rescue experiments place them on the lawn
  ([G](#g-technical-decisions-and-limitations)).
- **Headless runs are slow**: in the browser tests the software renderer
  advanced the agents at roughly half real time.

- **A cautious nature never explores** in the Exploring scene: its pull to the
  new is small enough that observing and resting always win. It does move —
  between lookouts and resting places it knows — but a little more range at
  the cautious end would be truer to "tends to stay in familiar places".
- **Winter is mostly rest** (82% of their time where routes hold) — perhaps
  more than it should be; the balance came from tuning against what was seen,
  not from a target.
- **Places are judged by straight-line distance** when choosing; only the
  winner is routed, so a nearby place reached by a long way round can win.
- **Cover is approximate:** horizontal surfaces above, within half a unit. It
  doesn't know about walls beside it (a corner is no more sheltered than a
  wall), and a pod's enclosure is a stated bonus, not measured.
- **Needs restart on load** (above).

## Not built yet

Ideas, not features: inhabitants that seek each other out (their sociability
is stored for this, and nothing uses it yet), that favour particular plants,
that fall for real (a physics body, with colliders taken from the model's
own parts), that a Climber or Draper can rescue from higher up, or that a
player can send in Play. Planting has begun: a fallen one plants the Spreader
it is given ([rescue](#player-assisted-rescue-and-ground-vegetation)). No hunger,
jobs, dialogue or relationships.
