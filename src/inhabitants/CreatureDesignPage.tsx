import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Route } from '../routes'
import { ProjectLayout } from '../project/ProjectLayout'
import { DEFAULT_BODY } from './space'
import { measureBody, POSE_NAMES, type Pose } from './inhabitantMesh'
import { CROWN_ACCENT, CROWN_NAMES, CROWN_TYPES, DEFAULT_LOOKS, pickName, RANGES, repairLook, type Look } from './look'
import { defaultRoster, freshLook, loadLooks, newId, saveLooks, type SavedLook } from './lookStore'
import { LookViewport, type LookView } from './LookViewport'
import './looks.css'

const PAGE_POSES: Pose[] = ['idle', 'walk', 'discover', 'puzzled', 'plant', 'sleep']

/** A random but agreeable look: a coat hue, a paler belly of the same hue, a crown that isn't the coat's colour. */
function surprise(base: Look): Look {
  const hue = Math.random() * 360
  const hsl = (h: number, s: number, l: number) => {
    const a = s * Math.min(l, 1 - l)
    const f = (n: number) => {
      const k = (n + h / 30) % 12
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
    }
    return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
  }
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]
  const crown = pick(CROWN_TYPES.filter((c) => c !== 'none'))
  const r = (k: keyof typeof RANGES, lo = 0, hi = 1) => {
    const { min, max, step } = RANGES[k]
    const v = min + (max - min) * (lo + Math.random() * (hi - lo))
    return Math.round(v / step) * step
  }
  return {
    ...base,
    body: hsl(hue, 0.35 + Math.random() * 0.25, 0.5 + Math.random() * 0.12),
    belly: hsl(hue, 0.4, 0.86),
    feet: hsl(hue, 0.3, 0.32),
    crown,
    crownColor: hsl((hue + 100 + Math.random() * 60) % 360, 0.45, 0.45),
    stemColor: hsl(95, 0.3, 0.33),
    crownAccent: hsl((hue + 200) % 360, 0.7, 0.68),
    eyeSize: r('eyeSize', 0.2, 0.6),
    eyeSpacing: r('eyeSpacing', 0.25, 0.75),
    eyeHeight: r('eyeHeight', 0.3, 0.75),
    crownSize: r('crownSize', 0.25, 0.6),
  }
}

