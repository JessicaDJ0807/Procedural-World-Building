import { useState } from 'react'
import { DEBUG_COLOURS, type DebugOptions } from '../build/debugLayer'
import type { StartRecord } from '../build/game'
import type { Plan } from '../build/guidedStart'
import { CHECK_TEXT, VARIANTS, type HardCheck } from '../build/layout'

/**
 * Play's Debug controls: a small disclosure under the season card, collapsed by default.
 * Everything here is display or timing — none of it is saved with a world, and none of it
 * changes what grows (the overlays only read; Pause, Step and Speed only meter time).
 */

const VEGETATION: { key: keyof DebugOptions; label: string; hint: string; swatch: string[] }[] = [
  { key: 'nodes', label: 'Growth nodes', hint: 'Every layer of growth, by plant, linked to the layer it grew from; the Draper’s strand nodes.', swatch: [DEBUG_COLOURS.climber, DEBUG_COLOURS.spreader, DEBUG_COLOURS.draper] },
  { key: 'directions', label: 'Growth direction', hint: 'Each active tip’s direction — the one the growth scores its next cell by.', swatch: [DEBUG_COLOURS.climber, DEBUG_COLOURS.spreader] },
  { key: 'suitability', label: 'Surface suitability', hint: 'The selected plant’s suitability per cell. Grey: never entered (≤ 0.1, glass, blocked).', swatch: [DEBUG_COLOURS.high, DEBUG_COLOURS.moderate, DEBUG_COLOURS.low, DEBUG_COLOURS.none] },
  { key: 'radius', label: 'Interaction radius', hint: 'Where both plants overlap (white), the 1.2 radius a node counts within (blue), and the 5 no other node may form inside (violet).', swatch: ['#ffffff', DEBUG_COLOURS.radius, DEBUG_COLOURS.spacing] },
  { key: 'mutations', label: 'Mutation points', hint: 'What the node rules find: gathering, qualifying, the next to form, too near a structure — and the structures already formed.', swatch: [DEBUG_COLOURS.gathering, DEBUG_COLOURS.meets, DEBUG_COLOURS.ready, DEBUG_COLOURS.formed] },
]
const INHABITANTS: typeof VEGETATION = [
  { key: 'inhabitants', label: 'State & target', hint: 'Each one’s state machine state and goal, and a line to where it’s going.', swatch: ['#ffffff', DEBUG_COLOURS.target] },
  { key: 'paths', label: 'Navigation paths', hint: 'Its planned A* route, cell by cell; where it has been since this was turned on (grey).', swatch: [DEBUG_COLOURS.path, DEBUG_COLOURS.trail] },
]
const LAYOUT_ROW: (typeof VEGETATION)[number] = { key: 'layout', label: 'Starting layout', hint: 'Each building group’s footprint (west blue, east orange), ground no layout may use (the grid’s edge and the paths, red), empty ground toward the gap (green), the gap, walls facing it (gold), the nests (pink).', swatch: [DEBUG_COLOURS.groupA, DEBUG_COLOURS.groupB, DEBUG_COLOURS.banned, DEBUG_COLOURS.buildable, DEBUG_COLOURS.gap, DEBUG_COLOURS.nest] }
const SPEEDS = [0.25, 0.5, 1, 2, 4]

/** What the panel says of the world's starting architecture: how it was made, and — when the plan is still here — why this layout. */
export type StartInfo = { record: StartRecord; worldSeed: number; plan: Plan | null }

const tally = (fs: HardCheck[][]) => {
  const n = new Map<HardCheck, number>()
  for (const f of fs) for (const c of f) n.set(c, (n.get(c) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])
}
const each = (v: number[]) => v.map((n) => n.toLocaleString()).join(' / ')

