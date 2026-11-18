import { useState } from 'react'
import { MAX_REACH } from '../build/rescue'
import type { Inhabitant } from './agent'
import { nameOf, rescueStatus, type Plan } from './rescue'
import type { StudioSim } from './scenarios'

/**
 * The rescue card: what a fallen inhabitant needs, and the Give Plant action.
 *
 * Stranded on the lawn it says so — "Moss is stranded!" — and offers Give
 * Plant, or says exactly why it can't (still getting up; growth too high up
 * the wall; nothing in reach). Once a plant is in, it follows the plant: how
 * much of its strip of lawn has grown, how far it has left, and whether it has
 * joined, stalled or died back — read off the world each time (rescue.ts), so
 * what it says is what the world is.
 */
export function RescueCard({ sim, a, plan, onChange }: { sim: StudioSim; a: Inhabitant; plan: Plan | null; onChange: () => void }) {
  const [refusal, setRefusal] = useState<string | null>(null)
  const game = sim.game
  const r = a.rescue >= 0 ? game.rescues.find((x) => x.id === a.rescue) : null
  const status = r ? rescueStatus(game, sim.nav, r) : null
  const name = nameOf(a)
  const given = game.rescues.length

  let line: string
  if (a.behavior === 'recovering') line = `${name} has fallen — getting up…`
  else if (a.fallen && a.behavior === 'stranded') line = `${name} is stranded!`
  else if (a.behavior === 'planting') line = `${name} is planting a Spreader`
  else if (a.behavior === 'waiting') line = `${name} is waiting for its plant`
  else if (a.goal === 'return' && a.behavior === 'travelling') line = `${name} is heading home`
  else if (a.goal === 'return') line = `${name} is home`
  else line = `${name} is on the building`

  return (
    <section className={`rescue-card${a.fallen && a.behavior === 'stranded' ? ' is-stranded' : ''}`} aria-label="Rescue">
      <p className="rescue-line">{line}</p>
      {a.fallen && a.behavior === 'stranded' && (
        <>
          <p className="rescue-why">{a.why}.</p>
          <button
            type="button"
            className="rescue-give"
            disabled={!plan?.ok}
            onClick={() => {
              const res = sim.give(a)
              setRefusal(res.ok ? null : res.reason)
              onChange()
            }}
          >
            <span aria-hidden="true">🌱</span> Give Plant · Spreader
          </button>
          {plan && !plan.ok && <p className="rescue-note">{plan.reason}</p>}
          {plan?.ok && (
            <p className="rescue-note">
              It will plant where it stands, and the Spreader will grow {plan.length.toFixed(1)} units across the lawn
              {plan.homeRegion ? ' toward the building it fell from' : ' toward the nearest growth that reaches the ground'}
              {' '}— if the growth gets there. Nothing is guaranteed.
            </p>
          )}
          {refusal && <p className="rescue-note">{refusal}</p>}
        </>
      )}
      {r && status && (
        <dl className="rescue-facts">
          <dt>Its plant</dt>
          <dd>
            {status.state === 'connected' ? 'Joined to the building' : status.state === 'failed' ? 'Stopped' : 'Growing'} · {status.why}
          </dd>
          <dt>Grown</dt>
          <dd>
            {status.grown} of {status.of} cells of its strip
            {status.state !== 'connected' && Number.isFinite(status.left) ? ` · ${status.left.toFixed(1)} units to go` : ''}
          </dd>
          <dt>Planted</dt>
          <dd>step {r.plantedAt} · rescue #{r.id}</dd>
        </dl>
      )}
      <p className="rescue-foot">
        Rescue seeds given in this scene: {given} — counted apart from the player’s own plantings. A rescue reaches at most {MAX_REACH} units across the lawn.
      </p>
      <button
        type="button"
        className="rescue-reload"
        onClick={() => {
          sim.reload()
          onChange()
        }}
        title="Save this scene's world and load it back, as a player's save does: rescues and their growth are kept; inhabitants aren't saved, so the ones still waiting are put back where they landed."
      >
        Save &amp; reload the world
      </button>
    </section>
  )
}
