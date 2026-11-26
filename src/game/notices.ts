/**
 * Which of the game's cards is on screen: one at a time, by priority.
 *
 * Six kinds of card used to decide for themselves whether to show, each pinned
 * at its own pixel offset, and only some looked at the others: a hint landed on
 * the open Debug panel, a postcard offer sat beside the hint that came from the
 * same season change. Here one function decides, and the screen has one place
 * for celebrations (top centre) and one for everything else (the left column).
 * Toasts are not cards: they run alongside, and go by themselves.
 *
 * Pure, so it is tested without a browser (tests/notices.test.ts). GamePage
 * calls `settle` on a short tick with the time and what is waiting.
 */

/** Highest first. Celebrations happen once and now; the tutorial is the player's current task; hints teach; moments are optional. */
export const CARDS = ['celebrate', 'crossing', 'coach', 'hint', 'moment'] as const
export type CardId = (typeof CARDS)[number]

/**
 * Cards that come at once and interrupt a lower one: the celebrations, which happen now or not at all,
 * and the tutorial, which is what the player is doing (replayed from Help, it shouldn't queue behind a postcard).
 */
const PROMPT: ReadonlySet<CardId> = new Set(['celebrate', 'crossing', 'coach'])

/** Quiet between one card closing and the next opening, ms: a queue drained back to back reads as nagging. */
export const GAP_MS = 6000
/** After the player stops dragging or placing, ms, before anything new opens under their hand. */
export const SETTLE_MS = 1200
/** How long a moment's pill waits on screen before it tucks into the Journal, ms (paused while pointed at). */
export const MOMENT_MS = 20_000
/**
 * How long each card stays if nobody answers it, ms; the clock stops while it is pointed at. With
 * one slot, a card that waits for an answer holds back everything behind it: in a browser run a
 * hint nobody closed sat from step 514 to the end, and every moment queued behind it. A hint shown
 * this long has been read (it counts as seen); a crossing has been celebrated. The tutorial is the
 * player's task and never goes by itself; the goal card is the win, and waits to be answered.
 */
export const LIFETIME: Partial<Record<CardId, number>> = { moment: MOMENT_MS, hint: 30_000, crossing: 30_000 }
/** Moments kept waiting in the Journal, at most: the oldest goes first. Each holds a 1600 px capture. */
export const TRAY_MAX = 6

/** What the screen holds between ticks: which card, and which of its kind (the next hint is another card, not the same one). */
export type Held = { showing: CardId | null; key: string | null; since: number; closedAt: number }
export const IDLE: Held = { showing: null, key: null, since: 0, closedAt: -Infinity }

export type Waiting = {
  /** Something has the whole screen (the story, a dialog, Photo Mode): no card, and what was showing comes back after. */
  takeover: boolean
  /** What each card has to say, by an identity of its own (a hint's id, a moment's event), or null for nothing. */
  ready: Record<CardId, string | null>
  /** Until when the player is busy with the world (Infinity while a button is held). */
  busyUntil: number
  /** The card is pointed at or focused: its clock stops. */
  hovered: boolean
}

/**
 * One tick. Returns what is held now, and the card whose time is up, if one
 * is (the caller lets it go — a moment into the Journal, a hint as seen; it is
 * then no longer ready, and the next tick closes it).
 */
export function settle(held: Held, w: Waiting, now: number): { held: Held; expire: CardId | null } {
  // Under a takeover nothing changes: what was showing comes back when it ends, without a gap.
  if (w.takeover) return { held, expire: null }
  let h = held
  if (h.showing && w.ready[h.showing] !== h.key) h = { ...IDLE, closedAt: now }
  const first = CARDS.find((c) => w.ready[c] !== null) ?? null
  const open = (c: CardId): Held => ({ showing: c, key: w.ready[c], since: now, closedAt: h.closedAt })
  if (h.showing) {
    // A prompt card interrupts a lower one; the lower one is still waiting, and comes back.
    if (first && PROMPT.has(first) && CARDS.indexOf(first) < CARDS.indexOf(h.showing)) return { held: open(first), expire: null }
    const life = LIFETIME[h.showing]
    if (life === undefined) return { held: h, expire: null }
    if (w.hovered) return { held: { ...h, since: now }, expire: null }
    // Expired: closed here, at once — not left for the caller's next render, or every tick until then
    // would expire it again (and pop another moment off the queue each time).
    if (now - h.since >= life) return { held: { ...IDLE, closedAt: now }, expire: h.showing }
    return { held: h, expire: null }
  }
  if (!first) return { held: h, expire: null }
  // The rest wait for quiet, and for the player's hands.
  if (!PROMPT.has(first) && (now < h.closedAt + GAP_MS || now < w.busyUntil)) return { held: h, expire: null }
  return { held: open(first), expire: null }
}

/** The card to draw: the one held, if it still has something to say and nothing has the screen. */
export const visible = (held: Held, w: Pick<Waiting, 'takeover' | 'ready'>): CardId | null => (!w.takeover && held.showing && w.ready[held.showing] === held.key ? held.showing : null)
