import { LIFE_NAMES, type ResidentRecord } from '../inhabitants/homes'
import { LookControls } from '../inhabitants/LookControls'
import { homeName } from './wording'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ENTRIES } from '../architecture/entries'
import { KIND_TITLES, type Kind } from '../build/living'
import { COATS, BEHAVIOR_NAMES, type Inhabitant } from '../inhabitants/agent'
import type { Look } from '../inhabitants/look'
import type { JournalWorld, Postcard, WorldEvent } from './model'
import { SEASON_NAMES } from './model'
import { TEMPER_TEXT, nameFor, temperOf, type Temper } from './names'
import { cardFonts, composeCard, decode, download, fileName, toBlob } from './postcard'
import { deletePostcard, eventsOf, imagesOf, listWorlds, postcardsOf, updatePostcard, usage } from './store'
import { formationLine, memoryLine, worldLine } from './wording'

type Section = 'postcards' | 'inhabitants' | 'architecture'

/**
 * The World Journal: one book with three sections — the postcards a player has
 * kept, the inhabitants' memories, and the living architecture discovered —
 * all from the same records (model.ts), for the world being played or any
 * other this device has kept a journal for. Device-local: nothing here is
 * synchronised.
 */
/** A moment the game offered and the player let wait: kept for this visit only, to keep now or let go. */
export type WaitingMoment = { id: string; title: string; when: string; photo: Blob }

export function Journal({ world, worldName, seed, agents, residents = [], onEditResident, onClose, onChanged, waiting = [], onKeepWaiting, onLetGo }: {
  /** The world being played: its journal key, name and seed (inhabitants' names). */
  world: string
  worldName: string
  seed: number
  /** Its inhabitants now, for names, natures and what they are doing. */
  agents: Inhabitant[]
  /** Its residents as the world keeps them (homes.ts): names, origins, arrivals, looks. */
  residents?: ResidentRecord[]
  /** A resident renamed or restyled in the book: the world changes with it. */
  onEditResident?: (id: number, patch: { name?: string; look?: Look }) => void
  onClose: () => void
  /** A postcard was edited or deleted. */
  onChanged?: () => void
  /** Moments of this world waiting to be kept, newest last; Keep opens the postcard editor. */
  waiting?: WaitingMoment[]
  onKeepWaiting?: (id: string) => void
  onLetGo?: (id: string) => void
}) {
  const [section, setSection] = useState<Section>('postcards')
  const [shown, setShown] = useState(world)
  const [worlds, setWorlds] = useState<JournalWorld[]>([])
  const [events, setEvents] = useState<WorldEvent[]>([])
  const [cards, setCards] = useState<Postcard[]>([])
  const [error, setError] = useState<string | null>(null)
  const [open, setOpen] = useState<Postcard | null>(null)
  const [reload, setReload] = useState(0)
  const [space, setSpace] = useState<string | null>(null)
  const current = shown === world

  useEffect(() => {
    let live = true
    Promise.all([listWorlds(), eventsOf(shown), postcardsOf(shown), usage()])
      .then(([w, e, p, u]) => {
        if (!live) return
        setWorlds(w)
        setEvents(e)
        setCards(p)
        setSpace(u ? `${(u.used / 1e6).toFixed(1)} MB of this browser’s ${(u.quota / 1e9).toFixed(1)} GB in use` : null)
        setError(null)
      })
      .catch((e) => live && setError(e instanceof Error ? e.message : 'The journal couldn’t be opened.'))
    return () => {
      live = false
    }
  }, [shown, reload])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !open) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, open])

  const others = worlds.filter((w) => w.key !== world)
  const nameOfShown = current ? worldName : (worlds.find((w) => w.key === shown)?.name ?? 'A world')

  return (
    <div className="journal" role="dialog" aria-modal="true" aria-label="World Journal">
      <div className="journal-book">
        <header className="journal-head">
          <div>
            <p className="journal-kicker">World Journal</p>
            <h2>{nameOfShown}</h2>
          </div>
          <label className="journal-world">
            <span className="sr-only">Which world</span>
            <select value={shown} onChange={(e) => setShown(e.target.value)}>
              <option value={world}>This world</option>
              {others.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.name}
                  {w.saved ? '' : ' (never saved)'}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className="journal-close" onClick={onClose} aria-label="Close the journal">
            ✕
          </button>
        </header>
        <nav className="journal-tabs" role="tablist" aria-label="Sections">
          {(
            [
              ['postcards', 'Postcards'],
              ['inhabitants', 'Inhabitants'],
              ['architecture', 'Architecture'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={section === id} className={section === id ? 'is-active' : ''} onClick={() => setSection(id)}>
              {label}
            </button>
          ))}
        </nav>
        {error && (
          <p className="journal-error" role="alert">
            {error}
          </p>
        )}
        <div className="journal-page">
          {section === 'postcards' && current && waiting.length > 0 && <Waiting moments={waiting} onKeep={onKeepWaiting} onLetGo={onLetGo} />}
          {section === 'postcards' && <Postcards cards={cards} onOpen={setOpen} />}
          {section === 'inhabitants' && <Inhabitants events={events} cards={cards} agents={current ? agents : []} residents={current ? residents : []} seed={current ? seed : null} onOpen={setOpen} onEdit={current ? onEditResident : undefined} />}
          {section === 'architecture' && <Architecture events={events} cards={cards} onOpen={setOpen} />}
        </div>
        <footer className="journal-foot">
          Kept in this browser only — not synced to your account or other devices.{space ? ` ${space}.` : ''}
        </footer>
      </div>
      {open && (
        <Viewer
          card={open}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setOpen(null)
            setReload((n) => n + 1)
            onChanged?.()
          }}
        />
      )}
    </div>
  )
}

