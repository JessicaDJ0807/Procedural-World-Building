import { COAT_LOOKS, repairLook, type Look } from './look'

/**
 * The creatures designed on the Creature Design page, kept in this browser.
 * Those marked "In the game" are the cast a new world's residents are dressed
 * in (`castForGame`); a world keeps its residents' looks when it is saved, so
 * changing a design later never changes a world already made. A private
 * window or cleared site data starts from the four coats again. Export and
 * import as a JSON file is the way to keep or move one.
 */
export const LOOKS_KEY = 'wildform.creatures.v1'

/** `inGame`: whether new worlds' residents may wear it (absent in designs saved before it existed: yes). */
export type SavedLook = { id: string; look: Look; inGame: boolean }

export function loadLooks(): SavedLook[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LOOKS_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter((r) => r && typeof r.id === 'string')
      .map((r) => ({ id: r.id as string, look: repairLook(r.look), inGame: r.inGame !== false }))
  } catch {
    return []
  }
}

export function saveLooks(list: SavedLook[]): boolean {
  try {
    localStorage.setItem(LOOKS_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

export const newId = () => `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

/** A starting point that isn't one of the coats exactly, so a new creature reads as new. */
export function freshLook(n: number): Look {
  const base = COAT_LOOKS[n % COAT_LOOKS.length]
  return { ...base, name: `Creature ${n + 1}` }
}

/**
 * The looks new worlds' residents wear: the designs marked In the game. None saved (the page never
 * opened) or none marked: no cast, and the residents wear the four coats, as Play always has.
 */
export function castForGame(): Look[] {
  return loadLooks()
    .filter((d) => d.inGame)
    .map((d) => d.look)
}
