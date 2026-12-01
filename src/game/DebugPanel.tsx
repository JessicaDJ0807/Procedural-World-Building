import { useEffect, useState, type ReactNode } from 'react'
import { DEBUG_COLOURS, OVERLAY_KEYS, type DebugOptions, type DebugReadout } from '../build/debugLayer'
import type { StartRecord } from '../build/game'
import type { Plan } from '../build/guidedStart'
import { CHECK_TEXT, DEFAULT_PARAMS, VARIANTS, type HardCheck, type LayoutParams } from '../build/layout'
import { NODE_RULES } from '../build/living'
import { REGION_COLOURS, REVIEW_COLOURS, ROOF_COLOURS, SETTLEMENT_COLOURS, SURFACE_COLOURS } from '../build/reviewOverlays'
import { BLOCKER_TEXT, SITE_CHECK_NAMES, type SettlementConfig, type SettlementReport } from '../inhabitants/settlement'
import { SURFACE_NAMES, type SurfaceKind } from '../build/surfaces'
import { VERDICT_COLOURS, type SiteField, type SiteLayers, type SitePlacement } from '../build/siteDebug'
import { DENSITIES, DENSITY_NAMES, type Density } from '../build/landscape'
import type { PlacementVerdict } from '../build/landscape'
import { EVENT_KINDS, type DebugEventKind } from '../build/debugReadout'
import type { RecordingView } from '../build/BuildViewport'
import { PRESETS, type PresetId } from './demoPresets'

/**
 * Play's Debug controls: a small disclosure under the season card, collapsed by default, in
 * sections that each fold away. Everything here is display or timing — none of it is saved with a
 * world, and none of it changes what grows (the overlays only read; Pause, Step and Speed only
 * meter time). The exceptions say so where they are: Generation & Variation and the presets make
 * a new, temporary world (never written over a saved one), and the land's seed and density are
 * the world's own settings, as they are in the Lab.
 */

type Row = { key: keyof DebugOptions; label: string; hint: string; swatch: string[] }

