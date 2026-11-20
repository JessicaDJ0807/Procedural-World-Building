import { FRAME, LEDGE, type Building } from '../green/building'
import { hash } from '../green/vegetation'

/**
 * Where leaves sit off their surface — shared by the drawing (wildVegetation.ts)
 * and by whatever stands on them (inhabitants/nav.ts), so the two agree.
 *
 * Every leaf used to sit 0.08–0.11 off its surface, "far enough to clear a
 * ledge". On a wall with string courses and window frames that is what keeps
 * leaves out of the relief; on a flat wall, a roof, a bridge's deck or a rescue's
 * lawn there is nothing to clear, and the leaves floated: on the bridge in
 * "Joined by a bridge" their centres were 0.14 over the deck as drawn (0.10–0.18),
 * a gap plain from the side. Now only cells with relief — a ledge or a frame, or
 * one straight above or below them — keep that clearance; the rest sit on the
 * surface, a hair off it.
 */

/** Distance between stacked layers along the normal: a plant over another reads as on top. */
export const LAYER_GAP = 0.07
/** Each Spreader leaf of a cell a little further off than the last (wildVegetation.ts' per-leaf lift), so they don't flicker into each other. */
export const LEAF_STEP = 0.006
/** How far the body of a leaf mat stands off its base, typically (a leaf's lift and its tilt up from the surface). */
export const LEAF_BODY = 0.05

/** Whether a cell has relief to clear: a ledge or a window frame on it, or straight above or below it. */
export function hasRelief(b: Building, i: number): boolean {
  const RELIEF = LEDGE | FRAME
  if (b.flags[i] & RELIEF) return true
  // Neighbour slots (across, up): 1 is (0, −1), 6 is (0, +1).
  for (const s of [1, 6]) {
    const n = b.neighbours[i * 8 + s]
    if (n >= 0 && b.flags[n] & RELIEF) return true
  }
  return false
}

/** How far off its surface a cell's first layer of leaves sits, jittered so the cell grid doesn't show. */
export function standoff(b: Building, i: number): number {
  const j = hash(i * 3 + 2)
  return hasRelief(b, i) ? 0.08 + j * 0.03 : 0.004 + j * 0.004
}

/** The top of what grows on a cell, off its surface: 0 where nothing does. What a body stands on. */
export function stackTop(b: Building, i: number, depth: number): number {
  return depth > 0 ? standoff(b, i) + (depth - 1) * LAYER_GAP + LEAF_BODY : 0
}
