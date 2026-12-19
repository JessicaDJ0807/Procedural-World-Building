# Design position and precedents

What Wildform argues, what it learned from, and the familiar moves it tried
and deliberately left behind. The decisions are argued in full, with their
evidence and open questions, on **Project → Decisions** in the app.

## Contents

- [Position](#position)
- [Precedents, and what changed in each](#precedents-and-what-changed-in-each)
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

## Moves left behind

Each was built first, then replaced when it didn't hold up. All are recorded
with their evidence in the [learning journey](learning-journey.md).

| The familiar move | Why it was left behind |
| --- | --- |
| **The building smothered in green** — every surface evenly covered | The first growth rule did exactly this: 94% of the wall by step 600, the grown cells no different from average. That is the cliché, and it hides the point. Multiplying the fields makes growth selective: 15.7% at step 300, all of it in the shade and along edges. |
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
- **Precedents are mostly technical and from games.** The project engages
  architecture through its own simulation more than through architectural
  precedent.