const VEGETATION: Row[] = [
  { key: 'nodes', label: 'Growth nodes', hint: 'Every layer of growth, by plant, linked to the layer it grew from; the Draper’s strand nodes.', swatch: [DEBUG_COLOURS.climber, DEBUG_COLOURS.spreader, DEBUG_COLOURS.draper] },
  { key: 'directions', label: 'Growth direction', hint: 'Each active tip’s direction — the one the growth scores its next cell by.', swatch: [DEBUG_COLOURS.climber, DEBUG_COLOURS.spreader] },
  { key: 'suitability', label: 'Surface suitability', hint: 'The selected plant’s suitability per cell. Grey: never entered (≤ 0.1, glass, blocked).', swatch: [DEBUG_COLOURS.high, DEBUG_COLOURS.moderate, DEBUG_COLOURS.low, DEBUG_COLOURS.none] },
  { key: 'candidates', label: 'Growth candidates', hint: 'Every tip’s last decision: its eight neighbours — refused before scoring (red), scored and lost (yellow), the runner-up (green), the best (cyan; dimmer if the entry roll failed).', swatch: [REVIEW_COLOURS.refused, REVIEW_COLOURS.lower, REVIEW_COLOURS.valid, REVIEW_COLOURS.selected] },
]
const LIVING: Row[] = [
  { key: 'radius', label: 'Interaction radius', hint: 'Where both plants overlap (white), the 1.2 radius a node counts within (blue), and the 5 no other node may form inside (violet).', swatch: ['#ffffff', DEBUG_COLOURS.radius, DEBUG_COLOURS.spacing] },
  { key: 'mutations', label: 'Mutation points', hint: 'What the node rules find: gathering, qualifying, the next to form, too near a structure — and the structures already formed.', swatch: [DEBUG_COLOURS.gathering, DEBUG_COLOURS.meets, DEBUG_COLOURS.ready, DEBUG_COLOURS.formed] },
  { key: 'skeleton', label: 'Structure skeleton', hint: 'Each structure as planned: deck centrelines and edges (pink), frame (light pink), roots (bark), cables (teal), the blocks it’s anchored to (white), its bounds.', swatch: [REVIEW_COLOURS.living, REVIEW_COLOURS.frame, REVIEW_COLOURS.roots, REVIEW_COLOURS.cables, REVIEW_COLOURS.anchor] },
  { key: 'livingSurfaces', label: 'New surfaces', hint: 'Cells a matured structure added to the building — green where inhabitants can walk them now — and the pitched roofs’ cells (faint yellow).', swatch: [REVIEW_COLOURS.valid, '#8a8a8a', REVIEW_COLOURS.lower] },
]
const INHABITANTS: Row[] = [
  { key: 'inhabitants', label: 'State & target', hint: 'Each one’s state machine state and goal, and a line to where it’s going.', swatch: ['#ffffff', DEBUG_COLOURS.target] },
  { key: 'paths', label: 'Navigation paths', hint: 'Its planned A* route, cell by cell; where it has been since this was turned on (grey).', swatch: [DEBUG_COLOURS.path, DEBUG_COLOURS.trail] },
  { key: 'navGraph', label: 'Navigation graph', hint: 'Every walkable cell and edge, coloured by connected region (flood fill). Two colours never meeting are two places nobody can walk between. Grey: regions under 20 cells.', swatch: REGION_COLOURS.slice(0, 4) },
  { key: 'headroom', label: 'Headroom', hint: 'Walkable cells where the body doesn’t fit — something between its feet and head (nav.fits). Ruled out for resting and nests.', swatch: [REVIEW_COLOURS.refused] },
  { key: 'settlement', label: 'Settlement sites', hint: 'Every place a newcomer’s pod could hang, as settlement scores it (settlement.ts): the best (cyan, its exit and crowd radius), valid (green), or the first check failed — not enough green (yellow), nowhere to step out (red), too close or crowded or no room on its green (lilac). Pods ringed pink.', swatch: [SETTLEMENT_COLOURS.best, SETTLEMENT_COLOURS.valid, SETTLEMENT_COLOURS.green, SETTLEMENT_COLOURS.walk, SETTLEMENT_COLOURS.space] },
  { key: 'bodies', label: 'Body bounds', hint: 'Each awake body’s capsule (radius and height), and the 2 × radius ring inside which a spot counts as taken by another.', swatch: [REVIEW_COLOURS.chosen, REVIEW_COLOURS.lower] },
]
const BUILDINGS: Row[] = [
  { key: 'layout', label: 'Starting layout', hint: 'Each building group’s footprint (west blue, east orange), ground no layout may use (the grid’s edge and the paths, red), empty ground toward the gap (green), the gap, walls facing it (gold), the nests (pink).', swatch: [DEBUG_COLOURS.groupA, DEBUG_COLOURS.groupB, DEBUG_COLOURS.banned, DEBUG_COLOURS.buildable, DEBUG_COLOURS.gap, DEBUG_COLOURS.nest] },
  { key: 'grid', label: 'Grid & buildings', hint: 'The 14 × 14 grid, every block by role (home blue, intermediate violet, a player’s green) and each connected building’s bounds.', swatch: [REVIEW_COLOURS.home, REVIEW_COLOURS.intermediate, REVIEW_COLOURS.player] },
  { key: 'roofRules', label: 'Roof by neighbours', hint: 'Each top block’s roof, chosen from its neighbours at the same height (ticks): both axes → terrace, one → gable along it, none → hip. Add a block and watch its neighbours’ roofs change.', swatch: Object.values(ROOF_COLOURS) },
  { key: 'separation', label: 'Separations', hint: 'The nearest pair of blocks between every two buildings, in blocks: what a bridge has to span (it reaches 5).', swatch: [REVIEW_COLOURS.lower] },
  { key: 'surfaceKinds', label: 'Surface kinds', hint: 'Every growth cell’s classification (surfaces.ts): wall, roof, eave, ridge, gable, deck top, underside…', swatch: [SURFACE_COLOURS[0], SURFACE_COLOURS[1], SURFACE_COLOURS[2], SURFACE_COLOURS[3], SURFACE_COLOURS[6]] },
  { key: 'normals', label: 'Surface normals', hint: 'Each cell’s normal (every third cell): the facing its sun, moisture and growth are worked out on.', swatch: [REVIEW_COLOURS.normal] },
]
const SITE: Row[] = [
  { key: 'terrainWire', label: 'Terrain mesh', hint: 'The lawn’s own 301 × 301 mesh, as wireframe: finer at the centre, coarser out (70u + 90u³).', swatch: ['#ffffff'] },
  { key: 'elevation', label: 'Elevation', hint: 'The height function, blue low to amber high, a contour every 0.5 units. Height is computed, not stored: noise, ridges, a valley, flattened near the grid.', swatch: ['#3b6ea5', '#8fd16a', '#f0b03c'] },
  { key: 'siteLines', label: 'Stream & paths', hint: 'The stream as planned (cyan, its banks blue; the lowest-cost of eight routes) and the paths (amber; A* on a 1-unit grid, Chaikin-smoothed), with every tenth/eighth sample.', swatch: ['#5ee6f0', '#6fb7ff', '#f0b03c'] },
  { key: 'siteBounds', label: 'Generation bounds', hint: 'The 14 × 14 building grid, the terrain flattened to 3 and fully shaped from 14 (yellow), ground protected round the buildings (red), the forest’s reach of 140 (green), the lawn’s edge.', swatch: ['#ffffff', '#e0c548', REVIEW_COLOURS.refused, '#5fbf5a'] },
]
const ENV: Row[] = [
  { key: 'light', label: 'Sunlight field', hint: 'world.sun per cell, dark to bright: Lambert light plus exact shadow rays from the sun, and sky light. An input to both species’ suitability.', swatch: ['#2b3a55', '#ffd75e'] },
  { key: 'moisture', label: 'Moisture field', hint: 'world.moisture per cell, dry to wet: rain, rising damp low on the walls, runoff, less where sunny. An input to suitability.', swatch: ['#d8c9a3', '#2f7fd0'] },
]
const SPEEDS = [0.25, 0.5, 1, 2, 4]
const LAYERS: { key: keyof SiteLayers; label: string }[] = [
  { key: 'terrain', label: 'Terrain' },
  { key: 'water', label: 'Stream' },
  { key: 'paths', label: 'Paths' },
  { key: 'trees', label: 'Forest' },
  { key: 'ground', label: 'Ground cover' },
]
const VERDICT_NAMES: Record<PlacementVerdict, string> = { kept: 'kept', probability: 'chance roll', band: 'outside band', cap: 'budget full', reach: 'out of reach', protected: 'protected', spacing: 'spacing', forest: 'forest < 0.05', 'path or water': 'path / water', accent: 'by an accent' }

/** What the panel says of the world's starting architecture: how it was made, and — when the plan is still here — why this layout. */
export type StartInfo = { record: StartRecord; worldSeed: number; plan: Plan | null }

