/** How the Design Lab looks at its creatures: shared by the viewport, the editor and the saved state. */
/** One creature, the gallery in a row, or the habitat: the garden they live in (habitat.ts, life.ts). */
export type ViewMode = 'one' | 'all' | 'habitat'
export type CameraPreset = 'studio' | 'wildform'

/**
 * Wildform's opening camera (src/build/BuildViewport.tsx): a 32° lens, 16°
 * down, 31 units out. At that distance a 1.1-unit inhabitant fills about 6%
 * of the frame's height, which is the size every readability judgement here
 * is made at.
 */
export const WILDFORM_CAMERA = { fov: 32, elevation: 0.28, distance: 31 }

/** Silhouette masks: 128 px across 2.8 units, so a 1.1-unit creature is 50 px tall — close to its size in Wildform's view. */
export const MASK = { px: 128, span: 2.8, views: [0.35, Math.PI / 2, Math.PI + 0.6], viewNames: ['¾ front', 'side', '¾ back'] }
