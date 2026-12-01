import type { Combo, Kind } from '../build/living'

/**
 * The journal's data, in one place: what happened in a world (events, which
 * are its memories), the postcards a player keeps, and the images behind them.
 *
 *     simulation → Chronicle → WorldEvent (a memory) → suggestion? → Postcard → Journal
 *
 * An event is recorded once per world — its `key` is deterministic ("the first
 * connection", "structure 4", "inhabitant 3 first crossed") — and is the
 * memory: the inhabitant book and the architecture journal are views of the
 * same records. A postcard may point at events, inhabitants and structures; an
 * event knows which postcards point at it. Images live apart from both
 * (store.ts), and deleting a postcard never deletes a memory.
 *
 * Everything here is small, typed and versioned (JOURNAL_VERSION), and keyed by
 * world (`world`), never by a world's name.
 */

export const JOURNAL_VERSION = 1

export type EventType =
  /** The two main buildings first joined by living architecture: the game's goal. */
  | 'connection'
  /** The world first entered a season (summer, autumn, winter; spring is where it starts). */
  | 'season'
  /** The first of a kind of living architecture in this world. */
  | 'discovery'
  /** A structure formed: every instance, with what formed it. */
  | 'structure'
  /** An inhabitant first walked from one building to another across a structure. */
  | 'crossing'
  /** An inhabitant first stood on a building other than the one it started on. */
  | 'reach'
  /** An inhabitant first walked onto a kind of structure. */
  | 'visit'
  /** A fallen inhabitant's rescue plant joined it back to the building. */
  | 'rescue'
  /** An inhabitant woke in its nest for the first time and stepped out onto the green (inhabitants/homes.ts). */
  | 'inhabitant_awakened'
  /** A new resident settled in the world: its pod came down and it stepped out (inhabitants/settlement.ts). */
  | 'inhabitant_settled'

export type WorldEvent = {
  /** `${world}|${key}`. */
  id: string
  world: string
  key: string
  type: EventType
  /** The growth step it happened at, and that step's season and year. */
  step: number
  season: string
  year: number
  /** When it was recorded, by the device's clock. */
  at: number
  inhabitant?: number
  /** The inhabitant's name then (names are seeded, so it is stable; kept for a journal that outlives its world). */
  name?: string
  /** For a waking or a settling: its home building (by number, west to east) and its nest or pod (the habitat's id). */
  home?: number
  nest?: string
  structure?: number
  kind?: Kind
  /** Formation metadata, where the engine has it: the plants that met, the step its node formed, where, what it joins. */
  formation?: { combo: Combo; born: number; node: [number, number, number]; from: [number, number, number]; to: [number, number, number] | null; joins: boolean }
  /** Recorded on opening a world that already had this (not seen happen): no suggestion. */
  quiet?: boolean
  /** Postcards that point at it. */
  postcards: string[]
  v: number
}

export type PostcardStyle = 'classic' | 'polaroid' | 'journal' | 'minimal'

export type Postcard = {
  id: string
  world: string
  /** Created, by the device's clock — the album's order. */
  at: number
  step: number
  season: string
  year: number
  title: string
  caption: string
  style: PostcardStyle
  showSeason: boolean
  showWorld: boolean
  /** The world's name when it was taken (the journal itself follows the world, not its name). */
  worldName: string
  /** What the photo is: taken in Photo Mode, or the scene kept from the moment an event happened. */
  source: 'photo' | 'moment'
  events: string[]
  inhabitants: number[]
  structures: number[]
  /** Pixel size of the photo. */
  width: number
  height: number
  v: number
}

/** A world the device has journal records for. */
export type JournalWorld = {
  key: string
  name: string
  /** Last time anything was recorded for it. */
  at: number
  saved: boolean
}

export const SEASON_NAMES = ['Spring', 'Summer', 'Autumn', 'Winter'] as const
