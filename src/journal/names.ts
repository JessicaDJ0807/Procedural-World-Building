import type { Traits } from '../inhabitants/mind'

/**
 * Inhabitants' names. Each world gives its inhabitants names from this list,
 * in an order shuffled by the world's seed, by their number — the same seeding
 * as their natures (population.ts) — so a reloaded world has the same
 * characters with the same names, and no two in a world share one (there are
 * at most six; the list is longer).
 */
const NAMES = ['Pip', 'Momo', 'Fern', 'Sorrel', 'Bramble', 'Tansy', 'Juniper', 'Pebble', 'Clover', 'Wren', 'Burdock', 'Nettle', 'Hazel', 'Mallow', 'Thimble', 'Rue', 'Sedge', 'Quill', 'Bracken', 'Poppy', 'Linden', 'Yarrow', 'Acorn', 'Moss']

function shuffled(seed: number): string[] {
  let a = (seed * 2654435761) >>> 0 || 1
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out = [...NAMES]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

const cache = new Map<number, string[]>()

/** The name of inhabitant `id` (from 1) in a world with this seed. */
export function nameFor(worldSeed: number, id: number): string {
  let list = cache.get(worldSeed)
  if (!list) {
    list = shuffled(worldSeed)
    cache.set(worldSeed, list)
  }
  return list[(id - 1 + list.length) % list.length]
}

export type Temper = 'curious' | 'cautious' | 'easygoing'

/**
 * A nature in a word, from the two traits the mind uses (mind.ts: curiosity
 * 0.25–0.85, caution 0.2–0.8): whichever leans further from the middle, if it
 * leans far enough. Sociability is stored but used by nothing, so it isn't
 * claimed.
 */
export function temperOf(t: Traits): Temper {
  const cur = t.curiosity - 0.55
  const cau = t.caution - 0.5
  if (Math.max(cur, cau) < 0.1) return 'easygoing'
  return cur >= cau ? 'curious' : 'cautious'
}

export const TEMPER_TEXT: Record<Temper, string> = {
  curious: 'Curious — drawn to what it hasn’t seen, and quick to go and look.',
  cautious: 'Cautious — keeps near what it knows, and takes its time with anything new.',
  easygoing: 'Easygoing — neither in a hurry to explore nor shy of it.',
}

/**
 * A resident's name: the one its world keeps (homes.ts — the originals' designs' names, a settler's
 * generated one, or whatever the player renamed it), else, in a world saved before names were kept,
 * its seeded one from the list above.
 */
export function residentName(game: { seed: number; residents: readonly { id: number; name?: string }[] }, id: number): string {
  return game.residents.find((r) => r.id === id)?.name ?? nameFor(game.seed, id)
}
