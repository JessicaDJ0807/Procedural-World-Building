// The game's cards, one at a time (src/game/notices.ts): priority, the quiet between cards, the
// player's hands, takeovers, and a moment's pill tucking away. Run with `npm test`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CARDS, GAP_MS, IDLE, LIFETIME, MOMENT_MS, settle, visible, type CardId, type Held, type Waiting } from '../src/game/notices'

const none = Object.fromEntries(CARDS.map((c) => [c, null])) as Record<CardId, string | null>
/** Cards waiting, each named by its kind unless given (`hint:season`). */
const w = (ready: string[], more: Partial<Waiting> = {}): Waiting => ({
  takeover: false,
  ready: { ...none, ...Object.fromEntries(ready.map((r) => [r.split(':')[0] as CardId, r])) },
  busyUntil: -Infinity,
  hovered: false,
  ...more,
})
/** Ticks `held` along with the same waiting cards from `from` to `to`, every 250 ms, as GamePage does. */
const run = (held: Held, wait: Waiting, from: number, to: number) => {
  let h = held
  let expired = false
  for (let t = from; t <= to; t += 250) {
    const r = settle(h, wait, t)
    h = r.held
    expired ||= r.expire !== null
  }
  return { h, expired }
}

test('one card at a time, the highest first — and the one showing keeps the screen', () => {
  // The season change that made two cards at once: its hint and its moment. One shows.
  let h = settle(IDLE, w(['hint', 'moment']), 0).held
  assert.equal(h.showing, 'hint')
  // While the hint is up, the moment waits.
  h = run(h, w(['hint', 'moment']), 0, 5000).h
  assert.equal(h.showing, 'hint')
  // A hint arriving under a moment does not push it off: neither is a prompt card.
  const m = settle(IDLE, w(['moment']), 0).held
  assert.equal(settle(m, w(['hint', 'moment']), 250).held.showing, 'moment')
})

test('after a card closes, quiet before the next — except a celebration or the tutorial', () => {
  let h = settle(IDLE, w(['hint', 'moment']), 0).held
  // The hint dismissed at 1 s: the moment waits out the gap, then shows.
  h = settle(h, w(['moment']), 1000).held
  assert.equal(h.showing, null)
  h = run(h, w(['moment']), 1250, 1000 + GAP_MS - 250).h
  assert.equal(h.showing, null, 'not within the gap')
  h = settle(h, w(['moment']), 1000 + GAP_MS).held
  assert.equal(h.showing, 'moment')
  // A crossing or the coach right after a card closed: at once.
  const closed: Held = { showing: null, since: 0, closedAt: 1000 }
  assert.equal(settle(closed, w(['crossing']), 1001).held.showing, 'crossing')
  assert.equal(settle(closed, w(['coach']), 1001).held.showing, 'coach')
})

test('the next of a kind is another card: the second hint waits out the gap too', () => {
  let h = settle(IDLE, w(['hint:build']), 0).held
  assert.equal(visible(h, w(['hint:build'])), 'hint')
  // The build hint dismissed; the save hint is next in its queue — not drawn in its place.
  assert.equal(visible(h, w(['hint:save'])), null)
  h = settle(h, w(['hint:save']), 1000).held
  assert.equal(h.showing, null)
  h = settle(h, w(['hint:save']), 1000 + GAP_MS).held
  assert.equal(h.key, 'hint:save')
})

test('nothing new opens under the player’s hands; a celebration still does', () => {
  const busy = w(['hint'], { busyUntil: Infinity })
  assert.equal(run(IDLE, busy, 0, 60_000).h.showing, null, 'a minute of dragging, no hint')
  assert.equal(settle(IDLE, w(['hint'], { busyUntil: 5000 }), 5000).held.showing, 'hint', 'shown once the hands settle')
  assert.equal(settle(IDLE, w(['celebrate'], { busyUntil: Infinity }), 0).held.showing, 'celebrate')
})

test('a prompt card interrupts a lower one, which comes back after', () => {
  let h = settle(IDLE, w(['moment']), 0).held
  h = settle(h, w(['crossing', 'moment']), 3000).held
  assert.equal(h.showing, 'crossing')
  // The tutorial replayed from Help does not queue behind a hint either.
  assert.equal(settle(settle(IDLE, w(['hint']), 0).held, w(['coach', 'hint']), 1).held.showing, 'coach')
  // The crossing dismissed: the moment, after the gap.
  h = settle(h, w(['moment']), 4000).held
  assert.equal(h.showing, null)
  assert.equal(settle(h, w(['moment']), 4000 + GAP_MS).held.showing, 'moment')
  // A celebration is not interrupted by the tutorial.
  assert.equal(settle(settle(IDLE, w(['celebrate']), 0).held, w(['celebrate', 'coach']), 1).held.showing, 'celebrate')
})

test('a takeover hides every card and changes nothing: what was up comes back, without a gap', () => {
  const h = settle(IDLE, w(['hint']), 0).held
  const under = w(['hint'], { takeover: true })
  assert.equal(visible(h, under), null)
  const r = run(h, under, 250, 30_000)
  assert.deepEqual(r.h, h)
  assert.equal(visible(r.h, w(['hint'])), 'hint')
  // Nothing opens under a takeover either.
  assert.equal(run(IDLE, w(['moment'], { takeover: true }), 0, 30_000).h.showing, null)
})

test('a moment’s pill tucks away after its time on screen — not while pointed at', () => {
  const h = settle(IDLE, w(['moment']), 0).held
  assert.equal(run(h, w(['moment']), 250, MOMENT_MS - 250).expired, false)
  const gone = settle(h, w(['moment']), MOMENT_MS)
  assert.equal(gone.expire, 'moment')
  // Expired once: closed at once, so a tick before the caller's render doesn't expire it again.
  assert.equal(gone.held.showing, null)
  assert.equal(settle(gone.held, w(['moment']), MOMENT_MS + 250).expire, null)
  // Hovered for a minute, then let go: a full MOMENT_MS from then.
  const held = run(h, w(['moment'], { hovered: true }), 250, 60_000).h
  assert.equal(run(held, w(['moment']), 60_250, 60_000 + MOMENT_MS - 250).expired, false)
  assert.equal(settle(held, w(['moment']), 60_000 + MOMENT_MS).expire, 'moment')
})

test('no card waits for an answer forever — except the tutorial and the win', () => {
  // A hint nobody closes: gone after its time, so what waits behind it gets a turn.
  const hint = settle(IDLE, w(['hint', 'moment']), 0).held
  assert.equal(settle(hint, w(['hint', 'moment']), LIFETIME.hint!).expire, 'hint')
  assert.equal(settle(settle(IDLE, w(['crossing']), 0).held, w(['crossing']), LIFETIME.crossing!).expire, 'crossing')
  // Ten minutes of a tutorial step, or of the win card, unanswered: still there.
  for (const c of ['coach', 'celebrate']) assert.equal(run(settle(IDLE, w([c]), 0).held, w([c]), 0, 600_000).expired, false, c)
})
