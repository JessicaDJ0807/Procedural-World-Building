import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Route } from '../routes'
import { ProjectLayout } from '../project/ProjectLayout'
import { DEFAULT_BODY } from './space'
import { measureBody, POSE_NAMES, type Pose } from './inhabitantMesh'
import { DEFAULT_LOOKS, pickName, repairLook, surpriseLook, type Look } from './look'
import { LookControls } from './LookControls'
import { defaultRoster, freshLook, loadLooks, newId, saveLooks, type SavedLook } from './lookStore'
import { LookViewport, type LookView } from './LookViewport'
import './looks.css'

const PAGE_POSES: Pose[] = ['idle', 'walk', 'discover', 'puzzled', 'plant', 'sleep']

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
  const isOriginal = items[index].original !== undefined
  const remove = () => {
    if (items.length <= 1 || items[index].original !== undefined) return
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

  const originals = items.filter((x) => x.original !== undefined).map((x) => x.look.name)
  const extra = items.filter((x) => x.original === undefined && x.inGame)
  // The originals start every world (homes.ts); the other designs in the game are worn by settlers (settlement.ts).
  const castLine = `New worlds begin with ${originals.slice(0, -1).join(', ')} and ${originals[originals.length - 1]}. ${extra.length ? `Newcomers who settle wear ${extra.length === 1 ? extra[0].look.name : `these ${extra.length} designs`} first, then looks of their own.` : 'Newcomers who settle are given looks of their own.'}`

  return (
    <ProjectLayout
      wide
      title="Creature Design"
      lede={
        <>
          <p className="project-tagline">Design the little ones</p>
          <p>
            Change how Wildform’s inhabitants look — their coat, their eyes, what grows from their heads — on the very model
            the game draws. Moss, Lichen, Blossom and Bark are the originals every new world begins with; rename and restyle them
            here. Make more, and the ones marked <em>In the game</em> are worn by newcomers who come to live in your worlds.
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

          {isOriginal ? (
            <p className="looks-ingame">
              <span>
                <strong>An original resident</strong> — one of the four every new world begins with, asleep in its nest
              </span>
            </p>
          ) : (
            <label className="looks-ingame">
              <input type="checkbox" checked={items[index].inGame} onChange={(e) => setItems((xs) => xs.map((x, k) => (k === index ? { ...x, inGame: e.target.checked } : x)))} />
              <span>
                <strong>In the game</strong> — a newcomer settling in a world may wear this design
              </span>
            </label>
          )}
          <p className="looks-cast">{castLine}</p>

          <label className="looks-name">
            <span>Name</span>
            <input value={look.name} maxLength={32} onChange={(e) => update({ name: e.target.value })} />
          </label>

          <LookControls look={look} update={update} />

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
            <button type="button" className="project-button" onClick={() => update(surpriseLook(look))}>
              Surprise me
            </button>
            <button type="button" className="project-button" onClick={exportOne}>
              Export
            </button>
            <button type="button" className="project-button" onClick={() => fileRef.current?.click()}>
              Import
            </button>
            <button type="button" className="project-button" onClick={remove} disabled={items.length <= 1 || isOriginal} title={isOriginal ? 'An original can’t be deleted — Start over as puts it back' : undefined}>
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
          behaves are the same for every design. Each new world in Play (and the Lab) begins with the four originals as you
          have them here, two to a building, shuffled by the world’s seed. Newcomers who settle later wear your other designs
          marked <em>In the game</em> first, then looks generated from the same grammar as Surprise me. A world keeps its
          residents’ looks when it is saved, so changing a design later never changes a world already made. Worlds made
          before designs keep the four coats.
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
