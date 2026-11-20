import { useEffect, useMemo, useRef, useState } from 'react'
import { ProjectLayout } from '../project/ProjectLayout'
import type { Route } from '../routes'
import { KIND_NAMES, MATURE_AT, STAGES, type Kind } from '../build/living'
import { RECIPES, grow, hostOf, measure, type Specimen } from './specimens'
import { SpecimenViewport } from './SpecimenViewport'
import { GROWTH_COLOURS, STRUCTURE_COLOURS, type ViewMode } from './views'
import { ENTRIES } from './entries'
import './architecture.css'



const STAGE_NAMES: { key: keyof typeof STAGES; name: string }[] = [
  { key: 'node', name: 'Node' },
  { key: 'frame', name: 'Frame' },
  { key: 'surface', name: 'Surface' },
  { key: 'mature', name: 'Mature' },
  { key: 'leaves', name: 'Vegetation' },
]
const END = STAGES.leaves[1] + 40
/** Steps of formation per second of playback. */
const SPEED = 70

const f1 = (v: number) => (v / 3).toFixed(1)

/** Specimens are real Build games; each grown once (35–120 ms), then kept. */
const cache = new Map<string, Specimen>()
function specimenFor(kind: Kind, index: number): Specimen {
  const key = `${kind}:${index}`
  let s = cache.get(key)
  if (!s) cache.set(key, (s = grow(RECIPES[kind][index])))
  return s
}

/**
 * Living Architecture: an atlas of the structures Build's plants grow.
 * Every specimen is a real Build game grown until the structure forms
 * (specimens.ts); the timeline drives Build's own stages; the Growth view
 * shows the game's own plants at the step the node formed.
 */
