import type { PostcardStyle } from './model'

/**
 * Postcards, drawn: a photo of the world in one of four styles, composed on a
 * 2D canvas — the same drawing for the editor's preview, the journal's viewer
 * and the downloaded PNG, so what is saved is what was seen. No service, no
 * library: shapes, the photo, and the page's own fonts (Fredoka; Caveat for the
 * Polaroid's hand), waited for before drawing so a card never comes out in a
 * fallback face.
 */

export const STYLES: { id: PostcardStyle; name: string; blurb: string }[] = [
  { id: 'classic', name: 'Classic', blurb: 'A cream postcard with a stamp' },
  { id: 'polaroid', name: 'Polaroid', blurb: 'A white frame and a handwritten line' },
  { id: 'journal', name: 'Nature journal', blurb: 'Taped into a field notebook' },
  { id: 'minimal', name: 'Minimal', blurb: 'Just the photo, and its title' },
]

export type CardText = {
  title: string
  caption: string
  /** "Autumn · Year 2", if shown. */
  season: string | null
  /** The world's name, if shown. */
  world: string | null
}

/** The width the photo is drawn at on a card: about print size for a postcard, and a PNG of a few megabytes at most. */
const PHOTO_W = 1600

let fontsReady: Promise<void> | null = null
/** Waits for the card faces to load (once); a card drawn before would fall back to a system font. */
export function cardFonts(): Promise<void> {
  if (!fontsReady) {
    const faces = ['600 48px Fredoka', '500 32px Fredoka', '500 56px Caveat', '600 56px Caveat']
    fontsReady = Promise.all(faces.map((f) => document.fonts?.load(f) ?? Promise.resolve([])))
      .then(() => undefined)
      .catch(() => undefined)
  }
  return fontsReady
}

/** Lines of `text` no wider than `max` at the current font, at most `lines` of them (the last ellipsised). */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const out: string[] = []
  let line = ''
  for (const w of words) {
    const next = line ? `${line} ${w}` : w
    if (ctx.measureText(next).width <= max || !line) line = next
    else {
      out.push(line)
      line = w
    }
  }
  if (line) out.push(line)
  if (out.length > lines) {
    out.length = lines
    let last = out[lines - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > max) last = last.slice(0, -1)
    out[lines - 1] = `${last.trimEnd()}…`
  }
  return out
}

/** A font size that fits `text` in `max` px on one line, from `size` down to `min`. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, size: number, min: number, max: number): number {
  let px = size
  ctx.font = font(px)
  while (px > min && ctx.measureText(text).width > max) {
    px -= 2
    ctx.font = font(px)
  }
  return px
}

/** A sprig: a curved stem with leaves either side, in the game's greens. */
function sprig(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, angle: number, colour: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.strokeStyle = colour
  ctx.fillStyle = colour
  ctx.lineWidth = len * 0.025
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(len * 0.15, -len * 0.5, 0, -len)
  ctx.stroke()
  for (let k = 1; k <= 5; k++) {
    const t = k / 6
    const px = len * 0.15 * 2 * t * (1 - t)
    const py = -len * t
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(side * 0.9 - 0.15)
      ctx.beginPath()
      ctx.ellipse(side * len * 0.07, 0, len * 0.08, len * 0.035, 0, 0, Math.PI * 2)
      ctx.globalAlpha = 0.85
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}

/** The stamp: a perforated white rectangle with a small leaf and the game's name, slightly turned. */
function stamp(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, h: number) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(0.05)
  ctx.fillStyle = '#fffdf6'
  ctx.shadowColor = 'rgba(60, 50, 30, 0.18)'
  ctx.shadowBlur = 8
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.shadowBlur = 0
  // Perforations: the card's colour bitten out of the edge.
  ctx.fillStyle = '#f4ead6'
  const r = w * 0.035
  for (let x = -w / 2; x <= w / 2; x += r * 2.6)
    for (const y of [-h / 2, h / 2]) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  for (let y = -h / 2; y <= h / 2; y += r * 2.6)
    for (const x of [-w / 2, w / 2]) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  ctx.strokeStyle = '#7fa35a'
  ctx.lineWidth = 2
  ctx.strokeRect(-w / 2 + w * 0.12, -h / 2 + w * 0.12, w * 0.76, h - w * 0.24)
  sprig(ctx, 0, h * 0.22, h * 0.42, 0.15, '#6f9a4a')
  ctx.fillStyle = '#4f7d33'
  ctx.font = `600 ${Math.round(w * 0.13)}px Fredoka, sans-serif`
  ctx.textAlign = 'center'
  ctx.fillText('WILDFORM', 0, -h * 0.26)
  ctx.restore()
}

