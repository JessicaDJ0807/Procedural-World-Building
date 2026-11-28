# The opening: welcome, story, tutorial, hints

Jessica Hsiao · Procedural World Building

*How Wildform greets someone who has never played it: a welcome page that
makes them curious, a new world's setup (its starting buildings, generated or
not), a four-card story told over the real world, a five-step
tutorial that teaches by playing, hints that wait until they matter, and
celebrations for the first connection and the first crossing.*

> You're not just connecting buildings. You're helping a place become a home.

<p><img src="../images/onboarding-story.jpg" width="100%" alt="The opening story's third card over the real world: the two buildings on the lawn, and on the east one a round white pin with a green seedling pointing down at the wall beside a sleeping inhabitant's nest, marking where to plant first; the words read 'They need a little greenery before they can explore', with four progress dots, Skip intro and Next"></p>

## Contents

- [What a new player meets](#what-a-new-player-meets)
- [The welcome page](#the-welcome-page)
- [The story](#the-story)
- [The tutorial](#the-tutorial)
- [Where to plant first](#where-to-plant-first)
- [Hints](#hints)
- [Celebrations](#celebrations)
- [How to Play and Help](#how-to-play-and-help)
- [What is kept, and where](#what-is-kept-and-where)
- [Architecture](#architecture)
- [Accessibility and small screens](#accessibility-and-small-screens)
- [Tested](#tested)
- [Notes](#notes)
- [Limitations](#limitations)

## What a new player meets

    Welcome → Begin a New World → the setup (Guided or Minimal Start, Regenerate, Begin)
            → the story (4 cards, skippable)
            → the tutorial (5 steps, skippable) → free play
            → hints, once each, when they matter → "They're holding hands!" → "Pip made it across!"

Someone who has played before (finished or skipped the tutorial) gets
straight into a new world. **Continue** opens a saved world with no story,
no tutorial and no "firsts" that already happened.

## The welcome page

**Project → Play**. The look is the one that was there: the title, the hero
render, *Buildings that won't talk to each other. Time to send in the plants.*
(It said *Two buildings* until the Guided Start could open on three; the
opening story card counts them, but this page shows before any world exists.) Below the tagline, one quieter line gives the reason to care: *Help
their little inhabitants find their way together.*

<p><img src="../images/onboarding-welcome.jpg" width="100%" alt="The welcome page: 'Wildform' over the hero render of grown-over buildings, the tagline and the line 'Help their little inhabitants find their way together', and the buttons Begin a New World (green) and How to Play (outlined); Continue joins them once there is a saved world"></p>

Three actions, in order of weight:

| Button | Does |
| --- | --- |
| **Begin a New World** (primary) | Opens the game on a new world's setup card: Guided Start (recommended: a generated neighbourhood — two homes and a smaller building between, [guided-start.md](guided-start.md)) or Minimal Start (the lawn's two blocks), Regenerate Buildings, Begin. Then whatever guidance the player hasn't had |
| **Continue** | Opens the game with My worlds showing, as before. Enabled only when the signed-in player has a saved world; otherwise disabled with the reason under it (*No saved worlds yet* / *Sign in (top right) to continue a saved world*). Hidden in a build with no Firebase, which can't save at all |
| **How to Play** | The How to Play sheet, without starting anything |

The three steps under the hero now tell the story rather than the controls:
**Plant a little** · **Watch life awaken** · **Help them connect**. Building
is still there, in the third: *Too far to reach? Build them a stepping
stone.* It is a tool to reach for, not the first thing to learn.

Nothing here can overwrite a world: the welcome page holds none. Inside the
game, New world and leaving still ask first if there are unsaved changes.

## The story

Four short cards over the world itself, the camera moving gently to what
each is about:

| Card | Says | The camera |
| --- | --- | --- |
| 1 | *Two little buildings stand apart.* | Starts wide and drifts in to the opening view (6 s) |
| 2 | *Inside, a few tiny inhabitants are sleeping.* | To a real sleeper's nest (3 s) |
| 3 | *They need a little greenery before they can explore.* | To the spot worth planting, with its marker (2.5 s) |
| 4 | *Maybe, one day, they'll find their way to each other.* | Back to both buildings |

The HUD fades out while it plays; a soft vignette keeps the words legible
over sky or lawn. **Next** (or →) moves on, **Skip intro** (or Esc) ends it,
and the last card's button is **Let's begin**. It doesn't run time.

**It only says what is true.** The cards are built from the world
(`storyScenes`): with no one asleep, card 2 says *A few tiny inhabitants live
here* and looks at both buildings instead of a nest, and card 3 doesn't
mention sleeping. Card 2 frames a nest that exists, with its sleeper curled
in it; card 3's marker is on a cell that was tried and grew (below). If no spot
has been found by card 3, it looks at both buildings and shows no marker.

## The tutorial

Five steps. Each ends on what it teaches being done, from what the game
reports; none waits on a timer. The fourth teaches building, since changing
the architecture is half the game. It replaced one that waited for an
inhabitant to wake (see [Notes](#notes)).

| Step | Says | Points at | Done when |
| --- | --- | --- | --- |
| 1 Look around | *Two buildings, apart. Their little inhabitants are asleep — and one day, greenery might join them.* Drag to turn, right-drag to move, scroll or pinch to zoom. | — | **Continue** (nothing to prove: looking needs no test) — or a seed planted |
| 2 Plant your first seed | *These buildings could use a little greenery.* Choose Climber and click a building wall — the glowing spot under the 🌱 pin is a good one. | Climber, the marker; **Show me** flies there | the game counts a planting (`BuildGame.seeds` rises), any plant |
| 3 Let it grow | *Let's see what grows!* Press ▶ to start time, and ⏩ to speed it up. | ▶, then ⏩ once running | 20 cells have grown since the step began |
| 4 Build a little | *Buildings shape where plants can grow. Try adding a block to give them somewhere new to reach.* Choose ▣ Build and click the glowing block. A new wall to climb, a roof to spread on, a step across a gap — what grows there is the plants' call. | Build, and a glowing block with the pin over it, by the weakest gap (`blockSuggestion`); **Show me** flies there | the game counts a block of the player's (`Town.placed` rises) — or **Not now** |
| 5 What happens when they meet? | *Different plants grow in different ways — and where they meet, they build.* Climber grows upward, Spreader spreads across surfaces, Draper hangs downward. Try a Spreader on a flat roof, or a Draper from an edge, near your Climber. | All three plants | a Spreader or a Draper planted — or **Start exploring** |

<p><img src="../images/onboarding-build.jpg" width="100%" alt="Play during the tutorial's fourth step: in the left column the coach card reads 'Step 4 of 5 — Build a little', 'Buildings shape where plants can grow. Try adding a block to give them somewhere new to reach.' and the instruction to click the glowing block, with Show me, Not now and Skip tutorial; the Build tool is ringed; on the lawn against the tower's gap side, a glowing pale block with the seedling pin above it"></p>

**The suggested block** is where the game would take one: on the lawn,
against a starting building, by the **weakest gap** of the row (the one the
reach graph gives fewest places to start a bridge from), not in a nest's room,
never one that would join the two homes (the game would refuse it), nearest
the building across. The player places it with the ordinary Build tool. On a
Guided Start every gap is already within a bridge's reach, so the block is an
offer, not a requirement: plants alone can make the connection. Tested on 10
layouts and the lawn, the game took it every time and no nest moved. **Not
now** is the quiet button.


What the player already did counts. A seed planted while still looking
around passes the planting step too; a Spreader counts as a first seed; a
block placed before step 4 passes it. No step requires a bridge, a mutation
or a waking. Those happen, and the game's voice says so (*Pip woke up!*).

**A seed that doesn't grow is noticed.** If, after 160 steps of running
growth (five seconds at 4×), fewer than three cells have grown, step 3 turns
into *Hmm, nothing's spreading — that spot is too dry or too dark for it. Try
another wall — the glowing spot under the 🌱 pin is one it likes*, and the marker comes back.
Of 40 seeds clicked onto random spots of Play's buildings, 24 never grew five
cells in 1,500 steps; those that grew had five by step 9, bar one at 785. So
160 steps without growth is a fair sign, and the number is counted in growth
steps, not seconds.

**20 cells** is the "it's growing" mark because it is reached by watching:
one seed on a wall it likes grows 20 cells in 8–103 steps, under four seconds
at 4×.

The coach sits at the left under the season card (on a phone, a sheet above
the toolbar), never in the middle of the scene. **Skip tutorial** is on every
step. Finishing says *You've got the hang of it. Happy growing!*; reaching
the goal during the tutorial finishes it too.

## Where to plant first

The tutorial's marker has to be somewhere a first seed will grow and wake
someone — or the first two minutes teach that the game doesn't work. Choosing
it took two wrong tries, each measured:

1. **The best wall by its numbers.** Cells at the foot of a sleeper's nest
   wall, not glass or a window frame, scored by the Climber's suitability and
   closeness to the nest. In 3 of 13 worlds the seed never grew.
2. **And lit.** All three failures were on a wall in deep shade (sun 0.14),
   so light was required as well. Over 31 worlds, 5 still never grew —
   light wasn't it. On one wall of one world, two cells with the same
   suitability (0.52), either side of a door, grew 174 cells and none in 200
   steps. The fields don't predict a single seed.
3. **Tried.** Growth is deterministic, so a twin of the world — serialized
   and loaded — grows exactly as the world will if the player plants there
   first. The game plants each candidate on a twin and grows it 120 steps;
   the first to reach 20 cells is the spot (`firstSpot`, `grows`).

| | Worlds (of 31) with a spot | Its sleeper woke, at 4× |
| --- | --- | --- |
| By suitability | 26 (5 never grew) | 5.6–28.5 s |
| Tried, up to 8 candidates | 27 | 5.0–10.9 s |
| **Tried, up to 16** | **29** | **5.0–10.9 s** |
| Tried, up to 40 | 29 | — |

A found spot grew as its trial did every time, and woke its own sleeper in
161–348 steps. In the two worlds with none, the marker isn't shown and the card
says *a sunny one, near a nest* instead.

The trials cost 39–563 ms in Node. In a headless browser's development build
they took 1.8 s, and held the page while they ran — so the game runs them one
per tick while the story's first card is up, and the world keeps moving (2.2 s
spread out, in the same setup). A fast machine with a GPU wasn't measured.

## Hints

The later lessons, each once, and only when it's relevant:

| Hint | When | Says |
| --- | --- | --- |
| Building | The first time Build is picked | *Need a little more room?* Click to add a block — as many as you like — and right-click (or Remove) to take one away. Blocks can reach toward the other home but never join it: that has to be the plants |
| Living architecture | The first structure forms (the journal's `discovery`) | *When plants meet, surprising things can happen!* — with **Take a look**, which flies to it |
| Seasons | The first change of season (`season`) | *The world changes with the seasons. Some plants grow, while others rest.* — said on that season's moment pill when there is one, on its own card otherwise |
| Postcards | The first postcard the game offers | A line on that pill: a moment not kept now waits in the Journal; Photo stops time to frame your own |
| Saving | The first waking or first structure, in a world never saved | *Like this world? Save keeps it.* — and, signed out, that saving needs signing in |

<p><img src="../images/onboarding-hint.jpg" width="100%" alt="Play in its first summer with the Debug panel open in the left column and the hint card below it, not over it: 'When plants meet, surprising things can happen!', a line about growth piling up into living architecture, Take a look and Got it, and a close button; behind, a stepping-stone tower with a rope bridge to the east building and a walkway from the west"></p>

One hint shows at a time, in the card slot, after the celebrations and the
tutorial, and never while the story, Help, Photo Mode or the journal is open;
the rest wait their turn ([One card at a time](#one-card-at-a-time)). × or Esc
dismisses one, for good. They don't repeat, in any world.

Waiting their turn can make one late. In the stepping-stone run the first
structure formed long before the goal, but its hint queued behind the save
hint (offered at the first waking) and then the celebration, and showed at
step 1,178, in autumn — still true, but no longer *the* moment. A hint that
expires if it waits too long is the obvious next step; it isn't built.

**There is no hint for a stranded inhabitant.** The request asked for one
introducing the rescue, *if implemented*: rescue is built and tested in the
Inhabitants studio, but nothing in Play makes an inhabitant fall, and Play
has no Give Plant ([inhabitants.md](inhabitants.md)). A hint would describe
something a player can't meet.

Hints only come from things happening in front of the player: the journal's
events opened with a world are `quiet` (already there), and none of them
raise a hint or a celebration.

## Celebrations

**They're holding hands!** — the first living connection between the two
buildings — keeps its card, with the blocks and seeds used, and now:

- **Time doesn't stop.** It used to pause the game; now the world carries on
  behind the card (measured: goal at step 736, still growing at 873 with the
  card up), and only the card takes clicks.
- **It sits high**, under the objective. Centred, it stood in front of the
  bridge it celebrated.
- **See it** closes the card and flies the camera to the structure that
  joined them.
- The game's postcard pill for the moment waits until the card is closed.

The detection is the game's own (`goalComplete`), unchanged.

**Pip made it across!** is a second, separate first: the journal's
`first-crossing`, recorded when an inhabitant walks from one building to the
other over a structure on the walkable graph. A connection is not a
crossing — the inhabitant has to actually do it. A small card under the
objective says so, with **Show me**; it doesn't stop anything either.

<p><img src="../images/onboarding-crossing.jpg" width="100%" alt="Play in the second spring: under the objective, the only card on screen reads 'A first — Bramble made it across! From one building to the other, on what you grew. Connecting them was only the beginning', with Show me and Lovely; below it Bramble is on the rope bridge between the stepping-stone tower and the west building, and the Journal chip at the top right counts 6 moments waiting to be kept"></p>

## One card at a time

The game has six kinds of card, and each used to decide for itself whether to
show, pinned at its own pixel offset. Only some looked at the others. Two
defects followed, both seen in play:

- **A hint on top of the Debug panel.** The hint was pinned at `top: 196px`,
  where the coach sat below a *closed* Debug panel. Opened, Debug reached down
  past it, and the hint was drawn over its rows; the postcard offer, pinned
  110 px from the bottom, met it from below.
- **Two cards from one event.** A season change raised the seasons hint, a
  postcard offer and a toast at once: *The seasons are turning* in the hint's
  place and *Our first winter* in the corner, saying nearly the same thing.
  The postcard offer checked nothing at all, and also sat on the *Drag to look
  around* line.

| Card | From | Priority |
| --- | --- | --- |
| They're holding hands! | the goal | 1 — celebration |
| … made it across! | the journal's `first-crossing` | 1 — celebration |
| The tutorial's coach | the five steps | 2 — what the player is doing |
| A hint | once each, queued | 3 |
| A moment's pill | the journal's milestones, 45 s apart per kind | 4 — optional |
| *Toasts* | the game's voice | not a card: alongside, gone in 4.8 s |

Now one pure function, `settle` in `src/game/notices.ts`, decides, on a
quarter-second tick:

- **One card on screen.** The highest waiting goes first; the one showing
  keeps the screen until it closes, except that a celebration — or the
  tutorial, replayed from Help — interrupts a lower card, which comes back
  after.
- **Quiet between cards.** 6 s after one closes before the next opens, so a
  queue doesn't fire back to back. Celebrations and the tutorial don't wait.
  Each card has an identity, not just a kind: the next hint is another card,
  and waits out the gap like any other.
- **Not under the player's hands.** Nothing new opens while a button is held
  on the world (dragging the camera, laying blocks) or within 1.2 s of letting
  go or scrolling. Celebrations still do.
- **No card waits forever for an answer.** The first version kept a hint up
  until it was closed, as before — and in a browser run where nobody closed it,
  it held the slot from step 514 to the end while three moments queued behind
  it and overflowed into the Journal unseen. With one slot, a card that waits
  for an answer blocks everything after it. Now a hint goes after **30 s**
  (counted as seen: it has been on screen long enough to read), the crossing
  card after **30 s**, a moment's pill after **20 s** (into the Journal). The
  clock stops while the card is pointed at or tabbed into. The tutorial never
  goes by itself, and the goal card — the win — waits to be answered.
- **A takeover changes nothing.** Under the story, Help, Photo Mode, the
  journal or the unsaved-changes warning no card shows, and the one that was
  up comes back after, with no gap.
- **Two places.** Celebrations at the top centre. Everything else in **the
  card slot**, which is part of the left column — the way out, the season,
  Debug, the slot — so opening Debug pushes the card down instead of being
  covered by it. On a short window an open Debug scrolls, keeping the card
  above the toolbar. On a phone the slot docks above the toolbar.
- **Moments are pills.** One line, Keep and ×; left alone for 20 s it tucks
  into the Journal (*Waiting to be kept*) — see
  [journal.md](journal.md#e-events). Nothing optional waits on screen
  for an answer.
- **One event, one card.** The first season's moment carries the seasons hint
  as its second line, instead of a hint card of its own.

The rules are unit-tested (`tests/notices.test.ts`, eight tests), and checked
in the browser below.

**A card expired over and over.** The tick that lets a card go learns that
it has gone only at the next render, and a render can lag behind the tick
(by seconds, in headless Chrome). Until then each tick expired the same card
again — and each time took another moment off the queue. An expired card is
now closed by `settle` itself, and marked gone in the tick's view at once.

**The right column, and the widths between.** The world bar and the Photo,
Journal and Help row were placed separately — the row pinned 78 px from the
top — so when the bar grew (*Saving needs Firebase…*, or the Worlds menu
open) the row covered it, and the menu opened behind the row. They are now one
column, like the left; the bar sits above the row, so its menu opens over it.
A sweep of every HUD box against every other at ten widths, with the menu
closed, open and with a message, found three more collisions, each fixed:

| Width | Collision | Fix |
| --- | --- | --- |
| below 1,020 | world bar (300 px) × the centred objective (388 px) | under 1,040: the right column starts under the objective, the bar 260 px |
| below 890 | season card (235 px, under the exit) × objective | under 900: the season card starts below the objective |
| below 776 | the objective, placed from the centre, held to half the window: its title wrapped and it grew to 120 px | it takes its own width |
| 641–720 | the toolbar (684 px) off the screen; the card slot × the chips | the compact (phone) layout from 720 px, not 640 |

After: no overlaps at 1440, 1040, 1000, 900, 800, 760, 721, 720, 640 or 390
px, apart from the open Worlds menu lying over the chips, as a menu does.

**The mouse-help line** (*Drag to look around…*) ran under the toolbar's
Build button at 1440 wide, on one line from the left edge. It now wraps in
the space left of the toolbar (684 px wide there, so `50% − 376 px`), and is
hidden under 1100 px, where that space is too narrow to read; How to Play
says the same.

<p><img src="../images/journal-pill.jpg" width="60%" alt="The left column of Play with Debug open: the Debug panel's rows, and below it — pushed down by it, not under it — the first season's moment pill: 'Our first summer' with Keep and ×, and the seasons hint as its second line, 'The world changes with the seasons. Some plants grow, while others rest'"></p>

## How to Play and Help

One sheet, the same on the welcome page and in the game (**? Help**, top
right): the idea, looking around, the plants, time, living architecture,
inhabitants, building, seasons, saving, photos and the journal — a line or
two each, in the game's voice, nothing about how the simulation works (that
is the Lab's and How it works'). In the game it ends with **Back to the
game**, **Replay the tutorial** and **Watch the intro again**; on the welcome
page, **Begin a New World**. Esc closes it.

Replaying starts the tutorial from step 1 in the world as it is, with a new
spot searched for; steps already satisfied wait for a new action (a new
seed, new growth), except someone already awake, who is recognised.

## What is kept, and where

The player's onboarding is one record in this browser's `localStorage`,
`wildform.onboarding`:

```json
{ "v": 1, "story": "unseen" | "seen" | "skipped", "tutorial": "unseen" | "done" | "skipped", "hints": ["build", "season", …] }
```

- **The player's, not a world's.** Nothing about onboarding is saved with a
  world, and a world's save format didn't change. A world's own milestones —
  its first connection, first crossing, first waking — are the journal's,
  kept per world in IndexedDB, as before.
- **A new world gets the story** only while both story and tutorial are
  unseen, and **the tutorial** while it is unseen.
- **The current step isn't kept.** The steps depend on the world — a seed
  planted, growth, a sleeper — and an unsaved world is gone after a reload, so
  a tutorial interrupted there starts again from step 1 on the next new world.
- **Continue never starts it**, whatever the record says. Opening a saved
  world from the menu mid-tutorial stops the tutorial for that visit, without
  marking it done.
- **Returning players:** someone who finished or skipped the old four-beat
  opening (`wildform.game.tutorial-done`) is read as having done this one.
- **Blocked storage** (a private window) reads as a first visit; skipping
  still works for the visit.

## Architecture

    BuildGame / BuildViewport (simulation, unchanged)
      │  report: seeds, grown cells, step          Chronicle (journal events)
      ▼                                             │  first-crossing, discovery,
    GamePage ── signals ──► onboarding.ts           │  season, first-awakening
      │                      advance(t, signal)     ▼
      │                      card(t), storyScenes  milestones(): celebrations, hints
      ▼
    notices.ts: settle() — which one card is on screen
    Guide.tsx: StoryCard, CoachCard, HintCard, MomentPill · HowToPlay.tsx
    ViewportApi: focus(view, seconds), mark(cell)

- **`src/game/onboarding.ts`** — pure: the tutorial's state machine
  (`advance`), each step's card, the story's scenes, the hints' words, the
  stored record (`loadPrefs`, `savePrefs`, `guidance`) and the spot search
  (`spotCandidates`, `grows`, `firstSpot`). No React, no three.js; tested in
  Node.
- **The tutorial's signals** are what the game already reports, not new
  events: `plant_placed` (the game's planting count rose), `growth` (cells
  grown by every plant, from the growth model, and the step),
  `inhabitant_awakened` (from `game.residents`, the record the journal's
  `inhabitant_awakened` event is made from), and the card's `next` and
  `skip`.
- **Celebrations and hints** come from the journal's Chronicle — the same
  events that make memories and postcard offers — through one function,
  `milestones`. The Chronicle now keeps watching when the journal can't be
  stored (a private window): the first crossing is still celebrated, nothing
  is recorded.
- **Separate from the simulation.** The inhabitants' state machine, growth,
  saving and the journal never read the tutorial; it only reads them.
- **The viewport** gained two things the game can ask of the camera:
  `focus(view, seconds)` — an eased glide to the opening view, a wider one, a
  nest, a cell, a structure or an inhabitant, stopped the moment the player
  grabs the camera — and `mark(cell)`, the spot's marker. Its report gained
  `grown`. The architecture and inhabitant views Photo Mode uses were pulled
  out into functions so `focus` shares them.
- Play now starts with **Climber** in hand rather than Build: planting is the
  first verb, and a click on the lawn while looking around no longer lays a
  block.

## Accessibility and small screens

- **Keyboard.** Every button is a real button; the coach's, the story's and
  the sheet's are reached with Tab and show a yellow focus ring. The story's
  Next takes focus as each card appears; → moves on, Esc skips. Esc closes
  How to Play (a native dialog) and dismisses a hint.
- **Reduced motion.** With `prefers-reduced-motion`, every camera move is a
  cut, the toolbar's pulse is a still ring, and the cards don't fade or rise.
- **Contrast.** Dark text on the panels' cream; the story's white words carry
  a shadow and sit over a darkened foot of the screen.
- **Full screen.** `F` fills the screen with the game; `F` or Esc gives the
  page back. Not while typing a caption or a world's name.
- **The moment pill's clock** stops while it is pointed at or tabbed into, so
  a keyboard or slow reader isn't raced by it.
- **Phone width.** The game's voice (the toasts) moves under the left
  column: 104 px from the bottom put it over the toolbar's three rows.
  The card slot becomes a sheet above the toolbar
  (which wraps to three rows, 194 px tall at 390 wide — at 132 px they slid
  under it). **Photo, Journal and Help** are icons at the top right: they used
  to sit at `bottom: 96px`, behind that toolbar, where they couldn't be
  pressed at all.
- **Touch.** Pinch and two-finger drag are the camera's own; nothing in the
  opening needs hover.

## Tested

`tests/onboarding.test.ts`, seven tests: the five steps in order and on what
the game reports; what the player already did counts, nobody is trapped, and
Skip works from anywhere; a stuck seed noticed by growth steps (and the card
without a ring when there is no spot); the stored record, the legacy flag,
garbage and blocked storage; the story saying only what is true; and on
Play's own world with Play's own population, the spot below a sleeper's nest
growing as its trial did and waking that sleeper within 30 s at 4×.

In headless Chrome against the dev server, real clicks where a player would
click:

| Flow | What was checked | Result |
| --- | --- | --- |
| A — first time | Welcome → How to Play → Begin → four story cards → tutorial: Continue; Climber highlighted; a real click on the ring planted (seeds 0 → 1); ▶ highlighted; after 13 half-seconds at 4× *Bramble is awake!* (woke at step 188, the spot's own sleeper); Show me; all three plants highlighted; Start exploring | passed; record `story: seen, tutorial: done` |
| B — returning | Record `done`; Begin → no story, no coach; welcome with no saved world: Continue disabled, *No saved worlds yet*; after a save: enabled | passed |
| C — skip | Skip intro, then Skip tutorial; a reload's new world shows neither | passed; `skipped, skipped` |
| D — replay | Help → Esc closes it → Help → Replay the tutorial → step 1, then step 2 with its ring | passed |
| E — existing world | A world grown to the goal with two awake, saved, then opened via Continue with the record cleared | no story, tutorial, celebration, crossing card, hint or wake-up line |
| F — first connection | The stepping-stone recipe: card at step 736, time still running at 873; See it; later *Bramble made it across!* at step 2,506. Rerun with one card at a time: goal at 738, See it closed it and a pill took the slot after; the crossing at step 2,050 was the only card on screen, with 6 moments waiting in the Journal | passed |
| G — sizes | 1440 × 900, 1280 × 720, 390 × 844 | coach, sheet and Help all reachable after the phone fix |
| H — Guided Start, first visit | World 1, layout 3: setup (plan 380–473 ms) → Begin → four story cards → Continue → the spot clicked, planted → ▶ ⏩ → *Build a little*, the suggested block (5, 0, 6) shown → Show me → Build, the block clicked: the player's, 30 → 29 left → step 5 → a Spreader on a terrace → done | passed, no errors |
| H — one card at a time | Debug open, grown to step 1,650 at 16×; every 500 ms, every card's box against every other card and the HUD | never more than 1 card; no overlap; the hint below Debug (Debug ends at 547 px, the card starts at 557) |
| I — the pill's life | The card log, in the page: pills expired after 20.1–20.2 s (25.7 s once, under load); the next card came 6.0–7.8 s after one closed; each card expired once; the goal card opened at once | passed |
| J — merged season | *Our first summer* with the seasons line, no separate hint; afterwards `postcard` and `season` both marked seen | passed |
| K — the Journal | 3 moments tucked away (by time or a full queue): listed newest first with their pictures loaded; Keep opened the editor and the count went 3 → 2 | passed |
| L — phone | 390 × 844: the slot docked above the toolbar (pill ends at 632 px, toolbar starts at 650); the Journal count on the icon's corner | passed |
| M — full screen | `F` entered the browser's full screen, `F` again left it | passed |

Also with reduced motion on (every view a cut, to check where each glide
ends) and with the keyboard (Tab reaches *Skip tutorial*). `npm test`, lint
and build pass; the growth regression's hash is unchanged (320cd31d).

The headless checks of the card clock needed a slower clock. A frame there
takes seconds, so a 20 s pill was 16 s old before a check first saw it, and
gone before a screenshot finished. A development build reads
`window.__noticeClock`, if a test sets one, for everything the cards time;
the phone checks ran it at a tenth of real time.

**Not run:** a private window (the Chronicle carrying on without storage is
in the code, untested), a touch device, and a screen reader.

## Notes

- **A race in starting the opening.** The effect that starts it marked
  itself started and then waited 60 ms; when the viewport handed over a new
  camera API inside that time (it mounts twice in development), the timer
  was cancelled and the opening never began. It is marked only when it
  actually starts.
- **The ring was a sliver.** At 0.85 units across and depth-tested, it showed
  from the opening view as an arc beside a door. It is now 1.5 across, drawn
  over what is in front of it, with a pale fill.
- **Then the ring looked strange.** At 1.5 across and drawn over
  everything, it stood on the wall as a yellow hoop — read by a player as an
  odd object, not a place. It became a marker: a soft glow on the wall where
  the seed goes, breathing slowly, and a seedling pin bobbing above it that
  always faces the camera and draws over what is in front of it. The pin's
  seedling is drawn, not an emoji: headless Chrome has no colour-emoji font
  and drew an empty badge. At 1.3 units wide the pin was about 20 px from the
  opening view; it is 2.4. With reduced motion, neither moves.
- **"Highlight Climber" when Climber is already chosen.** Play now starts
  with Climber in hand, so the planting step keeps it highlighted anyway: the
  highlight says *this one*, not *pick something*.
- **The meet step is gone.** Step 4 used to wait for someone to wake
  (*Someone's stirring…*, with *Carry on without waiting*, because waking
  depends on where the player planted and waiting would trap them). Building
  is half of what the player does, and the tutorial never taught it, so step
  4 teaches it now. Waking is still said when it happens.
- **Why building is taught later.** The old opening began with it (*Mind the
  gap*), which is right about the goal — plants reach about five columns, the
  buildings are eight apart — but asks a new player to plan before they've
  seen anything grow. It comes fourth, after the first growth: a block is
  something to give a plant that is already growing.

## Limitations

- **Timing in a real browser wasn't measured.** Headless Chrome renders with
  software WebGL: the page took about 100 s to boot in development there,
  and the spot search 1.8 s. The opening's own logic adds no blocking work
  beyond the search, which now runs in steps, but how it feels on a laptop
  with a GPU is unmeasured.
- **The glides were judged at their ends.** Headless frames come seconds
  apart, so the camera moves were checked with reduced motion (each view
  reached at once) and their paths only by reasoning: a straight eased line,
  which can pass close to a building between far views.
- **No stranded hint**, as above: nothing in Play strands an inhabitant.
- **The cards' timings are wall-clock and unfelt.** 20 s for a pill, 30 s for
  a hint, 6 s between cards were chosen, not tuned with players, and on a
  real machine they were never watched: headless frames come seconds apart.
- **A late moment is still offered.** A moment queued behind a long hint or
  the tutorial is shown when its turn comes, with the scene captured when it
  happened — so *Bracken woke up!* can arrive a season later. Only the queue's
  limit (three) and the pill's life bound it.
- **The world's opening view on a phone** shows the two buildings at the
  screen's edges, story included; *Show me* on the planting step is how a
  phone player finds the marker.
- **Signing in** for Continue happens on the site bar, outside the game; the
  welcome page says so, but doesn't offer it itself.
