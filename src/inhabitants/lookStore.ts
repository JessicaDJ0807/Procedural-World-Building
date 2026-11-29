import { DEFAULT_LOOKS, pickName, repairLook, surpriseLook, type Look } from './look'

/**
 * The creatures designed on the Creature Design page, kept in this browser.
 * Those marked "In the game" are the cast a new world's residents are dressed
 * in (`castForGame`); a world keeps its residents' looks when it is saved, so
 * changing a design later never changes a world already made. A private
 * window or cleared site data starts from the four defaults again (`DEFAULT_LOOKS`). Export and
 * import as a JSON file is the way to keep or move one.
 */
export const LOOKS_KEY = 'wildform.creatures.v1'

/** `inGame`: whether new worlds' residents may wear it (absent in designs saved before it existed: yes). */
export type SavedLook = { id: string; look: Look; inGame: boolean }

/** The saved roster; null when this browser has never saved one (or can't be read). */
function readLooks(): SavedLook[] | null {
  try {
    const text = localStorage.getItem(LOOKS_KEY)
    if (text === null) return null
    const raw = JSON.parse(text)
    if (!Array.isArray(raw)) return null
    return raw
      .filter((r) => r && typeof r.id === 'string')
      .map((r) => ({ id: r.id as string, look: repairLook(r.look), inGame: r.inGame !== false }))
  } catch {
    return null
  }
}

export const loadLooks = (): SavedLook[] => readLooks() ?? []

/** The four defaults as a fresh roster: a first visit, and Reset to defaults. */
export const defaultRoster = (): SavedLook[] => DEFAULT_LOOKS.map((look) => ({ id: newId(), look: { ...look }, inGame: true }))

export function saveLooks(list: SavedLook[]): boolean {
  try {
    localStorage.setItem(LOOKS_KEY, JSON.stringify(list))
    return true
  } catch {
    return false
  }
}

export const newId = () => `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`

/**
 * A new creature: Surprise me's colours, crown and eyes (`surpriseLook`), so it doesn't arrive in a
 * default's coat, under a name none of `taken` has. Eye and cheek colours start from the next default.
 */
export function freshLook(n: number, taken: readonly string[]): Look {
  return surpriseLook({ ...DEFAULT_LOOKS[n % DEFAULT_LOOKS.length], name: pickName(taken) })
}

/**
 * The looks new worlds' residents wear: the designs marked In the game. Nothing saved (the page
 * never opened in this browser): the four defaults, which is what the page would show. Saved but
 * none marked: no cast, and the residents wear the game's original four coats.
 */
export function castForGame(): Look[] {
  const saved = readLooks()
  if (!saved?.length) return DEFAULT_LOOKS.map((l) => ({ ...l }))
  return saved.filter((d) => d.inGame).map((d) => d.look)
}
