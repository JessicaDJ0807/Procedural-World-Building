#!/usr/bin/env node
// Dry run of the H session: the front door, Guided Start (layout seed from argv), the block and
// every planting clicked as in the recording — then the growth advanced frame by frame in the
// recording's own step pattern (×4 for 36 frames, then ×16: 4.27 steps a frame), with Play's
// weather, to see whether the homes join and when. Nothing is recorded.
import { openPlay } from './session.mjs'
import { SHOTS } from './storyboard.mjs'

const H = SHOTS.H
const s = await openPlay({ ...H.session, profileDir: undefined, downloads: undefined })
s.dry = true
const ctx = await H.setup.call(H, s, {})
const out = { misses: 0, planted: 0 }
for (const seg of H.segments.slice(0, 3)) {
  const log = await s.record(null, seg.seconds, (t, i) => seg.frame.call(H, s, ctx, t, i, seg))
  for (const l of log) {
    const e = l.note?.event ?? ''
    if (/MISSED/.test(e)) out.misses++
    if (/planted there/.test(e)) out.planted++
    if (/MISSING|NOT placed/.test(e)) console.log('  !', e)
  }
  if (seg.after) await seg.after.call(H, s, ctx)
}
// Growth as the recording advances it: pending += 1/30 × 8 × speed a frame, whole steps taken.
out.win = await s.eval(`(() => {
  const g = window.__buildGame
  let carry = 0
  for (let f = 0; f < 36 * 1 + 1800; f++) {
    carry += (f < 36 ? 4 : 16) * 8 / 30
    const whole = Math.min(Math.floor(carry), 24)
    carry = Math.min(carry - whole, 1)
    if (whole) window.__buildGrowTo(g.sim.step + whole)
    if (g.goalComplete) return { step: g.sim.step, frame: f, structures: g.living.map((l) => l.kind + (l.ends.to ? '→' : '')) }
  }
  return { step: g.sim.step, won: false, structures: g.living.map((l) => l.kind + (l.ends.to ? '→' : '')) }
})()`)
console.log(JSON.stringify({ layout: process.env.H_LAYOUT, sow: process.env.H_SOW, ...out }))
await s.close()