function StartSummary({ start }: { start: StartInfo }) {
  const r = start.record
  if (r.kind === 'minimal') return <p className="debug-note">Minimal Start: the lawn’s two blocks, eight columns apart. World seed {start.worldSeed}.</p>
  const p = start.plan
  const c = p?.chosen
  const built = p?.candidates ?? []
  const grid = built.filter((x) => !x.deep && x.failures.length)
  const deep = built.filter((x) => x.deep)
  return (
    <dl className="debug-start">
      <dt>Seeds</dt>
      <dd>
        world {start.worldSeed} · layout {r.layoutSeed} · generator v{r.version}
      </dd>
      <dt>Variant</dt>
      <dd>{r.variant ? `${VARIANTS[r.variant].title}: ${VARIANTS[r.variant].text}` : 'two groups, far apart (generator v1)'}</dd>
      <dt>Chosen</dt>
      <dd>{r.fallback ? 'a hand-made fallback (no candidate passed)' : `candidate ${r.candidate + 1} of ${built.length || '?'}`}</dd>
      {!p && <dd>Its candidates aren’t kept with a world: start a new one to see why a layout was chosen.</dd>}
      {c && (
        <>
          <dt>Massing</dt>
          <dd>
            {c.clusters.map((g) => g.archetype).join(' + ')} · modules {c.metrics.modules.join(' + ')} · {c.metrics.heights.join(' / ')} storeys · roofs {c.metrics.roofs.terrace} flat, {c.metrics.roofs.gable} gable, {c.metrics.roofs.hip} hip
          </dd>
          <dt>Groups</dt>
          <dd>{c.clusters.map((g, k) => `G${k + 1} ${g.home ? 'home' : 'intermediate'} (${g.archetype})`).join(' · ')}</dd>
          <dt>Gaps (as generated)</dt>
          <dd>
            {c.metrics.hops.map((h) => `G${h.a + 1}–G${h.b + 1}: ${h.gap.toFixed(1)} blocks, ${h.strength}${h.faces ? ` (${h.faces} launch faces)` : ''}`).join(' · ')} · plant-only ways home to home: {c.metrics.paths}
          </dd>
          <dt>Scores</dt>
          <dd>
            composition {c.scores.composition.toFixed(2)} · growth {c.scores.growth.toFixed(2)} · homes {c.scores.habitability.toFixed(2)} · flexibility {c.scores.flexibility.toFixed(2)} → {c.scores.total.toFixed(2)}
          </dd>
          {c.deep && (
            <>
              <dt>To plant on (west to east)</dt>
              <dd>
                Climber walls {each(c.deep.climberWalls)} · facing a neighbour {each(c.deep.gapWalls)} · Spreader roofs and ledges {each(c.deep.flatRoof.map((f, k) => f + c.deep!.ledges[k]))} · Draper edges {each(c.deep.draperEdges)} · nests on ledges {each(c.deep.ledgeNests)}
              </dd>
            </>
          )}
        </>
      )}
      {p && (
        <>
          <dt>Candidates</dt>
          <dd>
            {built.length} built in {Math.round(p.ms)} ms · {grid.length} refused on the grid{grid.length ? `: ${tally(grid.map((x) => x.failures)).map(([k, n]) => `${CHECK_TEXT[k].toLowerCase()} ${n}`).join('; ')}` : ''} · {deep.length} checked on a built world
            {deep.some((x) => x.failures.length) ? `, ${deep.filter((x) => x.failures.length).length} refused there` : ''}
          </dd>
        </>
      )}
    </dl>
  )
}

export function DebugPanel({ value, onChange, suitabilityFor, step, start, placed }: { value: DebugOptions; onChange: (v: DebugOptions) => void; suitabilityFor: string; step: number; start?: StartInfo; placed?: number }) {
  const [open, setOpen] = useState(false)
  const set = (patch: Partial<DebugOptions>) => onChange({ ...value, ...patch })
  const on = VEGETATION.concat(INHABITANTS, [LAYOUT_ROW]).filter((r) => value[r.key]).length
  const row = (r: (typeof VEGETATION)[number]) => (
    <label key={r.key} className="debug-row" title={r.hint}>
      <input type="checkbox" checked={!!value[r.key]} onChange={(e) => set({ [r.key]: e.target.checked } as Partial<DebugOptions>)} />
      <span>{r.label}</span>
      <span className="debug-swatches" aria-hidden="true">
        {r.swatch.map((c) => (
          <i key={c} style={{ background: c }} />
        ))}
      </span>
    </label>
  )
  return (
    <div className={`debug-panel${open ? ' is-open' : ''}`}>
      <button type="button" className="debug-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> Debug
        {(on > 0 || value.paused || value.timeScale !== 1) && (
          <span className="debug-badge">
            {[on ? `${on} on` : '', value.paused ? 'paused' : '', value.timeScale !== 1 ? `${value.timeScale}×` : ''].filter(Boolean).join(' · ')}
          </span>
        )}
      </button>
      {open && (
        <div className="debug-body">
          <fieldset>
            <legend>Vegetation</legend>
            {VEGETATION.map(row)}
            {value.suitability && <p className="debug-note">Suitability shown for the {suitabilityFor}.</p>}
          </fieldset>
          <fieldset>
            <legend>Inhabitants</legend>
            {INHABITANTS.map(row)}
          </fieldset>
          <fieldset>
            <legend>Starting layout</legend>
            {row(LAYOUT_ROW)}
            {start && <StartSummary start={start} />}
          </fieldset>
          <fieldset>
            <legend>Simulation</legend>
            <div className="debug-sim">
              <button type="button" onClick={() => set({ paused: !value.paused })} aria-pressed={value.paused}>
                {value.paused ? '▶ Resume' : '❚❚ Pause'}
              </button>
              <button type="button" disabled={!value.paused} onClick={() => set({ stepToken: value.stepToken + 1 })} title="One growth step; inhabitants and weather move on by the time a step takes">
                Step 1 tick
              </button>
              <span className="debug-step">
                step {step.toLocaleString()}
                {placed !== undefined && ` · your blocks ${placed}`}
              </span>
            </div>
            <label className="debug-speed">
              <span>Speed</span>
              <input type="range" min={0} max={SPEEDS.length - 1} step={1} value={SPEEDS.indexOf(value.timeScale)} onChange={(e) => set({ timeScale: SPEEDS[Number(e.target.value)] })} aria-valuetext={`${value.timeScale}×`} />
              <span className="debug-speed-value">{value.timeScale}×</span>
            </label>
            <p className="debug-note">Pause freezes growth, inhabitants and weather; the camera still moves. Speed scales them all, on top of ⏩.</p>
          </fieldset>
        </div>
      )}
    </div>
  )
}
