# Creature Design

**Project → Creature Design** (`/project/creatures`) is where Wildform's
inhabitants get a new look. Change their colours, their eyes, and what grows
from their heads. The creature shown is the game's own model
(`inhabitantMesh.ts`), so a design here is drawn by exactly the code that draws
Play. Moss, Lichen, Blossom and Bark are the **originals** every new world
begins with; the other designs marked **In the game** are worn by newcomers
who come to live there ([settlement.md](settlement.md)).


<p><img src="../images/creature-design-page.png" width="100%" alt="The Creature Design page: on the left a pink creature with a cream flower on its head, standing on a patch of lawn, with Close up / Lineup and pose buttons under it and the line '1.55 tall · 0.98 wide, crown included: the room the game keeps around it (0.23 shorter than the original coats' 1.78)'; on the right the roster (Moss, Lichen, Blossom, Bark, + Copy, + New), the In the game box ticked and 'New worlds: 4 designs among the four inhabitants', the name, colour swatches for coat, belly, feet, eyes and cheeks with a blush slider, eye size, spacing and height sliders, the eight crown types with Flower chosen, its size and its petal, stem and centre colours, Start over as one of the four defaults, and Surprise me, Export, Import, Delete and Reset to defaults"></p>

## Contents

- [The four defaults](#the-four-defaults)
- [What you can change](#what-you-can-change)
- [The crowns](#the-crowns)
- [In the game](#in-the-game)
- [Keeping designs](#keeping-designs)
- [How it is built](#how-it-is-built)
- [Notes](#notes)
- [Limitations](#limitations)

## The four defaults

The page starts with four creatures, one for each of the game's coats. Each keeps its coat's
colours exactly (coat, belly and feet) and is made its own character by everything else:

| | Crown | Eyes: size · spacing · height | Blush | Height, crown included |
| --- | --- | --- | --- | --- |
| **Moss** | Grass tuft, pale gold tips, 1.15× | 0.90× · 0.085 · 0.325 — small, wide-set, low | Pink, 45% | 1.59 |
| **Lichen** | Mushroom, rust cap with cream spots, 1.05× | 1.30× · 0.062 · 0.355 — big, close together | Peach, 80% | 1.52 |
| **Blossom** | Flower, cream petals and a gold centre, 1.10× | 1.15× · 0.070 · 0.375 — high and bright | Rose, 95% | 1.55 |
| **Bark** | Berries, red, on a leafy sprig, 1.00× | 0.80× · 0.080 · 0.310 — small, sitting low | Dusty, 30% | 1.60 |

The original coats all wear the ivy leaf with the same eyes and blush (1.78
tall). The heights are `measureBody` of each default, the room the game gives
a creature wearing it.

**Reset to defaults** puts the roster back to these four, as a first visit
starts. It removes every other design and undoes every change, so it asks
first.

**New creatures.** **+ New** makes one the way **Surprise me** does
(`surpriseLook`, shared by both): a random coat hue with a paler belly and
darker feet of the same hue, a crown in another colour, and eyes and crown size
from the middle of their ranges. Its eye and cheek colours start from the next
default in turn. It used to arrive as a copy of a default's colours, which
read as a duplicate rather than a new creature. **+ Copy** still copies the
creature being edited.

**New names.** **+ New** and **+ Copy** give the creature a name picked at random from
forty in the coats' vein (`CREATURE_NAMES`: Fern, Clover, Thistle, Rowan,
Truffle, Dewdrop and so on), skipping any name already in the roster. The name
is only a start, and can be changed in the Name box. Once all forty are taken,
a name comes back with a number (Fern 2).

## What you can change

| Group | Controls |
| --- | --- |
| Colours | Coat, belly, feet, eyes, cheeks; how strong the blush is (0 hides the cheeks) |
| Eyes | Size (0.6–1.8× the game's), spacing (0.04–0.11 apart from the middle), height on the body (0.27–0.42) |
| Crown | One of eight types, its size (0.6–1.8× the game's leaf), and its colours: leaves (or petals, or cap), stem, and an accent where the crown has one (a flower's centre, a mushroom's spots, berries, a grass tuft's tips) |

**Close up** shows one creature; **Lineup** shows every design side by side.
Click a creature in the lineup to edit it. The pose buttons play the game's own
animations (idle, walk, discover, puzzled, plant, asleep), so a crown can be
seen swinging with a step and drooping when puzzled.

**Start over as** puts a design back to one of the four defaults and keeps
its name. **Surprise me** picks a coat hue with a paler belly of the same hue,
a crown of another colour, and eyes and crown size from the middle of their
ranges.

The line under the view gives the design's size as the game measures a body,
crown included: the room a creature wearing it is given in the world.
See [In the game](#in-the-game).

![The four defaults in a lineup on a lawn: green Moss with a grass tuft with gold tips, yellow Lichen with big close-set eyes under a red spotted mushroom cap, pink Blossom with a cream flower and the strongest blush, ringed as selected, and brown Bark with small low eyes and red berries](../images/creature-design-lineup.jpg)

## The crowns

Every crown grows from the top of the head, inside the group the animations
already swing, so each moves the way the ivy leaf always has.

![The eight crowns on one green creature, close up: ivy leaf, seedling, flower and clover on the top row; mushroom with spots, berries with a small leaf, a grass tuft with yellow tips, and none on the bottom row](../images/creature-design-crowns.jpg)

| Crown | Made of |
| --- | --- |
| Ivy leaf | The game's ivy leaf on a stem: what Play draws |
| Seedling | Two round seed leaves opening either side |
| Flower | Five petals and a centre, the face turned forward and up |
| Clover | Three leaflets, each two lobes |
| Mushroom | A dome cap on a thick stem, spots on the cap |
| Berries | Three berries and a small ivy leaf |
| Grass tuft | Five blades fanned from one point, tips in the accent colour |
| None | A bare head |

Their size as the game measures a body (over idle, walk and discover; growth
units, a storey is 3), at the default size and at the largest:

| Crown | Tall, 1× | Wide, 1× | Tall, 1.8× | Wide, 1.8× |
| --- | --- | --- | --- | --- |
| Ivy leaf | **1.78** | **1.06** | 2.35 | 1.53 |
| Seedling | 1.52 | 0.98 | 1.84 | 1.35 |
| Flower | 1.51 | 0.98 | 1.84 | 1.17 |
| Clover | 1.53 | 0.98 | 1.86 | 1.09 |
| Mushroom | 1.51 | 0.98 | 1.81 | 1.20 |
| Berries | 1.60 | 0.98 | 1.98 | 1.09 |
| Grass tuft | 1.53 | 0.98 | 1.85 | 1.03 |
| None | 1.17 | 0.98 | 1.17 | 0.98 |

The ivy leaf, in bold, is the four coats' body. Every other crown at 1× is
smaller than it. At 1.8×, every crown is taller. The largest eyes at the
widest spacing change neither number (1.78 × 1.06). In the game, each creature
is given the room its own design measures.

## In the game

**The originals.** Moss, Lichen, Blossom and Bark are marked as the four
originals. Every new world begins with them, two to a building, as you have
them here: renamed, recoloured, re-crowned. The world's seed shuffles which
two live on which building. An original can't be deleted (Start over as puts
one back), and a roster saved before originals existed is read by name: the
first design called Moss is Moss.

**Newcomers.** Tick **In the game** on any other design and a newcomer who
settles in a world wears it, under its name, before any look is generated
from the grammar (Surprise me's). Each design is worn once per world. With
none ticked, every newcomer's look is generated
([settlement.md](settlement.md#3-creature-identity-and-appearance-generation)).
Play and the Lab read the designs as each world is made, and as each newcomer
settles (`BuildGame.originals`, `BuildGame.designs`). The tests and the studio
use the four defaults.

**In a world.** A resident's name and look can be changed in Play's Journal
(the inhabitant book's **Rename or restyle**), with these same controls
(`LookControls.tsx`). That changes the world's resident, not the design here.

**A world keeps its residents' looks.** Each resident's look is a copy, saved
with the world (`ResidentRecord.look`) and checked field by field when the
world loads. Changing or deleting a design later never changes a world already
made. A world saved before designs has no looks, and its residents wear their
coats.

**Room for its own body.** Each creature in a look is given room for what that
look measures (`bodyFor`, measured once per look). `settle` in `space.ts` keeps
creatures apart by their own radii and keeps each one's own capsule out of the
walls, so a tall crown stays clear of an overhang. Where a creature chooses to
rest, shelter or look out still asks for the four coats' headroom (`fits`), so
the walkable graph is the same for every world. A test checks that two
creatures in a 1.8× ivy crown (2.35 tall) settle further apart than two in the
default body.

**Seen by the player** in the creatures themselves and in the Journal, whose
portraits are drawn in each one's colours.

![Three designed creatures in a Play world: a blue one with a seedling crown climbing a brick wall, a yellow one with a red spotted mushroom cap stepping out of its nest, and a red one with a cream flower on an ivy-covered wall](../images/creature-design-ingame.jpg)


## Keeping designs

Designs are saved in this browser (`localStorage`, `wildform.creatures.v1`) as
you change them. A first visit starts with editable copies of the four defaults.
A private window or cleared site data starts over, and the page says so when
the browser won't keep them. **Export** saves the design as a JSON file, and
**Import** adds one or a list of them. Everything read back, from storage or a
file, is checked field by field (`repairLook`): a colour that isn't
`#rrggbb`, a number out of range, an unknown crown, or a missing field falls
back to the default, never to a broken model.

## How it is built

- **`look.ts`** is the `Look`: every colour, the eyes, the crown. It also holds
  the four coats as the game first drew them (`COAT_LOOKS`), the four defaults
  (`DEFAULT_LOOKS`), the names a new creature is given (`CREATURE_NAMES`,
  `pickName`), the random look of Surprise me and + New (`surpriseLook`) and
  `repairLook`.
- **`inhabitantMesh.ts`** builds the model from a look. `inhabitantModel`
  takes a coat number, as before, or a look. `setLook` re-dresses a model
  without rebuilding it: it swaps materials, moves the eyes and cheeks, and
  replaces the crown only when the crown changed. Each eye sits in a holder
  that takes the look's size and place, so the blink still scales the eye
  itself. Eyes and cheeks are placed on the body's surface, computed from its
  ellipsoid. Materials are shared by every model wearing the same colours, and
  the last few dozen sets are kept while a colour is being dragged.
- **`LookViewport.tsx`** is the view: the models made once per slot, re-dressed
  on every change, on a patch of lawn so colours are judged against the green
  they will live on.
- **`CreatureDesignPage.tsx`** is the page, and **`lookStore.ts`** handles
  saving.

One slider step costs 9.3 ms in headless Chrome (software WebGL), including the
size measurement under the view (1.2 ms of it in Node).

## Notes

- **The four coats are drawn as they were.** A test checks the coats' colours,
  their feet, and the eyes at (±0.075, 0.34, 0.165) and cheeks at (±0.12,
  0.285, 0.165), where the model placed them before looks existed. The default
  look still measures the body the game gives room for. The Inhabitants
  portrait, captured before and after, is the same image.
- **The feet were darker by mistake, for a moment.** The model always made the
  feet the coat at 60%, in three.js's linear colour. The first look scaled the
  sRGB bytes instead, and Moss's feet came out `#4c6236`, darker than the
  game's. The test caught it, and the look now does it the model's way.
- **The flower faced the sky.** Its petals lay flat on top of the head and,
  from the front, were a thin pink line. Its face is now turned forward and up,
  and the petals are about the ivy leaf's size.
- **The defaults are new looks; the coats stay as they were.** The four
  defaults could have replaced `COAT_LOOKS`. They don't, because the coats are
  what a resident without a look is drawn in, and the body the walkable graph's
  headroom (`DEFAULT_BODY`, 1.78) was measured from. Replacing them would
  re-dress every world saved before designs, and the measurement would no
  longer match its body. So the defaults are designs like any other. Only a
  browser that never opened the page gets them, as its cast.
- **Crowns are smaller than the ivy leaf at 1×**, on purpose: the leaf is what
  the four coats' body was measured from, and what the walkable graph's
  headroom still uses.

## Limitations

- **Kept in one browser.** Designs live in `localStorage`. A world's residents
  carry their looks into its save (and the cloud, when signed in), but the
  designs themselves don't follow you to another device. Export and import
  are the way across.
- **Headroom is the four coats'.** Where a creature may rest or shelter asks
  for 1.78 of headroom, whatever it wears. A 2.35-tall creature can still
  choose a spot under a low overhang, and its own room pushes it out from
  there.
- **Four residents, whatever the cast.** More designs means more variety
  across worlds, not more creatures in one.
- **Appearance only.** The body's shape, animations and behaviour are the same
  for every design. Topic 11's Design Lab explores body shapes and
  personalities, on a model the game doesn't use.
- **Eyes don't turn with the body's curve.** Wide-set, large eyes stand a
  little proud of the outline when seen from the side. This is the game's eye,
  unchanged.