/** What Play does for the panel beyond its options: the new worlds, the views, the recording mode. */
export type DebugActions = {
  readout: () => DebugReadout | null
  preset: (id: PresetId) => void
  /** The guided preset's layout seed, one on or back: the same world seed, land and camera. */
  nextLayout: (delta: number) => void
  regenerate: (o: { world: number; land: number; layout: number | null; params: Partial<LayoutParams> }) => void
  landSeed: number
  density: Density
  setLand: (o: { seed?: number; density?: Density }) => void
  view: (k: RecordingView | 'close') => boolean
  savePose: (slot: number) => void
  restorePose: (slot: number) => void
  poses: boolean[]
  recording: { hideUI: boolean; hidePanel: boolean }
  setRecording: (r: { hideUI: boolean; hidePanel: boolean }) => void
}

const tally = (fs: HardCheck[][]) => {
  const n = new Map<HardCheck, number>()
  for (const f of fs) for (const c of f) n.set(c, (n.get(c) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])
}
const each = (v: number[]) => v.map((n) => n.toLocaleString()).join(' / ')
const f2 = (v: number) => (Number.isFinite(v) ? v.toFixed(2) : '–')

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

/** One fold of the panel: a section heading that opens and closes. */
/**
 * Population & settlement, as settlement.ts sees it: the count, by home; the rules and what each
 * says now; and — when the sites were scored (the Settlement overlay on) — how many fail at which
 * check first, and what the best one's score is made of. Every reason, not one final number.
 */
function Settlement({ r, config }: { r: SettlementReport; config: SettlementConfig }) {
  const f2 = (v: number) => v.toFixed(2)
  const best = r.best
  return (
    <>
      <p className="debug-subhead">Population &amp; settlement</p>
      <KV
        rows={[
          ['population', `${r.population} of ${r.max} · ${r.byHome.map((h) => `${h.name.replace('the ', '')} ${h.residents} (${h.awake} awake)`).join(' · ')}`],
          ['now', r.eligible ? 'someone can settle' : r.blockers.map((b) => BLOCKER_TEXT[b]).join(' · ')],
          ['cooldown', r.cooldownLeft ? `${r.cooldownLeft} of ${config.cooldownSteps} steps left` : `passed (${config.cooldownSteps} steps)`],
          ['rules', `${config.cellsPerResident} walkable cells each · ${config.matureNear} mature near a site · ${config.minSpacing} from a nest · < ${config.maxCrowd} nests in ${config.crowdRadius} · warmth ≥ ${config.minWarmth}`],
          ...(r.scored
            ? ([
                ['sites', `${r.sites.length} · ${r.sites.filter((s) => !s.missing).length} valid · ${r.byHome.map((h) => `${h.name.replace('the ', '')} ${h.valid}/${h.sites}`).join(' · ')}`],
                ['failing first', Object.entries(r.failing).map(([k, n]) => `${SITE_CHECK_NAMES[k as keyof typeof SITE_CHECK_NAMES].toLowerCase()} ${n}`).join(' · ') || 'none'],
                ['best', best ? `${best.home === 0 ? 'west' : best.home === 1 ? 'east' : `home ${best.home}`} · score ${f2(best.score)} = ${best.parts.map((p) => `${p.label.toLowerCase()} ${f2(p.value)}`).join(' + ')}` : 'none'],
                ['its green', best ? `${best.regionSize} cells · holds ${best.regionCap} · ${best.regionResidents} live there · ${best.habitat.mature} mature cells near · nearest nest ${f2(best.nearest)}` : '—'],
                ['look took', `${r.ms.toFixed(1)} ms, at a graph rebuild`],
              ] as [string, string][])
            : ([['sites', 'not scored while a world-wide rule says no — turn on Settlement sites to see them']] as [string, string][])),
        ]}
      />
    </>
  )
}

function Section({ title, badge, children, open, onToggle }: { title: string; badge?: string; children: ReactNode; open: boolean; onToggle: () => void }) {
  return (
    <section className={`debug-section${open ? ' is-open' : ''}`}>
      <button type="button" className="debug-section-head" aria-expanded={open} onClick={onToggle}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> {title}
        {badge && <span className="debug-section-badge">{badge}</span>}
      </button>
      {open && <div className="debug-section-body">{children}</div>}
    </section>
  )
}

function Legend({ items }: { items: [string, string][] }) {
  return (
    <p className="debug-legend">
      {items.map(([c, t]) => (
        <span key={t}>
          <i style={{ background: c }} />
          {t}
        </span>
      ))}
    </p>
  )
}

/** ◀ n / N ▶ over a list, for the inspectors. */
function Stepper({ index, of, onStep, label }: { index: number; of: number; onStep: (d: number) => void; label: string }) {
  return (
    <div className="debug-stepper">
      <button type="button" onClick={() => onStep(-1)} disabled={of < 1} aria-label={`Previous ${label}`}>
        ◀
      </button>
      <span>
        {label} {of ? index + 1 : 0} / {of}
      </span>
      <button type="button" onClick={() => onStep(1)} disabled={of < 1} aria-label={`Next ${label}`}>
        ▶
      </button>
    </div>
  )
}

function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="debug-kv">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

type SectionId = 'site' | 'buildings' | 'vegetation' | 'living' | 'inhabitants' | 'environment' | 'variation' | 'simulation' | 'presentation'

