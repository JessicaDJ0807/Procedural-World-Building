import { defaultDesign } from './generate'
import { PALETTES } from './palettes'
import { parseDesign, type Design } from './params'

/**
 * Keeping designs: a shelf in this browser's local storage, and JSON files.
 *
 * Both store parameters, never meshes — a creature is rebuilt from its record
 * in a millisecond or two, and a parameter file stays editable by hand and
 * readable by Wildform later. Every way in goes through parseDesign, so a
 * damaged or hand-edited file degrades to defaults instead of breaking.
 */

export const FORMAT = 'wildform-creature-design'
export const FORMAT_VERSION = 1
const SHELF_KEY = 'pwb.creatureDesigns.v1'

export type Shelved = { id: string; savedAt: number; design: Design }

export function readShelf(): Shelved[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SHELF_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((x) => x && typeof x.id === 'string')
      .map((x) => ({ id: x.id as string, savedAt: Number(x.savedAt) || 0, design: parseDesign(x.design, defaultDesign(), PALETTES.length) }))
  } catch {
    return []
  }
}

function writeShelf(list: Shelved[]): boolean {
  try {
    localStorage.setItem(SHELF_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

/** Save to the shelf; a design with the same name replaces the older one. */
export function shelve(design: Design): Shelved[] {
  const list = readShelf().filter((s) => s.design.name !== design.name)
  list.unshift({ id: `${Date.now().toString(36)}-${design.seed}`, savedAt: Date.now(), design })
  writeShelf(list.slice(0, 40))
  return readShelf()
}

export function unshelve(id: string): Shelved[] {
  writeShelf(readShelf().filter((s) => s.id !== id))
  return readShelf()
}

/** A file of one or more designs. */
export function toJson(designs: Design[]): string {
  return JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, creatures: designs }, null, 2)
}

/**
 * Read a file back. Accepts our own format, a bare design, or a bare array of
 * designs; anything else is an error with a reason.
 */
export function fromJson(text: string): { designs: Design[]; error: string | null } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { designs: [], error: 'not JSON' }
  }
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as { creatures?: unknown }).creatures)
      ? (raw as { creatures: unknown[] }).creatures
      : raw && typeof raw === 'object' && 'body' in raw
        ? [raw]
        : []
  if (!list.length) return { designs: [], error: 'no creature designs in the file' }
  return { designs: list.slice(0, 8).map((d) => parseDesign(d, defaultDesign(), PALETTES.length)), error: null }
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
