# Inhabitant motion: why the residents shake

Jessica Hsiao · Procedural World Building

The final-review drafts' inhabitant shots looked glitchy. Residents snapped back and forth, shook where
one surface met another, and were shoved sideways for a frame. This report measures what the eye picked
up, traces each kind of glitch to the line that causes it, and lists fixes for later. **Nothing here has
been changed in the game.** With the review close, the footage was re-shot around the problem instead (the
R11–R16 clips; [capture notes](../project/final-review-capture.md#inhabitant-session-r11r16)).

## How it was measured

`scripts/capture/session.mjs` can log every resident on every frame (`s.track`). The log holds exactly
what `inhabitantMesh.ts` draws the body from: the path position, the body-spacing `offset`, the push
out of solids (`exit`), the surface `up`, the `heading` and the `stand` height. It also records the
cell the resident stands on and what that cell belongs to.

`scripts/capture/motion.mjs` turns the log into per-frame measures, and flags these:

| Flag | Measure | Threshold |
| --- | --- | --- |
| about-face | the heading's change in one frame | > 60° |
| wobble | a turn > 8° undone by an opposite turn within 1 s | any |
| shove | the second difference of the drawn offset (offset + exit + stand·up), in simulation units | > 0.03 |
| tilt | the surface up's change in one frame | > 14° |
| flip-flop | the up turning back toward where it was within 1 s | any |
| snap | the path position moving more than twice a frame's walk | > 0.05 |
| bounce | back on a cell left less than 1 s ago | any |
| stuck | under way, yet less than 0.12 units in 2 s | any |

The shove threshold is set from the data. While walking, the median second difference is 0.0002,
which is invisible. The 99th percentile is 0.10–0.33. A threshold of 0.03 is about 7% of the body's
height in one frame. A single turn below 60° is not flagged. Walking anywhere means changing
direction, and what looked wrong on screen was turning *back*.

The flags were checked against the V03 draft's shots before being trusted. The two ranges that looked
worst on screen are also the two that measure worst:

| V03 shot | Source range | Measured |
| --- | --- | --- |
| C27 | R02 balcony take 1, 1–6 s (Blossom) | shoves to 0.32, 8 wobble frames, 4 steep tilts, an 81° snap, stuck |
| C39 | R01 explore, 6–14 s (Bark) | a 154° snap, shoves to 0.17, 8 wobble frames, 4 steep tilts |
| C28 | F02 debug, 10.45–16 s | 7 shove frames, to 0.225 |
| C30 | F01 follow-2, 10.6–12.9 s | a 180° about-face, wobble |
| C06 | F01 follow, 0.3–2.8 s | one ordinary 45° turn; nothing flagged |

The winning world has to be measured at the recording's own size, 1920 × 1080 at scale 2. Its
playthrough plants seeds by clicking projected screen points. At 960 × 540 a click lands on a
neighbouring cell often enough to grow a different world: the first scout had the wrong residents on
the bridge. Worlds built in code don't depend on the viewport. Their recorded clips replay the
scout's resident positions exactly, with a worst difference of 0 on every frame checked.

## What the residents do

These figures come from six worlds watched at 1× for 150–180 s each: the developed town in four
seasons, the town with Drapers, and the winning world after its win. Together they give 31.2
resident-minutes awake, of which 16.1 were spent walking. Per minute of walking:

| Flag | Frames flagged per walking minute |
| --- | --- |
| shove | 98 |
| wobble | 53 |
| about-face | 12 |
| tilt | 6.6 |
| flip-flop | 6.4 |
| stuck | 1.1 |
| snap | 0.4 |

The turns cluster on the cell grid's angles. Of the 1,074 turns over 8°, rounded to the nearest
45°: 660 were 45°, 77 were 90°, 44 were 135° and 49 were 180°. The other 244 were under 22.5°.

Calm is common, but walking calmly is rare. Clean windows of six seconds or more turn up in every
world, but most of them are residents resting, observing or idling. Across the six worlds there were
18 windows of six seconds or more of walking with nothing flagged. Seven of them are on walls, where
the body points out of the wall rather than standing up. The longest was 16.5 s, up a wall.

## Causes

**1. The heading snaps at every cell.** `agent.ts` `move()` sets
`a.heading = norm(along)` (line 788) to the direction of the cell being walked to, with no smoothing.
Cells have eight neighbours (`building.neighbours[c * 8 + k]`). So an A\* route that runs diagonally
across the grid alternates straight and diagonal steps, and the body snaps 45° one way, then 45° back.
That zig-zag is the wobble, and it accounts for most of the 660 45° turns. Where a route doubles back,
the snap is 180° in one frame.

**2. The up blends across one cell and can flip back.** In the same function,
`a.up = norm(add(scale(a.side, 1 - a.t), scale(a.nextSide, a.t)))` (line 784) blends linearly from
one cell's normal to the next over a single step. A wall-to-roof edge therefore turns 90° in about ten
frames. A route that runs *along* an edge, alternating wall and roof cells, turns it back again each
step. That is the flip-flop, and it is what C27 shows: Blossom tumbling where the wall, scaffold and
bridge end meet. `facing()` (line 380) separately reverses the normal for a two-sided thin part, which
is correct, but it is one more place a step can rotate the body sharply.

**3. Body spacing pushes too fast to read as easing.** `space.ts` `settle()` eases the body-spacing
`offset` (line 456) and the `exit` push (line 413) toward their targets at `EASE = 14` per second. At
30 fps that covers 47% of the gap in a single frame. The comment says "an ease, so nothing jumps".
But the targets themselves jump when a neighbour comes within reach or a solid is met at a cell change,
and following 47% of such a jump in one frame is a shove. Of the 1,768 shoves measured, the offset
dominated 1,099 (62%) and the exit 611 (35%). The stand height dominated none.

**4. (Already reported.) Waking can snap a resident back into its nest.** In `homes.ts`
`advanceWaking`, a waker whose exit cell stops being walkable is reset to dormant in one frame
([capture notes](../project/final-review-capture.md)). This is a separate problem, but
the same kind of fix applies.

## Fixes, for later

Each of these is presentation-first, and none of them changes where a resident goes.

- **Turn the drawn body, not the agent.** In `inhabitantMesh.ts`, rotate the drawn heading toward
  `a.heading` at a capped rate, around 270° per second, instead of copying it. The agent's own heading,
  its decisions and every test stay as they are. On its own, this would remove the wobble and about-face
  flags from the picture. It is the lowest-risk fix.
- **Smooth the route within a surface.** Run string-pulling (a funnel pass, or Theta\*-style
  line-of-sight) over runs of cells on the same face, so a diagonal route becomes one straight line
  instead of a staircase. This is the real fix for the zig-zag. It changes paths, so it needs the
  navigation tests rerun.
- **Hysteresis on the up.** Blend the up over a time rather than a step, and don't start turning toward
  a new face until the route has stayed on it for two cells. Alternatively, prefer routes that cross an
  edge once rather than run along it.
- **A spring, not an ease, for spacing.** Replace the first-order ease in `settle()` with a critically
  damped spring, or cap the offset's change per frame. That removes the one-frame acceleration without
  slowing the overall response much.
- **Re-measure.** `motion.mjs` runs over any frame log. The scouts in `final-review/scout/` can be
  re-run after a fix, and the tables above compared.
