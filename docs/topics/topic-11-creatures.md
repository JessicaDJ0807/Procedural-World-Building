# Topic 11 — Creatures

Jessica Hsiao · Procedural World Building

*An interactive creature laboratory: a body grown from a genome, legs placed
by gait and inverse kinematics, senses and decisions that choose how it
moves, and mutation that makes the next one. And a Design Lab beside it:
small forest creatures of one species, told apart by silhouette, a botanical
crown and a personality, judged at Wildform's scale — and a garden for them
to live in, where they play chase, camouflage, and grow living structures
where they meet.*

From the Procedural Creature Architecture lecture (DESIGN 6197/4197): body
plan, anatomy, perception, locomotion, traits, behavioural control,
procedural animation, and variation. The lecture's demo was a creature
creator; this page is a smaller version built to take the techniques apart.
It is not a modelling tool. Each system has its own tab and its own debug
overlay, and every number on screen is measured from the creature on screen.

[← back to the README](../../README.md) · [study notebook index](../README.md)

![Six creatures rolled from seeds 2, 5, 7, 8, 11 and 13: a branching quadruped with a crown of fronds and forked toes, a big-headed branching walker, a legless winged slug, a biped with fronds and wings, a long-tailed six-legged lizard, and a slate eight-legged walker with horns](../images/readme-topic-11-creatures.jpg)

## Contents

