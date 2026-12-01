import { DEFAULT_LOOKS, pickName, repairLook, surpriseLook, type Look } from './look'

/**
 * The creatures designed on the Creature Design page, kept in this browser.
 *
 * Four of them are the **originals** (`original` 0–3: Moss, Lichen, Blossom, Bark): every new
 * world begins with them, asleep in their nests (homes.ts), wearing them as the player has them —
 * renamed, recoloured, re-crowned. The others marked "In the game" are worn by **settlers**, the
 * new residents a world attracts (settlement.ts), before any look is generated for one.
 *
 * A world keeps its residents' looks when it is saved, so changing a design later never changes a
 * world already made. A private window or cleared site data starts from the four defaults again
 * (`DEFAULT_LOOKS`). Export and import as a JSON file is the way to keep or move one.
 */
export const LOOKS_KEY = 'wildform.creatures.v1'

/**
 * `inGame`: whether settlers may wear it (absent in designs saved before it existed: yes).
 * `original`: which of the four originals it is, if it is one.
 */
export type SavedLook = { id: string; look: Look; inGame: boolean; original?: number }

/**
 * Which saved designs are the originals. Marked since originals existed; a roster saved before is
 * read by name — the first design called Moss is Moss — and an original missing from it (deleted
 * before it couldn't be) is put back as its default, so there are always four.
 */
function withOriginals(list: SavedLook[]): SavedLook[] {
  const out = list.map((x) => ({ ...x }))
  const marked = out.some((x) => x.original !== undefined)
  if (!marked) {
    DEFAULT_LOOKS.forEach((d, k) => {
      const match = out.find((x) => x.original === undefined && x.look.name.trim().toLowerCase() === d.name.toLowerCase())
      if (match) match.original = k
    })
  }
  const missing = DEFAULT_LOOKS.map((_, k) => k).filter((k) => !out.some((x) => x.original === k))
  const all = [...missing.map((k) => ({ id: newId(), look: { ...DEFAULT_LOOKS[k] }, inGame: true, original: k })), ...out]
  // The originals first, in order, then the rest as they were.
  return [...all.filter((x) => x.original !== undefined).sort((a, b) => a.original! - b.original!), ...all.filter((x) => x.original === undefined)]
}

/** The saved roster; null when this browser has never saved one (or can't be read). */
function readLooks(): SavedLook[] | null {
  try {
    const text = localStorage.getItem(LOOKS_KEY)
    if (text === null) return null
    const raw = JSON.parse(text)
    if (!Array.isArray(raw)) return null
    const seen = new Set<number>()
    const list: SavedLook[] = raw
      .filter((r) => r && typeof r.id === 'string')
      .map((r) => {
        const o = Number(r.original)
        const original = r.original !== undefined && Number.isInteger(o) && o >= 0 && o < DEFAULT_LOOKS.length && !seen.has(o) ? o : undefined
        if (original !== undefined) seen.add(original)
        return { id: r.id as string, look: repairLook(r.look), inGame: r.inGame !== false, ...(original !== undefined ? { original } : {}) }
      })
    return list.length ? withOriginals(list) : null
  } catch {
    return null
  }
}

/** The roster: as saved, or the four defaults if nothing is. */
export const loadLooks = (): SavedLook[] => readLooks() ?? defaultRoster()

/** The four defaults as a fresh roster: a first visit, and Reset to defaults. */
export const defaultRoster = (): SavedLook[] => DEFAULT_LOOKS.map((look, k) => ({ id: newId(), look: { ...look }, inGame: true, original: k }))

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

/** The four originals as the player has them, in order (Moss, Lichen, Blossom, Bark): what a new world's residents wear. */
export function originalsForGame(): Look[] {
  const list = loadLooks()
  return DEFAULT_LOOKS.map((d, k) => ({ ...(list.find((x) => x.original === k)?.look ?? d) }))
}

/** The player's other designs marked In the game: what settlers wear first (settlement.ts). */
export function designsForGame(): Look[] {
  return loadLooks()
    .filter((x) => x.original === undefined && x.inGame)
    .map((x) => ({ ...x.look }))
}
