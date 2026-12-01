# Postcards and the World Journal

Jessica Hsiao · Procedural World Building — Wildform

Play keeps a record of the world it runs. The player can stop time and take a
photograph, turn it into a postcard, and keep it; the game notices its own
milestones — the buildings joined, a first autumn, a new kind of structure, the
first time an inhabitant crosses — and offers to keep those too. The **World
Journal** collects all of it, per world, in three parts: the postcards, a
memory book for each inhabitant, and a record of the living architecture that
has grown.

Nothing in the journal is invented. Every entry is something the simulation
already tracked, read off it the moment it happened.

![The postcard editor: a photo of Fern on a bridge, framed in the Nature journal style, with the style buttons, title and caption fields, and the season and world-name checkboxes beside it](../images/journal-postcard-editor.png)

## Contents

- [A. Why a journal](#a-why-a-journal)
- [B. Photo capture](#b-photo-capture)
- [C. The data model](#c-the-data-model)
- [D. Persistence](#d-persistence)
- [E. Events](#e-events)
- [F. Inhabitant memories](#f-inhabitant-memories)
- [G. Architectural discoveries](#g-architectural-discoveries)
- [H. Performance](#h-performance)
- [I. Testing](#i-testing)
- [Code](#code)
- [Notes](#notes)

## A. Why a journal

Wildform is a game about outcomes the player does not design. They place the
blocks and the seeds, and the plants decide the rest: which structure forms,
where, and when. Inhabitants then decide for themselves whether to walk onto it.
That makes each world's history its own, and it is easy to miss: a bridge
matures at step 390 while the player is looking elsewhere, a creature crosses it
thirty seconds later, and neither event leaves a trace on screen.

The journal is how those stories are kept. Each of its three parts answers to
one of the project's systems:

- **Postcards** are for the world as it looks. Procedural worlds are seldom the
  same twice, so a picture of this one is worth keeping.
- **The memory book** is for the inhabitants. Their utility AI and state
  machine ([inhabitants.md](inhabitants.md)) already give each one a nature and
  a history of choices. The book makes that visible as a short list of firsts,
  under a name, so the creatures read as individuals and not as a crowd.
- **The architecture record** is for the grammar
  ([build.md](build.md), [architecture.md](architecture.md)). It shows which of
  the eight kinds this world has grown, how each instance formed, and which kinds
  it hasn't found yet. Discovery then becomes something to collect.

The design rule throughout is that the journal reads the simulation and never
steers it. Nothing recorded changes what grows or what an inhabitant does.

## B. Photo capture

**Photo Mode** (📷 Photo, top right in Play) stops time, hides every piece of
the interface except its own bar, and keeps the game's camera: drag to orbit,
right-drag to pan, scroll to zoom. A lens slider sets the field of view from 18°
to 60°. Three presets frame something real:

- **World** — the opening view.
- **Architecture** — each press, the next structure (mature ones first), from
  the side its wall faces.
- **Inhabitant** — each press, the next inhabitant, looking at its face.

Esc or Done leaves, and time runs again if it was running.

![Photo Mode framing Fern on the bridge: everything but the Photo Mode bar is hidden, and the bar names what the preset framed](../images/journal-photo-mode.jpg)

**Framing without obstruction.** A preset tries a dozen or more camera
positions and keeps the first with nothing in the way. Each candidate is scored
with two kinds of ray:

- a 3 × 3 cluster aimed at the subject itself, stopped just short of it — any
  hit hides the subject, so each counts four;
- a 5 × 5 grid across the frame, stopped three-quarters of the way out, for
  foreground clutter.

Both kinds of ray test the town and every mesh grown on it (`clearest` in
`BuildViewport.tsx`). Each half was added after a failure seen on screen:

- A single ray to the target missed a neighbouring building that filled half
  the frame, because it stood beside the line of sight, not on it.
- The frame grid alone then missed a Climber's stem lying across a creature's
  face. The stem was too close to the creature to be inside the three-quarter
  mark.

The ray test is over meshes only. The falling leaves are `Points` without a
position attribute, and three.js throws when asked to raycast them.

**The capture.** The shutter calls the viewport's `capture(2400)`:

1. Hide the build ghost, the pointer marker and the Debug overlays.
2. Set the renderer's pixel ratio so the canvas's long side is 2400 px, and
   resize the season effects to match.
3. Render once and copy the drawing buffer into a 2D canvas in the same task,
   before the browser can clear it.
4. Restore the size, the ratio and the hidden objects, and render again.
5. Encode the copy as JPEG at quality 0.92.

The picture is drawn from the scene, not from the page, so no button can appear
in it. It is the same camera, so the photo is exactly the view the player
framed.

**The postcard.** `composeCard` (`postcard.ts`) draws the photo at 1600 px wide
into one of four styles, on a plain 2D canvas:

| Style | What it is |
| --- | --- |
| Classic | A cream card, a Wildform stamp, a postmark carrying the season and the world's name |
| Polaroid | A white instant-photo frame, the title handwritten below |
| Nature journal | Lined paper, the photo taped on, a pressed sprig |
| Minimal | The photo with a thin margin and a quiet line of type |

The type is Fredoka, with Caveat for handwriting, from Google Fonts. They are
loaded before the first card is drawn, so a card never falls back to the system
font. The title (60 characters) and caption (140) are fitted and wrapped. Two
checkboxes decide whether the season ("Summer · Year 1") and the world's name
appear. The preview *is* the card, drawn as it will be saved or downloaded.
**Download PNG** encodes it losslessly.

![A Classic postcard: the world from above, a bridge between the two buildings, a postmark reading "Summer · Year 1 · Meadow Hollow" and a Wildform stamp, titled "A day in Wildform"](../images/journal-card-classic.jpg)

## C. The data model

Everything is versioned (`JOURNAL_VERSION`, now 1) and keyed by world
(`model.ts`).

**`WorldEvent`** is one thing that happened, and one memory.

| Field | Meaning |
| --- | --- |
| `id` | `${world}\|${key}`: unique across every world on the device |
| `key` | Deterministic per world: `connection`, `season:2`, `structure:4`, `discovery:bridge`, `rescue:1`, `inh:3:visit:balcony`, `inh:3:cross`, `first-crossing`, `inh:3:reach`, `inh:3:awakened`, `first-awakening`, `inh:5:settled`, `first-settlement` |
| `type` | `connection` · `season` · `discovery` · `structure` · `crossing` · `reach` · `visit` · `rescue` · `inhabitant_awakened` · `inhabitant_settled` |
| `step`, `season`, `year` | When it happened in the world; for a structure, when it formed |
| `at` | When it was recorded, in wall-clock time |
| `inhabitant`, `name` | Whose memory, if anyone's, with the name it had |
| `home`, `nest` | For a waking: its home building (0 west, 1 east) and its nest |
| `structure`, `kind` | The structure involved, and its kind |
| `formation` | For structures: what met (`combo`), the step it formed (`born`), the node cell, its two ends, and whether it joins two buildings (`joins`) |
| `quiet` | Already there when the journal began: real, but not seen happening |
| `postcards` | Ids of the postcards that keep this moment |

**`Postcard`** holds the metadata only, never the pixels: `id`, `world`, `at`,
`step`, `season`, `year`, `title`, `caption`, `style`, `showSeason`,
`showWorld`, `worldName`, `source` (`photo` or `moment`), the linked `events`,
`inhabitants` and `structures`, and the photo's `width` and `height`.

**Images** are stored apart from the metadata, keyed by postcard id:
`{ photo, thumb }`, a 2400 px JPEG and a 480 px JPEG thumbnail. The finished
card is not stored. It is composed again from the photo and the metadata
whenever it is shown or downloaded, so editing a title or changing the style
costs no re-encoding and no lost quality.

**Memories and discoveries are views of events, not records of their own.** An
inhabitant's memory book is that inhabitant's events. The architecture record
is the `structure` and `discovery` events, matched against the shared list of
the eight kinds (`src/architecture/entries.ts`). That list moved out of the
Architecture page so the page and the journal describe a structure in the same
words.

**`JournalWorld`** — `{ key, name, at, saved }` — is one row per world with
journal records, used for the world picker.

## D. Persistence

The journal lives in this browser's **IndexedDB**, in the database
`wildform-journal`, with four object stores:

| Store | Key | Holds |
| --- | --- | --- |
| `events` | `id`, indexed by `world` | Every event (memory) |
| `postcards` | `id`, indexed by `world` | Postcard metadata |
| `images` | postcard id | `{ photo, thumb }` blobs |
| `worlds` | `key` | The worlds with records, by their last known name |

**Nothing is stored remotely.** World saves go to Firestore when signed in
([firebase-setup.md](firebase-setup.md)), but the journal does not. That keeps
pictures out of Firestore's 1 MiB documents and out of the saved world, so a
save is no larger than before and older saves load exactly as they did. Nothing
in `worldState.ts` changed. The footer of the journal says so plainly — "Kept
in this browser only — not synced to your account or other devices" — and shows
the browser's storage in use.

**How records follow a world.** A journal key names each world:

- `world:<firestore id>` once the world is saved;
- `local:<random>` before that.

A new world gets a fresh local key the moment it replaces the old one. On its
first save, the records under its local key move to its Firestore key
(`rekeyWorld`): events re-keyed, postcards re-pointed, the world row renamed.
Its chronicle is *renamed* rather than started again (see [Notes](#notes)).
Opening a saved world uses that world's key, so its journal is there again. A
world never saved keeps its records under its local key, and is still listed in
the picker as "Untitled world (never saved)".

**Errors.** Every storage call can fail: a private window, a full disk. A full
disk gives "There's no room left in this browser's storage for the journal.
Delete some postcards, or download them, and try again." Without storage at
all, the game plays on and nothing is remembered.

**Compatibility.** Every record carries `v`. The database opens at version 1
and creates only stores that are missing, so a later version can add stores
without touching these. A structure kind the code doesn't know (a journal
written by a later version) reads as "a structure" instead of failing — tested.

## E. Events

One class watches the world and says what happened: the **Chronicle**
(`chronicle.ts`). Play hands it the game, the inhabitants and the walkable graph
four times a second, from the frame loop. It reads only what the simulation
already tracks:

| Event | Detected from |
| --- | --- |
| `connection` | `game.goalComplete` turning true |
| `season:N` | `seasonAt(step)` reaching a season not seen before |
| `structure:id` | A new entry in `game.living`, with its formation record |
| `discovery:kind` | The first structure of its kind |
| `rescue:id` | A rescue whose status (`rescueStatus`) reads `connected` |
| `inh:id:visit:kind` | An inhabitant standing on a structure of that kind (`standingOn`, from the walkable graph) |
| `inh:id:cross`, `first-crossing` | An inhabitant reaching another building after walking a structure since it left the last |
| `inh:id:reach` | An inhabitant on a building other than the one it was first seen on |
| `inh:id:awakened`, `first-awakening` | A resident's `awakenedAt` set: it finished waking in its nest ([inhabitants.md](inhabitants.md#homes-sleeping-nests-and-awakening)); dated by that step |
| `inh:id:settled`, `first-settlement` | A settler out of its pod ([settlement.md](settlement.md)): its name at arrival, home and pod id, dated by the step it stepped out. Keyed by number, so a rename doesn't make it new. The first is a milestone that can be offered as a postcard |

**Deduplication.** Keys are deterministic, and the Chronicle keeps the set it
has seen. An event is created once per world, however often it is observed.
When a world is opened, its stored keys are adopted, so reopening adds nothing
twice.

**Quiet events.** On opening, the Chronicle is *primed* with the world as it
stands. Structures already there are recorded with `quiet: true`, and dated by
the step each formed. The goal, if met, is recorded the same way. Seasons
already reached are marked seen without being recorded, because when they
happened isn't known. A world reopened in autumn doesn't announce its first
autumn.

**Suggestions.** Only a world's milestones are suggested — `connection`,
`season`, `discovery`, `rescue`, `first-crossing`, `first-awakening` and `first-settlement` — and
never a quiet one. Each waking is also said once in the game's own voice
("Pip woke up!"), through the same toast as every other line.
An inhabitant's own firsts go into its memory book without interrupting. The
rules against nagging:

- at most one suggestion per kind every **45 seconds**;
- a queue of at most **three**, shown one at a time — and only when no other
  card is up: a suggestion is the lowest of the game's cards, after the
  celebrations, the tutorial and the hints, and waits 6 s after any of them
  closes ([onboarding.md](onboarding.md#one-card-at-a-time));
- a suggestion is a **pill**, never a modal: the moment's title, **Keep** and
  **×**. It doesn't wait for an answer. Left alone for **20 seconds** (the line
  along its foot runs down; pointing at it stops the clock), it tucks into the
  Journal, where *Waiting to be kept* holds up to **six**, newest first, with
  **Keep** and **Let go**. A count on the 📖 chip says how many. A suggestion
  arriving with the queue full goes straight there instead of being dropped.
- the first season's pill also carries the seasons hint, on the same card: the
  season change used to raise a hint, a suggestion and a toast at once.

Waiting moments are kept for the visit only — each is a capture in memory,
never written to IndexedDB — and go when the world is replaced. A suggestion
whose capture failed has nothing to keep later: its pill offers **Photo**
instead of Keep, and it isn't tucked away.

**The moment itself.** A brief event — a creature mid-crossing — is over by the
time the player looks up. So when a suggestion is made, the scene is captured
there and then (at 1600 px), from the player's view at that moment. *Keep this
moment* opens the editor on that picture, titled from the event ("They're holding
hands!", "Our first autumn", "Something new is growing!", "Pip made it across!",
"A little help goes a long way."). The postcard is linked to the event it keeps.

![A moment's pill in Play, under the open Debug panel: a camera icon, 'Our first summer', a green Keep button and a close ×, and under them the seasons hint on the same card, 'The world changes with the seasons. Some plants grow, while others rest.', with a thin green line along its foot running down](../images/journal-pill.jpg)

![The World Journal's Postcards page with a dashed band at the top, 'Waiting to be kept — Moments you didn't get to. They stay until you leave this world', holding three cards with their captured scenes: 'Something new is growing!' (Autumn), 'Bracken woke up!' (Spring) and 'Something new is growing!' (Spring), each with Keep and Let go](../images/journal-waiting.png)

## F. Inhabitant memories

Each inhabitant has a **name**: one of 24, shuffled by the world's seed and dealt
by the inhabitant's number. It is the same seeding as their natures, so a
reloaded world has the same characters under the same names, and no two in a
world share one.

Its **nature in a word** comes from the two traits the mind actually uses
(`mind.ts`): curiosity (0.25–0.85) and caution (0.2–0.8).

- **Curious** or **cautious**: whichever leans further from the middle, if it
  leans by 0.1 or more.
- **Easygoing**: otherwise.

Sociability is stored by the mind but used by nothing, so it isn't claimed.

The milestones are a small set of firsts, never every step or decision:

- the first time on each **kind** of structure (`visit`);
- the first **crossing** from one building to another over a structure;
- the first time on a building other than its own (`reach`);
- a **rescue**, when the way home it was given joins;
- its **waking** in its nest: "Pip woke up and discovered the world outside
  its nest."

Until it wakes, the book says it is asleep in its nest, on which building.

They come from where it stands on the walkable graph. The FSM's states
(travelling, idle, resting, sheltering…) aren't recorded, because they change
every few seconds. What a memory says is worded by nature, and only in ways the
mind models — curiosity draws it to unseen structures, caution holds it back:

- Curious: "Momo went straight to see the balcony."
- Cautious: "Momo finally stepped onto the balcony."
- Easygoing: "Momo wandered onto the balcony."

No feelings are attributed, because nothing in the simulation has them.

The book shows a portrait in the inhabitant's coat colour, its nature, what it
is doing now (its live behaviour and goal), its memories by season, and the
postcards it appears on.

![The memory book: six inhabitants listed with portraits; Clover's page says Curious, now exploring, and one memory — "Clover went straight to see the bridge."](../images/journal-memory-book.png)

## G. Architectural discoveries

There are two levels:

- **The kind** (`discovery:bridge`): the first of its kind in this world. It is
  the entry in the record, with the kind's description from the shared list.
- **The instance** (`structure:4`): every structure that formed, with its
  formation record.

| Formation field | From |
| --- | --- |
| `combo` | What met at the node (`climber+spreader`, `spreader+draper`, …) |
| `born` | The step it formed |
| `node` | The cell it formed at |
| `from`, `to` | Its two ends, as town cells |
| `joins` | Whether `to` is a block of a different building from `from` (the town's flood-filled masses) |

Each instance is worded from that record only, for example: "Formed where a
Climber and a Spreader grew over each other, and it reached another building."
Kinds not yet grown are shown as "?" placeholders, so the record reads as a
collection with gaps.

Each kind's entry also shows:

- when it was first grown here;
- the world's milestones;
- postcards linked to an instance;
- a link to the Architecture page, which shows how each kind forms step by step.

![The architecture record: Bridge (2 grown) and Balcony (1 grown) above six placeholders; the Bridge page lists Bridge #1 at step 390 with a linked postcard, and Bridge #2 at step 400](../images/journal-architecture.png)

## H. Performance

All figures were measured in headless Chrome on SwiftShader (software WebGL),
the only renderer in this environment. GPU timings will differ, and these
aren't them.

| What | Measured |
| --- | --- |
| The Chronicle's `observe`, per call (Node, the studio's scenes, 480 calls each) | 0.002–0.004 ms |
| Calls a second | 4 (every 250 ms of the frame loop) |
| Shutter to editor, 2400 px capture (SwiftShader, 3 runs) | 3.6–6.6 s |
| Composing a card (any style) | 1–2 ms |
| Encoding a card as PNG | 67–124 ms, ~2 MB |
| Stored photo, 2400 × 1500 JPEG at 0.92 | 0.37–0.54 MB |
| Stored thumbnail, 480 px JPEG | 23–27 KB |
| Making the thumbnail | 7 ms |

Most of the shutter time is the software renderer drawing 3.6 million pixels.
It is the one cost that scales with the capture size, which is why suggestions
capture at 1600 px, not 2400.

How memory is managed:

- The grid shows thumbnails, not photos. Each thumbnail is turned into an object
  URL only once it is drawn (lazily), and every URL is revoked when it leaves
  the page.
- Decoded `ImageBitmap`s are closed when the editor or viewer closes.
- Composed canvases are zeroed after use.
- At most nine suggestion captures are held at once: three queued and six
  waiting in the Journal. A waiting moment's picture is an object URL made when
  it is drawn and revoked when it goes.
- The storage figure in the footer comes from `navigator.storage.estimate()`.

## I. Testing

**Unit tests** (`tests/journal.test.ts`, 8 tests, in the studio's real scenes)
cover:

- **Priming.** Opening a world records what's there quietly, suggests none of
  it, and dates each structure by its formation step.
- **Formation.** A structure formed while watched gives one structure event and
  one discovery per kind, both dated by formation, with words for what met.
- **Deduplication.** Watching longer, or reopening with the stored keys, records
  nothing twice.
- **Renaming.** A world's first save renames its chronicle: what it saw stays
  seen, and new events carry the new key.
- **Inhabitants' firsts.** In the bridged scene: onto the bridge at 3 s, across
  it at 31 s and 38 s, then the other building. Each first is named and
  recorded once, and there is one world-first crossing.
- **Names.** Stable, unique within a world, and different between worlds.
- **Nature.** The thresholds on the two traits.
- **World lines.** Every milestone kind has words, including a kind this
  version doesn't know.

**In the browser**, by driving Play over CDP:

- **Photo Mode.** The step held at 760 over 2.5 s, and only the viewport and
  the Photo Mode bar showed. After Done the game ran on.
- **Presets.** Each framed its subject. Screenshots were checked before and
  after the occlusion fix.
- **Postcards.** All four styles composed and looked at. A PNG downloaded.
- **Saving and editing.** Saved to the journal ("Saved to your journal." within
  0.5 s). Reopened in the viewer, retitled and saved.
- **Persistence.** After a reload, the earlier world's postcard was there under
  "Untitled world (never saved)".
- **Deletion.** Deleting asked to confirm first. The postcard went; its 6
  memories stayed.
- **Suggestions.** Growing a world through its goal suggested, in order:
  "They're holding hands!", "Our first summer", "Something new is growing!".
  Nothing was suggested again in the next 9 s.
- **Keep.** It opened the editor on the captured scene, titled from
  the event. The saved card was linked to the `connection` event.
- **Moving records.** `rekeyWorld` moved 7 of 7 events and the postcard with
  its images.

The whole suite passes (129 tests when the journal landed; 141 with homes); `tsc`, ESLint and the build are clean. The game regression (hash
`320cd31d`) is unchanged: the journal reads the world and never changes it.

**Known limitations:**

- **Device only.** A journal is kept in one browser on one device: it doesn't
  follow a signed-in world to another device, and clearing site data clears it.
  Syncing the metadata to Firestore, with images in Storage, is the obvious
  next step. Storage is written but switched off (firebase-setup.md).
- **Not verified signed in.** The move of records on a world's first save is
  tested as a function, and in the browser by calling it directly. It hasn't
  been checked through a signed-in save here.
- **A quiet visit.** An inhabitant first seen on a structure records that visit
  as soon as it is seen, though it may already have been there.
- **Fallback framing.** When every candidate view is blocked, a preset keeps the
  least blocked one, which can still be busy.
- **No custom stickers or frames.** The four styles are fixed.

## Code

`src/journal/`:

| File | What it holds |
| --- | --- |
| `model.ts` | The records: `WorldEvent`, `Postcard`, `JournalWorld`, the version |
| `chronicle.ts` | The Chronicle: events from the world, keyed, once each; what is suggested and how it is titled |
| `names.ts` | Names by seed and number; a nature in a word |
| `wording.ts` | Memories, world milestones and formations in words |
| `store.ts` | IndexedDB: events, postcards, images, worlds; moving a world's records to its saved key |
| `postcard.ts` | The four styles, drawn; PNG, thumbnails, download |
| `PhotoMode.tsx` | Photo Mode's bar: presets, lens, shutter |
| `PostcardEditor.tsx` | The editor: style, title, caption, season and name, save and download |
| `Journal.tsx` | The World Journal: postcards (with the viewer), inhabitants, architecture |
| `journal.css` | Their look, and hiding the interface in Photo Mode |

Elsewhere:

- `src/build/BuildViewport.tsx`: `photo` (time stopped, no building), the
  `capture` / `preset` / `fov` API, and `observe`, called four times a second.
- `src/game/GamePage.tsx`: the journal's key per world, the Chronicle,
  suggestions (the queue and the waiting moments), and the chips.
- `src/game/Guide.tsx`: the suggestion's pill (`MomentPill`).
- `src/architecture/entries.ts`: the eight kinds' descriptions, shared with the
  Architecture page.
- `tests/journal.test.ts`.

## Notes

**Priming had to move out of the frame loop.** The first version primed the
Chronicle on its first look, which happens in the frame loop. An idle world
draws no frames, so a world grown before anything moved was primed *after* the
growth: everything was recorded as "already there", and none of it was
suggested.

Starting the chronicle only once the stored keys had been read failed in the
same way, for the length of the read. It now starts and primes synchronously,
the moment the world's key is known. It holds back what it sees until the
stored keys arrive, then drops anything already in the journal.

A third bug hid behind the second. The effect's cleanup flag stopped the read
from ever completing when the effect re-ran for an unrelated reason, so events
were held back for good. Whether a chronicle is still current is now tested by
identity, not by a flag.

**An inhabitant first seen on a bridge was never tracked.** Tracking waited
for it to stand on a building, so a creature that spawned on a structure and
stayed there was never followed, and its visits were lost. It is now tracked
from first sight, wherever that is.

**Structure events are dated by when they formed, not when they were noticed.**
In the first version, a discovery observed after a jump in steps said "first
grown at step 820" while its own instance said 540. Both now take `born`, with
the season computed from it.

**A world's first save renames the chronicle; it doesn't restart it.**
Restarting meant priming again while the records were being moved, and that
recorded the world's whole history as quiet a second time.

**The Classic postmark was unreadable.** "Summer · Year 1 · Meadow Hollow"
fitted into the ring on one line came out at 10 px. It is now split over two
lines on a wash of card colour.

**Not built:** a seasonal time-lapse (out of scope), custom stickers, and
sharing outside the browser beyond the PNG download.
