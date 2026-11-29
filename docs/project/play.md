# Play

Jessica Hsiao · Procedural World Building

*Wildform, the game: the same simulation as the Lab, full-screen, with a HUD
instead of a sidebar and a playful voice instead of an event log.*

**Project → Play** is the front door: the premise in a line — *Buildings that
won't talk to each other. Time to send in the plants.* — and why it
matters (no count: a Guided Start may have three), **Begin a New World**, **Continue** (with a saved world), **How to
Play**, three steps of the game, and a way to the Lab. The game opens
full-screen at `/play`, with none of the site's navigation. The welcome, the
opening story, the tutorial, the hints and the celebrations are
[their own chapter](onboarding.md).

## Contents

- [Game and Lab](#game-and-lab)
- [The screen](#the-screen)
- [The opening](#the-opening)
- [The voice](#the-voice)
- [Weather](#weather)
- [Seasons](#seasons)
- [What the seasons look like](#what-the-seasons-look-like)
- [The win](#the-win)
- [Seeds planted](#seeds-planted)
- [Inhabitants](#inhabitants)
- [The landscape](#the-landscape)
- [Postcards and the journal](#postcards-and-the-journal)
- [Leaving with unsaved changes](#leaving-with-unsaved-changes)
- [The Debug layer](#the-debug-layer)
- [Type](#type)
- [Code](#code)
- [Limitations](#limitations)

## Game and Lab

The old Build page stays, renamed **Lab** in the tabs: the same game with every
control and number showing, for critiques and for taking it apart. (Its route
id is still `build`, so links and these docs hold; [Build](build.md) documents
the system both share.) The game is a new presentation over the same
`BuildGame` and `BuildViewport`; the simulation is untouched.

## The screen

- **Top centre — the objective**, always: *Get these two buildings holding
  hands*, and four steps lighting up as they happen: Plant → Sprout (a node
  forms) → Grow up (a structure matures) → Hold hands (west and east joined).
- **Bottom — the toolbar:** Build, Remove, blocks left (red at three or fewer),
  then Climber ↑, Spreader ↔, Draper ↓ in their own colours, seeds planted,
  then play/pause and a speed button that cycles 1×, 4× and 16×.
- **Top right — the world:** Save and the Worlds menu, the Lab's world bar
  re-dressed; under it, in the same column, **Photo**, **Journal** and
  **Help** (How to Play, and the tutorial or story again) — pushed down when
  the bar shows a message. Under 1,040 px the column starts below the
  objective; under 720 px the layout is the compact one (icons, a wrapping
  toolbar, the card slot docked above it).
- **Top left — ← Wildform** to leave; it asks first if there are unsaved
  changes. Under it, one column: the season, Debug, then **the card slot** —
  the tutorial's coach, a hint, or a moment's pill, one at a time. Celebrations
  take the top centre instead. On a phone the slot docks above the toolbar.
- **`F`** fills the screen with the game (the browser's full screen); `F` or
  `Esc` gives the page back. Ignored while typing a caption or a world's name.

## The opening

Every new world opens on its **setup**, over the world itself: **Guided
Start** (recommended), a small neighbourhood generated for it — two homes and a
smaller building between, every gap within a living bridge's reach — or
**Minimal Start**, the lawn's two blocks, with **Regenerate Buildings** and
**Begin**. There is no block budget; a block that would join the two homes
isn't placed, and the game says why.
See [guided-start.md](guided-start.md).

Then a new player gets a four-card story over the real world, and a five-step
tutorial: look around, plant a first seed (on a spot tried to grow), let it
grow, build a first block (where one is suggested, by the weakest gap), the
three plants. Each step ends on what the game reports, all of it is
skippable, and hints for the rest come later, once each. A returning player
goes from the setup straight in; Continue starts neither. See
[onboarding.md](onboarding.md).

The first opening, four beats beginning with *Mind the gap* (place a
stepping-stone block), is gone: it asked a new player to plan before
they'd seen anything grow. What it taught about the gap is now the
tutorial's fourth step, the Building hint and How to Play, after the first
growth rather than before it. A player who had
finished or skipped it is read as having done the new one.

## The voice

The plants have personalities: the Climber is fearless, the Spreader wants
everything, the Draper is dramatic. Lines rise above the toolbar, three at most,
and fade.

Every line answers an event the game already logs — the Lab's plain event
list — through `narrator.ts`, so the voice can't claim anything that didn't
happen. A loaded world says nothing about its history. Examples:

| Logged | Said |
| --- | --- |
| Climber reached floor 2 | Floor 2! The Climber is not afraid of heights. |
| Spreader planted | Spreader planted. It wants to go everywhere. |
| Climber and Spreader began to overlap | They've met. It's getting crowded in here. |
| Mutation node: Climber + Spreader, floor 2 | Uh oh. Something's happening on floor 2… |
| Bridge growing toward another building | A Bridge is reaching for the other building! |
| Bridge matured · shades 14 cells | Bridge complete! Sturdy, leafy, slightly lopsided. |
| A veil forms: Draper over Climber | Draper over Climber: curtains. Very dramatic. |

It also speaks at 10, 3 and 0 blocks left, and when blocks join the two
buildings into one: *Nice try! Gluing them together with blocks doesn't count.*

## Weather

The game has no weather controls: the weather comes from the
[seasons](#seasons). Measured on the stepping-stone run, the sliders changed the simulation a
great deal — at 5% rain nothing grew past 2.8% coverage; at the default sun the
goal came at step 700, at four other sun directions not at all; a dry spell at
step 600 cut 1,713 plant layers to 164 — but almost none of it reached the
player: rain had no visual, a change took hundreds of steps to show, nearly
every move away from the default only made the goal harder, and nothing in the
goal asked for it. So the sliders stay in the Lab, and in the game the
conditions show up in the voice, when something is planted. (A tint on every
surface while a plant was picked was tried and taken out: not wanted in the
game. The Lab keeps it while weather changes.) Weather that changes on its own
— a forecast, a chapter's climate — came next: [Seasons](#seasons).

When a Climber or Spreader is planted, the voice rates the spot from the same
fields, naming the worse of light and water: *Spreader planted in the sun. It
wants to go everywhere.* · *Spreader on a shady wall… it'll sulk.* · *Climber
in full sun. It'd rather have a bit of shade.* · *Spreader planted somewhere
dry. It's thirsty.* — and *It won't spread from here* under 0.1.

## Seasons

The year turns on its own in the game: four seasons of 500 steps, each
setting the real rain, sun direction and a warmth the simulation grows by
(`seasons.ts`). They follow from the step alone, so a saved world comes back
in its season with nothing extra saved; a change of season is not an unsaved
change.

| Season | Rain | Sun | Warmth | Says |
| --- | --- | --- | --- | --- |
| 🌱 Spring | 0.55 | −58° | 1 | *Spring! Everything's waking up.* |
| ☀️ Summer | 0.45 | −58° | 1 | *A bit drier out. The Climber notices first.* |
| 🍂 Autumn | 0.72 | −62° | 0.8 | *Autumn rains. Climbers, rejoice.* |
| ❄️ Winter | 0.50 | −70° | 0.15 | *Winter's here. Everyone's huddling.* |

Sixty steps before each change the voice warns of it (*Winter's coming. Grow
while you can!*).

**Changes are gradual.** Each change of season blends over 150 steps centred
on the boundary — rain, sun direction and warmth easing together — applied
every five steps as growth advances (a field update costs about 2.6 ms), with
the scene's sun following. A switch at the boundary moved the sun a dozen
degrees in one frame. Over twenty seeds, easing kept the goal rate (6 of 20,
as switched) and softened winter's toll from 42% of the plants to 31%. (A test
that accidentally ran every season half-blended reached the goal in 10 of 20:
a milder year is an easier one — a dial for difficulty later.)

**Warmth** is the one new rule. Wildform had no temperature, so cold is a new
option on the growth model: below 1, each tip idles a step with probability
1 − warmth, and side shoots scale with it. At 1 — Explore, the Lab and the
Site — nothing is drawn for it and runs are identical (Explore's Midterm Demo
hash unchanged, platform at step 870; the Lab's three test games unchanged).

**Tuned by goal rate, not a single run.** Whether bridges form is sensitive to
small differences — a spring of 0.6 rain instead of 0.55 sent seed 1 down a
different path from step 0 — so each tuning played the stepping-stone run on
ten world seeds for 3,600 steps:

| Tuning | Goals reached (of 10) | Winter's toll |
| --- | --- | --- |
| No seasons | 4 (median step 840) | — |
| Harsh from summer on (400-step seasons) | 1 | 5% |
| Gentle all year | 3 | none (plants grew 3%) |
| **Chosen**: 500-step seasons, harsh only in winter | **4 (median 840)** | **a third of the plants on average** |

Spring is the lawn's default weather, so the first season plays as the game
did before, and winter comes after most goals form. On seed 1 a year ran: goal
at step 700 as before; winter cut 3,941 plant layers to 2,198; the next spring
grew them back to 3,812. The sun stays near −58°: four of five other
directions lost the goal outright, and the model's sun has one elevation, so a
season can't bring more sun, only light from a little further round.

**The badge**, top left: the season and year, the rain (🏜️ Dry · 🌤️ Dryish ·
💧 Damp · 🌧️ Rainy) and where the sun comes from, all the real values, and the
next season's countdown.

**Moods**, on each plant's button: how it feels about the conditions now. The
score is the growth's own fit — for Climber and Spreader the mean env over
every growable wall; for the Draper its mean vigour — compared with that
plant's normal, its score on the lawn in spring (0.64, 0.50, 0.54). The scores
move only a little through the year (Climber 0.62–0.66, Spreader 0.42–0.50,
Draper 0.52–0.55), so a fixed scale would never change; against its own
normal a plant reads 😄 from +2%, 🙂 within −3%, 😐 to −12%, 😟 below. In
winter's cold everyone is 🥶. Measured in the browser: spring 🙂🙂🙂, summer
😐🙂🙂, autumn 😄😐😐, winter 🥶🥶🥶 — the Climber loving autumn, as the
season's line says.

## What the seasons look like

![The same world in spring, summer, autumn and winter, from one view across the clearing: a stepping-stone tower joined to both buildings by a walkway and a bridge, the stream and the forest behind](../images/readme-seasons.jpg)

*One world, captured from the game from one view, so the land's seasons show
with the plants': spring of its second year (step 2,324), then summer (884),
autumn (1,324) and winter (1,824) of its first — the forest and the plants
orange and leaves falling in autumn, snow and a frosted stream in winter.
Recaptured once the landscape was added; the first version, close on a
tower, showed the plants against a bare lawn.*

The weather changed the growth but, apart from the sun's direction, nothing
you could see. Now the scene follows the season too (`seasonLook.ts`, drawn
by `src/build/seasonFx.ts`), blended by the same 150-step ease as the
weather, so it turns as gradually:

- **Leaves** on the walls, the ground cover, the Drapers and living
  structures are pulled toward the season's colour at their own brightness:
  fresh light green in spring, deep green in summer, orange in autumn (62% of
  the way), a dull brown-green in winter. Stems stay as they are. The tint is
  patched onto each leaf material the game draws, after the leaf's own aging,
  so a young tip is still young-green first.
- **The land turns with them.** At first only the forest's broadleaf canopy
  took the tint: in autumn the shrubs, saplings, ferns and grass under orange
  trees stayed summer-green. Each layer now follows by its own amount
  (`seasonFx.tint`'s strength, `LandscapeDecor.seasonal`): broadleaves fully;
  shrubs, tall shrubs and saplings 85%; ferns 80%, to bronze; grass tufts 45%,
  toward straw like the golden lawn; conifers 10%, enough to sit in the
  season's light while staying green — at 18% the firs went khaki and read as
  dying. Flowers keep their colours, but their heads open with the year —
  fuller in spring, a third in autumn, gone in winter.
- **The stream and paths.** The water stays blue in autumn, against the
  orange, with a few leaves floating down it; it runs a little fuller in
  spring, and lower, cooler and greyer in winter with frost at its edges; its
  reeds go gold, then die back;
  fallen leaves gather along the paths and banks in autumn, and the paths'
  earth shows paler in winter.
- **The lawn, the sky and the light.** Summer: a deeper sky, warmer and
  stronger sun (2.9 against 2.6), a drier lawn. Autumn: a golden lawn, a warm
  horizon, lower light (2.3). Winter: a pale frosty lawn, a pale grey-blue
  sky and haze, soft cool light (1.8). A colour multiply can't grey the
  grass, so winter's lawn lifts red and blue more than green.
- **Weather in the air.** Rain follows the real rain value — none at 0.4 or
  below, every drop (900) at 0.8 — so autumn's 0.72 pours and summer's 0.45
  barely spits; in winter the same rain falls as snow. Autumn also has
  falling leaves, spring a few petals.
- **Winter's toll, visible.** When a plant layer withers, leaves drop
  from that spot on the wall, lie on the lawn a moment, and fade. They're
  brown through most of the year, but in autumn about four in five take the
  season's oranges and reds: brown leaves dropping from the town, among
  orange ones in the air and under orange trees, read as two different
  things happening.

  ![Brown leaves falling from the tower in winter and lying round its foot](../images/play-fallen-leaves.jpg)

  They were round brown dots at first, which read as nothing in particular.
  Each leaf is now drawn as one: a pointed oval on a short stalk, widest
  below the middle, with a midrib, faint side veins, a darker rim and
  shading toward the stem. Falling, each turns and tumbles at its own rate —
  squeezed across as if seen edge-on — so it flutters rather than slides; it
  lands open. Autumn's falling leaves share the shape; spring's petals are
  rounded and notched. They're still single points, one per leaf, with
  the shape drawn in the fragment shader — no new geometry. The growth
  now keeps a list of the cells where layers withered (`drainWithered`);
  nothing else changed in it — Explore's Midterm Demo hash and the Lab's test
  games are unchanged. A cold snap can wither hundreds of cells in one
  stretch, so about 30 per stretch are shown.

Withering isn't only winter's. Counting the withered layers in the run above,
season by season: year 1 — spring 28, summer 406, autumn 691, winter 1,825;
year 2 — 374, 1,004, 555, 1,984. Winter drops the most, but crowded and
starved plants were always dying back through the year; the brown leaves now
show it, so a few fall in summer too.

The weather moves only while time does: paused, the flakes hold still like
the plants. The Lab keeps its one clear day — it doesn't ask for the seasons'
look.

## The win

When west and east are joined, a card says **They're holding hands!** — the
blocks used, seeds planted, the season — *The plants did the rest. Now the
little ones can find each other.* — with **Keep growing**, **See it** (the
camera flies to the structure that joined them) or **Try a fresh lawn**. It
used to pause the game; now time carries on behind it, the card sits under
the objective rather than over the bridge, and only the card takes clicks.
The first inhabitant to walk across gets a celebration of its own
([onboarding.md](onboarding.md#celebrations)).

## Seeds planted

Next to the plants, the toolbar counts the seeds the player has planted — the
blocks readout's twin, *9 seeds*. Tapping it opens the breakdown: Climber,
Spreader, Draper, each in its colour. The win card says how much the player
intervened, not a score: *3 blocks used · 9 seeds planted · Year 1, Summer*,
then *The plants did the rest.*

It is the Lab's count, kept on the game itself: only a planting that succeeds
counts, never growth, spreading or mutations (how, and how older saves are
handled, in [build.md](build.md#seeds-planted)). A world saved before seeds
were counted shows *3+* — the ones planted since it was opened — and the
breakdown says so. At phone width the breakdown opens leftward, inside the
screen.

## Inhabitants

Small creatures live on the green in the game: they walk only where plants
grow or on mature living architecture, and go and see a structure when one
joins the ground they can reach. Four of them live in the world from the
start — two asleep in nests on each building's first-storey ledge — and the
player's planting wakes them: when the green round a nest is somewhere its
sleeper can live, it stirs, peeks out, steps onto the leaves and goes about
its life ("Pip woke up!"). Hover a nest to hear who is in it and what it is
waiting for. See [Homes, Sleeping Nests and Awakening](inhabitants.md#homes-sleeping-nests-and-awakening). **Show Inhabitants**, at the foot of the Worlds menu,
hides them without stopping them; it's a display preference, so it never
marks a world unsaved. See [Inhabitants](inhabitants.md).

## The landscape

The town stands in a procedural landscape — a meadow clearing in a forest,
a ridge behind it, ground coloured by moisture and fertility, and grass,
shrubs, ferns, saplings, rocks and flowers kept clear of the buildings (see [build.md](build.md#the-landscape)). The Worlds menu's
*Landscape* group hides the decorations (a display preference, never an
unsaved change), changes their density, or draws a new landscape — those two
are saved with the world. Nothing in the land touches the game.

## Postcards and the journal

Two chips under the world menu: **📷 Photo** stops time, hides the interface
and lets the player frame a picture — World, Architecture and Inhabitant
presets, a lens slider — which becomes a postcard in one of four styles, kept
in the journal or downloaded as PNG. **📖 Journal** opens the World Journal:
this world's postcards, a memory book for each inhabitant (a name, a nature,
its firsts), and the living architecture grown so far, with the kinds not yet
found. When something worth keeping happens — the buildings joined, a first
season, a new kind of structure, the first crossing, a rescue — a small pill
at the left offers to keep the moment, at most once per kind every 45 seconds.
Left alone for 20 seconds it tucks into the Journal (a count on 📖 says how
many wait), to keep later in the visit. It shares the left column with the
tutorial and the hints, one card at a time ([onboarding.md](onboarding.md#one-card-at-a-time)).
It is all kept in this browser, apart from the saved world. See
[Postcards and the World Journal](journal.md).

## Leaving with unsaved changes

Leaving the game — the ← chip or the browser's Back — or starting a fresh
lawn, with unsaved changes, opens a warning in the game's own look: **Leave
without saving?**, what would be lost (the player's changes, or growth since
the save), and **Keep playing** (the default, and Esc), **Save and leave**,
**Leave without saving**. An unnamed world can be named right there; signed
out, it offers **Sign in with Google to save it**, since the game has no site
bar to sign in from. "Unsaved" is the world menu's own rule — any change of
the player's, or 200 steps of growth — so the dot and the warning agree.

It fixed two things. Back left the game with no warning at all: the game now
keeps a guard entry on the history, and Back with something to lose puts it
back and asks. And at phone width, where the game hides the world menu, the
menu's own confirmation opened invisibly inside it — a modal nobody could
see, which made the page inert, so a phone player who tapped ← with unsaved
changes was stuck. Checked in the browser at 1440 and 390 wide: clean worlds
leave at once by chip and by Back; with changes, both warn, Keep playing and
Esc stay, Back again warns again, Leave without saving leaves, and Save and
leave refuses an empty name, then saves (to the dev store) and leaves. Closing
the tab still gets the browser's own prompt.

## The Debug layer

![Play with the Debug panel open and paused at step 380: growth nodes dotted over the tower in each plant's colour, the walkway labelled with its combination and how far it is from maturing, two gathering Climber + Spreader clusters labelled 6/6 cells but 19/25 and 12/25 steps old, and inhabitants labelled with their state](../images/play-debug.png)

A developer and presentation tool, not a feature: **Debug**, under the season
card, collapsed by default, every view off. It draws what the simulation is
doing over the scene (`src/build/debugLayer.ts`) and meters its time
(`BuildViewport`); the panel is `src/game/DebugPanel.tsx`. Nothing in it is
saved with a world, and none of it decides anything: every view reads the
simulation's own data.

| View | What it draws | From |
| --- | --- | --- |
| Growth nodes | a dot for every layer of growth, in its plant's colour, raised by its level in the cell's stack, and a faint line to the layer it grew from; the Draper's strand nodes as far as each has grown | the growth's layer stack and `entryParent`; each strand's `path` up to its `length` |
| Growth direction | an arrow at every active tip, along its direction | `tipDirections()` — the vector `advance` scores each neighbour's "along" term by; a Draper strand's next path segment |
| Surface suitability | a translucent tile on every cell: green ≥ 0.6, yellow 0.3–0.6, red above 0.1, grey never entered (≤ 0.1, glass, blocked) | `world.suitability` for the selected plant — the fields' number, which already folds in pitched-roof runoff, a deck's top or underside, and each species' liking (`surfaces.ts`) |
| Interaction radius | white dots where both plants share a cell; a blue ring of 1.2 round each gathering place (the cells inside are the ones counted); a violet 5-unit ring round each structure's node, inside which none may form | `contacts()`; the node rules' `NODE_RADIUS` and `SPACING` |
| Mutation points | markers by status — gathering (yellow), qualifies (amber), the next to form (orange), too near a structure (grey), formed (pink) — labelled with the combination, cells against cells needed, age against age needed, and the step it forms at | `BuildGame.nodeCandidates()` |
| State & target | each inhabitant's state and goal; a line to where it's going | the agent's `behavior`, `goal`, `destinationPos` |
| Navigation paths | its planned route, cell by cell; where it has been since the view was turned on (grey) | the agent's `path` — the A* route it is walking |
| Starting layout | each starting group's footprint (west blue, east orange) labelled with its blocks, height and anchor; ground no layout may use (the grid's edge and the paths, red); open ground toward the gap (green); the gap, with a bridge's reach beside it; Climber walls facing the gap (gold); a ring and label at each nest. The panel adds the seeds, the generator's version, the chosen candidate, its scores and planting counts, and what refused the others | `startReport`, read off the world; the plan that made it, while it is still in this visit ([guided-start.md](guided-start.md#debug-and-the-lab)) |

**Mutation points are the game's own rule, not a prediction.** `findNode` and
`nodeCandidates` share their code: the cells considered, the gathering within
`NODE_RADIUS`, the age and spacing tests. A test checks, at every one of 420
steps of the bridge fixture, that the candidate marked *next to form* is
exactly the node `findNode` returns. A Draper's meetings are found by other
rules (read from its curtain, `draperLiving.ts`) and aren't shown as
candidates — the structures they make are.

**Reading changes nothing.** The growth's accessors (`tipDirections`,
`tipSpecies`) return copies; `nodeCandidates` forms nothing. Tested: a game
read by every view's data at every step for 500 steps ends with the same
growth, the same structures, born at the same steps, as one never read.

**Simulation.**
- *Pause* freezes growth, the inhabitants, the weather and the water; the
  camera, the overlays and the panel carry on. (Play's own ▶/❚❚ pauses growth
  only — the inhabitants keep walking, as they always have.)
- *Step 1 tick* — paused — is one growth step, and the inhabitants, weather
  and water moved on by the time a step takes at the current ⏩ speed,
  1 / (8 × speed) seconds, so they keep pace with the growth. Presses that
  arrive within one slow frame are each a tick (at first two presses in one
  frame were one).
- *Speed*, 0.25× to 4×, scales one time value that growth, inhabitants,
  weather and water all read, on top of ⏩. Growth still advances by whole
  steps from an accumulator, so a given amount of simulated time gives the
  same steps whatever the frame rate; the inhabitants integrate their own
  time step, as before.

Measured in the browser: simulated seconds per real second came out 0.250,
0.500, 1.000, 2.000 and 4.000 at the five speeds, and growth 8.6, 15.0, 31.9,
62.5 and 127.5 steps per second of frame time against 8, 16, 32, 64 and 128
expected (Play at 4×; the headless renderer ran four to six frames in five
seconds, hence the rounding). Paused, the step held for three seconds; three
Step presses gave exactly three steps.

**Out of the way.** Debug objects cast no shadows and can't be clicked (every
`raycast` does nothing; picking only ever tests the town, lawn and plants):
with every view on, clicking the grid still placed a block. The technical
views draw over the scene, without depth testing — just off the surface, the
growth nodes were hidden in the plants' own foliage; the suitability tiles
are depth-tested, on their surfaces. Labels are small, monospace, and never
placed on top of one another (a label that would overlap one already placed
is left out). Everything off, the layer is empty and hidden: on, then off,
the frame was identical to the pixel. A restart or a loaded world is drawn at
once, and while any view is on the render loop stays awake at 15 fps, so the
views follow the world even paused.

**Cost**, on a grown world of 10,375 cells and 2,845 layers: rebuilding the
nodes 1.5 ms, directions 0.1, suitability 2.4, the node rules' candidates 6.6
(they compare each candidate cell with the rest), radius 0.3; each at most
four times a second, only when its data changed. The inhabitants' views,
ten times a second.

**Not drawn, because the data isn't there:**
- *A collision radius at growth tips.* The plants don't collide: they
  interact by growing into the same cell (layering). The only distances in
  the rules are the node rules' 1.2 and 5, which is what the radius view
  shows.
- *Mutation candidates for the Draper* (above).
- *A traveled path* isn't recorded by the inhabitants; the grey trail is
  recorded by the view itself, from when it was turned on.
- *Suitability for the Draper*: it hangs from edges and has no wall
  suitability, so with the Draper selected the view shows the Climber's (it
  says so).

### Final review: the extended panel

For the final review the panel grew into nine folding sections: Site generation, Buildings,
Vegetation, Living architecture, Inhabitants, Environment, Generation & variation, Simulation and
Presentation. Every view above is still there and still off by default. Each new view reads a system
named in [the audit](../analysis/final-review-procedural-systems.md). Two systems needed a recorder
to be seen at all, because the data they decide on was thrown away:

- **`WildGrowth.trace`** holds the last step's decision for every tip: the eight neighbours, each
  score's terms, and the outcome.
- **`scatter` / `scatterTrees`** take an optional recorder for each refused candidate and why.

Neither recorder draws a random number. `tests/review.test.ts` checks that a world grows
cell-for-cell the same with the trace on, and that the land's placements are identical with a
recorder.

The panel adds inspectors for a tip, a structure and an inhabitant, a bounded history, a
temporary-world generator (seeds, Guided Start parameters), seven demonstration presets, saved
cameras, a turntable orbit round the town at a set rate (2–30°/s, real time) and a recording mode.

The rule the new pieces had to keep: nothing here may change what happens. The exceptions are the
controls that make a new world on purpose. **A new world is temporary.** `WorldMenu.adopt` detaches
it from any saved record, so Save makes a new world rather than writing over the one that was open.

How to record each technique: [final-review-recording-guide.md](final-review-recording-guide.md).

![Preset 4 paused at step 41: one Climber tip on the tower's wall with its eight neighbours as spokes — the best cyan (★ 2.38), the runner-up green (2.25), the rest yellow, one refused red ("own species on top") — and the plant inspector's table of every term of every score](../images/review-growth-candidates.jpg)

![Preset 1, the whole site from above with only the terrain layer shown: elevation in colour with a contour every half unit, the stream and paths as planned with their samples, the 14 × 14 grid, the terrain flattened to 3 and fully shaped from 14, and the ground protected round the two buildings](../images/review-site-elevation.jpg)

## Type

Everything the game says — title, objective, coach, voice, the win — is in
Fredoka, a rounded display face (Google Fonts, weights 500 and 600). Controls
stay in the app's sans. The panels are pale and rounded, floating on the
scene, unlike the site's dark chrome.

## Code

The Debug layer: `src/build/debugLayer.ts` (the views), `src/game/DebugPanel.tsx`
(the panel), the timing in `BuildViewport`, `BuildGame.nodeCandidates` and
`living.ts`'s `nodeCandidates` (the node rules, shared with `findNode`), and
`WildGrowth.tipDirections` / `tipSpecies` (read-only copies);
`tests/debug.test.ts`.

`src/game/`:

| File | What it holds |
| --- | --- |
| `GamePage.tsx` | The full-screen game: HUD, the opening, the voice, the win |
| `narrator.ts` | Logged events to playful lines; block warnings; planting verdicts |
| `seasons.ts` | The four seasons, the badge's words, moods |
| `seasonLook.ts` | What each season looks like, blended by step |
| `UnsavedDialog.tsx` | The warning before unsaved work is lost: leave, save and leave, or sign in to save |
| `PlayPage.tsx` | The welcome page in the Project tabs: Begin a New World, Continue (only with a saved world), How to Play |
| `onboarding.ts` | The opening's state machine, story, hints, the player's stored record, the first spot ([onboarding.md](onboarding.md#architecture)) |
| `Guide.tsx` | The story card, the tutorial's coach, a hint card, a moment's pill |
| `notices.ts` | Which one card is on screen: priority, the gap between cards, each card's life ([onboarding.md](onboarding.md#one-card-at-a-time)) |
| `HowToPlay.tsx` | How to Play: the welcome page's and Help's |

The journal — Photo Mode, the postcard editor, the World Journal and the Chronicle that records events — is `src/journal/`; see [journal.md](journal.md#code).
| `game.css` | Both, in the game's look |

`routes.ts` gains a third kind of route, the game at `/play`, which `App`
renders with no header. `BuildViewport` takes an optional `look`, which the
game passes and the Lab doesn't; `src/build/seasonFx.ts` draws it. The world menu gained two small options: open with My
worlds showing (for *Continue*), and a `startNew` the win card calls. Its
session also tells the game what is unsaved, whether saving is possible, and
can save without its own dialog — for the leave warning.

## Limitations

- **At phone width** the world menu is hidden, so a player on a phone can save
  only from the leave warning. (The coach is now a sheet above the toolbar,
  and Photo, Journal and Help are icons at the top right — they used to sit
  behind the toolbar.)
- **Signing in from the leave warning wasn't run headless** — Google's popup
  can't be driven there. Its code path is the site bar's own
  `signInWithGoogle`.
- **The world menu's Save, signed out, still says "Sign in (top right)"**, which
  in the game points at the menu itself.
- **In-scene labels** (*Mutation node*, a planting's surface rating) keep the
  Lab's plain wording.
- **Moods use the lawn's normal.** A very different town would shift each
  plant's average fit, and the faces with it.
- **One challenge**: the lawn. Chapters with their own environments and
  ratings are the next step.
- Checked in the browser with real clicks for the toolbar and play, and through
  the game's API for the growing: every beat of the opening advanced on its
  own, the voice spoke from real events, and the win card appeared at step 750
  of the stepping-stone run with 3 of 30 blocks. (That opening has been
  replaced; the new one's checks are in [onboarding.md](onboarding.md#tested).)
