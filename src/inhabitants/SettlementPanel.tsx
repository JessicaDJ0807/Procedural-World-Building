import type { ReactNode } from 'react'
import { BEHAVIOR_NAMES } from './agent'
import { LIFE_NAMES } from './homes'
import { temperOf } from '../journal/names'
import { natureOf } from './homes'
import { CROWN_NAMES } from './look'
import type { StudioSim } from './scenarios'
import { BLOCKER_TEXT, DEFAULT_SETTLEMENT, SITE_CHECK_NAMES, type SettlementConfig } from './settlement'
import { SETTLEMENT_COLOURS } from '../build/reviewOverlays'
import { residentName } from '../journal/names'

/**
 * The Settlement experiment's controls and readout (the Inhabitants studio): the world's seed,
 * where to plant, settlement's rules on sliders — on this scene's own game only, never a saved
 * world — and what settlement makes of it now: who lives where, and why nobody else can yet.
 */

type Knob = { key: keyof SettlementConfig; label: string; min: number; max: number; step: number; unit?: string; hint: string }
const KNOBS: Knob[] = [
  { key: 'maxPopulation', label: 'Population cap', min: 4, max: 12, step: 1, hint: 'Most inhabitants the world holds, the four originals included.' },
  { key: 'cooldownSteps', label: 'Cooldown', min: 0, max: 600, step: 20, unit: 'steps', hint: 'Growth steps between two arrivals. 240 is half a season.' },
  { key: 'cellsPerResident', label: 'Green per resident', min: 40, max: 300, step: 10, unit: 'cells', hint: 'Walkable cells a region needs for each resident living on it: how much room a life takes.' },
  { key: 'matureNear', label: 'Established green', min: 0, max: 30, step: 1, unit: 'cells', hint: 'Mature cells within 2.5 units of a site. Waking needs 6.' },
  { key: 'maxCrowd', label: 'Crowding', min: 1, max: 5, step: 1, unit: 'nests', hint: 'A site is crowded with this many nests already within 6 units.' },
  { key: 'minSpacing', label: 'Spacing', min: 2.4, max: 6, step: 0.2, unit: 'units', hint: 'Distance a new pod keeps from every nest.' },
]

export function SettlementPanel({ sim, onChange }: { sim: StudioSim; onChange: () => void }) {
  const game = sim.game
  const config = game.settlement.config
  const r = sim.population?.settlement ?? null
  const set = (k: keyof SettlementConfig, v: number) => {
    sim.setRule(k, v)
    onChange()
  }
  const grow = (home: number) => {
    sim.growHome(home)
    onChange()
  }
  const seed = game.seed
  return (
    <section className="mind-card settle-card" aria-label="Settlement experiment">
      <header>
        <h3>
          Who comes to live here <span>settlement.ts</span>
        </h3>
        <p>
          New residents settle only where the world has room for another life: a site on a home’s wall with established
          green, a walkable cell to step out onto, room on that green, space round it — and a world under its cap, past
          its cooldown, not in winter, with someone already awake on that building.
        </p>
      </header>
      <div className="settle-controls">
        <Field label="World seed">
          <button type="button" onClick={() => (sim.reseed(Math.max(1, seed - 1)), onChange())} aria-label="Previous seed">
            −
          </button>
          <output>{seed}</output>
          <button type="button" onClick={() => (sim.reseed(seed + 1), onChange())} aria-label="Next seed">
            +
          </button>
        </Field>
        <Field label="Plant by">
          <button type="button" onClick={() => grow(0)}>
            West building
          </button>
          <button type="button" onClick={() => grow(1)}>
            East building
          </button>
          <button type="button" onClick={() => grow(-1)}>
            Both
          </button>
        </Field>
        {KNOBS.map((k) => (
          <label key={k.key} className="settle-knob" title={k.hint}>
            <span>
              {k.label}
              <output>
                {config[k.key]}
                {k.unit ? ` ${k.unit}` : ''}
                {config[k.key] === DEFAULT_SETTLEMENT[k.key] ? ' · Play’s' : ''}
              </output>
            </span>
            <input type="range" min={k.min} max={k.max} step={k.step} value={config[k.key]} onChange={(e) => set(k.key, Number(e.target.value))} />
          </label>
        ))}
      </div>

      {r && (
        <dl className="settle-now">
          <dt>Population</dt>
          <dd>
            {r.population} of {r.max} · {r.byHome.map((h) => `${h.name}: ${h.residents} (${h.awake} awake)`).join(' · ')}
          </dd>
          <dt>Now</dt>
          <dd className={r.eligible ? 'is-yes' : 'is-no'}>{r.eligible ? 'Someone can settle.' : r.blockers.map((b) => BLOCKER_TEXT[b]).join(' · ')}</dd>
          <dt>Cooldown</dt>
          <dd>{r.cooldownLeft ? `${r.cooldownLeft} steps to go` : 'Passed'}</dd>
          <dt>Sites</dt>
          <dd>
            {r.sites.length} on the homes’ walls ·{' '}
            <i className="settle-dot" style={{ background: SETTLEMENT_COLOURS.valid }} />
            {r.sites.filter((s) => !s.missing).length} valid ·{' '}
            {Object.entries(r.failing)
              .map(([k, n]) => `${n} ${SITE_CHECK_NAMES[k as keyof typeof SITE_CHECK_NAMES].toLowerCase()}`)
              .join(' · ')}
          </dd>
          <dt>Best site</dt>
          <dd>
            {r.best
              ? `${r.best.home === 0 ? 'West' : 'East'} building · score ${r.best.score.toFixed(2)} (${r.best.parts.map((p) => `${p.label.toLowerCase()} ${p.value.toFixed(2)}`).join(', ')}) · its green ${r.best.regionSize} cells, holds ${r.best.regionCap}, ${r.best.regionResidents} there`
              : 'None'}
          </dd>
        </dl>
      )}

      <table className="settle-roster">
        <thead>
          <tr>
            <th>Who</th>
            <th>Crown</th>
            <th>Nature</th>
            <th>Home</th>
            <th>Now</th>
            <th>Came</th>
          </tr>
        </thead>
        <tbody>
          {game.residents.map((res) => {
            const a = sim.agents.find((x) => x.id === res.id)
            const traits = res.traits ?? natureOf(game.seed, res.id)
            return (
              <tr key={res.id}>
                <td>
                  <i className="settle-dot" style={{ background: res.look?.body ?? '#999' }} />#{res.id} {residentName(game, res.id)}
                </td>
                <td>{res.look ? CROWN_NAMES[res.look.crown] : 'Ivy leaf'}</td>
                <td>{temperOf(traits)}</td>
                <td>{res.home === 0 ? 'West' : res.home === 1 ? 'East' : `#${res.home}`}</td>
                <td>{a ? (a.life === 'awake' ? BEHAVIOR_NAMES[a.behavior] : LIFE_NAMES[a.life]) : '—'}</td>
                <td>{res.origin === 'settler' ? `step ${res.arrival?.step ?? '?'} · ${res.arrival?.via === 'design' ? 'a design' : 'generated'}` : 'an original'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="settle-field">
      <span>{label}</span>
      {children}
    </div>
  )
}
