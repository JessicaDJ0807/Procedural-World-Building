import { KIND_TITLES } from '../build/living'
import type { Combo } from '../build/living'
import type { WorldEvent } from './model'
import type { Temper } from './names'

/**
 * Memories in words: short authored templates filled from an event's own data,
 * a little different by nature. A curious inhabitant's pull to the new and a
 * cautious one's hanging back are both things the mind models (mind.ts:
 * curiosity draws it to unseen structures; caution holds it back), so the
 * wording leans on those — and on nothing it doesn't model: no feelings.
 */

// An unknown kind (a journal written by a later version) reads as a plain structure rather than failing.
const kindOf = (e: WorldEvent) => (e.kind && KIND_TITLES[e.kind] ? KIND_TITLES[e.kind].toLowerCase() : 'structure')
const article = (w: string) => (/^[aeiou]/.test(w) ? 'an' : 'a')
/** A home by number, as homes.ts names two: west to east. */
export const homeName = (home: number | undefined) => (home === 0 ? 'the west building' : home === 1 ? 'the east building' : 'its home building')

/** One line for an inhabitant's memory. */
export function memoryLine(e: WorldEvent, temper: Temper): string {
  const n = e.name ?? 'It'
  const k = kindOf(e)
  switch (e.type) {
    case 'visit':
      return temper === 'curious' ? `${n} went straight to see the ${k}.` : temper === 'cautious' ? `${n} finally stepped onto the ${k}.` : `${n} wandered onto the ${k}.`
    case 'crossing':
      return temper === 'curious' ? `${n} hurried across the ${k} to the other building.` : temper === 'cautious' ? `${n} finally decided to cross the ${k}.` : `${n} crossed the ${k} to the other building.`
    case 'reach':
      return `${n} reached another building for the first time.`
    case 'rescue':
      return `${n} was stranded on the lawn, and walked home over the Spreader it was given.`
    case 'inhabitant_awakened':
      return `${n} woke up and discovered the world outside its nest.`
    case 'inhabitant_settled':
      return `${n} arrived in a seed pod and made a home on ${homeName(e.home)}. ${n} joined the community.`
    default:
      return ''
  }
}

/** One line for a world's memory: the milestones that aren't any one inhabitant's. */
export function worldLine(e: WorldEvent): string {
  const k = kindOf(e)
  switch (e.type) {
    case 'connection':
      return 'The buildings were joined by living architecture.'
    case 'season':
      return `The world’s first ${e.season.toLowerCase()}.`
    case 'discovery':
      return `The first ${k} grew${e.quiet ? ' (already here when the journal began)' : ''}.`
    case 'structure':
      return `${article(k)[0].toUpperCase()}${article(k).slice(1)} ${k} formed.`
    case 'inhabitant_awakened':
      return `The first inhabitant woke up: ${e.name ?? 'one of them'}, on ${homeName(e.home)}.`
    case 'inhabitant_settled':
      return `Someone new moved in: ${e.name ?? 'a newcomer'}, on ${homeName(e.home)}.`
    default:
      return ''
  }
}

/**
 * What met to form a structure, one line per combination — the meetings the
 * node rules look for (living.ts, draperLiving.ts), worded as the Architecture
 * page words them (architecture/entries.ts).
 */
const MET: Record<Combo, string> = {
  'climber+spreader': 'a Climber and a Spreader grew over each other',
  'climber+layered': 'a Climber grew over growth already two layers deep',
  'spreader+layered': 'a Spreader grew over growth already two layers deep',
  'climber+draper': 'a Draper’s curtain hung over a wall the Climber had grown up',
  'spreader+draper': 'a Draper’s curtain hung under an edge the Spreader had spread over',
  'draper+layered': 'a Draper’s curtain hung over layered growth',
}

/** How a structure formed, from its record: only what the engine recorded. */
export function formationLine(e: WorldEvent): string | null {
  const f = e.formation
  if (!f) return null
  const end = f.joins ? 'and it reached another building' : f.to ? 'and it reached another block' : 'with nothing in reach'
  return `Formed where ${MET[f.combo]}, ${end}.`
}