export function ArchitecturePage({ navigate }: { navigate: (route: Route) => void }) {
  const [kindIndex, setKindIndex] = useState(0)
  const [variation, setVariation] = useState(0)
  const [mode, setMode] = useState<ViewMode>('material')
  const [age, setAge] = useState(END)
  const [playing, setPlaying] = useState(false)
  const [resetToken, setResetToken] = useState(0)
  const entry = ENTRIES[kindIndex]
  const recipes = RECIPES[entry.kind]
  const spec = useMemo(() => specimenFor(entry.kind, variation), [entry.kind, variation])
  const m = measure(spec.living)

  // Playback: advance the age in real time, stopping at the end.
  const raf = useRef(0)
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      setAge((a) => {
        const next = a + dt * SPEED
        if (next >= END) {
          setPlaying(false)
          return END
        }
        return next
      })
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [playing])

  const choose = (k: number, v = 0) => {
    setKindIndex(k)
    setVariation(v)
    setPlaying(false)
    setAge(END)
  }
  const stage = [...STAGE_NAMES].reverse().find((s) => age >= STAGES[s.key][0]) ?? STAGE_NAMES[0]
  const togglePlay = () => {
    if (!playing && age >= END) setAge(0)
    setPlaying((p) => !p)
  }

  return (
    <ProjectLayout
      wide
      title="Living Architecture"
      lede={
        <>
          <p className="project-tagline">An Atlas of Emergent Forms</p>
          <p>
            Designed through rules, shaped by growth. Each structure emerges where plant behaviors interact, taking form in
            response to its surroundings. Once formed, it becomes new ground for further growth.
          </p>
        </>
      }
    >
      <section className="project-section atlas" aria-label="Catalog">
        <nav className="atlas-index" aria-label="Structures">
          {ENTRIES.map((e, k) => (
            <button key={e.kind} type="button" className={`atlas-tab${k === kindIndex ? ' is-active' : ''}`} aria-pressed={k === kindIndex} onClick={() => choose(k)}>
              <span className="atlas-num">{String(k + 1).padStart(2, '0')}</span>
              <span className="atlas-tab-name">{e.name}</span>
              <span className="atlas-tab-recipe">{e.recipe}</span>
            </button>
          ))}
        </nav>

        <div className="atlas-stage">
          <SpecimenViewport specimen={spec} mode={mode} age={age} resetToken={resetToken} />
          <div className="atlas-plate">
            <span className="atlas-num">
              {String(kindIndex + 1).padStart(2, '0')} · {String.fromCharCode(65 + variation)}
            </span>
            <strong>{entry.name}</strong>
            <span>{recipes[variation].label}</span>
          </div>
          <div className="atlas-modes" role="radiogroup" aria-label="View">
            {(['material', 'structure', 'growth'] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={mode === v} className={mode === v ? 'is-active' : ''} onClick={() => setMode(v)}>
                {v === 'material' ? 'Material' : v === 'structure' ? 'Structure' : 'Growth'}
              </button>
            ))}
          </div>
          {mode !== 'material' && (
            <div className="atlas-legend">
              {mode === 'structure' ? (
                <>
                  <span><i style={{ background: STRUCTURE_COLOURS.deck, outline: '1px solid #c9c3b8' }} />Deck</span>
                  <span><i style={{ background: STRUCTURE_COLOURS.frame }} />Frame</span>
                  <span><i style={{ background: STRUCTURE_COLOURS.roots }} />Roots &amp; columns</span>
                  {m.cables > 0 && <span><i style={{ background: STRUCTURE_COLOURS.cables }} />Cables &amp; strands</span>}
                  {spec.context.length > 0 && <span><i style={{ background: '#d6d2cb', outline: '1px solid #b8b2a8' }} />What it hangs from</span>}
                  <span><i style={{ background: '#d6d2cb', outline: '1px solid #b8b2a8' }} />Supporting building</span>
                </>
              ) : (
                <>
                  <span><i style={{ background: GROWTH_COLOURS.climber }} />Climber</span>
                  <span><i style={{ background: GROWTH_COLOURS.spreader }} />Spreader</span>
                  {spec.growth.strands.length > 0 && <span><i style={{ background: GROWTH_COLOURS.draper }} />Draper</span>}
                  <span><i className="is-ring" style={{ borderColor: GROWTH_COLOURS.meeting }} />The meeting</span>
                  <span className="atlas-legend-note">Plants as they were at step {spec.bornAt}, when the node formed</span>
                </>
              )}
            </div>
          )}

          <div className="atlas-timeline">
            <button type="button" className="atlas-play" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play formation'}>
              {playing ? '❚❚' : '▶'}
            </button>
            <div className="atlas-track">
              <div className="atlas-bands" aria-hidden="true">
                {/* Build's stage windows overlap so one flows into the next; on the bar
                    each runs from its start to the next one's, so the names don't collide. */}
                {STAGE_NAMES.map((s, k) => {
                  const start = STAGES[s.key][0]
                  const end = k + 1 < STAGE_NAMES.length ? STAGES[STAGE_NAMES[k + 1].key][0] : STAGES[s.key][1]
                  return (
                    <span key={s.key} className={stage.key === s.key ? 'is-current' : ''} style={{ left: `${(start / END) * 100}%`, width: `${((end - start) / END) * 100}%` }} title={s.name}>
                      {end - start >= 60 ? s.name : ''}
                    </span>
                  )
                })}
                <i style={{ left: `${(MATURE_AT / END) * 100}%` }} title="Matures: shades and supports" />
              </div>
              <input
                type="range"
                min={0}
                max={END}
                step={1}
                value={age}
                aria-label="Steps after the node formed"
                onChange={(e) => {
                  setPlaying(false)
                  setAge(Number(e.target.value))
                }}
              />
            </div>
            <span className="atlas-age">
              {stage.name} · step {Math.round(age)}
            </span>
            <button type="button" onClick={() => (setPlaying(false), setAge(0))}>
              Start
            </button>
            <button type="button" onClick={() => (setPlaying(false), setAge(END))}>
              Complete
            </button>
            <button type="button" onClick={() => setResetToken((t) => t + 1)}>
              Reset view
            </button>
          </div>
        </div>

        <div className="atlas-under">
          <div className="atlas-variations" role="radiogroup" aria-label="Variations">
            {recipes.map((r, k) => (
              <button key={r.label} type="button" role="radio" aria-checked={k === variation} className={`atlas-variation${k === variation ? ' is-active' : ''}`} onClick={() => choose(kindIndex, k)}>
                <span className="atlas-num">{String.fromCharCode(65 + k)}</span>
                <span>{r.label}</span>
              </button>
            ))}
          </div>
          <p className="atlas-data">
            {m.length > 0.1 && <span>{f1(m.length)} blocks across</span>}
            {m.height >= 1.5 && <span>rises {f1(m.height)} storeys</span>}
            <span>
              {m.decks} {m.decks === 1 ? 'deck' : 'decks'}
            </span>
            <span>{m.members} frame members</span>
            <span>{m.roots} roots and braces</span>
            {m.cables > 0 && <span>{m.cables} cables and strands</span>}
            {hostOf(spec) && <span>hangs from a {KIND_NAMES[hostOf(spec)!.kind].replace('living ', '')}</span>}
            <span>node formed at step {spec.bornAt}</span>
          </p>
        </div>

        <div className="atlas-text">
          {(
            [
              ['Origin', entry.origin],
              ['Conditions', entry.conditions],
              ['Construction', entry.construction],
              ['Variation', entry.variation],
              ['Impact', entry.impact],
            ] as const
          ).map(([h, t]) => (
            <div key={h}>
              <h3>{h}</h3>
              <p>{t}</p>
            </div>
          ))}
          {entry.versus && (
            <aside className="atlas-versus">
              <h3>Versus the {entry.versus.name}</h3>
              <p>{entry.versus.text}</p>
              <button type="button" className="atlas-versus-link" onClick={() => choose(ENTRIES.findIndex((e) => e.name === entry.versus!.name))}>
                See the {entry.versus.name.toLowerCase()} →
              </button>
            </aside>
          )}
        </div>
      </section>

      <section className="project-section atlas-note" aria-labelledby="atlas-note-heading">
        <h2 id="atlas-note-heading">How these specimens were made</h2>
        <p>
          Each specimen is a real game of Wildform: a few blocks, a Climber and a Spreader planted at the foot of a wall, a world seed
          and the rain — then played, ten steps at a time, until the game formed its first structure. The structure, its timeline
          and the plants in the Growth view are that game’s own. For the Draper’s forms, a Draper is planted too, on the edge a
          player would click — or on the first structure to mature — and the game plays until that form appears; anything that
          formed before it is shown with it, ghosted in the explaining views. The recipes were found by searching layouts and seeds for runs
          where each kind forms first; nothing is modelled or forced, and if a recipe ever grows something else, the page says so
          instead of showing it.
        </p>
        <div className="project-actions">
          <button type="button" className="project-button is-primary" onClick={() => navigate({ section: 'project', page: 'play' })}>
            Grow your own
          </button>
        </div>
      </section>
    </ProjectLayout>
  )
}