- [What is on the page](#what-is-on-the-page)
- [The architecture](#the-architecture) — a genome in, a pose out, three.js last
- [A. Body morphology](#a-body-morphology) — a profile swept along a spine, skinned to it
- [B. Anatomy](#b-anatomy) — appendages on anchors, a ride height solved for the legs
- [C. Locomotion](#c-locomotion) — gaits as tables of phases, planted feet, two-bone IK
- [D. Behaviour](#d-behaviour) — senses from the body, a decision list, a speed
- [E. Variation](#e-variation) — genotype, phenotype, mutation and repair
- [F. Design Lab](#f-design-lab) — one species of forest inhabitants: bodies, botanical crowns, personality, silhouettes at Wildform's scale
- [G. Design Lab: life](#g-design-lab-life) — readable palettes, a habitat, camouflage, playful chase, and what grows where two meet
- [Debug overlays](#debug-overlays)
- [Cost](#cost)
- [Saving a world](#saving-a-world)
- [Connection to Wildform](#connection-to-wildform)
- [Limitations](#limitations)
- [Notes](#notes) — what went wrong, and what it taught

## What is on the page

Two labs on one page, switched at the top of the panel: the **Creature lab**,
described here and in A–E, and the **Design lab**, in [F](#f-design-lab).

Five tabs, **A Body · B Anatomy · C Motion · D Behaviour · E Variation**, over
one creature. Each tab shows its own controls and a four-part explanation:
concept, algorithm, parameters, and what it could do for Wildform. Each tab
also switches on the debug overlays that explain it. A to C and E show the
creature in a studio; D puts it in a habitat.

| Tab | Controls |
| --- | --- |
| **All** | **Seed** (1–9999), **Randomize** (the next seed's creature), **Reset** (the seed's creature again, undoing every edit and mutation), **Play / Pause**, **Step** (one 1/60 s step), **Animation speed** (0.1–2×) |
| **A Body** | Topology (Continuous / Segmented / Branching), Symmetry (Bilateral / Radial / Asymmetric), Body length, width, height, Segment count, Segment variation, Overall scale; Colour, Stripes |
| **B Anatomy** | Legs (0 / 2 / 4 / 6 / 8), Leg length, Leg segments (2–4), Attachment position, Attachment spread; Tail (on/off), length, segments; Head size; Eyes (0–8), size, placement; Antennae / horns (0–6), length; Wings (on/off), length |
| **C Motion** | Animation mode (Idle / Walk / Run), Walk in place; Movement speed, Stride length, Step height, Body sway; the gait readout and a footfall diagram |
| **D Behaviour** | Detection radius, Curiosity; Energy and Hunger, which set the live state; Follow with camera; the six decision rules with the one that fired highlighted; Restart habitat |
| **E Variation** | Mutation strength, **Mutate current creature**, the genes the last mutation changed, and the whole genotype with those genes marked |
| **Debug** | Skeleton · Joints · Attachment points · Sensor radius · Movement target · Locomotion path |

**Click the creature** to inspect a joint. The inspector names the joint and
its path up the hierarchy (*Root › Spine 4 › Spine 3 › Spine 2 › Leg R2 hip ›
Leg R2 knee*) and what it does. A leg joint shows its bone lengths, IK reach,
gait offset and whether its foot is planted right now. A spine joint shows
the girth of the skin bound to it; an eye shows the field of view; an
antenna shows its stiffness. The **Statistics** panel shows body segments,
limbs, joints, the current animation and behaviour, speed, energy and
hunger. Below the tiles: the gait's name, the ground-contact error, footfalls
and early steps, and the traits read off the body. At phone width the
columns stack.

## The architecture

```
genome.ts     Genome ─── repair ──► a valid genome          (≈ 40 numbers)
                │
skeleton.ts     ▼ buildCreature
              Creature: joints, spine, limbs, eyes, antennae, wings, fronds,
                        skin rings, senses, traits          (rest pose, body frame)
                │
gait.ts         ▼                      behavior.ts
animate.ts    Body ◄──── Command ───── think(Brain, Habitat)
              pose: a position per joint, a frame per spine bone
                │
lab.ts        Lab: studio or habitat, fixed 1/60 s steps, the parent beside its offspring
                │
creatureMeshes.ts, labMeshes.ts   ▼  three.js: skinned body, instanced limbs, overlays
CreatureViewport.tsx, CreaturesPage.tsx
```

Everything above the last two rows is plain TypeScript with no three.js, so
it runs in Node and the tests drive it directly. The genome is the only input.
The skeleton is built once per genome, and a frame only poses it: no geometry
is rebuilt while the creature moves. A slider rebuilds the skeleton and the
meshes once, keeping where the creature stands and its gait clock.

Everything is seeded. A seed rolls a genome, and the genome carries its own
**body seed** for the rolls that make a body its own: each segment's girth,
an asymmetric creature's uneven legs. The body seed is a gene rather than a
hash of the others for a reason. If it were derived from the other genes,
dragging the body-length slider would reshuffle every segment. The habitat
is seeded too, and a test replays five minutes of behaviour exactly.

The Design Lab is a separate module tree, `src/creatures/design/`, with the
same split. Its view and editor sit on top, and nothing below them imports
React or the page:

```
params.ts       Design: body, crown, palette, traits, name, seed ── repair, parseDesign
palettes.ts     readable and original palettes                ── measured against Wildform's ground
morphology.ts   six species profiles ──► one continuous body surface and its mesh   (cross-sections, pure)
generate.ts     presets, the gallery dealer, regenerate
personality.ts  traits ──► demeanour (ten numbers)
geometry.ts     tube, ribbon, lathe, ellipsoid — each vertex tagged with a bend weight
crowns.ts       six crown generators ──► parts with spring constants
model.ts        Design ──► CreatureModel: joints, meshes, crown parts (three.js)
animate.ts      Animator: actions × demeanour ──► pose; crown springs; per-vertex bend
silhouette.ts   masks ──► IoU, nearest neighbours           (pure)
storage.ts      shelf and JSON                               (browser)
look.ts         rim light, camouflage, contact shadow        (a shader patch)
habitat.ts      the garden's layout and zones                 (pure)
life.ts         the behaviour machine, camouflage, play, meetings and growth events  (pure)
habitatMesh.ts, structureMesh.ts, particles.ts               the garden, what grows, the effects
habitatScene.ts life ──► the creatures' animators, structures, effects, overlays
DesignViewport.tsx, DesignLab.tsx                            the view and the editor
```

## A. Body morphology

![The default creature with each topology: continuous, one smooth swell; segmented, three bulges with a pinch between each; branching, a compact core with three branching fronds on its back and forked toes](../images/topic-11-body-plans.jpg)

**A body is a hierarchy before it is a shape.** The **root** sits in the
middle of the torso. From it, the spine runs forward through the chest to
the head, and back through the tail to its tip. Each spine joint hangs from
its neighbour on the way to the root. Everything else hangs from a spine
joint: hips, wing roots, frond roots. Eyes and antennae hang from the head.
The default creature has 45 joints.

**The skin is a profile swept along the spine.** The torso's half-girth is a
function of position along it, *f(t)* for t from rear to front, multiplied by
half the width and half the height to give an elliptical ring. The belly is
flattened to 78% of the back's height.

| Topology | Profile | Spine bones in the torso |
| --- | --- | --- |
| Continuous | sin(π t)^0.5, one smooth swell, with per-segment girths blended by cosine interpolation | segments + 3, at least 5 |
| Segmented | each segment bulges as 0.5 + 0.5 sin(π u)^0.6 and pinches between, times its own girth, inside a gentle envelope | 2 × segments + 1 (one per bulge, one per pinch) |
| Branching | a compact core, sin(π t)^0.45, carrying binary trees on its back (below) | segments + 1, at least 4 |

Each segment's girth is 1 ± 0.45 × *segment variation*, rolled from the body
seed. Behind the torso, the tail tapers to a tip of 0.03 units; ahead of it,
the neck blends from the chest girth to a collar inside the head. Without a
tail, the rump is a rounded cap. The head is an ellipsoid on the head joint,
oriented by the spine's front frame.

**Skinning.** The skin is one `SkinnedMesh`: 60–220 rings, 22 segments round,
and one bone per spine joint, bound at the rest pose. Each ring is weighted
between the two spine bones either side of it, linearly by distance. When
the spine bends, the skin bends smoothly between bones instead of breaking
into tubes. This is the rigging the lecture describes, done with three.js's
own skinning on the GPU, so a frame writes one position and one rotation per
spine bone and nothing else.

**Branching.** A branching creature carries 2–5 **fronds** along its back.
Each is a binary tree two forks deep: a trunk that forks sideways, then each
branch forks fore and aft, with every bone 0.68 of its parent's length. That
makes seven bones. Its toes fork too, into three digits. The fronds are
anchored to the spine, so they ride its sway. They are swept back by speed
(an angle of 0.35 × speed/(speed + 1.5) per level) and sway with a phase lag
that grows toward the tips: secondary motion without a physics solve.

## B. Anatomy

![The same body with 0, 2, 4, 6 and 8 legs, attachment points marked: legless, it rests on its belly; with two, a biped; four, a quadruped; six and eight, sprawling insect-like walkers, one hip per segment](../images/topic-11-legs.jpg)

**Every appendage has an anchor**: a position along the spine, plus an offset
in the spine's own frame (forward, up, right). That is the difference between
a limb and a decoration placed near the body. When the spine bends, sways or
follows a curved path, the anchor's frame moves, and everything on it goes
too. The debug overlay *Attachment points* marks each one: hips, antenna
sockets, wing roots, frond roots, the tail base.

**Changing the leg count rebuilds the skeleton.** Two, four, six or eight
legs are that many hips, each with its own chain of joints, IK lengths and
gait phase. They are never copies of one mesh. Bilateral legs come in pairs
spread along the torso from *Attachment position* by *Attachment spread*. On
a segmented body each pair snaps to its own segment, front to back. Radial
legs stand round the body at equal angles, and asymmetric ones roll each
leg's length (0.82–1.18×) and attachment separately.

**Leg segments** change what the IK solves:

| Segments | Bones | What the IK solves |
| --- | --- | --- |
| 2 | thigh, shin (0.5 / 0.5) | hip → knee → toe |
| 3 | thigh, shin, foot (0.38 / 0.42 / 0.2) | hip → knee → ankle; the foot stands up on its toes, back toward the heel for upright legs, straight up for sprawling ones |
| 4 | coxa, femur, tibia, tarsus (0.16 / 0.34 / 0.34 / 0.16) | the coxa holds the leg out sideways and 20° up, as an insect's does; then coxa end → knee → ankle |

**The ride height is solved, not set.** The body sits at the height where
every foot stands at 80% of its IK reach, splayed out by 15% of the reach for
two or four legs (under the body, like a mammal) or 55% for six, eight or
radial legs (sprawling, like a spider). With uneven legs, the lowest such
height wins, so every leg can reach. Legs too short to lift the belly are
caught by **repair** (see E): the leg is lengthened to the shortest that can.

**Knees bend the way animals' do.** The IK pole points forward for a hind
knee, backward for a front elbow, and up and out for a sprawling leg.

**Eyes** sit on the head ellipsoid by azimuth and elevation, set into it by a
third of their radius. Pairs move from 18° off the nose (*placement* 0,
forward-facing like a hunter) to 80° (*placement* 1, on the sides like prey),
and an odd eye sits on the midline. **Antennae** are chains of five point
masses (see C). **Wings** are three finger bones from the shoulder with a
membrane between them. They fold along the back and half open and beat at a
run. They do not fly: flight is a future extension, not a menu option that
does nothing.

## C. Locomotion

![Walking in place with the skeleton and locomotion path on: footprints in two colours trail behind the creature, sliding back under it as on a treadmill, with the white line of the body's swaying trail between them](../images/topic-11-gait.jpg)

![The gait readout: lateral-sequence walk, duty 0.70; cycle 0.86 s = stride 1.03 u ÷ speed 1.20 u/s; top speed the legs allow 5.64 u/s; a footfall diagram with a row per leg (L1, R1, L2, R2), the stance phases as bars a quarter cycle apart, and a playhead](../images/topic-11-gait-panel.png)

Four layers, each feeding the next, all in `animate.ts`:

1. **Root motion.** The head moves forward at the current speed and turns
   toward the wanted heading. It turns no tighter than a radius of half a
   body length, plus 0.25 rad/s on the spot so a standing creature can face
   a new way. Its track is recorded every 0.03 units.
2. **Spine.** Every spine joint sits on that track, as far behind the head
   as it is in the rest pose: follow-the-leader. The body bends round every
   turn the head made, which is what makes a long creature look like one
   animal rather than a rigid stick. On top of that, legged bodies sway in a
   standing wave locked to the gait (chest and hips swing opposite ways),
   bob down twice per cycle, and wag the tail more toward its tip.
3. **Feet.** Each leg runs the gait cycle. In **stance** its toe is pinned
   to the ground where it landed. In **swing** it travels on a half-sine arc
   of height *step height* to where its rest position *will be* half a stance
   after landing, so it lands ahead and the body walks over it.
4. **Legs.** The hip comes from the posed spine through its anchor.
   Two-bone IK finds the knee. The thigh, the shin and the line from hip to
   target form a triangle with three known sides, so the law of cosines
   gives the angle at the hip, and the pole picks which way the knee points.

**A gait is a table.** Every leg runs the same cycle from 0 to 1. It is on
the ground for the first *duty* of it and in the air for the rest, and its
cycle runs *offset* behind the clock's. Walk, trot, tripod and wave differ
only in these numbers. That is why a different leg count needs a different
table and not different code:

| Legs | Walk | Run |
| --- | --- | --- |
| 2 | alternating, L 0 / R ½, duty 0.62: both feet down at the changeover | alternating, duty 0.36: a flight phase between steps |
| 4 | lateral sequence: left hind, left fore, right hind, right fore a quarter apart, duty 0.70, never fewer than two feet down | trot: diagonal pairs together, duty 0.45 |
| 6 | alternating tripod: L1, R2, L3 then R1, L2, R3, duty 0.6, always a triangle of three down | the same tripod at duty 0.5 |
| 8 | wave gait: each leg lifts a quarter cycle after the one behind it, the sides half a cycle apart, duty 0.75 | alternating tetrapods: L1, R2, L3, R4 then the rest, duty 0.5 |
| radial | a wave round the ring, duty 0.75 | alternate legs, duty 0.5 |

One subtlety: a leg *lands* when the clock reaches 1 − offset, so a sequence
of footfalls is written with negated offsets. The first version had the
quadruped walk in diagonal sequence and the wave running front to back until
this was found; the test now checks the footfall order directly.

**The speed chooses the gait, never a menu.** Walk and Run in the studio are
speeds, 1× and 2.2× *movement speed*. The run blend rises between 1.3× and
2.2× the walking speed, and the pattern switches at half, with each leg's
offset blended over about 0.2 s so no planted leg is thrown into mid-swing.
The gait clock advances by speed ÷ stride. **Stride, speed and cycle are
one equation** (cycle = stride ÷ speed), so the page has sliders for two of
them and shows the third. Three sliders would mean feet sliding whenever they
disagreed. A legless body has no feet to phase: it **slithers** (below).

**Contact holds because nothing writes to a planted toe**, and because the
stride is limited to what the legs can reach. A planted foot can travel past
its hip, front to back, only as far as the leg can stretch: 95% of its reach.
Each leg's budget subtracts its rest offset, the full sideways sway and the
full bob, with a 10% margin for turning. The stride is capped at budget ÷
duty, and the speed at the stride over the shortest cycle (0.28 s) at the
*current* duty. Measured over the 277 legged creatures among seeds 1–300,
walking and running in place for ten seconds, every planted foot was exactly
where it landed after the first two seconds: contact error 0 for all 277,
both gaits. A test checks the same for seeds 1–120.

**Early steps.** The schedule assumes the speed and heading it planned for.
When the creature speeds up or turns hard mid-stance, the hip runs away from
a planted foot. If the foot is about to be out of reach (past 96% of it), it
steps early: a normal swing to the predicted landing, then it holds until the
schedule calls for a stance and rejoins it. Over one simulated minute for
each of 113 legged creatures (seeds 1–120):

| Path | Steps taken early | Creatures with exact contact | Worst slip |
| --- | --- | --- | --- |
| Straight, walk or run | 927 of 106,815 (0.87%) | 113 of 113 | 0 |
| Circle in the studio | 2,100 of 106,850 (1.97%) | 113 of 113 | 0 |
| Habitat, steered by behaviour | 3,835 of 83,129 (4.61%) | 112 of 113 | 2.3% of leg length |

Even on a straight path some steps are early. They are not start-up: 883 of
the 927 come after the first two seconds. They are concentrated: three
creatures, seeds 82, 103 and 120, take 829 of them. All three have legs that
allow strides of only 0.28–0.59 units, at or near the shortest cycle. Every
other creature took at most 100 in its minute.

**Slithering** is a sine wave fixed to the ground. Each point of a legless
body is displaced sideways by sin(2π s / λ) at its own distance *s* along the
path, with λ the body length ÷ 1.25. So as the body advances, every point
slides along one S-shaped track, as a snake's does, instead of the whole
wave travelling with the body. A test checks every spine joint against the
wave at its path position, to 10⁻⁶.

**Secondary motion.** Antennae are chains of five point masses, integrated
with Verlet. Each step, each mass keeps 90% of its velocity, is pulled toward
its rest position, sags a little, and is then put back at its segment length
from the one before (follow-the-leader projection). Long thin antennae are
floppy and short thick ones are stiff horns. They lag when the head turns and
spring back.

## D. Behaviour

![The habitat: the creature wandering toward a goal marked with a white ring; a pale sight wedge of 201° in front of it, the smell and touch rings round its head, a ring on the one berry it can see; behind it, two lines of footprints and its wavy trail back to the lookout stone; rocks and berries around; the status reads Wandering → Wander goal, energy 0.34, hunger 0.40](../images/topic-11-habitat.png)

The habitat is a disc of radius 24 with nine rocks, sixteen berries and three
landmarks (a burrow, a pool and a lookout stone), placed by a seeded rejection
sampler that keeps them apart.

**Perception comes from the body.** Each step, a berry is perceived:

- by **sight** if it is within range and inside the field of view. Range is
  the detection radius × (0.75 + eye size) × √scale. The field of view runs
  from 120° for forward eyes to 300° for side eyes, plus 8° for each eye past
  two; radial creatures see all round.
- by **smell** if it is within 1.2 × antenna length + half a body length. Only
  creatures with antennae can smell.
- by **touch** if it is within 0.6 body lengths of the head, whatever else.

A creature with forward eyes misses a berry beside it that a side-eyed one
sees, and the test checks exactly that. A creature without eyes or antennae
finds food only by bumping into it.

**The decision is a priority list.** It is read top to bottom every step, and
the first rule that holds sets the state. It has the same structure as Topic
10's zoning decision, and is as legible: the panel highlights the rule that
fired.

| # | When | State | What it asks for |
| --- | --- | --- | --- |
| 1 | resting, and energy < 0.85 | Rest | stop; energy +0.06/s |
| 2 | energy < 0.2 | Rest | stop |
| 3 | a rock in the corridor ahead, or the edge | Avoid | turn away, harder the closer it is; 55–85% walking speed |
| 4 | hunger > 0.5 and a berry perceived | Seek food | head for the nearest; faster the hungrier, up to 2.2× walking (a run); eat on arrival |
| 5 | a wander goal not reached | Wander | walk to it, slowing on arrival |
| 6 | otherwise | Idle | pause 1–6 s (shorter if curious), then pick a goal |

Rule 1 is hysteresis: without it, a creature at 0.2 energy would rest one
step, recover past the threshold, walk one step, and flicker. The feeler for
rule 3 is 0.8 body lengths + 0.9 s of travel + 0.6 units, and a rock counts
if the body's corridor would pass within it. A new wander goal is a landmark
with probability 0.7 × curiosity, otherwise a point within ±97° of the
heading at (2.5 + 11 × curiosity) × (0.5–1.5) units.

**Behaviour asks for a speed; the gait follows.** Nothing in the behaviour
code chooses an animation. *Seek* at high hunger asks for 2.2× the walking
speed, the locomotion's run blend crosses a half, and the creature breaks
into a trot or a tripod run because of how fast it is going.

**Energy couples the body to the behaviour.** Moving costs (0.003 + 0.01 ×
(speed / walking speed)² × effort) per second, where *effort* is the cube
root of the body's mass relative to the default creature. Hunger rises by
0.008 + 0.006 × pace per second, and each berry takes 0.55 off it. A berry
regrows 30 s after it is eaten.

**Measured** over ten simulated minutes on seeds 1–5, default creature:

| Seed | Idle | Wander | Seek | Avoid | Rest | Berries eaten | Closest to a rock |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 12% | 48% | 12% | 10% | 18% | 11 | 0.75 u |
| 2 | 17% | 51% | 9% | 9% | 13% | 13 | 0.75 u |
| 3 | 12% | 56% | 11% | 6% | 15% | 13 | 0.75 u |
| 4 | 17% | 51% | 8% | 10% | 13% | 13 | 0.75 u |
| 5 | 16% | 51% | 11% | 7% | 15% | 13 | 0.75 u |

The closest approach is the same 0.75 units on every seed. That is the
collision guard's clearance (0.3 body widths) holding, not coincidence. The
head never enters a rock, and a test checks it.

**Bigger bodies rest more.** Across the same five seeds, scaling the default
creature by 0.6, 1 and 1.6 gives a rest share of 11.0%, 15.1% and 20.9%.
Mass grows with the cube of scale and effort with its cube root, so the
effect is real but gentle.

**Eyes help, but a wider view did not.** Over the same five ten-minute runs,
with antennae removed so smell does not interfere:

| Eyes | Field of view | Berries eaten, seeds 1–5 | Total |
| --- | --- | --- | --- |
| none | 0° (touch only) | — | 48 |
| two, forward (placement 0) | 120° | 13, 13, 13, 13, 13 | 65 |
| two, sideways (placement 1) | 300° | 11, 13, 10, 13, 13 | 60 |

Sight is worth about a third more food. I expected the 300° view to do
better than the 120° one. It did not: it tied on three seeds and fell short
on two. Thirteen looks like a ceiling. Hunger rises about 0.014 a second at
a walk, and only a creature over 0.5 hungry eats, so ten minutes leave room
for roughly fifteen berries at most. The forward-eyed creature hit that
ceiling on every seed, which means finding food was rarely what held it
back. So the comparison measures how often finding food *was* the
bottleneck, and there the wider view lost. My guess at why, not measured: a
berry seen far to the side means a sharp turn, and a body that cannot turn
tighter than half its length swings wide and arrives late. Five seeds is a
small sample. The safe claim is only that wider is not simply better.

## E. Variation

![Generation 2: the parent on the left, a segmented four-legged creature; its offspring on the right, now branching, a little bigger, with fronds on its back](../images/topic-11-variation.jpg)

**About forty numbers are the creature.** The genotype holds 26 numeric genes,
each with its range in one table (`GENES`), plus five choices (topology,
symmetry, legs, tail, wings) and the body seed. The phenotype (skeleton,
mesh, gait, senses, traits) is `buildCreature(genome)`. The Variation tab
lists every gene and marks the ones the last mutation changed.

**Mutation** is point mutation:

- each gene is hit with probability strength × 0.35, and at least one always is;
- a real gene moves by a Gaussian of σ = strength × 25% of its range;
- an integer gene moves by one step, or two at high strength;
- a choice moves to a neighbouring option (legs go up or down by a pair, and
  losing the last pair is rarer at low strength);
- the body seed is inherited, so a mutant keeps its parent's individual quirks.

Measured over 1,000 random parents at each strength, a mutation changes 2.2
genes on average at 20% strength, 5.5 at 50% and 11.0 at 100%. The count
includes genes repair adjusted as a consequence.

**Repair keeps it an animal.** Every genome, whether from a slider, a
mutation, a saved file or a random roll, goes through `repair`. It clamps
each gene into range and then applies the rules a record can break *between*
genes:

- a segmented body has a segment for every leg pair;
- a legless body is at least 2.5 widths long, enough to slither;
- radial symmetry needs four legs or more;
- legs are long enough to lift the belly.

Of 3,000 mutants, 0 failed to come back unchanged from a second repair, and
the test builds every one. Mutation explores; repair keeps the result inside
the space of bodies that hold together. The visible side effect: drag the
legs from 8 back to 4 and the four segments stay. Repair adds what anatomy
needs, but does not take away what it no longer needs.

**Parent and offspring stand side by side**, walking in place in step, the
parent on the left. Each mutation makes the creature on screen the parent of
the next. *Reset* goes back to the seed's original.

## F. Design Lab

![Six creatures of one species in a row, each one continuous body: Pip, a slender sprout with two upright leaves; Momo, a squat mushroom stalk under a broad cap; Twig, a thin crooked trunk under branching twigs; Nori, a lopsided teardrop with curled tendrils; Lumi, a top-heavy root with leaves from its back; Tavi, a wide flat pod with seed pods on stalks](../images/readme-topic-11-design-lab.jpg)

The anatomy lab (A–E) takes a creature apart. The Design Lab asks a
different question, for Wildform: its inhabitants have a working mind but
all look alike, one soft egg with an ivy leaf, differing only in coat
colour. Can a few procedural rules produce small forest creatures that are
clearly **one species**, yet each recognisable as an individual, from
Wildform's camera, by shape alone?

It is the second mode of the same page: **Creature lab · Design lab** at the
top of the panel. Six sections, **1 Body · 2 Crown · 3 Traits · 4 Motion ·
5 Gallery · 6 Life**, edit one creature in a gallery of four to eight. The
viewport shows **One**, the whole **Gallery**, or the **Habitat** they live
in ([G](#g-design-lab-life)), in **Colour** or **Silhouette**, through a
**Studio** camera or **Wildform**'s. (The fourth section was *Animation*; with
six tabs in the row its name was cut to "Anima…", so it is *Motion* now.)

| Section | Controls |
| --- | --- |
| **All** | Name, seed, **Regenerate** (re-roll body and crown from the next seed, keeping name, personality, shape, crown type and palette), **Surprise** (re-roll those too), **Copy seed**; presets **Explorer · Homebody · Lookout · Wanderer**, and Reset to the one it came from |
| **1 Body** | Shape (Stalk / Teardrop / Trunk / Pod / Sprout / Root), Body height, Body width, Body depth, Upper volume, Curvature, Asymmetry; Leg length, Arm length; Eye size, Eye spacing; Palette |
| **2 Crown** | Type (A Leaf crown, B Curled tendrils, C Seed pods, D Mushroom cap, E Drooping foliage, F Branching twigs); Attachment (Top / Back / Brow / Side); Size, a count, Spread, Curvature, Angle, Asymmetry, and one accent per type |
| **3 Traits** | Curiosity, Caution, Energy, Comfort, Playfulness, Sociability; the ten demeanour numbers the first four produce; the mood now |
| **4 Motion** | Idle / Walk / Curious / Excited / Rest, Play / Pause, Reset view, Animation speed, Walk in place or on a circle |
| **5 Gallery** | Number of creatures (4–8), Gallery seed, **Regenerate**, the creatures as chips (click to edit), **Measure silhouettes** |
| **6 Life** | Garden seed, **New garden**, **Trigger a meeting** (and what it grows); Palettes (Readable / Original), Readability view (Normal / Values / Spotlight), Contrast assist; Camouflage; Playful chase, How often, Chase length, Chase speed, Detection radius; Grow on meeting, Effects, Particles; Debug: Behavior labels, Detection radius, Growth paths and contact; each creature's state now, and the latest happenings |
| **Keep** | **Save** to this browser, the saved shelf (load, delete), **Export JSON** (one creature), **Export gallery**, **Import JSON**, **Screenshot** (PNG) |

*Two of the figures in F — the crowns on one body and the four sets of
traits — were captured before the [body redesign](#continuous-bodies) and
with the original, muted palettes, before [G](#g-design-lab-life) made the
readable set the default. They are there for the crowns and the posture;
the bodies in them are the old torso-and-head. The rest are current.*

### One species: the shared rules

A family resemblance comes from rules every member keeps, not from
sameness. Whatever the sliders say, every creature has:

- **one continuous body** with the face on it — no separate head;
- a **pale front** from belly to brow over the body colour;
- two **bead eyes** with a glint, and a small mouth;
- **twig limbs** a shade darker than the body, ending in a rounded foot or a
  nub of a hand;
- a **botanical crown growing from a collar** on the body's top, back, brow
  or side.

At 1× height a creature stands **1.1 units** × its species' stature: 1.1, the
height of Wildform's inhabitants (`src/inhabitants/inhabitantMesh.ts`), for a
sprout or a trunk; a little less for a stalk, teardrop or root; about 0.66 for
a pod, whose width is what it has instead. A test checks every species.

The ranges are part of the species. They are narrower than the geometry
could take: body height 0.8–1.3×, width 0.75–1.3×, depth 0.75–1.3×.
Repair enforces the rules between numbers. A trunk or sprout is never wider
than it is tall, and a pod never taller than wide. Eyes are never so
large for their spacing that they touch. A crown has the number of parts its
type allows. One rule is measured on the built model rather than on the
numbers: **the crown stands no taller than 80% of the body**. If it does, it
is scaled back, so the creature carries the plant, not the other way round.

### Body

<h4 id="continuous-bodies">Continuous bodies</h4>

The first bodies were a lathe torso with an ellipsoid head sunk into its top.
However deep the overlap, two rounds read as two rounds: Momo, Nori, Lumi and
Tavi looked like a small ball on a big one, a snowman or a caterpillar. Sinking
the head further would only have hidden the join. Every creature is now **one
continuous body** (`morphology.ts`), and the face is placed on its surface.

**The surface is swept through cross-sections.** At each height v (0 at the
bottom, 1 at the top) the section is an ellipse with its own half-width and
depth, centred forward for a lean or sideways for a crook. Each of those four
terms is given at seven control points up the body and interpolated by
Catmull–Rom. Then:

- **the ends** are rounded as quarter-ellipses, over a share of the height the
  species sets: a pod's top is half its height of curve, a trunk's a fifth;
- **knots** ripple the thickness a little, for a trunk;
- **lopsidedness** bulges one side more than the other, the side and place
  from the seed.

The mesh is 30 rings, denser toward the ends where the surface curves most,
of 34 vertices each. Each ring closes on itself with no duplicated seam
vertex, and each end is a single pole vertex. So `computeVertexNormals`
gives smooth normals everywhere, and there is nothing to see where a seam
would be: 988 vertices, 1,972 triangles. A test builds the six species and
120 rolled individuals and checks every vertex normal faces out, nothing is
NaN, and each eye sits on the surface.

**The face is placed on the surface.** The eyes go at the species' face
height, either side of the front. Each is pushed 35% of its radius into the
body along the surface normal there (finite differences of the surface), and
turned to face along it, so it neither floats nor sinks. The mouth goes the
same way, a little lower. Eye size follows the body's girth at the face,
within limits, so a trunk's eyes don't vanish and a pod's don't swamp it.

**The crown grows from the surface too.**

| Attachment | Where |
| --- | --- |
| top | the top pole |
| brow | high on the front |
| back | high on the back |
| side | high on the side |

A cap is sunk by its own stalk and a little more, so the body's rounded top
fills it from inside and its brim comes down over the body. Set on top, the
stalk showed as a gap, and Momo's cap read as a lid.

**Six morphologies**, one per species, differ in where the volume is, not in
scale:

| Shape | Who | The profile | Face, neck line, mobility | Legs |
| --- | --- | --- | --- | --- |
| **Sprout** | Pip | tall and slender, fuller near the top, leaning forward | 0.72, 0.50, 0.7 | full |
| **Stalk** | Momo | short and stout on a slightly tapered foot, a rounded top under a broad cap | 0.70 (just under the brim), 0.45, 0.4 | half |
| **Trunk** | Twig | narrow, crooked to one side and back again, knotted, delicate | 0.74, 0.55, 0.45 | full |
| **Teardrop** | Nori | wide and round low, narrowing to a point, the top leaning to one side | 0.64, 0.46, 0.55 | 0.8 |
| **Root** | Lumi | wide shoulders tapering to a root tip, a slight backward lean, lopsided | 0.66, 0.48, 0.6 | 0.85 |
| **Pod** | Tavi | wider than tall (1.28 × 0.59 at 1×), flattened front to back, low | 0.62, 0.38, 0.3 | barely |

Nori and Lumi are both rounded and about the same size. They are kept apart
by where the volume is:

- **Nori** is bottom-heavy, widest at v ≈ 0.2, with a pointed top.
- **Lumi** is top-heavy, widest above v ≈ 0.5, with a tapering root.

A test checks each is widest where it should be.

![The six creatures close up, in colour and in silhouette: Pip a slender sprout; Momo a squat stalk under a broad cap whose brim comes down over the body; Twig a thin crooked trunk under branching twigs; Nori a lopsided teardrop with curled antennae; Lumi a top-heavy root with leaves from its back; Tavi a wide flat pod with seed pods behind](../images/topic-11-design-bodies.jpg)

**The sliders act on the species, not instead of it.**

- **Height** and **Width** scale the profile.
- **Body depth** scales its depth.
- **Upper volume** (the old head-proportion key, kept so saved designs load)
  moves girth up the body or down.
- **Curvature** bends it forward or back, most at the top.
- **Asymmetry** scales its lopsidedness from none to twice the species' own.

Each individual also gets a few per cent of seeded jitter in its control
points. One leaf-crowned design over six seeds now differs by 0.06 in
silhouette (0.02 before): the same species, never quite the same creature.

**Your six are the same characters.** The first five morphologies take the
old shapes' places:

| Old shape | Now |
| --- | --- |
| round | stalk |
| pear | teardrop |
| slender | trunk |
| squat | pod |
| bean | sprout |

So the gallery dealer draws the same numbers, and every creature keeps its
crown, palette, name and personality. Root is the new sixth, dealt to a
gallery's sixth creature, and given to Lumi, who had been dealt Momo's round
body. A design saved with an old shape name opens with the morphology that
replaced it. A test fingerprints the starter six and a rolled gallery. Leaving
out the shapes, Momo's cap (1.1 → 1.35, to overhang its new body) and the
gallery's sixth body, it is identical before and after.

**Arms** hang from the surface at the species' shoulder height, splayed just
enough to clear whatever the body does below them. That angle is computed
from the surface, because a hanging arm passes inside any teardrop, pod or
root. **Legs** are the old twigs, shorter by the species' factor.

<h4 id="nori-study">Back toward cute: a study of Nori</h4>

**The six morphologies above were judged worse than the bodies they replaced.**
They read as vegetables with faces and limbs, not as small lovable
characters. Maximising silhouette difference had cost what made the
creatures appealing in the first place:

- round, chubby proportions;
- a head that is a head;
- a large face.

The next step goes back toward the first creatures and keeps only what the
redesign got right: one seamless surface, and the face placed on it.

It starts with one creature, three ways. *Gallery → Body study → Nori × 3
bodies* puts the same Nori side by side on three **head-and-belly** bodies
(*The six again* puts the starter creatures back).

**How the bodies are built.** Each is two rounds, a belly and a head, each an
ellipse in profile. At each height the body's half-width is a **smooth
maximum** of the two rounds' widths. Where they are about equal (the waist) it
rounds up by up to a quarter of the blend width; where one is zero (the ends)
it adds nothing, so the poles still close. The result is a waist that is a
dip, not a crease. The head stays a head, and turns freely (mobility 0.8).

Three more things help:

- **Low-set eyes.** The face sits a little below the head's middle.
- **The original eye spacing.** The eyes go 34° × spacing either side, as
  they first did.
- **One pale front.** It runs from the face mask down into the belly patch,
  narrowing at the waist rather than breaking there. A body-coloured band
  between the two patches (the first creatures' way) read as the join of two
  balls.

| Body | Belly / head (share of height, half-width) | Waist blend | What it is |
| --- | --- | --- | --- |
| **Peanut** | 0.30 / 0.27, 0.30H / 0.30H | 0.17H | head and belly the same size, a soft waist |
| **Mochi** | 0.32 / 0.32, 0.27H / 0.335H | 0.14H | a big head melting into a smaller belly, almost no waist |
| **Pear-belly** | 0.31 / 0.28, 0.34H / 0.285H | 0.16H | the first Nori's pear proportions, the join softened, the head tipped a little to one side |

![Nori on the three study bodies, in colour and in silhouette: Peanut, a soft-waisted round head on a round belly; Mochi, a big head melting into a smaller belly; Pear-belly, a wide belly under a slightly tipped head — each with the same curled antennae, colours and face](../images/topic-11-design-nori-study.jpg)

What it took to get there, on screen:

- At blends of 0.10 and 0.07, Peanut's waist still read as a crease, and
  Pear-belly as a snowman.
- Pear-belly's face, set low on a smaller head, slid into the curve of the
  waist. Its eyes looked skewed, and its mouth disappeared.

The softer blends, the continuous pale front, the face at the head's middle
for Pear-belly, and the mouth kept close under the eyes fixed those. A test
holds each study body to a waist no more than a third narrower than its belly
and head, with the eyes on the head. The other five creatures are unchanged
until one of the three is chosen.

<h4 id="body-animation">With the animation</h4>

The body is a `SkinnedMesh` on two bones:

- **the torso**, at the hips;
- **the neck**, at the species' neck line.

Below the neck line the body follows the torso, and above it the neck, with
a soft band between. The face and crown are children of the neck bone. So:

- **A look, a nod, a tilt** bends the upper body, and the face rides on it
  unstretched. The old head turns become an upper-body turn, scaled by the
  species' **mobility**: a slender sprout takes 70% of a look, a heavy pod
  30%.
- **Breathing, bob, lean, roll and squash** move the torso bone, and the whole
  body with it, as before.
- **Arms, legs, the crown springs and blinks** are unchanged.

Skinning is on the GPU, so the CPU cost is the same as before. In one session,
on the same machine:

| | Before | After |
| --- | --- | --- |
| Build, mean over 180 creatures | 1.15 ms | 1.18 ms |
| One animation step | 0.017–0.036 ms | 0.020–0.038 ms |

![All six in each action — idle and curious (the upper bodies tilting), walk, excited with arms up, and rest with eyes closed](../images/topic-11-design-actions.jpg)

### Botanical crown

Six generators, each owning a **different shape class**, so they differ
before colour is considered:

| | Shape class | Built from | Count | Spread | Curvature | Accent |
| --- | --- | --- | --- | --- | --- | --- |
| **A** Leaf crown | broad flat blades, no stalk | ribbons with a leaf outline, cupped | 1–4 leaves | fan angle | bend back + cup | midrib |
| **B** Curled tendrils | thin spirals | tapered tubes, heading ∝ s^2.4 | 1–4 | lean apart | turns of the spiral | bud at the tip |
| **C** Seed pods | beads on stalks | tube stalk + lathe teardrop | 2–6 | cluster / fan / ring | stalks bow | ribbed pods |
| **D** Mushroom cap | one wide dome | stem + two lathes (top, gills) | 1–3 caps | offset of extra caps | flat shelf → deep bell | spots |
| **E** Drooping foliage | a curtain below its root | ribbons whose heading turns past horizontal | 3–9 strands | ring width | how far they hang | leaflets |
| **F** Branching twigs | a forked outline | recursive tubes, forks at 55% | 2–5 branches | splay | branch bend | tiny leaves |

Every part is a curve integrated from a heading function θ(s), swept as a
tube or a ribbon. Each part carries a bend weight per vertex, 0 at its base
and 1 at its tip, which is what the animation bends it by. The leaf crown
deliberately has no stalk: the blades grow from the head like a sprout's
first leaves. A broad leaf on a long thin stem is the image the brief asked
to avoid.

![The same body with each crown: A two broad leaves, B two curled tendrils with buds, C two seed pods on stalks, D a wide mushroom cap, E drooping strands, F branching twigs with tiny leaves](../images/topic-11-design-crowns.jpg)

### Personality

Two kinds of state, kept apart:

- **Traits** (curiosity, caution, energy, comfort) are who the creature is.
  They are saved with it, and they change only when you change them. Two
  more, playfulness and sociability, came with the habitat
  ([G](#g-design-lab-life)): they shape who plays and who hides, not the
  posture.
- **Mood** (excitement, drowsiness, a moment's hesitation) is what it is
  doing now. It follows the current action, decays when the action ends,
  and is never saved.

The traits map to a **demeanour** of ten numbers that the animation reads
(`personality.ts`). Every trait moves at least one thing visible in a still
frame and one visible in motion:

| Demeanour | From | What it does |
| --- | --- | --- |
| Posture (−1 hunched … +1 upright) | +curiosity, −caution, −discomfort | leans the torso, lifts or tucks the head |
| Drawn in (0–1) | +caution, +discomfort | shorter, wider body; arms closer |
| Crown perk | +curiosity, +energy, −discomfort | lifts leaning crown parts, or droops all of them (−49° from discomfort alone, at comfort 0) |
| Bounce, Tempo | +energy, −caution, −discomfort | bob and hop height; speed of every cycle |
| Gestures | −caution | size of head turns, tilts and arm swing |
| Glances | +curiosity | looks round per second at idle; tilts the head; looks up |
| Hesitates | +caution² | stops mid-walk to check |
| Crown motion | +energy | how hard the crown responds to movement |
| Walk | +energy, −caution | walking speed |

![One creature with four sets of traits: neutral; curious, upright with its leaves perked; cautious, hunched with its head tucked; uncomfortable, hunched with its leaves drooped flat](../images/topic-11-design-traits.jpg)

The **presets** are design examples, not species. Each one sets a body, a
crown, a palette and a personality, and anything can be changed afterwards:

| Preset | Body | Crown | Traits |
| --- | --- | --- | --- |
| **Explorer** | sprout, leaning into the walk | two leaves from the brow | curiosity 0.9, caution 0.15, energy 0.8 |
| **Homebody** | stalk, short legs | a broad mushroom cap | caution 0.7, comfort 0.85, energy 0.3 |
| **Lookout** | trunk, the tallest | high branching twigs | curiosity 0.75, caution 0.45 |
| **Wanderer** | teardrop, middle proportions | two curling tendrils | all near the middle |

### Animation

Three layers, all procedural:

1. **Actions.** Each action is a pose written as a function of time:
   - **idle**: breathing and glances;
   - **walk**: alternating legs, bob, roll and swinging arms;
   - **curious**: lean in and tilt the head side to side;
   - **excited**: hops with squash and stretch, arms up, mouth open;
   - **rest**: sit, eyes closed, a slow nod.

   The current action fades in over a quarter of a second.
2. **Personality.** The demeanour scales and offsets every action, so the
   same walk on two creatures is two walks.
3. **Secondary motion.** Each crown part is a damped spring of two angles.
   The head's acceleration, seen in the part's own frame, drives it, and it
   settles where the personality perks or droops it. Frequency and damping
   are per type: a twig at 3.8 Hz and stiff, a willow strand at 0.9 Hz and
   lagging. The bend is written per vertex: each vertex turns about the
   part's base by the spring angle × its bend weight, so the base holds and
   the tip moves most. There is no physics engine; each part is four
   numbers.

![Explorer in each action: idle; walk; curious, head tilted; excited, mid-hop with arms up and mouth open; rest, sitting with eyes closed](../images/topic-11-design-actions.jpg)

### Generation

Deterministic throughout. A gallery deals its crown types, body shapes, names
and palettes **without replacement**. Six creatures show six different crowns
and all six bodies, rather than whatever six independent rolls produce.
Each body is drawn near its shape's norm, and each personality near one of
the four presets'. Re-rolling a gallery creature from its own seed
reproduces it exactly, and a test checks this.

### Evaluating silhouettes

Three tools, from coarse to measured:

- **Silhouette view** draws every mesh in one flat ink on paper. Lights,
  shadow, fog, ground and grid are all off, and orbiting still works.
- **The Wildform camera** is Wildform's opening view, copied from
  `BuildViewport.tsx`: a 32° lens, 16° down, 31 units out. At that distance
  a 1.1-unit creature is 1.1 ÷ (2 · 31 · tan 16°) = **6.2% of the frame's
  height**. A **loupe** reads back the pixels around the creatures and
  shows them unsmoothed, so what survives at game scale is what you see.
- **Measure silhouettes** renders each creature alone, in ink, in its rest
  pose, from three views at Wildform's 16° (¾ front, side, ¾ back). Each
  mask is 128 px for 2.8 units, so a 1.1-unit body is 50 px tall. Every
  pair is then compared by intersection over union (IoU), and
  **distinctness is 1 − IoU**, averaged over the views.

![The gallery in silhouette from Wildform's camera, with the loupe showing the six creatures at their actual pixels](../images/topic-11-design-silhouettes.png)

![The silhouette comparison for the starter gallery: a 6 × 6 table of distinctness, the closest pair Momo and Lumi at 0.31, Twig and Tavi furthest apart at 0.81](../images/topic-11-design-compare.png)

Measured, with a software rasteriser in Node that reproduces the GPU's masks.
On the starter gallery the two agree to within 0.01 on every pair.

Before and after the [continuous bodies](#continuous-bodies), the same
script in the same session:

| Measurement | Torso and head | Continuous bodies |
| --- | --- | --- |
| Starter gallery, closest pair | Lumi and Tavi, **0.23** | Momo and Lumi, **0.31** |
| Starter gallery, most distinct | Twig and Tavi, 0.62 | Twig and Tavi, **0.81** |
| Starter gallery, mean of all 15 pairs | 0.39 | **0.57** |
| Galleries of six, seeds 1–40, nearest neighbour | mean 0.29 with crowns, 0.19 without | mean **0.40** with crowns, **0.34** without |
| Same galleries, closest pair in each | median 0.23 with crowns (worst 0.10); 0.10 without (worst 0.03) | median **0.31** with crowns (worst 0.21); **0.25** without (worst 0.20) |
| The six crowns on **one** body (Wanderer's), pairwise | 0.06–0.25, mean 0.15 | 0.07–0.28, mean 0.16 |
| One leaf design, seeds 1–6 | 0.02 | 0.06: the individual jitter, still the same creature |

The body was the weak half. With the crowns left out, the closest pair in a
gallery was 0.10 apart: five torso profiles on the same stacked plan were
nearly one shape. The continuous morphologies alone now separate them by
0.25, more than crowns and bodies together managed before. The crowns still
add to that (0.25 → 0.31), and Tavi, the pod, stands apart from everyone
(0.56–0.81).

IoU is an **area** measure, and it underrates thin features. A tendril and a
leaf differ in outline far more than in pixels, and to the eye the tendril
crown is unmistakable in the loupe while the numbers call it close to the
leaf. A comparison of outlines (edge pixels, or a shape descriptor) would
score thin crowns more fairly. That is a known gap, not a fix.

### Keeping designs

A design is a parameter record, never a mesh (`params.ts`):

```json
{ "name": "Pip", "seed": 1, "preset": "explorer", "palette": 0,
  "body":   { "shape": "sprout", "height": 1, "width": 0.95, "head": 0.46, "legs": 0.62, "arms": 0.55, "eyeSize": 1.1, "eyeSpacing": 0.55, "depth": 1, "lean": 0, "asymmetry": 0.5 },
  "crown":  { "type": "leaf", "attach": "brow", "size": 1.05, "count": 2, "spread": 0.35, "curl": 0.25, "tilt": 0.42, "asymmetry": 0.15, "accent": true },
  "traits": { "curiosity": 0.9, "caution": 0.15, "energy": 0.8, "comfort": 0.65 } }
```

A file wraps one or more records as `{ "format": "wildform-creature-design",
"version": 1, "creatures": [...] }`. Import also accepts a bare record or a
bare array. Every way in (the shelf, a file, the worlds library) goes
through one parser. That parser drops unknown keys, falls back on missing or
mistyped ones, and repairs the result. A file with a crown type of `"flower"`
and a height of `"tall"` imports as a valid creature, and a test checks it.
The **shelf** is this browser's local storage. The worlds library on the
left saves the whole lab (mode, creatures, view) to your account, like any
other Topic 11 world. **Screenshot** saves the view as a PNG. GLB export is
not implemented: the point is the parameters, and a static mesh would lose
the animation and the personality.

### Cost

Measured in Node over 180 gallery creatures (seeds 1–30, six each):

- **Build:** a creature from its record took **0.67 ms** on average when
  first measured. With the continuous body it is 1.18 ms against 1.15 for
  the old body, measured in one later session: build times vary between
  sessions, so compare within one.
- **Triangles:** 3,692–7,372 a creature (4,128–7,808 with torso and head).
  The one body, 1,972 triangles, is lighter than the torso and head
  together. By crown type, the means are leaf 3,968, drooping foliage 4,180,
  tendrils 4,551, twigs 5,001, pods 5,047, and cap 5,918.
- **Comparison:** Wildform's inhabitant is 1,948 triangles, so these are 1.9
  to 3.8× heavier.
- **Animation:** one 1/60 s step of a creature (action, personality, crown
  springs and the per-vertex bend) costs 0.020–0.038 ms; the skinning is on
  the GPU.

The page shows triangles and step cost under **Statistics**.

## G. Design Lab: life

*Readable, still of the world; camouflaged when shy; playful; and growing
things together.* The Design Lab's sixth section, **6 Life**, puts the
gallery in a garden and lets them live there. It is a place to explore these
four ideas before any of them goes into Wildform: none of this touches
Wildform's own inhabitants.

![The habitat from the studio camera: a low stone wall grown over with ivy across the back, a planter with a mound of growth on it, a dark patch of moss and a patch of flowers and seed heads in a meadow; Pip, Momo, Twig, Nori, Lumi and Tavi about the middle, and a root column with its canopy where two of them met](../images/topic-11-life-habitat.jpg)

### Readable, and still of the world

The first palettes were muted on purpose, and too muted. Measured against
eleven of Wildform's ground tones (ivy, Spreader and Draper leaves at each
age, wall and structure stone, structure moss, the lawn): for each ground,
take the stronger of the body's and the limbs' luminance ratio against it.
On its worst ground, each original palette scored **1.36–1.66**. Moss sat 6.2
ΔE from the structures' moss.

The foliage alone spans lightness 38–78, so no single body colour can stand
out from all of it. A figure with its own light and dark can:

- a **pale body** (lightness 76–83) reads against every leaf but the
  youngest;
- **bark-dark limbs** (lightness 27–31) read against exactly those.

One large part always contrasts: **2.50–2.78** on the worst ground. Colour
stays soft: body chroma 20–27 (Seed's yellow 43), where the plants are
24–41. The saturation goes into the accent: crown buds and pods.

The six readable palettes take the original six places, so a saved creature
keeps its index:

| Original | Readable |
| --- | --- |
| Moss | Moss |
| Bark | Mushroom |
| Lichen | Sage |
| Clay | Dusty pink |
| Dusk | Lavender |
| Fern | Seed |

*Palettes: Readable / Original* switches between the sets, to compare. A
test recomputes both ranges from the palettes.

Then three things about light, not colour (`look.ts`, one shader patch on
every material of a creature):

- **A rim.** A little warm sky light where the surface turns away from the
  eye, so a creature separates from foliage of its own value.
- **A contact shadow.** A soft ellipse under the feet, which stays on the
  ground through a hop. The sun's shadow of something this small is a few
  pixels.
- **Contrast assist.** A rim more than twice as strong (0.7 against 0.3), a
  darker shadow, and camouflage held to 30% of the ground instead of 55%.

The **readability view** checks it in the habitat:

- **Values** greys everything, so only value contrast is left.
- **Spotlight** washes the garden out and draws the creatures again over it,
  in colour.
- **Silhouette**, in the habitat, does the same in flat ink rather than on
  paper.

The second pass keeps the first's depth, so a creature behind the wall stays
hidden.

![Six views of one paused moment in the habitat. Top: the readable palettes; the same in values only; the original palettes. Bottom: the originals in values only — mid-grey creatures on mid-grey ground; Spotlight, the garden washed out and the creatures in colour; Silhouette, the creatures in ink over the washed garden](../images/topic-11-life-readability.jpg)

At Wildform's own camera, the original palettes (left) and the readable ones
(right):

![The habitat through Wildform's opening camera, the creatures about 6% of the frame high: on the left with the original palettes, darker and closer to the ground; on the right with the readable ones, pale bodies standing out](../images/topic-11-life-game-scale.jpg)

### The habitat

`habitat.ts` lays out a seeded garden 5.6 units in radius. Each of its five
grounds is a tone camouflage can blend toward:

| Ground | What |
| --- | --- |
| Wall vines | a low stone wall grown over with ivy |
| Planter clusters | two raised beds, each with a mound of growth |
| Low moss | a dark patch |
| Flowers and seed heads | a patch of flowers and seed heads |
| Meadow | everything else |

The tones are Wildform's colours, a step toward the gaps between leaves.
*New garden* re-seeds the layout; the creatures stay, and what grew goes.

### Behavior

`life.ts`, plain logic with no three.js, so the tests run it headless. Nine
states, every change checked against one table (`TRANSITIONS`, 28 rows):

| State | What it does | Animation |
| --- | --- | --- |
| Idle | stands, then chooses: rest (more if low energy), wander, or idle a while | idle |
| Wander | walks somewhere free: cautious ones near cover (wall, planters, moss), curious ones further | walk |
| Rest | sits 4–10 s | rest |
| Curious approach | goes over to one it noticed, a brisk walk | walk |
| Inspect | stands turned toward one coming over, or one that wouldn't play | curious |
| Playful chase | follows the one who ran, at the chase speed | walk, quicker and bouncier |
| Flee (playing) | runs 1.5–3.5 units away, stops, looks back, runs on | walk; curious standing |
| Meeting | steps to its end of the meeting and faces the other while something grows | curious |
| Celebrate | when it has grown | excited |

The animator plays the matching action in place (`WalkPath` `free`), and the
habitat moves the creature. Over the pose go: a quicker, bouncier tempo at
play; a twitch of the crown and widened eyes on noticing something; a hop on
a tag or on coming out of hiding; and camouflage's posture. Steering goes
round the wall, the planters and anything grown. A step out of an obstacle
is always allowed, so nobody is ever trapped inside one (see Notes).

### Camouflage

A state beside the behavior, not one of the nine. A resting creature can be
camouflaged or not, and a state of its own would have needed a camouflaged
twin of every still state:

    normal → hiding (1.2 s) → camouflaged → revealing (0.5 s) → normal

- **When.** Only when still: resting, inspecting, or idle for 2.5 s or more.
  Each second it has a chance of 0.02 + 0.22 × caution − 0.08 × sociability,
  half as much again when resting. A cautious one that won't play hides at
  once.
- **How long.** About 3 s for the most playful, up to about 16 s for the
  least. Moving at all reveals it, with a shake.
- **What changes.**
  - The body and face are drawn toward the ground's tone (a lerp in the
    shader, after the vertex colours, so the pale face softens too), to 55%
    at most.
  - The eyes narrow but stay open.
  - The crown lies flatter and the body settles.
  - The rim dims.

  Never the whole way: the player can still find it.
- **What it's for.** A camouflaged creature is noticed a quarter as often.

![Nori on the moss and Pip by the ivy wall, each normal and then camouflaged: Nori's seed-yellow drifts to olive, Pip's pale green darkens toward the ivy; eyes narrowed to slits, crowns lower, still there](../images/topic-11-life-camouflage.jpg)

### Playful chase

A **pursuit** is one creature going after another for a *motive*. Only
**play** is built:

1. One notices another within the **detection radius** (3 units by
   default). Its chance per second is `how often` × 0.3 × playful × (0.4 +
   0.6 curious) × (1 − 0.6 cautious) × (0.5 + 0.5 sociable) × (0.6 + 0.4
   energy). A camouflaged creature is noticed a quarter as often.
2. It goes over, and the other stops and turns to look.
3. Near, the other answers by its nature. It runs off (an invitation) with
   chance 0.25 + 0.55 playful + 0.2 sociable − 0.35 cautious. Otherwise the
   first has a look and leaves it be, and a cautious one may hide.
4. The chase: the one running stops at the end of each run and looks back
   for 0.4–1 s. Caught, they swap (a tag), and the one caught waits 0.7 s to
   give a head start.
5. After the chase's length (9 s by default), they stop. Most often (85%),
   something grows where they met.

The pursuit is written for more than one motive (`MOTIVES`): a motive sets
the pace, whether roles swap, how the one pursued runs, and how likely a
meeting is to grow. A *territorial* chase would be a pursuit whose chaser
stays near a spot (a perch, a route) and stops at its edge, with no tag. A
*resource* chase would end at a place, and a *defensive* response would have
the pursued turn round. None of them is built.

![The habitat with Behavior labels and Detection radius on: Momo — Playful chase · Tavi; Tavi — Flee (playing) · Momo; Nori — Curious approach · Pip; Pip — Inspect · Nori; Twig and Lumi resting; each creature's detection ring; a root column grown earlier](../images/topic-11-life-debug.png)

### Meetings that grow

Where two meet, something can grow between them: at the end of a chase
(85%), after an approach (20%), or passing close (12%, once a pair every
30 s). If there is room, a **growth event** runs in four phases:

| Phase | Seconds | What happens |
| --- | --- | --- |
| **Anticipation** | 1.8 | They step apart to either end and turn to face each other; crowns twitch, eyes widen; pollen rises and light pulses between them |
| **Contact** | 0.4 | A burst of leaves, pollen, spores or seeds, by what is forming, and a glow: the activation point |
| **Emergence** | 4.5 | The structure is drawn along its curves, never popped in, with motes at the growing tips |
| **Aftermath** | 2.2 | It settles in a damped sag or swing; leaves fall; they celebrate, then go back to their own devices |

What grows depends on how they came together, and where:

| | Open ground | Moss or flowers | By the wall or a planter |
| --- | --- | --- | --- |
| **After playing** | living bridge | root arch | living bridge |
| **A quiet meeting** | root column | column (moss), pod (flowers) | hanging pod |

- **Living bridge.** Root legs at each end, a deck and two rails, all drawn
  **from both ends**: each creature's side reaching for the other's. A tube's
  index is in sections along it, and reordering them 0, n−1, 1, n−2, … draws
  it from both ends at once.
- **Root arch.** Three strands from each end twist up to meet at the top,
  from both ends.
- **Hanging pod.** A stalk grows up and over in a crook, the pod unfolds at
  its tip with a slight overshoot, and it swings to rest.
- **Root column.** Three strands spiral up, and a canopy unfolds on top.

The buds are the two creatures' accent colours, half each. **Who they are
together colours it too**: two who had just been playing get petals in the
burst and a larger glow. There is room for six; a seventh sends the oldest
back into the ground. A meeting with no room clear of the wall, the planters
and what has grown is logged as such, and nothing grows.

![Each form growing, a row each: living bridge, root arch, hanging pod, root column. In each row: anticipation (pollen and a glow between the two, facing each other), contact (the burst), emergence (the bridge's legs and rails rising from both ends; the arch's strands from both sides; the pod's stalk; the column's spiral), and the aftermath (the bridge's deck and rails with buds in both creatures' colours; the arch closed overhead; the pod hanging from its crook; the column under its canopy)](../images/topic-11-life-growth.jpg)

### Debug and authoring

- **Behavior labels.** Each creature's state, who it is with, and its
  camouflage when it isn't normal.
- **Detection radius.** A ring round each creature.
- **Growth paths and contact.** The curves a structure grows along, a marker
  at the contact point, and a label with the phase and what it is.
- **Trigger a meeting.** Makes the nearest pair with room meet now. *Trigger
  grows* sets what: by situation, or one form, to author it.
- **Now.** Lists each creature's state, then the latest happenings (play,
  and each growth event's phases), and the tallies since the habitat opened.

<h3 id="g-design-lab-life-measured">Measured</h3>

`tests/creatureLife.test.ts`, and runs of the same code:

- **Five minutes in each of three gardens**, the starter six, default
  settings:

  | Measure | Count |
  | --- | --- |
  | Approaches | 19–22 |
  | Chases | 8–9 |
  | Refusals | 10–12 |
  | Tags | 17–23 |
  | Structures grown | 5–7 |
  | Meetings with no room | 1–4 |

  No change of state outside the table, and nobody ever stood in the wall or
  a planter (tested at every step). By character, Twig (sociability 0.3)
  refused most (12 times over the three runs), then Momo the homebody (9).
- **Switched off**, nobody notices, hides or grows anything (tested).
- **Camouflage**: 1.7–5.7% of their time over those runs: they are seldom
  still for long when there is play about. A playful one holds
  it less than half as long as an unplayful one (tested).
- **Every form** runs anticipation → contact → emergence → aftermath when
  triggered, and grows clear of the wall, the planters and the rim (tested).
  A bridge halfway grown has tips at both ends (tested).
- **The starter six are unchanged.** Playfulness and sociability are drawn
  after everything else: a fingerprint of the six starter creatures and a
  rolled gallery, their bodies, crowns, palettes, names and first four
  traits, is the same before and after (tested).
- **Cost.** Life for six creatures: 0.013 ms a step. A structure is
  820–2,460 triangles (pod 824, column 1,622, arch 2,322, bridge 2,456),
  built once when its meeting begins, in 3–21 ms. The effects are one pooled
  `THREE.Points` of 600 particles, one draw call.

<h3 id="g-design-lab-life-limitations">Limitations</h3>

- **Readability is measured on flat colours**, not on rendered pixels:
  lighting and tone mapping move them. The figures were checked by eye
  against the numbers.
- **Camouflage's tone is by ground zone**, five tones, not sampled from the
  pixels round the creature.
- **The garden is flat and open**, unlike Wildform's walls and walkways.
  Steering is local, a few turns tried round an obstacle, so a creature can
  be slow to find its way round the wall's end.
- **Structures can't be walked on or climbed.** They are obstacles; their
  feet and stems block.
- **What happens isn't saved.** A loaded lab starts its garden afresh.
- **Readability views apply only in the habitat.** One and Gallery have
  Colour and Silhouette as before.

## Debug overlays

| Overlay | What it shows |
| --- | --- |
| Skeleton | a line from every joint to its parent: the hierarchy itself |
| Joints | a marker on every joint, coloured by kind: spine, legs, senses, wings and fronds |
| Attachment points | where each appendage is anchored to the spine |
| Sensor radius | the sight wedge, the smell and touch rings, and a ring on each berry perceived now, coloured by the sense that found it |
| Movement target | the berry, rock, landmark or point it is heading for, and a line to it; in the studio, the circle it walks |
| Locomotion path | the body's trail and a footprint at every touchdown, left feet blue and right feet green |

![The skeleton, joints and attachment points over the default creature, with the right middle knee selected: the inspector reads Leg R2 knee, Root › Spine 4 › Spine 3 › Spine 2 › Leg R2 hip › Leg R2 knee, Knee (solved by IK), three bones of 0.49 + 0.55 + 0.26 u, IK reach 1.04 u, gait offset 0.50, stance (planted)](../images/topic-11-skeleton.png)

The markers keep a constant size on screen, and the skeleton is drawn over
the body so it can be seen through it.

## Cost

In Node, building a creature from a genome takes 0.04–0.08 ms on average over
seeds 1–200. One fixed step of the habitat (behaviour, root motion, spine,
IK for every leg, antennae, wings and fronds) takes 0.008–0.012 ms for the
default creature's 45 joints. At 60 steps a second that is under a
millisecond of work per real second. Drawing is one skinned mesh, one head,
and four instanced meshes for every limb bone, knuckle, eye and pupil,
whatever the anatomy. The render loop is the shared one: it runs while the
creature plays and idles when paused and still.

## Saving a world

The worlds library saves the genome, the seed's original genome (what Reset
restores), the parent and generation, the tab, the animation settings and
the overlays. It does not save geometry or the live state. Every stage is
rebuilt from the genome in a fraction of a millisecond, and a loaded creature
wakes up rested at the start of its habitat. A stored genome is rebuilt key
by key from the defaults: unknown keys are dropped, wrong types fall back,
and the result goes through repair. A test round-trips the shape and feeds it
nonsense.

With the Design Lab open, the same world also carries the lab's mode and its
whole gallery: every creature's record, which one is selected, the view,
rendering, camera, action and walk — and the habitat's: its seed, the colour
set, and every Life setting. What happens in the habitat is not saved: a
loaded lab starts its garden afresh, nothing grown. A world saved before the
Design Lab, or before the habitat, existed opens with the defaults. Tests
round-trip all three.

## Connection to Wildform

The topic is kept independent of Wildform. Nothing here imports from it, and
it imports nothing from here. The modules are written so they could be
lifted out:

| Module | Use in Wildform | Needs |
| --- | --- | --- |
| `genome.ts` | One genome per inhabitant species, mutated and repaired: new varieties that still hold together | Nothing |
| `skeleton.ts` | Inhabitants grown from numbers rather than modelled, with anchors so a creature's parts follow its body | A genome |
| `gait.ts`, `animate.ts`, `ik.ts` | Inhabitants that walk over living platforms with feet that stay where they land, whatever their leg count | The ground's height under a foot, where it now assumes 0 |
| `behavior.ts` | Inhabitant schedules made reactive: perceive plants and structures, decide by rules, ask the body for a speed | Food, obstacles and landmarks as points |
| the follow-the-leader spine | Anything long that should follow a path: a vine's growing tip, a procession | A path |
| `design/params.ts`, `generate.ts` | A design record per inhabitant: a population that differs in silhouette, crown and manner, not only in coat colour | Nothing |
| `design/model.ts`, `crowns.ts`, `geometry.ts` | The inhabitant model itself, built from the record, at the same 1.1-unit height | A lower-detail build for crowds (below) |
| `design/personality.ts`, `animate.ts` | Traits shown in posture and motion, mapped from the nature its utility layer already has; a crown that springs with any movement, including climbing | Its behaviour mapped to the five actions |
| `design/silhouette.ts` | A test for a population: no two inhabitants on screen confusable as shapes | Masks from the game's own camera |
| `design/palettes.ts`, `look.ts` | Readable coats, a rim and a contact shadow on Wildform's inhabitants, measured against its own ground | Its material per inhabitant |
| `design/life.ts` | Camouflage beside its state machine; play as a pursuit with a motive; a meeting as a growth event in four phases | Its walkable graph in place of the habitat's open ground; its node rules in place of meetings |
| `design/structureMesh.ts`, `particles.ts` | Living architecture grown along its curves — a bridge from both ends — with effects at contact | Its structures' own curves |

## Limitations

The Design Lab's:

- **1.9–3.8× the triangles of Wildform's inhabitant** (3,692–7,372 against
  1,948). Fine for a gallery of eight; for a crowd it would want fewer lathe
  and sphere segments. Whether they would be missed at 6% of the frame is
  untested.
- **Silhouettes are measured in the rest pose.** Posture from personality and
  the current action are not in the masks, though both change the outline.
- **IoU underrates thin crowns** (see [Evaluating silhouettes](#evaluating-silhouettes)).
- **No contact with the ground beyond the pose.** Feet slide a little on the
  walk; this lab is about character, and Topic 11's own IK is the answer
  when it matters.
- **Outside the habitat, the walk is in place or round one circle.** In the
  habitat it steers (G).
- **The habitat's own** limits are in [G](#g-design-lab-life-limitations).

The anatomy lab's:

- **The ground is flat.** Feet land at height 0, and there is no terrain.
  Walking on Wildform's platforms would need the IK target's height read from
  the surface.
- **Contact is exact only on a schedule's own terms.** In the habitat, 4.6%
  of steps are early, and one creature of 113 slips by 2.3% of its leg length.
  A planner that adjusted each landing for the *coming* turn would do
  better.
- **No balance.** The body is posed, not simulated. A biped with its legs at
  the back does not tip over, and a heavy head is never too heavy.
- **Turning is path-limited.** The body follows the head's track, so a
  creature cannot spin on the spot. It turns about 0.25 rad/s standing still
  and no tighter than half a body length while moving.
- **Wings do not fly, and nothing swims.** Both are future extensions; the
  wings fold and beat for balance at a run.
- **Repair adds but does not remove.** Segments added for eight legs stay
  when the legs go back to four.
- **One creature.** The habitat has no other animals, so there is no
  competition, predation or inheritance by selection. Mutation is by hand.

## Notes

**The first continuous bodies were inside out, twice.** Every vertex normal
pointed inward (986 of 988, the poles aside): the rings were wound the wrong
way. Fixing that, the surface's own normal function, which places the eyes,
still pointed inward on all 50 samples. That pushed each eye out of the body
and turned it to face in. Both were caught by a script that compared each
normal with the direction from the body's axis, before anything was drawn.
It is now a test, over 126 bodies.

**Momo's cap was a lid.** In silhouette there was a sliver of light between
cap and body: the cap's own short stalk, set on the body's top. It is now
sunk by that stalk's length and a little more, so the body's rounded top
fills the cap from inside and the brim comes down over the body. The cap was
also enlarged, 1.1 → 1.35, so it overhangs.

**A creature froze where something grew round it.** Pip stood still for a
whole approach, 6.7 s, at a distance of 1.38. The structure from its last
meeting had grown with its feet exactly where Pip stood. Every direction
then counted as "inside an obstacle", including the ways out. Now the
creatures stand just beyond a structure's ends while it grows, and a step
out of any obstacle is always allowed.

**Seventeen of twenty approaches gave up.** The approach had a flat 8 s to
arrive. At a walk of about 0.35 units a second, a 3-unit detection radius
took most of that, and any detour took the rest. Now the approach is a brisk
walk, 1.4× its pace, with time scaled to the distance.

**The trigger did nothing, silently.** It made only the nearest pair meet,
and next to what had already grown that pair often had no room. It now tries
pairs outward until one has room.

**Camouflage put them to sleep.** A camouflaged idle creature played the rest
pose, eyes shut. The brief is that the player can still find them, so it
stays awake with its eyes narrowed.

**The bridge was all rails.** The deck, 0.42 wide at 0.5–0.6 high, vanished
behind its own rails from a three-quarter view. It is lower and wider now
(0.3–0.38 high, 0.6 wide), and reads as something to walk on.

**One walked through a column as it grew.** The others now keep clear of a
meeting under way, 0.75 round its middle.

**Eight legs gave NaN.** The first eight-legged test creature was the default
genome with its leg count changed, never repaired: eight legs on three
segments. Snapping four pairs to three segments indexed a segment that did
not exist. `buildCreature` now repairs whatever it is given, so a phenotype
is only ever built from a genome that holds together.

**The quadruped walked in the wrong order.** The gait offsets were written as
the order legs should land, but a leg lands when the clock reaches 1 −
offset, so a lateral sequence came out diagonal and the eight-leg wave ran
backward. The offsets are now negated, and a test checks the footfall order.

**Feet slid on two creatures in five.** The first sweep over 277 random
legged creatures, walking the studio circle, found the IK unable to reach a
planted foot on 119 of them, by up to 28% of leg length. Broken down, it
happened on straight paths too, so turning was not the main cause. Two
causes:

- The speed cap used the run's duty factor and ignored the cadence floor.
  A walk keeps each foot down longer, so it allows less speed. On seeds 22
  and 60 a foot was asked to travel 0.48–0.54 units when its leg could
  manage 0.36–0.44.
- Sway and bob move the hip while the foot cannot move. On seed 38, a wide
  body swayed 0.32 units sideways on legs that could not absorb it, and lost
  0.21 units of contact.

Both now come out of each leg's travel budget, sway is capped at 12% of the
shortest leg's reach, and the speed cap uses the current duty. Straight-line
contact went to exact for all 277. On the circle, 5–6 still slipped, by at
most 2.8% of leg length: the outside legs of a turning body travel further.

**Then the habitat broke it again.** Steered by behaviour, which changes
speed and heading constantly, 35 of 55 creatures lost contact somewhere,
with a median of 3% of leg length and a worst of 38%. A foot placed for a
slow body is outrun when the body speeds up mid-stance. No schedule can know
the future, so the fix is the standard one: a foot about to be outrun steps
early. That left 112 of 113 exact, and the early steps are counted on the
page rather than hidden.

**Only the head could be clicked.** Instanced and skinned meshes cache their
bounding sphere at the first raycast. A creature walking in place keeps
walking in its own coordinates while the view slides it back, so after a few
seconds the cached spheres were metres from the limbs, and every ray missed
everything but the head, an ordinary mesh. Picking now refreshes the spheres
on each click. It was found by a scripted scan that clicked a grid of points
over the creature and found only the head.

**The bodies were hollow.** The skin's triangles were wound inward, so the
renderer culled the near wall and drew the inside of the far one, lit from
the wrong side. On the default creature it read as shading. On the contact
sheet of twelve random creatures it was obvious: several looked like empty
shells. The winding is reversed, and every figure in this chapter was
recaptured after the fix.

**Design Lab: four crowns vanished at game scale.** The crown unit was first
a third of the body's height. Close up, all six crowns looked right. In
silhouette from Wildform's camera, only the twigs and the leaves read; the
cap, tendrils, pods and drooping strands shrank to a bump on the head. This
is the trap the brief warned about, and the first time the silhouette view
was switched on, it showed it. The crown unit is now 0.42 of the body's
height, and the thin parts were thickened by 36–67% (tendrils 0.032 → 0.046
of the unit, stalks 0.022 → 0.030, strands 0.03 → 0.05). The tendril preset
moved from the back of the head to the top, where a front view can see it.

**Design Lab: the arms were inside the body.** A hanging arm from the shoulder
of a pear or a bean passes through the wider torso below it, leaving only a
nub at each side. The splay is now computed per body: the widest the torso
gets over the arm's length, plus a margin.

**Design Lab: a line down every belly.** A lathe's seam, where its first and
last columns meet with normals that do not agree, starts at +z, the face.
Every torso had a shading crease down its front. All lathes are now turned
half a turn, which puts the seam at the back.

**Design Lab: personality was too subtle to see standing still.** With the
first weights, four trait settings on one creature gave four nearly identical
still frames. The tests passed, because each trait did move its number the
right way. The posture, head pitch, compaction and crown-droop weights were
raised 1.4–1.7×, until the four were distinguishable in a still frame (the
figure above). The glint on a closed eye had also left a white dot on every
sleeping creature's eyelid; it now hides below 35% open.

**Random creatures were mostly antennae, and mostly grey.** The first contact
sheet drew every gene from the middle of its range. That gave three
antennae at two-thirds of a body length, which dominated the silhouette, and
a colour in the middle of the palette, which is slate. Random rolls now
favour two short antennae and draw colour uniformly; the sliders still reach
every extreme.