export function DebugPanel({ value, onChange, suitabilityFor, step, start, placed, actions }: { value: DebugOptions; onChange: (v: DebugOptions) => void; suitabilityFor: string; step: number; start?: StartInfo; placed?: number; actions?: DebugActions }) {
  const [open, setOpen] = useState(false)
  const [sections, setSections] = useState<Record<SectionId, boolean>>({ site: false, buildings: false, vegetation: true, living: false, inhabitants: false, environment: false, variation: false, simulation: true, presentation: false })
  const [readout, setReadout] = useState<DebugReadout | null>(null)
  const [filter, setFilter] = useState<Set<DebugEventKind>>(() => new Set(EVENT_KINDS.map((k) => k.kind)))
  const [cand, setCand] = useState(-1)
  const set = (patch: Partial<DebugOptions>) => onChange({ ...value, ...patch })
  const toggle = (s: SectionId) => setSections((x) => ({ ...x, [s]: !x[s] }))
  // The inspectors' data: read a few times a second while the panel is open.
  useEffect(() => {
    if (!open || !actions) return
    const read = () => setReadout(actions.readout())
    read()
    const id = window.setInterval(read, 250)
    return () => window.clearInterval(id)
  }, [open, actions, value])
  const on = OVERLAY_KEYS.filter((k) => value[k]).length + (value.siteField !== 'off' ? 1 : 0) + (value.placement !== 'off' ? 1 : 0) + (['terrainWire', 'elevation', 'siteLines', 'siteBounds'] as const).filter((k) => value[k]).length
  const row = (r: Row) => (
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
  const count = (rows: Row[]) => {
    const n = rows.filter((r) => value[r.key]).length
    return n ? `${n} on` : undefined
  }
  const select = (kind: 'tip' | 'structure' | 'inhabitant', d: number) => {
    const sel = value.select
    if (kind === 'tip') {
      const n = sel?.kind === 'tip' && readout?.tip ? readout.tip.index + d : 0
      return set({ select: { kind: 'tip', n: Math.max(0, (n + (readout?.tips ?? 1)) % Math.max(1, readout?.tips ?? 1)) } })
    }
    const list = kind === 'structure' ? (readout?.living ?? []) : (readout?.agents ?? [])
    if (!list.length) return
    const cur = sel?.kind === kind ? list.findIndex((x) => x.id === sel.id) : -1
    const next = list[(cur + d + list.length) % list.length]
    set({ select: kind === 'structure' ? { kind: 'structure', id: next.id } : { kind: 'inhabitant', id: next.id } })
  }
  const plan = start?.plan ?? null
  const showCandidate = (k: number) => {
    setCand(k)
    const c = plan?.candidates[k]
    if (!c) return set({ ghost: null })
    const chosen = plan?.chosen?.index === c.index
    set({ ghost: { cells: c.cells, colour: chosen ? REVIEW_COLOURS.selected : c.failures.length ? REVIEW_COLOURS.refused : REVIEW_COLOURS.valid, label: `candidate ${k + 1} · ${VARIANTS[c.variant].title} · ${c.failures.length ? `refused: ${c.failures.map((f) => CHECK_TEXT[f].toLowerCase()).join('; ')}` : chosen ? 'chosen' : 'passed'} · score ${c.scores.total.toFixed(2)}` } })
  }
  const all = (on: boolean) => {
    const patch: Partial<DebugOptions> = Object.fromEntries(OVERLAY_KEYS.map((k) => [k, on && ['nodes', 'mutations', 'skeleton', 'navGraph', 'inhabitants', 'layout'].includes(k)])) as Partial<DebugOptions>
    set({ ...patch, terrainWire: false, elevation: false, siteLines: on, siteBounds: false, siteField: 'off', placement: 'off', ghost: null, hidden: false })
  }
  const t = readout?.tip
  const st = readout?.structure
  const inh = readout?.inhabitant
  return (
    <div className={`debug-panel${open ? ' is-open' : ''}`}>
      <button type="button" className="debug-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span> Debug
        {(on > 0 || value.paused || value.timeScale !== 1 || value.hidden) && (
          <span className="debug-badge">
            {[on ? `${on} on` : '', value.hidden ? 'hidden' : '', value.paused ? 'paused' : '', value.timeScale !== 1 ? `${value.timeScale}×` : ''].filter(Boolean).join(' · ')}
          </span>
        )}
      </button>
      {open && (
        <div className="debug-body">
          {/* ---- Site generation ---- */}
          <Section title="Site generation" badge={count(SITE)} open={sections.site} onToggle={() => toggle('site')}>
            {SITE.map(row)}
            <label className="debug-select">
              <span>Field</span>
              <select value={value.siteField} onChange={(e) => set({ siteField: e.target.value as SiteField })}>
                <option value="off">off</option>
                <option value="forest">forest density</option>
                <option value="moisture">ground moisture</option>
                <option value="fertility">fertility</option>
              </select>
            </label>
            <label className="debug-select" title="Candidates for one kind of placement, from the land’s own scatter run again with a recorder: the same seeded draws, so what’s kept is what the scene shows.">
              <span>Placement</span>
              <select value={value.placement} onChange={(e) => set({ placement: e.target.value as SitePlacement })}>
                <option value="off">off</option>
                <option value="trees">trees (groves)</option>
                <option value="shrub">shrubs (jittered grid, spacing)</option>
                <option value="rock">rocks</option>
                <option value="flower">flowers</option>
              </select>
            </label>
            {value.placement !== 'off' && readout?.placement && (
              <p className="debug-legend">
                {(Object.entries(readout.placement.counts) as [PlacementVerdict, number][])
                  .sort((a, b) => b[1] - a[1])
                  .map(([v, n]) => (
                    <span key={v}>
                      <i style={{ background: VERDICT_COLOURS[v] }} />
                      {VERDICT_NAMES[v]} {n.toLocaleString()}
                    </span>
                  ))}
              </p>
            )}
            <p className="debug-subhead">Layers</p>
            <div className="debug-chips">
              {LAYERS.map((l) => (
                <button key={l.key} type="button" aria-pressed={value.layers[l.key]} onClick={() => set({ layers: { ...value.layers, [l.key]: !value.layers[l.key] } })}>
                  {l.label}
                </button>
              ))}
            </div>
            <div className="debug-sim">
              <button type="button" onClick={() => set({ layers: { terrain: true, water: false, paths: false, trees: false, ground: false } })} title="The terrain alone: then reveal the rest in order">
                Terrain only
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = LAYERS.find((l) => !value.layers[l.key])
                  if (next) set({ layers: { ...value.layers, [next.key]: true } })
                }}
                disabled={LAYERS.every((l) => value.layers[l.key])}
              >
                Reveal next
              </button>
            </div>
            {actions && (
              <label className="debug-select">
                <span>Density</span>
                <select value={actions.density} onChange={(e) => actions.setLand({ density: e.target.value as Density })}>
                  {DENSITIES.map((d) => (
                    <option key={d} value={d}>
                      {DENSITY_NAMES[d]}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </Section>

          {/* ---- Buildings ---- */}
          <Section title="Buildings" badge={count(BUILDINGS)} open={sections.buildings} onToggle={() => toggle('buildings')}>
            {BUILDINGS.map(row)}
            {value.roofRules && <Legend items={Object.entries(ROOF_COLOURS).map(([k, c]) => [c, k])} />}
            {value.surfaceKinds && <Legend items={([0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as SurfaceKind[]).map((k) => [SURFACE_COLOURS[k], SURFACE_NAMES[k]])} />}
            {start && <StartSummary start={start} />}
            {plan && (
              <>
                <p className="debug-subhead">Guided Start candidates</p>
                <Stepper index={cand} of={plan.candidates.length} label="candidate" onStep={(d) => showCandidate((cand + d + plan.candidates.length) % plan.candidates.length)} />
                {cand >= 0 && plan.candidates[cand] && (
                  <KV
                    rows={[
                      ['variant', VARIANTS[plan.candidates[cand].variant].title],
                      ['verdict', plan.chosen?.index === plan.candidates[cand].index ? 'chosen' : plan.candidates[cand].failures.length ? plan.candidates[cand].failures.map((f) => CHECK_TEXT[f]).join('; ') : 'passed, scored lower'],
                      ['checked', plan.candidates[cand].deep ? 'on the grid and on a built world' : 'on the grid'],
                      ['scores', `comp ${f2(plan.candidates[cand].scores.composition)} · growth ${f2(plan.candidates[cand].scores.growth)} · homes ${f2(plan.candidates[cand].scores.habitability)} · flex ${f2(plan.candidates[cand].scores.flexibility)} → ${f2(plan.candidates[cand].scores.total)}`],
                    ]}
                  />
                )}
                {cand >= 0 && (
                  <button type="button" className="debug-link" onClick={() => showCandidate(-1)}>
                    Hide candidate
                  </button>
                )}
              </>
            )}
          </Section>

          {/* ---- Vegetation ---- */}
          <Section title="Vegetation" badge={count(VEGETATION)} open={sections.vegetation} onToggle={() => toggle('vegetation')}>
            {VEGETATION.map(row)}
            {value.suitability && <p className="debug-note">Suitability shown for the {suitabilityFor}.</p>}
            <p className="debug-subhead">Plant inspector</p>
            <Stepper index={t?.index ?? -1} of={readout?.tips ?? 0} label="tip" onStep={(d) => select('tip', d)} />
            {value.select?.kind === 'tip' && !t && <p className="debug-note">No decision recorded yet: let it grow a step (Step 1 tick).</p>}
            {t && (
              <>
                <KV
                  rows={[
                    ['plant', t.plant ? `${t.species} #${t.plant.root} · ${t.plant.layers} layers grown` : `${t.species} (its parent withered: an orphan)`],
                    ['tip', `cell ${t.decision.cell} · ${t.surface}${t.ended ? ' · ended last step' : ''}`],
                    ['decision', `${t.decision.outcome}${t.decision.chance ? ` · entry chance ${f2(t.decision.chance)} (0.05 + 0.95·${f2(t.decision.bestSuit)}²)` : t.decision.best >= 0 ? ` · best suit′ ${f2(t.decision.bestSuit)} ≤ ${t.cutoff}` : ''}`],
                    ['here', `suitability ${f2(t.suitability)} · sun ${f2(t.sun)} · moisture ${f2(t.moisture)} · env ${f2(t.decision.env)}`],
                    ['rule', `vertical ${t.params.vertical} · lateral ${t.params.lateral} · straight ${t.params.straightness} · ledge ${t.params.ledge} · crowding ${t.params.crowding} · branch ${t.params.branch}`],
                    ['meets', t.sharedNear ? `${t.sharedNear} cells within 2 hold both species` : 'no other plant within 2'],
                  ]}
                />
                <table className="debug-table">
                  <thead>
                    <tr>
                      <th>n</th>
                      <th>suit′</th>
                      <th>rise</th>
                      <th>side</th>
                      <th>str</th>
                      <th>crowd</th>
                      <th>jit</th>
                      <th>score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {t.decision.candidates.map((k, i) => (
                      <tr key={i} className={k.refused ? 'is-refused' : k.cell === t.decision.best ? 'is-best' : k.cell === t.decision.second ? 'is-second' : ''}>
                        <td>{i + 1}</td>
                        {k.refused ? (
                          <td colSpan={7}>{k.refused}</td>
                        ) : (
                          <>
                            <td>{f2(k.suit)}</td>
                            <td>{f2(k.terms.rise)}</td>
                            <td>{f2(k.terms.lateral)}</td>
                            <td>{f2(k.terms.straight)}</td>
                            <td>{f2(-k.terms.crowding)}</td>
                            <td>{f2(k.terms.jitter)}</td>
                            <td>{f2(k.score)}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="debug-note">score = 1.4·suit′ + rise + side + straight + ledge − crowding − diagonal + jitter. Enter if suit′ &gt; 0.1, with chance 0.05 + 0.95·suit′².</p>
              </>
            )}
          </Section>

          {/* ---- Living architecture ---- */}
          <Section title="Living architecture" badge={count(LIVING)} open={sections.living} onToggle={() => toggle('living')}>
            {LIVING.map(row)}
            <p className="debug-note">
              Rules: {NODE_RULES.NEED['climber+spreader']} Climber + Spreader cells, or {NODE_RULES.NEED['climber+layered']} layered, within {NODE_RULES.NODE_RADIUS}; {NODE_RULES.MIN_AGE} steps old; {NODE_RULES.MIN_HEIGHT} up; {NODE_RULES.SPACING} from any structure. Looked for every 10 steps.
            </p>
            <p className="debug-subhead">Structure inspector</p>
            <Stepper index={st?.index ?? -1} of={readout?.living.length ?? 0} label="structure" onStep={(d) => select('structure', d)} />
            {st && (
              <>
                <KV
                  rows={[
                    ['structure', `#${st.living.id} ${st.title} · ${st.combo}`],
                    ['stage', `${st.stage} · ${st.age} steps since its node`],
                    ['rule', st.formation?.wall ? `${st.formation.wall.count}/${st.formation.wall.need} cells within ${NODE_RULES.NODE_RADIUS} · age ${Math.round(st.formation.wall.age)}/${st.formation.wall.minAge} · ${f2(st.formation.wall.height)} up · nearest structure ${Number.isFinite(st.formation.wall.nearest) ? f2(st.formation.wall.nearest) : 'none'}` : st.formation?.curtain ? `curtain of ${st.formation.curtain.strands} strands on a ${st.formation.curtain.edge} edge ${f2(st.formation.curtain.height)} up · over ${st.formation.curtain.climber} Climber, ${st.formation.curtain.spreaderAbove} Spreader along its top, ${st.formation.curtain.layered} layered · ${st.formation.curtain.landed} strands landed` : 'formed before this visit (evidence is kept only for nodes formed while Play is open)'],
                    ['form', st.living.ends.to ? `reached another building: anchored at block ${st.living.ends.from.join(',')} and ${st.living.ends.to.join(',')}` : `nothing in reach: anchored at block ${st.living.ends.from.join(',')} only`],
                    ['geometry', `${st.members.decks} decks (${st.members.deckSamples} samples) · ${st.members.frame} frame curves · ${st.members.roots} roots/trunks · ${st.members.cables} cables · bounds ${st.bounds.size.join(' × ')}`],
                    ['walkable', st.living.matured ? `${st.walkable} cells; their region reaches ${st.joins} building${st.joins === 1 ? '' : 's'}` : 'not yet: its surfaces join the building when it matures'],
                  ]}
                />
                <button type="button" className="debug-link" onClick={() => actions?.view('close')}>
                  Frame it
                </button>
              </>
            )}
          </Section>

          {/* ---- Inhabitants ---- */}
          <Section title="Inhabitants" badge={count(INHABITANTS)} open={sections.inhabitants} onToggle={() => toggle('inhabitants')}>
            {INHABITANTS.map(row)}
            {readout?.nav && (
              <p className="debug-note">
                Graph: {readout.nav.walkable.toLocaleString()} walkable cells in {readout.nav.regions} regions; {readout.nav.major.length} of 20+ cells. The widest reaches {readout.nav.span} building{readout.nav.span === 1 ? '' : 's'}.
              </p>
            )}
            {readout?.settlement && readout.settlementConfig && <Settlement r={readout.settlement} config={readout.settlementConfig} />}
            <p className="debug-subhead">Inhabitant inspector</p>
            <Stepper index={inh?.index ?? -1} of={readout?.agents.length ?? 0} label="inhabitant" onStep={(d) => select('inhabitant', d)} />
            {inh && (
              <>
                <KV
                  rows={[
                    ['state', inh.agent.life === 'awake' ? `${inh.state}${inh.previous ? ` (was ${inh.previous})` : ''}` : inh.life],
                    ['why', inh.why],
                    ['goal', inh.goal ? `${inh.goal} — ${inh.reason}` : '—'],
                    ['route', inh.pathCells ? `${inh.pathCells} cells of A* route to go` : 'none'],
                    ['region', inh.region ? `${inh.region.size} cells · reaches ${inh.region.masses} building${inh.region.masses === 1 ? '' : 's'}` : 'off the graph'],
                    ['body', `radius ${f2(inh.body.radius)} · height ${f2(inh.body.height)} · headroom ${inh.fits === null ? '–' : inh.fits ? 'fits' : 'blocked'}`],
                    ['weighed', inh.options.length ? inh.options.map((o) => `${o.goal} ${f2(o.score)}`).join(' · ') : '—'],
                  ]}
                />
                <ol className="debug-log">
                  {inh.log.map((l, i) => (
                    <li key={i}>
                      <span>{l.at.toFixed(1)}s</span> {l.text}
                    </li>
                  ))}
                </ol>
                <button type="button" className="debug-link" onClick={() => actions?.view('close')}>
                  Frame it
                </button>
              </>
            )}
          </Section>

          {/* ---- Environment ---- */}
          <Section title="Environment" badge={count(ENV)} open={sections.environment} onToggle={() => toggle('environment')}>
            {ENV.map(row)}
            {readout && (
              <KV
                rows={[
                  ['rain', `${f2(readout.env.rain)} → moisture → suitability`],
                  ['sun', `azimuth ${Math.round(readout.env.sunAzimuth)}° · elevation ${readout.env.sunElevation}° → sunlight → suitability`],
                  ['warmth', `${f2(readout.env.warmth)} → each tip idles a step with p ${f2(1 - readout.env.warmth)}`],
                ]}
              />
            )}
            <p className="debug-note">The seasons set these three. Rain lines, snow, leaves and the sky are drawn from them and feed nothing back.</p>
          </Section>

          {/* ---- Generation & variation ---- */}
          {actions && start && (
            <Section title="Generation & variation" open={sections.variation} onToggle={() => toggle('variation')}>
              <Variation start={start} actions={actions} />
            </Section>
          )}

          {/* ---- Simulation ---- */}
          <Section title="Simulation" open={sections.simulation} onToggle={() => toggle('simulation')}>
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
            <label className="debug-row" title="Keeps a short history: worlds made, growth decisions (while paused), the species meeting, nodes formed, structures matured, navigation joined, state changes.">
              <input type="checkbox" checked={value.events} onChange={(e) => set({ events: e.target.checked })} />
              <span>Record history</span>
            </label>
            {value.events && (
              <>
                <div className="debug-chips">
                  {EVENT_KINDS.map((k) => (
                    <button
                      key={k.kind}
                      type="button"
                      aria-pressed={filter.has(k.kind)}
                      onClick={() =>
                        setFilter((f) => {
                          const n = new Set(f)
                          if (n.has(k.kind)) n.delete(k.kind)
                          else n.add(k.kind)
                          return n
                        })
                      }
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
                <ol className="debug-events">
                  {(readout?.events ?? [])
                    .filter((e) => filter.has(e.kind))
                    .slice(-40)
                    .reverse()
                    .map((e) => (
                      <li key={e.n} className={`is-${e.kind}`}>
                        <button type="button" disabled={!e.ref} onClick={() => e.ref && set({ select: e.ref.kind === 'tip' ? { kind: 'tip', n: 0 } : e.ref })}>
                          <span>{e.step}</span> {e.text}
                        </button>
                      </li>
                    ))}
                </ol>
              </>
            )}
          </Section>

          {/* ---- Presentation ---- */}
          {actions && (
            <Section title="Presentation" open={sections.presentation} onToggle={() => toggle('presentation')}>
              <p className="debug-subhead">Camera</p>
              <div className="debug-sim">
                <button type="button" onClick={() => actions.view('top')}>
                  Top
                </button>
                <button type="button" onClick={() => actions.view('iso')}>
                  Isometric
                </button>
                <button type="button" onClick={() => actions.view('close')} disabled={!value.select} title="Frames the selected tip, structure or inhabitant">
                  Close-up
                </button>
                <button type="button" onClick={() => actions.view('site')}>
                  Whole site
                </button>
                <button type="button" onClick={() => actions.view('opening')}>
                  Opening
                </button>
              </div>
              <div className="debug-sim">
                {[0, 1, 2].map((k) => (
                  <span key={k} className="debug-pose">
                    <button type="button" onClick={() => actions.savePose(k)} title="Save this camera">
                      Save {k + 1}
                    </button>
                    <button type="button" onClick={() => actions.restorePose(k)} disabled={!actions.poses[k]} title="Back to the saved camera">
                      ↺
                    </button>
                  </span>
                ))}
              </div>
              <p className="debug-subhead">Recording</p>
              <label className="debug-row">
                <input type="checkbox" checked={actions.recording.hideUI} onChange={(e) => actions.setRecording({ ...actions.recording, hideUI: e.target.checked })} />
                <span>Hide game UI</span>
              </label>
              <label className="debug-row" title="The panel hides; the overlays stay. ` (backquote) brings it back.">
                <input type="checkbox" checked={actions.recording.hidePanel} onChange={(e) => actions.setRecording({ ...actions.recording, hidePanel: e.target.checked })} />
                <span>Hide this panel (` to show)</span>
              </label>
              <label className="debug-row" title="Every overlay hidden at once, its settings kept: for cinematic footage.">
                <input type="checkbox" checked={value.hidden} onChange={(e) => set({ hidden: e.target.checked })} />
                <span>Hide all overlays</span>
              </label>
              <div className="debug-sim">
                <button type="button" onClick={() => all(true)} title="The overview set: growth nodes, mutation points, skeleton, navigation graph, inhabitants, layout, stream & paths">
                  Overlays on
                </button>
                <button type="button" onClick={() => all(false)}>
                  All off
                </button>
              </div>
              <p className="debug-subhead">Demonstration presets</p>
              <p className="debug-note">Each loads a temporary world from fixed seeds — never over a saved one. Load it again to reset for another take.</p>
              <ol className="debug-presets">
                {PRESETS.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => actions.preset(p.id)} title={p.what}>
                      {p.title}
                    </button>
                    {p.id === 'guided' && (
                      <span className="debug-pose">
                        <button type="button" onClick={() => actions.nextLayout(-1)} title="The layout seed one back: same world, land and camera">
                          ◀
                        </button>
                        <button type="button" onClick={() => actions.nextLayout(1)} title="The next layout seed: same world, land and camera">
                          ▶
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </Section>
          )}
        </div>
      )}
    </div>
  )
}

/** Seeds and the parameters that shape a new world, and the worlds they make. */
function Variation({ start, actions }: { start: StartInfo; actions: DebugActions }) {
  const record = start.record
  const [world, setWorld] = useState(String(start.worldSeed))
  const [land, setLand] = useState(String(actions.landSeed))
  const [layout, setLayout] = useState(record.kind === 'guided' ? String(record.layoutSeed) : '')
  const [guided, setGuided] = useState(record.kind === 'guided')
  const [params, setParams] = useState<Partial<LayoutParams>>({})
  // The world changed under the panel (a preset, a load): the fields follow it — adjusted during render.
  const key = `${start.worldSeed}:${actions.landSeed}:${record.kind === 'guided' ? record.layoutSeed : '-'}`
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setWorld(String(start.worldSeed))
    setLand(String(actions.landSeed))
    setLayout(record.kind === 'guided' ? String(record.layoutSeed) : '')
    setGuided(record.kind === 'guided')
  }
  const num = (s: string) => Math.max(0, Math.floor(Number(s) || 0))
  const rand = () => Math.floor(Math.random() * 2 ** 31)
  const make = (w = num(world), l = num(land), y: number | null = guided ? num(layout) : null) => actions.regenerate({ world: w, land: l, layout: y, params })
  const slider = (k: 'heightVariation' | 'roofVariation' | 'density' | 'linkVariety', label: string, hint: string) => (
    <label className="debug-speed" title={hint}>
      <span>{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={params[k] ?? DEFAULT_PARAMS[k]} onChange={(e) => setParams((p) => ({ ...p, [k]: Number(e.target.value) }))} />
      <span className="debug-speed-value">{(params[k] ?? DEFAULT_PARAMS[k]).toFixed(2)}</span>
    </label>
  )
  return (
    <>
      <div className="debug-seeds">
        <label>
          <span>World</span>
          <input inputMode="numeric" value={world} onChange={(e) => setWorld(e.target.value)} title="The growth’s random numbers start from it (re-seeded with the step at every rebuild), and the residents’ natures." />
        </label>
        <label>
          <span>Land</span>
          <input inputMode="numeric" value={land} onChange={(e) => setLand(e.target.value)} title="The terrain, stream, paths, forest and scatter. Deterministic: the same seed and settings, the same land." />
        </label>
        <label>
          <span>Layout</span>
          <input inputMode="numeric" value={layout} disabled={!guided} onChange={(e) => setLayout(e.target.value)} title="Guided Start’s candidates (with the world seed). Deterministic for the same world seed, layout seed and land." />
        </label>
      </div>
      <label className="debug-row">
        <input type="checkbox" checked={guided} onChange={(e) => setGuided(e.target.checked)} />
        <span>Guided Start (else the lawn’s two blocks)</span>
      </label>
      {guided && (
        <>
          {slider('heightVariation', 'Heights', 'How far heights may vary from each archetype’s middle (Guided Start’s heightVariation).')}
          {slider('roofVariation', 'Roofs', 'How much the roofs vary (roofVariation).')}
          {slider('density', 'Massing', 'How dense the groups are (density).')}
          {slider('linkVariety', 'Links', 'How often a row has two intermediate volumes rather than one (linkVariety).')}
        </>
      )}
      <div className="debug-sim">
        <button type="button" onClick={() => make()} title="A new temporary world from these seeds and parameters: the same seeds give the same starting world">
          Generate
        </button>
        <button
          type="button"
          onClick={() => {
            const w = rand()
            const y = rand() % 100000
            setWorld(String(w))
            setLand(String(w))
            setLayout(String(y))
            make(w, w, guided ? y : null)
          }}
        >
          Randomize
        </button>
        <button type="button" onClick={() => make(start.worldSeed, actions.landSeed, record.kind === 'guided' ? record.layoutSeed : null)} title="This world’s own seeds again: back to its starting conditions, nothing planted">
          Reset world
        </button>
      </div>
      <div className="debug-sim">
        <button type="button" onClick={() => actions.setLand({ seed: num(land) })} title="Only the land: the town, plants and inhabitants are untouched (the land is scenery to them)">
          New land only
        </button>
        <button type="button" onClick={() => actions.nextLayout(1)} disabled={!guided}>
          Next layout
        </button>
      </div>
      <p className="debug-note">Deterministic: the land (seed + settings) and Guided Start (world + layout seed). The growth repeats for the same seed and the same plantings at the same steps. The inhabitants’ walks depend on frame timing, so a seed repeats their natures, not their exact steps. A new world is temporary: Save makes it a new one.</p>
      <p className="debug-note">The species’ rules and the node thresholds are constants of the model, shown in their sections, not exposed: changed live, they’d change every world.</p>
    </>
  )
}