/**
 * The postmark: two rings with the label between, on a wash of card colour so it
 * reads over any photo, and a few wavy lines trailing off. The label is split
 * at its middle dot onto two lines: squeezed onto one, "Summer · Year 1 ·
 * Meadow Hollow" fitted the ring at 10 px — a smudge, not a postmark.
 */
function postmark(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, label: string) {
  ctx.save()
  ctx.fillStyle = 'rgba(244, 234, 214, 0.78)'
  ctx.beginPath()
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(110, 86, 58, 0.75)'
  ctx.fillStyle = 'rgba(92, 72, 48, 0.92)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2)
  ctx.stroke()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const parts = label.split(' · ')
  const half = Math.ceil(parts.length / 2)
  const lines = parts.length > 1 ? [parts.slice(0, half).join(' · '), parts.slice(half).join(' · ')] : [label]
  const font = (px: number) => `600 ${px}px Fredoka, sans-serif`
  const px = Math.min(...lines.map((l) => fit(ctx, l, font, Math.round(r * 0.3), 12, r * 1.45)))
  ctx.font = font(px)
  lines.forEach((l, k) => ctx.fillText(l, cx, cy + (k - (lines.length - 1) / 2) * px * 1.15))
  for (let k = 0; k < 3; k++) {
    ctx.beginPath()
    const y = cy - r * 0.4 + k * r * 0.4
    ctx.moveTo(cx - r * 1.05, y)
    for (let x = 0; x <= r * 1.2; x += 6) ctx.lineTo(cx - r * 1.05 - x, y + Math.sin(x / 9) * 4)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Draws a postcard. `photo` is the world as photographed; `text` is what it says.
 * The card's size follows the photo's shape: a wide photo makes a wide card.
 */
export function composeCard(photo: CanvasImageSource & { width: number; height: number }, style: PostcardStyle, text: CardText): HTMLCanvasElement {
  const pw = PHOTO_W
  const ph = Math.round((photo.height / photo.width) * PHOTO_W)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const label = [text.season, text.world].filter(Boolean).join(' · ')
  const fredoka = (w: number) => (px: number) => `${w} ${px}px Fredoka, sans-serif`

  if (style === 'classic') {
    const m = 56
    const band = 176
    canvas.width = pw + m * 2
    canvas.height = ph + m * 2 + band
    ctx.fillStyle = '#f4ead6'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(photo, m, m, pw, ph)
    ctx.strokeStyle = 'rgba(80, 60, 30, 0.15)'
    ctx.lineWidth = 2
    ctx.strokeRect(m, m, pw, ph)
    stamp(ctx, m + pw - 105, m + 130, 150, 190)
    if (label) postmark(ctx, m + pw - 310, m + 150, 100, label)
    ctx.fillStyle = '#3d3a2f'
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    const tpx = fit(ctx, text.title || 'Wildform', fredoka(600), 60, 30, pw - 40)
    ctx.font = fredoka(600)(tpx)
    ctx.fillText(text.title || 'Wildform', m + 6, m + ph + 84)
    if (text.caption) {
      ctx.font = fredoka(500)(32)
      ctx.fillStyle = '#6b6455'
      wrap(ctx, text.caption, pw - 40, 2).forEach((l, k) => ctx.fillText(l, m + 6, m + ph + 132 + k * 40))
    }
    return canvas
  }

  if (style === 'polaroid') {
    const side = 64
    const bottom = 300
    canvas.width = pw + side * 2
    canvas.height = ph + side + bottom
    ctx.fillStyle = '#fbfaf6'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(photo, side, side, pw, ph)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.04)'
    ctx.fillRect(side, side, pw, 3)
    ctx.fillStyle = '#2f3a52'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    const line = text.caption ? `${text.title} — ${text.caption}` : text.title
    const px = fit(ctx, line || ' ', (p) => `600 ${p}px Caveat, cursive`, 92, 48, pw - 60)
    ctx.font = `600 ${px}px Caveat, cursive`
    wrap(ctx, line, pw - 60, 2).forEach((l, k, all) => ctx.fillText(l, canvas.width / 2, side + ph + (all.length > 1 ? 120 : 160) + k * px * 1.05))
    if (label) {
      ctx.font = '500 44px Caveat, cursive'
      ctx.fillStyle = '#8a8f9c'
      ctx.textAlign = 'right'
      ctx.fillText(label, canvas.width - side, canvas.height - 40)
    }
    return canvas
  }

  if (style === 'journal') {
    const m = 110
    const band = 230
    canvas.width = pw + m * 2
    canvas.height = ph + m * 2 + band
    ctx.fillStyle = '#efe5cf'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    // Ruled paper, faint.
    ctx.strokeStyle = 'rgba(120, 140, 160, 0.13)'
    ctx.lineWidth = 2
    for (let y = 60; y < canvas.height; y += 46) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(canvas.width, y)
      ctx.stroke()
    }
    ctx.strokeStyle = 'rgba(190, 90, 80, 0.2)'
    ctx.beginPath()
    ctx.moveTo(70, 0)
    ctx.lineTo(70, canvas.height)
    ctx.stroke()
    ctx.save()
    ctx.shadowColor = 'rgba(60, 50, 30, 0.25)'
    ctx.shadowBlur = 18
    ctx.shadowOffsetY = 6
    ctx.fillStyle = '#fff'
    ctx.fillRect(m - 10, m - 10, pw + 20, ph + 20)
    ctx.restore()
    ctx.drawImage(photo, m, m, pw, ph)
    // Tape at two corners.
    ctx.fillStyle = 'rgba(232, 220, 170, 0.75)'
    for (const [x, y, a] of [[m + 30, m - 8, -0.6], [m + pw - 30, m - 8, 0.6]] as const) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a)
      ctx.fillRect(-70, -20, 140, 40)
      ctx.restore()
    }
    sprig(ctx, m + pw + 40, m + ph + 150, 190, 0.35, '#7a9a55')
    sprig(ctx, m + pw - 20, m + ph + 170, 130, -0.25, '#93ad6a')
    ctx.fillStyle = '#3b3a30'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const tpx = fit(ctx, text.title || 'Wildform', fredoka(600), 56, 30, pw - 260)
    ctx.font = fredoka(600)(tpx)
    ctx.fillText(text.title || 'Wildform', m, m + ph + 92)
    ctx.font = fredoka(500)(30)
    ctx.fillStyle = '#6a6452'
    let y = m + ph + 138
    if (text.caption) {
      for (const l of wrap(ctx, text.caption, pw - 260, 2)) {
        ctx.fillText(l, m, y)
        y += 38
      }
    }
    if (label) {
      ctx.font = fredoka(500)(26)
      ctx.fillStyle = '#7f8a5c'
      ctx.fillText(label, m, Math.min(y + 6, canvas.height - 40))
    }
    return canvas
  }

  // Minimal.
  const m = 28
  const band = 120
  canvas.width = pw + m * 2
  canvas.height = ph + m + band
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(photo, m, m, pw, ph)
  ctx.fillStyle = '#1f2328'
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  const right = label ? 420 : 0
  const tpx = fit(ctx, text.title || '', fredoka(500), 40, 24, pw - right - 20)
  ctx.font = fredoka(500)(tpx)
  ctx.fillText(text.title || '', m, m + ph + 70)
  if (label) {
    ctx.font = fredoka(500)(24)
    ctx.fillStyle = '#8a9099'
    ctx.textAlign = 'right'
    ctx.fillText(label, canvas.width - m, m + ph + 68)
  }
  if (text.caption && !label) {
    ctx.font = fredoka(500)(22)
    ctx.fillStyle = '#8a9099'
    ctx.textAlign = 'right'
    ctx.fillText(wrap(ctx, text.caption, 600, 1)[0], canvas.width - m, m + ph + 68)
  }
  return canvas
}

/** A canvas as a Blob — rejecting rather than resolving null, so a failed encode is a visible error. */
export function toBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The image couldn’t be encoded.'))), type, quality))
}

/** An image Blob, decoded for drawing. */
export async function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob)
}

/** A thumbnail of a picture, `width` px wide, as JPEG: what the album grid loads. */
export async function thumbnail(source: CanvasImageSource & { width: number; height: number }, width = 480): Promise<Blob> {
  const c = document.createElement('canvas')
  c.width = width
  c.height = Math.round((source.height / source.width) * width)
  c.getContext('2d')!.drawImage(source, 0, 0, c.width, c.height)
  const b = await toBlob(c, 'image/jpeg', 0.82)
  c.width = c.height = 0
  return b
}

/** Downloads a Blob as a file, by the browser's own download: no account, no cloud. */
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  // After the browser has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/** A file name from a title: "wildform-our-first-autumn.png". */
export function fileName(title: string): string {
  const slug = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 48)
  return `wildform-${slug || 'postcard'}.png`
}