// --- postcards ---

/** A waiting moment's picture: the capture itself (1600 px), its object URL released when it goes. */
function WaitingPhoto({ photo }: { photo: Blob }) {
  // Set on the image itself: the URL is the effect's to make and to release, run twice or not.
  const img = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const u = URL.createObjectURL(photo)
    if (img.current) img.current.src = u
    return () => URL.revokeObjectURL(u)
  }, [photo])
  return (
    <span className="journal-card-photo">
      <img ref={img} alt="" />
    </span>
  )
}

/**
 * Moments the game offered while you were busy: not postcards yet, and not kept past this visit —
 * so they sit above the postcards, newest first, with Keep and Let go.
 */
function Waiting({ moments, onKeep, onLetGo }: { moments: WaitingMoment[]; onKeep?: (id: string) => void; onLetGo?: (id: string) => void }) {
  return (
    <section className="journal-waiting" aria-label="Moments waiting to be kept">
      <p className="journal-waiting-head">
        <strong>Waiting to be kept</strong> Moments you didn’t get to. They stay until you leave this world.
      </p>
      <div className="journal-grid is-small">
        {[...moments].reverse().map((m) => (
          <div key={m.id} className="journal-card is-waiting">
            <WaitingPhoto photo={m.photo} />
            <span className="journal-card-title">{m.title}</span>
            <span className="journal-card-meta">{m.when}</span>
            <span className="journal-waiting-actions">
              <button type="button" className="is-primary" onClick={() => onKeep?.(m.id)}>
                Keep
              </button>
              <button type="button" onClick={() => onLetGo?.(m.id)}>
                Let go
              </button>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

/** A thumbnail, loaded lazily from the image store, its object URL released when it goes. */
function Thumb({ card, onOpen }: { card: Postcard; onOpen: (c: Postcard) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    let made: string | null = null
    void imagesOf(card.id).then((im) => {
      if (!im || !live) return
      made = URL.createObjectURL(im.thumb)
      setUrl(made)
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [card.id])
  return (
    <button type="button" className={`journal-card is-${card.style}`} onClick={() => onOpen(card)}>
      <span className="journal-card-photo">{url ? <img src={url} alt="" loading="lazy" /> : <span className="journal-card-wait" />}</span>
      <span className="journal-card-title">{card.title || 'Untitled'}</span>
      <span className="journal-card-meta">
        {card.season} · Year {card.year}
        {card.source === 'moment' ? ' · a moment' : ''}
      </span>
    </button>
  )
}

function Postcards({ cards, onOpen }: { cards: Postcard[]; onOpen: (c: Postcard) => void }) {
  const [season, setSeason] = useState<string>('all')
  const [kind, setKind] = useState<'all' | 'photo' | 'moment'>('all')
  const [newest, setNewest] = useState(true)
  const list = useMemo(() => {
    const f = cards.filter((c) => (season === 'all' || c.season === season) && (kind === 'all' || c.source === kind))
    return newest ? [...f].reverse() : f
  }, [cards, season, kind, newest])
  if (!cards.length) return <p className="journal-empty">No postcards yet. Take one with the camera — or save one of the moments the game suggests.</p>
  return (
    <>
      <div className="journal-filters">
        <label>
          Season
          <select value={season} onChange={(e) => setSeason(e.target.value)}>
            <option value="all">All</option>
            {SEASON_NAMES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Kind
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="all">All</option>
            <option value="photo">Photos</option>
            <option value="moment">Moments</option>
          </select>
        </label>
        <button type="button" onClick={() => setNewest((n) => !n)}>
          {newest ? 'Newest first' : 'Oldest first'}
        </button>
      </div>
      <div className="journal-grid">
        {list.map((c) => (
          <Thumb key={c.id} card={c} onOpen={onOpen} />
        ))}
        {!list.length && <p className="journal-empty">None match.</p>}
      </div>
    </>
  )
}

/** One postcard, large: its card drawn again from the photo, editable, downloadable, deletable. */
function Viewer({ card, onClose, onChanged }: { card: Postcard; onClose: () => void; onChanged: () => void }) {
  const [title, setTitle] = useState(card.title)
  const [caption, setCaption] = useState(card.caption)
  const [url, setUrl] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [photo, setPhoto] = useState<ImageBitmap | null>(null)

  useEffect(() => {
    let live = true
    let bm: ImageBitmap | null = null
    void Promise.all([imagesOf(card.id), cardFonts()]).then(async ([im]) => {
      if (!im || !live) return
      bm = await decode(im.photo)
      if (live) setPhoto(bm)
      else bm.close()
    })
    return () => {
      live = false
      bm?.close()
    }
  }, [card.id])

  const draw = (t: string, c: string) => composeCard(photo!, card.style, { title: t, caption: c, season: card.showSeason ? `${card.season} · Year ${card.year}` : null, world: card.showWorld ? card.worldName : null })

  useEffect(() => {
    if (!photo) return
    let made: string | null = null
    let live = true
    const canvas = draw(title, caption)
    void toBlob(canvas, 'image/jpeg', 0.9).then((b) => {
      canvas.width = canvas.height = 0
      if (!live) return
      made = URL.createObjectURL(b)
      setUrl(made)
    })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
    // Redrawn as the text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, title, caption])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const dirty = title !== card.title || caption !== card.caption
  return (
    <div className="journal-viewer" role="dialog" aria-modal="true" aria-label={card.title || 'Postcard'}>
      <div className="journal-viewer-sheet">
        <div className="journal-viewer-card">{url ? <img src={url} alt={card.title} /> : <p className="postcard-wait">Developing…</p>}</div>
        <div className="journal-viewer-side">
          <label className="postcard-field">
            <span>Title</span>
            <input value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label className="postcard-field">
            <span>Caption</span>
            <textarea value={caption} maxLength={140} rows={2} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <p className="journal-viewer-meta">
            {card.season}, Year {card.year} · step {card.step.toLocaleString()} · {card.source === 'moment' ? 'kept from the moment it happened' : 'taken in Photo Mode'}
            <br />
            {new Date(card.at).toLocaleString()}
          </p>
          <div className="postcard-actions">
            <button
              type="button"
              className="is-primary"
              disabled={!dirty}
              onClick={async () => {
                try {
                  await updatePostcard({ ...card, title, caption })
                  onChanged()
                } catch (e) {
                  setStatus(e instanceof Error ? e.message : 'It couldn’t be saved.')
                }
              }}
            >
              Save changes
            </button>
            <button
              type="button"
              disabled={!photo}
              onClick={async () => {
                const c = draw(title, caption)
                download(await toBlob(c), fileName(title))
                c.width = c.height = 0
              }}
            >
              Download PNG
            </button>
            {confirming ? (
              <>
                <button
                  type="button"
                  className="is-danger"
                  onClick={async () => {
                    try {
                      await deletePostcard(card)
                      onChanged()
                    } catch (e) {
                      setStatus(e instanceof Error ? e.message : 'It couldn’t be deleted.')
                    }
                  }}
                >
                  Delete it
                </button>
                <button type="button" onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirming(true)}>
                Delete…
              </button>
            )}
            <button type="button" onClick={onClose}>
              Close
            </button>
          </div>
          {confirming && <p className="postcard-status">Delete this postcard? The memories it belongs to stay in the journal.</p>}
          {status && (
            <p className="postcard-status is-bad" role="alert">
              {status}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/** Small thumbnails of postcards linked to a memory. */
function Linked({ ids, cards, onOpen }: { ids: string[]; cards: Postcard[]; onOpen: (c: Postcard) => void }) {
  const linked = cards.filter((c) => ids.includes(c.id))
  if (!linked.length) return null
  return (
    <span className="journal-linked">
      {linked.map((c) => (
        <Thumb key={c.id} card={c} onOpen={onOpen} />
      ))}
    </span>
  )
}

// --- inhabitants ---

/** A portrait in its colours — its designed look's, or its coat's: the model's own body, belly, eyes, cheeks and crown, drawn flat. */
function Portrait({ id, look }: { id: number; look?: Look }) {
  const coat = COATS[id % COATS.length]
  const c = { body: look?.body ?? coat.body, belly: look?.belly ?? coat.belly, eyes: look?.eyes ?? '#1f1f1f', cheeks: look?.cheeks ?? '#f2a7a7', blush: look ? look.cheekOpacity : 0.7, crown: look?.crownColor ?? '#6f9a4a' }
  return (
    <svg className="journal-portrait" viewBox="0 0 60 64" aria-hidden="true">
      {look?.crown !== 'none' && <path d="M30 14 C34 4 44 4 46 10 C40 10 35 12 31 16 Z" fill={c.crown} />}
      <ellipse cx="30" cy="38" rx="20" ry="23" fill={c.body} />
      <ellipse cx="30" cy="45" rx="13" ry="13" fill={c.belly} />
      <circle cx="23" cy="33" r="3.2" fill={c.eyes} />
      <circle cx="37" cy="33" r="3.2" fill={c.eyes} />
      <circle cx="18" cy="39" r="3" fill={c.cheeks} opacity={c.blush} />
      <circle cx="42" cy="39" r="3" fill={c.cheeks} opacity={c.blush} />
    </svg>
  )
}

function Inhabitants({ events, cards, agents, residents, seed, onOpen, onEdit }: { events: WorldEvent[]; cards: Postcard[]; agents: Inhabitant[]; residents: ResidentRecord[]; seed: number | null; onOpen: (c: Postcard) => void; onEdit?: (id: number, patch: { name?: string; look?: Look }) => void }) {
  // Everyone the journal knows: living now, or remembered.
  const ids = [...new Set([...residents.map((r) => r.id), ...agents.map((a) => a.id), ...events.filter((e) => e.inhabitant !== undefined).map((e) => e.inhabitant!)])].sort((a, b) => a - b)
  const [picked, setPicked] = useState<number | null>(ids[0] ?? null)
  const [editing, setEditing] = useState(false)
  if (!ids.length) return <p className="journal-empty">No inhabitants in this world: they live in nests on the scenario’s buildings, and this one has none.</p>
  const id = picked !== null && ids.includes(picked) ? picked : ids[0]
  const a = agents.find((x) => x.id === id)
  const record = residents.find((r) => r.id === id)
  // Its kept name, else (older worlds) its seeded one, else the name it had when last remembered.
  const nameOf = (i: number) => residents.find((r) => r.id === i)?.name ?? (seed !== null ? nameFor(seed, i) : (events.find((e) => e.inhabitant === i && e.name)?.name ?? `Inhabitant ${i}`))
  const name = nameOf(id)
  const lookOf = (i: number) => residents.find((r) => r.id === i)?.look ?? agents.find((x) => x.id === i)?.look
  const temper: Temper = a ? temperOf(a.traits) : 'easygoing'
  const mine = events.filter((e) => e.inhabitant === id && e.key !== 'first-crossing' && e.key !== 'first-awakening' && e.key !== 'first-settlement')
  const origin = !record ? null : record.origin === 'settler' ? `A newcomer — arrived ${record.arrival ? `in ${record.arrival.season}, Year ${record.arrival.year}` : 'later'}, in a seed pod on ${homeName(record.home)}.` : `One of the originals — home on ${homeName(record.home)}, where its nest is.`
  const restore = record?.firstLook ?? record?.arrival?.look
  const theirCards = cards.filter((c) => c.inhabitants.includes(id))
  return (
    <div className="journal-inhabitants">
      <ul className="journal-who" role="listbox" aria-label="Inhabitants">
        {ids.map((i) => (
          <li key={i}>
            <button type="button" role="option" aria-selected={i === id} className={i === id ? 'is-active' : ''} onClick={() => setPicked(i)}>
              <Portrait id={i} look={lookOf(i)} />
              <span>{nameOf(i)}</span>
              {residents.find((r) => r.id === i)?.origin === 'settler' && <span className="journal-new" title="Arrived after the world began">new</span>}
            </button>
          </li>
        ))}
      </ul>
      <article className="journal-memory">
        <header>
          <Portrait id={id} look={lookOf(id)} />
          <div>
            <h3>{name}’s adventures</h3>
            {origin && <p className="journal-origin">{origin}</p>}
            <p>{a ? TEMPER_TEXT[temper] : 'Not here now — remembered from earlier.'}</p>
            {a && (
              <p className="journal-now">
                {a.life === 'awake' ? `Now: ${BEHAVIOR_NAMES[a.behavior]}${a.goal ? ` · wants to ${a.goal}` : ''}` : `Now: ${LIFE_NAMES[a.life].toLowerCase()}${a.home === 0 ? ' on the west building' : a.home === 1 ? ' on the east building' : ''}`}
              </p>
            )}
          </div>
        </header>
        {record && onEdit && (
          <details className="journal-customise" open={editing} onToggle={(e) => setEditing((e.target as HTMLDetailsElement).open)}>
            <summary>Rename or restyle {name}</summary>
            <label className="looks-name">
              <span>Name</span>
              <input value={record.name ?? name} maxLength={32} onChange={(e) => onEdit(id, { name: e.target.value })} />
            </label>
            {record.look && <LookControls look={record.look} update={(patch) => onEdit(id, { look: { ...record.look!, ...patch } })} />}
            {restore && (
              <button type="button" className="journal-restore" onClick={() => onEdit(id, { look: { ...restore, name: record.name ?? name } })}>
                Restore the look it {record.origin === 'settler' ? 'arrived' : 'began'} with
              </button>
            )}
          </details>
        )}
        {mine.length ? (
          <ol className="journal-memories">
            {mine.map((e) => (
              <li key={e.id}>
                <span className="journal-when">
                  {e.season}, Year {e.year}
                </span>
                {memoryLine(e, temper)}
                <Linked ids={e.postcards} cards={cards} onOpen={onOpen} />
              </li>
            ))}
          </ol>
        ) : (
          <p className="journal-empty">{a && a.life !== 'awake' ? 'Still asleep. Its firsts start the day it wakes — when the green reaches its nest.' : 'No adventures yet — its firsts are kept here: a new structure walked onto, a crossing, another building reached.'}</p>
        )}
        {theirCards.length > 0 && (
          <>
            <h4>On postcards</h4>
            <div className="journal-grid is-small">
              {theirCards.map((c) => (
                <Thumb key={c.id} card={c} onOpen={onOpen} />
              ))}
            </div>
          </>
        )}
      </article>
    </div>
  )
}

// --- architecture ---

function Architecture({ events, cards, onOpen }: { events: WorldEvent[]; cards: Postcard[]; onOpen: (c: Postcard) => void }) {
  const found = new Map<Kind, WorldEvent>()
  for (const e of events) if (e.type === 'discovery' && e.kind) found.set(e.kind, e)
  const [picked, setPicked] = useState<Kind | null>(null)
  const kind = picked ?? [...found.keys()][0] ?? null
  const entry = ENTRIES.find((x) => x.kind === kind)
  const instances = events.filter((e) => e.type === 'structure' && e.kind === kind)
  const world = events.filter((e) => e.type === 'connection' || e.type === 'season' || e.key === 'first-awakening' || e.key === 'first-settlement')
  return (
    <div className="journal-architecture">
      <ul className="journal-forms" aria-label="Living architecture">
        {ENTRIES.map((x) => {
          const d = found.get(x.kind)
          return (
            <li key={x.kind}>
              <button type="button" disabled={!d} aria-pressed={kind === x.kind} className={`${d ? 'is-found' : 'is-unknown'}${kind === x.kind ? ' is-active' : ''}`} onClick={() => setPicked(x.kind)} title={d ? x.epithet : 'Not yet grown in this world'}>
                <span className="journal-form-name">{d ? x.name : '?'}</span>
                <span className="journal-form-sub">{d ? `${events.filter((e) => e.type === 'structure' && e.kind === x.kind).length} grown` : 'Not yet grown'}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {entry && kind && found.get(kind) ? (
        <article className="journal-form">
          <h3>{entry.name}</h3>
          <p className="journal-form-epithet">{entry.epithet}</p>
          <p>{entry.origin}</p>
          <p className="journal-when">
            First grown here: {found.get(kind)!.season}, Year {found.get(kind)!.year} (step {found.get(kind)!.step.toLocaleString()}){found.get(kind)!.quiet ? ' — already here when the journal began' : ''}
          </p>
          <h4>In this world</h4>
          <ol className="journal-memories">
            {instances.map((e) => (
              <li key={e.id}>
                <span className="journal-when">
                  {KIND_TITLES[e.kind!]} #{e.structure} · step {e.formation?.born.toLocaleString() ?? e.step.toLocaleString()}
                </span>
                {formationLine(e) ?? worldLine(e)}
                <Linked ids={[...e.postcards, ...cards.filter((c) => e.structure !== undefined && c.structures.includes(e.structure)).map((c) => c.id)]} cards={cards} onOpen={onOpen} />
              </li>
            ))}
          </ol>
          <p className="journal-form-more">
            How it forms, step by step: Project → <a href="/project/architecture" target="_blank" rel="noreferrer">Architecture</a>
          </p>
        </article>
      ) : (
        <p className="journal-empty">Nothing has grown yet. Where the plants meet and pile up, living architecture forms — and it’s recorded here, with how it formed.</p>
      )}
      {world.length > 0 && (
        <section className="journal-world-memories">
          <h4>This world’s milestones</h4>
          <ol className="journal-memories">
            {world.map((e) => (
              <li key={e.id}>
                <span className="journal-when">
                  {e.season}, Year {e.year}
                </span>
                {worldLine(e)}
                <Linked ids={e.postcards} cards={cards} onOpen={onOpen} />
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}
