import type { DesignSection } from '../../config/creatureConfig'
import type { Explanation } from '../explanations'

/** One short explanation per Design Lab section; the depth is in docs/topics/topic-11-creatures.md. */
export const DESIGN_EXPLANATIONS: Record<DesignSection, Explanation> = {
  body: {
    lede: 'Design Lab · 1. Body — one species, six continuous bodies.',
    concept:
      'A family resemblance comes from rules every member keeps, not from sameness. Here: one continuous body with the face on it — no head on a belly, which read as a snowman however deep the overlap — a pale front from belly to brow, bead eyes, twig limbs a shade darker than the body, and a crown growing from a collar. Inside those rules, six morphologies: a slender sprout, a mushroom stalk, a crooked trunk, a teardrop, a root, a flattened pod.',
    algorithm:
      'The body is swept through cross-sections: at each height an ellipse with its own half-width and depth, centred forward for a lean or sideways for a crook, from seven control points interpolated by Catmull–Rom, the ends rounded as quarter-ellipses. Rings are denser toward the ends, closed with no seam vertex, one vertex at each pole, so the normals are smooth everywhere. The eyes, mouth and crown are placed on that surface at the species\' face height and turned along its normal. The body is skinned to two bones: below the neck line it follows the torso, above it the neck, so a look or a nod bends the upper body and the face rides on it unstretched.',
    parameters:
      'Shape picks the morphology; Height and Width scale it, Depth flattens or rounds it, Upper volume moves girth up or down, Curvature bends it forward or back, Asymmetry makes it more or less lopsided. Each individual also gets a few per cent of seeded jitter in its control points. Repair enforces the rest: a trunk or sprout is never wider than tall, a pod never taller than wide, eyes never touch.',
    application:
      'The same builder could replace Wildform\'s one inhabitant model: one function from a small record to a model, so a population can differ in silhouette, not only in coat colour — and a morphology is a set of numbers a mutation can move.',
  },
  crown: {
    lede: 'Design Lab · 2. Botanical crown — six generators, six shape classes.',
    concept:
      'The crown is what makes an individual recognisable at a distance. Six types are meant to differ before colour is considered, so each owns a different shape class: broad flat blades (A, leaf), thin spirals (B, tendrils), beads on stalks (C, pods), one wide dome (D, cap), a curtain that falls below its root (E, drooping foliage) and a forked outline (F, twigs).',
    algorithm:
      'Every part is a curve integrated from a heading function — θ(s) turning from straight up toward its outward side — swept as a tapered tube or a ribbon: a leaf\'s outline is its width along the curve, a tendril\'s spiral a heading that grows as s^2.4, a willow strand one that turns past horizontal so it hangs. Twigs fork recursively. Each part is one mesh, its vertices tagged with how far along the part they lie, which is what the secondary motion bends by.',
    parameters:
      'Six numbers drive every type and mean what the type needs: count is leaves, tendrils, pods, caps, strands or branches; spread is a fan angle, an arrangement or a ring; curvature is a blade\'s curl, a spiral\'s turns, a dome\'s height or how far a strand falls. A species rule scales any crown back to no more than 80% of the body\'s height.',
    application:
      'Wildform\'s inhabitants carry one ivy leaf each. A crown generator gives each one its own plant — and could tie it to the plants the player grows nearby.',
  },
  personality: {
    lede: 'Design Lab · 3. Personality — stable traits, a demeanour, a mood.',
    concept:
      'Two kinds of state, kept apart. Traits — curiosity, caution, energy, comfort — are who the creature is: they are saved with it and change only when you change them. Mood — excitement, drowsiness, a moment\'s hesitation — is what it is doing now: it follows the action, and is never saved.',
    algorithm:
      'The traits map to a demeanour: ten numbers the animation reads — posture, how drawn-in the body is, crown perk or droop, bounce, tempo, gesture size, glances per second, hesitations per second, crown motion and walking speed. Each is a small weighted sum of traits, so every trait shows in a still frame (posture, crown, shape) and in motion (tempo, manner).',
    parameters:
      'High curiosity: upright, crown perked, frequent head tilts and glances, often looking up. High caution: withdrawn, smaller gestures, a slower walk with pauses to check. High energy: bouncier, quicker, a livelier crown. Low comfort: crown drooped, body hunched and compact, movement damped.',
    application:
      'Wildform\'s inhabitants already have needs and a nature behind a utility layer. The traits here are the visible half: a creature whose nature is cautious could also look and move it.',
  },
  animation: {
    lede: 'Design Lab · 4. Animation — five actions, one personality, springs in the crown.',
    concept:
      'Procedural and restrained. An action is a pose written as a function of time — breathing, a stepping walk, a head-tilting look round, a hop, a sit — and the personality scales it, so the same walk on two creatures is two walks. The crown is not animated directly at all: it responds to the head it grows from.',
    algorithm:
      'Actions cross-fade over a quarter of a second. Each crown part is a damped spring of two angles, driven by the head\'s acceleration seen in the part\'s own frame, settling where the personality perks or droops it. Its natural frequency and damping are per type — a twig 3.8 Hz and stiff, a willow strand 0.9 Hz and lagging — so a stop swings each crown differently. The bend is written per vertex: each turns about the part\'s base by the spring angle × how far along the part it lies, so the base holds and the tip moves most.',
    parameters:
      'Action, play and pause, animation speed, and the walk on the spot or round a circle — turning is what swings a crown sideways.',
    application:
      'The spring crown needs nothing but the head\'s position each frame, so it can ride on any of Wildform\'s movement — climbing a wall, turning on a branch — without a physics engine.',
  },
  gallery: {
    lede: 'Design Lab · 5. Gallery — side by side, the same scale, measured.',
    concept:
      'A design is only distinct relative to the others it will stand among. The gallery deals a set of creatures from one seed and stands them in a row at the same scale, so silhouettes and crowns can be compared — by eye in Silhouette view, from Wildform\'s camera, and by measurement.',
    algorithm:
      'Crown types, body shapes, names and palettes are dealt without replacement, so six creatures show six crowns and six bodies; each body is drawn near its shape\'s norm, each personality near a preset\'s. Silhouette comparison renders each creature alone in ink from three views at Wildform\'s 16° and compares every pair by intersection over union.',
    parameters:
      'How many (4–8), the gallery seed, and Regenerate. Click a creature to edit it in the other sections.',
    application:
      'The comparison is a test Wildform\'s population could be held to: no two inhabitants on screen should be confusable as shapes.',
  },
  life: {
    lede: 'Design Lab · 6. Life — readable, camouflaged, playful, and growing things together.',
    concept:
      'Creatures in a garden of their own: a vine-covered wall, two planters, moss and flowers. They should read at a glance yet belong there, so the readable palettes give each a pale body and dark limbs — one large part always contrasts with the ground — and a rim of light and a contact shadow separate it. Still and shy, one may camouflage partway. Playful ones go over to each other and may chase, with tags. And where two meet, they can grow something together: a living bridge, a root arch, a hanging pod or a root column.',
    algorithm:
      'A small state machine (idle, wander, rest, curious approach, playful chase, flee, inspect, meet, celebrate), every change checked against one table. Camouflage runs beside it: normal → hiding → camouflaged → revealing, a shader lerp toward the ground\'s tone, never past 55%. A chase is a pursuit with a motive — only play is built. A meeting is a growth event in four phases: anticipation (they step apart and face each other, crowns twitch, pollen rises), contact (a burst), emergence (the structure is drawn along its curves, a bridge from both ends) and aftermath (it settles; they celebrate).',
    parameters:
      'Colours: readable or the originals, to compare. A readability view: values only, or a spotlight that washes the garden out. Contrast assist. Camouflage. Playful chase, how often, how long, how fast, how far they notice. Growth on meeting, effects strength, particles. Debug: labels, detection rings, growth paths and contact points, and a trigger to make two meet now. The new traits, playfulness and sociability, are under 3. Traits.',
    application:
      'Everything here is meant to move into Wildform once it has been explored: the palettes and the look patch onto its inhabitants, camouflage and play onto its state machine, and the growth event onto living architecture forming.',
  },
}
