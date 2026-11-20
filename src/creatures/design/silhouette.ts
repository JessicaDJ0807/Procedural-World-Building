/**
 * Silhouette comparison: how alike two creatures are as dark shapes.
 *
 * Each creature is rendered alone, in ink, from the same fixed views at the
 * same scale, standing on the same spot — so the masks are already aligned
 * and comparable pixel for pixel. Overlap is intersection over union (IoU):
 * 1 for identical shapes, 0 for shapes that share no pixel. Distinctness is
 * 1 − IoU, averaged over the views.
 *
 * Pure, so the numbers can be checked without a GPU; the viewport supplies
 * the masks.
 */

export type Mask = { width: number; height: number; data: Uint8Array }

export function iou(a: Mask, b: Mask): number {
  let inter = 0
  let union = 0
  for (let i = 0; i < a.data.length; i++) {
    const x = a.data[i] !== 0
    const y = b.data[i] !== 0
    if (x && y) inter++
    if (x || y) union++
  }
  return union === 0 ? 1 : inter / union
}

export function area(m: Mask): number {
  let n = 0
  for (const v of m.data) if (v) n++
  return n
}

/** Pixel rows the mask spans: its height on screen at this scale. */
export function rows(m: Mask): number {
  let top = -1
  let bottom = -1
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (m.data[y * m.width + x]) {
        if (top < 0) top = y
        bottom = y
        break
      }
    }
  }
  return top < 0 ? 0 : bottom - top + 1
}

export type Comparison = {
  /** Mean distinctness (1 − IoU) for every pair, n × n, 0 on the diagonal. */
  matrix: number[][]
  /** For each creature, the one it is most easily confused with, and how distinct they are. */
  nearest: { index: number; distinct: number }[]
  /** Height in pixels of each creature's mask, crown included, at the comparison scale. */
  heights: number[]
}

/** masks[creature][view] */
export function compare(masks: Mask[][]): Comparison {
  const n = masks.length
  const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let s = 0
      for (let v = 0; v < masks[i].length; v++) s += 1 - iou(masks[i][v], masks[j][v])
      matrix[i][j] = matrix[j][i] = s / masks[i].length
    }
  }
  const nearest = matrix.map((row, i) => {
    let best = -1
    let d = Infinity
    row.forEach((x, j) => {
      if (j !== i && x < d) {
        d = x
        best = j
      }
    })
    return { index: best, distinct: best < 0 ? 0 : d }
  })
  return { matrix, nearest, heights: masks.map((m) => Math.max(...m.map(rows))) }
}
