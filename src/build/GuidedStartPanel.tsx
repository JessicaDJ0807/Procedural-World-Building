import { useState } from 'react'
import { Slider } from '../Slider'
import type { BuildGame } from './game'
import { planGuidedStart, newLayoutSeed, type Plan } from './guidedStart'
import { CHECK_TEXT, DEFAULT_PARAMS, VARIANTS, type Candidate, type LayoutParams } from './layout'

/**
 * The Lab's Guided Start experiment: the generator's parameters, a layout seed, and every
 * candidate it built for them — Staggered Rows and Compact Pairs — which checks refused each, how
 * it scored, its gaps by the reach graph, whether it was checked on a built world — with any one
 * of them put into the Lab's world to look at. Only into a world nothing has happened in
 * (BuildGame.setStart); Restart makes one.
 */
type Knobs = Pick<LayoutParams, 'rowGap' | 'pairGap' | 'linkVariety' | 'heightVariation' | 'roofVariation' | 'density' | 'rows'>
const DEFAULTS: Knobs = { rowGap: DEFAULT_PARAMS.rowGap, pairGap: DEFAULT_PARAMS.pairGap, linkVariety: DEFAULT_PARAMS.linkVariety, heightVariation: DEFAULT_PARAMS.heightVariation, roofVariation: DEFAULT_PARAMS.roofVariation, density: DEFAULT_PARAMS.density, rows: DEFAULT_PARAMS.rows }

const outcome = (c: Candidate) => (c.failures.length ? c.failures.map((f) => CHECK_TEXT[f]).join('; ') : c.deep ? 'Passed, checked on a built world' : 'Passed the grid’s checks (not built)')

export function GuidedStartPanel({ game, onChanged }: { game: BuildGame; onChanged: () => void }) {
  const [knobs, setKnobs] = useState<Knobs>(DEFAULTS)
  const [seed, setSeed] = useState(1)
  const [plan, setPlan] = useState<Plan | null>(null)
  const [used, setUsed] = useState<number | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const set = (patch: Partial<Knobs>) => setKnobs((k) => ({ ...k, ...patch }))
  const generate = (s = seed) => {
    setSeed(s)
    setPlan(planGuidedStart({ worldSeed: game.seed, layoutSeed: s, landscape: game.landscape, params: knobs }))
    setUsed(null)
    setNote(null)
  }
  const use = (c: Candidate) => {
    if (!plan) return
    const ok = game.setStart({ record: { kind: 'guided', layoutSeed: plan.layoutSeed, version: plan.start.record.kind === 'guided' ? plan.start.record.version : 3, candidate: c.index, fallback: c.index < 0, variant: c.variant }, cells: c.cells, roles: c.roles })
    if (!ok) return setNote('Only an untouched world takes a new layout: Restart (Simulation, above) first.')
    setUsed(c.index)
    setNote(null)
    onChanged()
  }
  const ranked = plan ? [...plan.candidates].sort((a, b) => Number(a.failures.length > 0) - Number(b.failures.length > 0) || Number(a.variant !== 'row') - Number(b.variant !== 'row') || b.scores.total - a.scores.total) : []
  return (
    <div className="build-guided">
      <p className="build-tip">Play’s Guided Start, with the hood up: the parameters, the candidates built from a seed, and why each passed or not. Use one to look at it here.</p>
      <Slider label="Row gaps (narrowed to fit)" value={knobs.rowGap[1]} display={`${knobs.rowGap[1]} blocks`} min={2} max={5} step={1} onChange={(v) => set({ rowGap: [v, v] })} />
      <Slider label="Pair gap" value={knobs.pairGap[1]} display={`${knobs.pairGap[0]}–${knobs.pairGap[1]} blocks`} min={2} max={6} step={1} onChange={(v) => set({ pairGap: [Math.min(knobs.pairGap[0], v), v] })} />
      <Slider label="Rows of the 12" value={knobs.rows} display={`${knobs.rows}`} min={0} max={12} step={1} onChange={(v) => set({ rows: v })} />
      <Slider label="Two buildings between" value={knobs.linkVariety} display={knobs.linkVariety.toFixed(2)} min={0} max={1} step={0.05} onChange={(v) => set({ linkVariety: v })} />
      <Slider label="Height variation" value={knobs.heightVariation} display={knobs.heightVariation.toFixed(2)} min={0} max={1} step={0.05} onChange={(v) => set({ heightVariation: v })} />
      <Slider label="Roof variation" value={knobs.roofVariation} display={knobs.roofVariation.toFixed(2)} min={0} max={1} step={0.05} onChange={(v) => set({ roofVariation: v })} />
      <Slider label="Density" value={knobs.density} display={knobs.density.toFixed(2)} min={0} max={1} step={0.05} onChange={(v) => set({ density: v })} />
      <div className="build-land-seed">
        <span>
          Layout seed <strong>{seed}</strong>
        </span>
        <button type="button" onClick={() => generate(seed)}>
          Generate candidates
        </button>
        <button type="button" onClick={() => generate(newLayoutSeed())}>
          New seed
        </button>
      </div>
      {plan && (
        <>
          <p className="build-tip">
            World seed {plan.worldSeed} · {plan.candidates.length} candidates in {Math.round(plan.ms)} ms · {plan.chosen ? `Play would choose ${plan.chosen.index < 0 ? 'a hand-made fallback' : `#${plan.chosen.index + 1}`}, a ${VARIANTS[plan.chosen.variant].title}` : 'none passed: Play would use the lawn'}
          </p>
          <ol className="build-guided-list">
            {ranked.map((c) => (
              <li key={c.index} className={`${c.failures.length ? 'is-refused' : 'is-passed'}${plan.chosen === c ? ' is-chosen' : ''}${used === c.index ? ' is-used' : ''}`}>
                <span className="build-guided-head">
                  <strong>{c.index < 0 ? 'Fallback' : `#${c.index + 1}`}</strong> {VARIANTS[c.variant].title} · {c.metrics.heights.join('/')} storeys · gaps {c.metrics.hops.map((h) => `${h.gap.toFixed(1)} ${h.strength}`).join(', ')} · {c.metrics.paths} plant-only {c.metrics.paths === 1 ? 'way' : 'ways'} · score {c.scores.total.toFixed(2)}
                  <button type="button" onClick={() => use(c)} disabled={c.failures.some((f) => f === 'bounds' || f === 'groups')}>
                    {used === c.index ? 'Shown' : 'Use'}
                  </button>
                </span>
                <span className="build-guided-why">{outcome(c)}</span>
                <span className="build-guided-scores">
                  composition {c.scores.composition.toFixed(2)} · growth {c.scores.growth.toFixed(2)} · homes {c.scores.habitability.toFixed(2)} · flexibility {c.scores.flexibility.toFixed(2)} · {c.metrics.span.join(' × ')} blocks across · hidden {Math.round(c.metrics.occlusion * 100)}%
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {note && <p className="build-tip is-warning">{note}</p>}
    </div>
  )
}