function Slider({ label, value, range, format, onChange }: { label: string; value: number; range: { min: number; max: number; step: number }; format: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="looks-slider">
      <span className="looks-slider-head">
        <span>{label}</span>
        <output>{format(value)}</output>
      </span>
      <input type="range" min={range.min} max={range.max} step={range.step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="looks-swatch">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{label}</span>
    </label>
  )
}

function Group({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="looks-group">
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  )
}

export function CreatureDesignPage({ navigate }: { navigate: (route: Route) => void }) {
  const [items, setItems] = useState<SavedLook[]>(() => {
    const saved = loadLooks()
    return saved.length ? saved : defaultRoster()
  })
  const [selected, setSelected] = useState(0)
  const [view, setView] = useState<LookView>('close')
  const [pose, setPose] = useState<Pose>('idle')
  const [note, setNote] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  // Whether this browser keeps them at all (a private window may not): tried once, on the first set.
  const [stored] = useState(() => saveLooks(items))
  useEffect(() => void saveLooks(items), [items])

  const index = Math.min(selected, items.length - 1)
  const look = items[index].look
  const looks = useMemo(() => items.map((i) => i.look), [items])

  const update = useCallback(
    (patch: Partial<Look>) => setItems((xs) => xs.map((x, k) => (k === index ? { ...x, look: { ...x.look, ...patch } } : x))),
    [index],
  )
  const say = (text: string) => {
    setNote(text)
    window.setTimeout(() => setNote((n) => (n === text ? null : n)), 2600)
  }

  // Its size as the game measures it (inhabitantMesh.ts' bodyFor): the room space.ts keeps around a creature wearing it.
  const size = useMemo(() => measureBody(look), [look])
  const taller = size.height - DEFAULT_BODY.height

  const add = (from: Look) => {
    setItems((xs) => [...xs, { id: newId(), look: from, inGame: true }])
    setSelected(items.length)
  }
  const names = items.map((x) => x.look.name)
  const resetAll = () => {
    const custom = items.length - DEFAULT_LOOKS.length
    const ask = `Reset to the four default creatures? ${custom > 0 ? `This removes ${custom} other design${custom === 1 ? '' : 's'} and undoes` : 'This undoes'} every change made here. Export any you want to keep first.`
    if (!window.confirm(ask)) return
    setItems(defaultRoster())
    setSelected(0)
    say('Back to the four defaults.')
  }
  const remove = () => {
    if (items.length <= 1) return
    setItems((xs) => xs.filter((_, k) => k !== index))
    setSelected(Math.max(0, index - 1))
  }
  const exportOne = () => {
    const blob = new Blob([JSON.stringify(look, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${look.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'creature'}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importFile = async (f: File) => {
    try {
      const raw = JSON.parse(await f.text())
      const list = Array.isArray(raw) ? raw : [raw]
      const added = list.map((r) => ({ id: newId(), look: repairLook(r), inGame: true }))
      setItems((xs) => [...xs, ...added])
      setSelected(items.length)
      say(`Added ${added.length === 1 ? added[0].look.name : `${added.length} creatures`}.`)
    } catch {
      say('That file isn’t a creature.')
    }
  }

  const fmt = { times: (v: number) => `${v.toFixed(2)}×`, units: (v: number) => v.toFixed(3), pct: (v: number) => `${Math.round(v * 100)}%` }
  const accent = CROWN_ACCENT[look.crown]
  const cast = items.filter((x) => x.inGame)
  // Two homes, two residents each (homes.ts' PER_HOME).
  const castLine = cast.length
    ? `New worlds: ${cast.length === 1 ? `all four inhabitants as ${cast[0].look.name}` : cast.length <= 4 ? `${cast.length} designs among the four inhabitants` : `four of these ${cast.length} designs, chosen by the world`}.`
    : 'None in the game: new worlds use the game’s original four coats.'

  return (
    <ProjectLayout
      wide
      title="Creature Design"
      lede={
        <>
          <p className="project-tagline">Design the little ones</p>
          <p>
            Change how Wildform’s inhabitants look — their coat, their eyes, what grows from their heads — on the very model
            the game draws. Start from one of the four defaults or make a new creature. The ones marked <em>In the game</em> are who
            lives in your next new world.
          </p>
        </>
      }
    >
      <section className="project-section looks" aria-label="Creature designer">
        <div className="looks-stage">
          <LookViewport looks={looks} selected={index} view={view} pose={pose} onSelect={setSelected} />
          <div className="looks-stage-bar">
            <div className="looks-seg" role="radiogroup" aria-label="View">
              {(['close', 'lineup'] as LookView[]).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={view === v} className={view === v ? 'is-active' : ''} onClick={() => setView(v)}>
                  {v === 'close' ? 'Close up' : 'Lineup'}
                </button>
              ))}
            </div>
            <div className="looks-seg" role="radiogroup" aria-label="Pose">
              {PAGE_POSES.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={pose === p} className={pose === p ? 'is-active' : ''} onClick={() => setPose(p)}>
                  {POSE_NAMES[p]}
                </button>
              ))}
            </div>
          </div>
          <p className="looks-measure">
            {size.height.toFixed(2)} tall · {(size.radius * 2).toFixed(2)} wide, crown included: the room the game keeps around it
            {Math.abs(taller) > 0.02 && <> ({taller > 0 ? `${taller.toFixed(2)} taller` : `${(-taller).toFixed(2)} shorter`} than the original coats’ {DEFAULT_BODY.height.toFixed(2)})</>}
          </p>
        </div>

        <div className="looks-panel">
          <div className="looks-roster" role="listbox" aria-label="Creatures">
            {items.map((it, k) => (
              <button key={it.id} type="button" role="option" aria-selected={k === index} className={`looks-chip${k === index ? ' is-active' : ''}`} onClick={() => setSelected(k)}>
                <span className="looks-dot" style={{ background: it.look.body }} />
                {it.look.name}
                {!it.inGame && <span className="looks-off" title="Not in the game">·off</span>}
              </button>
            ))}
            <button type="button" className="looks-chip is-add" onClick={() => add({ ...look, name: pickName(names) })} title="A copy of this creature to change, under a new name">
              + Copy
            </button>
            <button type="button" className="looks-chip is-add" onClick={() => add(freshLook(items.length, names))}>
              + New
            </button>
          </div>

          <label className="looks-ingame">
            <input type="checkbox" checked={items[index].inGame} onChange={(e) => setItems((xs) => xs.map((x, k) => (k === index ? { ...x, inGame: e.target.checked } : x)))} />
            <span>
              <strong>In the game</strong> — new worlds’ inhabitants may wear this design
            </span>
          </label>
          <p className="looks-cast">{castLine}</p>

          <label className="looks-name">
            <span>Name</span>
            <input value={look.name} maxLength={32} onChange={(e) => update({ name: e.target.value })} />
          </label>

          <Group title="Colours">
            <div className="looks-swatches">
              <Swatch label="Coat" value={look.body} onChange={(v) => update({ body: v })} />
              <Swatch label="Belly" value={look.belly} onChange={(v) => update({ belly: v })} />
              <Swatch label="Feet" value={look.feet} onChange={(v) => update({ feet: v })} />
              <Swatch label="Eyes" value={look.eyes} onChange={(v) => update({ eyes: v })} />
              <Swatch label="Cheeks" value={look.cheeks} onChange={(v) => update({ cheeks: v })} />
            </div>
            <Slider label="Blush" value={look.cheekOpacity} range={RANGES.cheekOpacity} format={fmt.pct} onChange={(v) => update({ cheekOpacity: v })} />
          </Group>

          <Group title="Eyes">
            <Slider label="Size" value={look.eyeSize} range={RANGES.eyeSize} format={fmt.times} onChange={(v) => update({ eyeSize: v })} />
            <Slider label="Spacing" value={look.eyeSpacing} range={RANGES.eyeSpacing} format={fmt.units} onChange={(v) => update({ eyeSpacing: v })} />
            <Slider label="Height" value={look.eyeHeight} range={RANGES.eyeHeight} format={fmt.units} onChange={(v) => update({ eyeHeight: v })} />
          </Group>

          <Group title="Crown">
            <div className="looks-crowns" role="radiogroup" aria-label="Crown">
              {CROWN_TYPES.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={look.crown === c} className={look.crown === c ? 'is-active' : ''} onClick={() => update({ crown: c })}>
                  {CROWN_NAMES[c]}
                </button>
              ))}
            </div>
            {look.crown !== 'none' && (
              <>
                <Slider label="Size" value={look.crownSize} range={RANGES.crownSize} format={fmt.times} onChange={(v) => update({ crownSize: v })} />
                <div className="looks-swatches">
                  <Swatch label={look.crown === 'flower' ? 'Petals' : look.crown === 'mushroom' ? 'Cap' : 'Leaves'} value={look.crownColor} onChange={(v) => update({ crownColor: v })} />
                  {look.crown !== 'tuft' && <Swatch label="Stem" value={look.stemColor} onChange={(v) => update({ stemColor: v })} />}
                  {accent && <Swatch label={accent} value={look.crownAccent} onChange={(v) => update({ crownAccent: v })} />}
                </div>
              </>
            )}
          </Group>

          <div className="looks-start">
            <span>Start over as</span>
            {DEFAULT_LOOKS.map((c) => (
              <button key={c.name} type="button" className="looks-chip" onClick={() => update({ ...c, name: look.name })} title={`The default ${c.name}, keeping this name`}>
                <span className="looks-dot" style={{ background: c.body }} />
                {c.name}
              </button>
            ))}
          </div>

          <div className="looks-actions">
            <button type="button" className="project-button" onClick={() => update(surprise(look))}>
              Surprise me
            </button>
            <button type="button" className="project-button" onClick={exportOne}>
              Export
            </button>
            <button type="button" className="project-button" onClick={() => fileRef.current?.click()}>
              Import
            </button>
            <button type="button" className="project-button" onClick={remove} disabled={items.length <= 1}>
              Delete
            </button>
            <button type="button" className="project-button" onClick={resetAll} title="The four default creatures, as a first visit starts">
              Reset to defaults
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importFile(f)
                e.target.value = ''
              }}
            />
          </div>
          <p className="looks-note" aria-live="polite">
            {note ?? (stored ? 'Saved in this browser.' : 'This browser won’t keep them — export to keep a creature.')}
          </p>
        </div>
      </section>

      <section className="project-section studio-note">
        <h2>What changes, and what doesn’t</h2>
        <p>
          This is the game’s own model (<code>inhabitantMesh.ts</code>), worn with a different look: colours, where the eyes
          sit and how big they are, and what grows from the head. The body’s shape, the animations and how a creature
          behaves are the same for every design. Each new world in Play (and the Lab) dresses its inhabitants in the designs
          marked <em>In the game</em>, shuffled by the world’s seed; the world keeps their looks when it is saved, so changing
          a design later never changes a world already made. Worlds made before designs keep the four coats.
        </p>
        <p>
          The room the game keeps around a body — so two don’t stand inside each other or in a wall — is measured from each
          design, crown included, so a tall crown is kept clear of overhangs. Where a creature may rest or shelter still
          asks for the default body’s headroom; the line under the view says how this design compares.
        </p>
        <div className="project-actions">
          <button type="button" className="project-button" onClick={() => navigate({ section: 'project', page: 'inhabitants' })}>
            The Inhabitants studio
          </button>
          <button type="button" className="project-button is-primary" onClick={() => navigate({ section: 'project', page: 'play' })}>
            Play
          </button>
        </div>
      </section>
    </ProjectLayout>
  )
}
