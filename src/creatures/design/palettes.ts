/**
 * Colour for the Design Lab's creatures: curated palettes, each a body, a
 * pale face-and-belly, darker twig limbs, the crown's green and an accent for
 * buds, pods and spots.
 *
 * Two sets, so the difference can be seen and not only read about:
 *
 * - **Original** — the first palettes, muted on purpose: Wildform's world is
 *   moss, bark and stone. Measured against eleven of the world's ground tones
 *   (ivy, Spreader and Draper leaves at each age, stone, structure moss, the
 *   lawn) they were too muted to read: for each ground, take the stronger of
 *   the body's and the limbs' luminance ratio against it; on its worst ground
 *   each palette scored 1.36–1.66. Moss sat 6.2 ΔE from the structures' moss.
 * - **Readable** (the default) — a pale body (lightness 76–83) that reads
 *   against every leaf but the youngest, and bark-dark limbs (lightness
 *   27–31) that read against exactly those: 2.50–2.78 on the worst ground.
 *   The foliage spans lightness 38–78, so no single body colour can contrast
 *   with all of it; a figure with its own light and dark can. Colour stays
 *   soft (body chroma 20–27, Seed's yellow 43, where the plants are 24–41);
 *   the saturation goes into the accent.
 *
 * Indexes match across the sets, so a saved creature keeps its place:
 * Moss, Bark → Mushroom, Lichen → Sage, Clay → Dusty pink, Dusk → Lavender,
 * Fern → Seed.
 */
export type Palette = { name: string; body: string; face: string; limb: string; crown: string; stem: string; accent: string }

export type ColourSet = 'readable' | 'original'
export const COLOUR_SETS: ColourSet[] = ['readable', 'original']

export const ORIGINAL_PALETTES: Palette[] = [
  { name: 'Moss', body: '#8d9b6c', face: '#e3dcc0', limb: '#5e6847', crown: '#6d9150', stem: '#55703c', accent: '#d0a866' },
  { name: 'Bark', body: '#9e7f62', face: '#ead9bf', limb: '#66503e', crown: '#7d9b58', stem: '#5f6f3c', accent: '#d58c5e' },
  { name: 'Lichen', body: '#a8b4a2', face: '#f0efe2', limb: '#727d6b', crown: '#8bab86', stem: '#6c8668', accent: '#d9c66c' },
  { name: 'Clay', body: '#c18d70', face: '#f1dccb', limb: '#86604c', crown: '#6c8c58', stem: '#566f43', accent: '#e2b46e' },
  { name: 'Dusk', body: '#837d98', face: '#e6e0ea', limb: '#5a5670', crown: '#86a06c', stem: '#647a52', accent: '#e4ae7c' },
  { name: 'Fern', body: '#6f927d', face: '#e2ead7', limb: '#4c6656', crown: '#a1b25d', stem: '#71813f', accent: '#e7c9a0' },
]

export const READABLE_PALETTES: Palette[] = [
  { name: 'Moss', body: '#a8c79a', face: '#eef2df', limb: '#45432f', crown: '#6f9a52', stem: '#4f6b37', accent: '#c98a5e' },
  { name: 'Mushroom', body: '#d3b598', face: '#f3e6d6', limb: '#4e3b2e', crown: '#7d9b58', stem: '#5f6f3c', accent: '#b9584a' },
  { name: 'Sage', body: '#c6d4ad', face: '#f1f2e2', limb: '#4a4a38', crown: '#8bab6a', stem: '#5d7a46', accent: '#d8b44a' },
  { name: 'Dusty pink', body: '#e2adb6', face: '#f8e4e6', limb: '#5a3f45', crown: '#7f9e4e', stem: '#5c7340', accent: '#e7c46a' },
  { name: 'Lavender', body: '#c3b5d9', face: '#efe9f6', limb: '#463e57', crown: '#86a06c', stem: '#647a52', accent: '#d8b44a' },
  { name: 'Seed', body: '#e6cd7c', face: '#f7eecd', limb: '#5a4630', crown: '#8fae5a', stem: '#5f7a3a', accent: '#c9734e' },
]

/** The palettes a design's index picks from: the readable set unless asked otherwise. */
export const PALETTES = READABLE_PALETTES

export function paletteSet(set: ColourSet): Palette[] {
  return set === 'original' ? ORIGINAL_PALETTES : READABLE_PALETTES
}

export const EYE = '#29271f'
export const SILHOUETTE_INK = '#222320'
export const SILHOUETTE_PAPER = '#ebe8e1'
