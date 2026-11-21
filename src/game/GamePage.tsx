import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BuildViewport, DRAPER, type GameReport, type Tool, type ViewportApi } from '../build/BuildViewport'
import type { BuildGame as Game } from '../build/game'
import type { Inhabitant } from '../inhabitants/agent'
import type { NavGraph } from '../inhabitants/nav'
import { KIND_TITLES } from '../build/living'
import { Chronicle, eventCaption, suggestible } from '../journal/chronicle'
import { JOURNAL_VERSION, type WorldEvent } from '../journal/model'
import { nameFor } from '../journal/names'
import { decode, thumbnail } from '../journal/postcard'
import { eventsOf, putEvents, rekeyWorld, savePostcard, touchWorld } from '../journal/store'
import { PhotoMode } from '../journal/PhotoMode'
import { PostcardEditor, type CardChoice, type Draft } from '../journal/PostcardEditor'
import { Journal } from '../journal/Journal'
import '../journal/journal.css'
import { DRAPER_SWATCH } from '../build/draperMesh'
import { BuildGame } from '../build/game'
import { BUDGET } from '../build/town'
import { WorldMenu, type WorldSession } from '../build/WorldMenu'
import { DebugPanel } from './DebugPanel'
import { DEBUG_OFF, type DebugOptions } from '../build/debugLayer'
import { UnsavedDialog } from './UnsavedDialog'
import { useShowInhabitants } from '../inhabitants/visibility'
import { newLandscape, nextDensity, useShowDecorations } from '../build/landscapePrefs'
import { DENSITY_NAMES } from '../build/landscape'
import { WILD_SPECIES } from '../wildform/species'
import type { Route } from '../routes'
import { LOW_BLOCKS, MERGED, OPEN_WORLDS_KEY, narrate, plantLine, verdict } from './narrator'
import { lookAt } from './seasonLook'
import { MOOD_NORMAL, WARNING_STEPS, moodFace, moodScores, rainBadge, seasonAt, sunBadge, weatherAt } from './seasons'
import '../build/build.css'
import './game.css'

const TUTORIAL_KEY = 'wildform.game.tutorial-done'

const PLANTS = [
  { id: 0, name: 'Climber', arrow: '↑', swatch: WILD_SPECIES[0].look.swatch, hint: 'Goes up. Loves edges.' },
  { id: 1, name: 'Spreader', arrow: '↔', swatch: WILD_SPECIES[1].look.swatch, hint: 'Goes sideways. Loves sun.' },
  { id: DRAPER, name: 'Draper', arrow: '↓', swatch: DRAPER_SWATCH, hint: 'Hangs off edges. Very dramatic.' },
]

const SPEEDS = [1, 4, 16]

/** The guided opening: each beat waits for the player to do it. */
const BEATS = [
  {
    title: 'Mind the gap',
    text: 'Plants can stretch about five columns. These buildings are eight apart. Give them a stepping stone: pick Build and click the lawn between them.',
    done: (r: GameReport) => r.placed > 0,
  },
  {
    title: 'Plant a pair',
    text: 'Now pick a Climber and plant it on a wall facing the gap, then a Spreader right beside it. They grow best together.',
    done: (r: GameReport) => r.bySpecies[0] > 0 && r.bySpecies[1] > 0,
  },
  { title: 'Let them grow', text: 'Hit play and let them get to know each other.', done: (_r: GameReport, running: boolean) => running },
  { title: 'Wait for it…', text: 'Where they meet and pile up, something will grow. You can speed things up with the ⏩ button.', done: (r: GameReport) => r.structures > 0 },
]


type Toast = { id: number; text: string }

/** A moment the game offers to remember: the event, and the scene kept at the time (if it could be). */
type Suggestion = { event: WorldEvent; moment: { blob: Blob; width: number; height: number } | null }
/** At most one suggestion of a kind this often, real seconds: a run of new structures is one offer, not five. */
const SUGGEST_COOLDOWN = 45_000
/** Suggestions waiting behind the one showing, at most. */
const SUGGEST_QUEUE = 2

const newLocalKey = () => `local:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

function safeGet(key: string) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}
function safeSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Private window or blocked storage: the tutorial just shows again next time.
  }
}

/**
 * Wildform, the game: Build's simulation, full-screen, with a HUD instead of
 * a sidebar and a voice instead of a log. Everything the player does goes
 * through the same BuildGame and BuildViewport as the Lab; only the
 * presentation is the game's.
 */
export function GamePage({ navigate }: { navigate: (route: Route) => void }) {
  const game = useMemo(() => new BuildGame(), [])
  const [tool, setTool] = useState<Tool>('build')
  const [species, setSpecies] = useState(0)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(4)
  // The Debug layer: display and timing only, kept for this visit — never saved with a world.
  const [debug, setDebug] = useState<DebugOptions>(DEBUG_OFF)
  const [revision, setRevision] = useState(0)
  const [report, setReport] = useState<GameReport | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [beat, setBeat] = useState(() => (safeGet(TUTORIAL_KEY) ? BEATS.length : 0))
  const [celebrate, setCelebrate] = useState(false)
  // Show Inhabitants: a display preference (inhabitants/visibility.ts), never a change to the world.
  const [showInhabitants, setShowInhabitants] = useShowInhabitants()
  // The land round the town: decorations shown or not (a display preference), and its density and seed (saved with the world).
  const [showDecorations, setShowDecorations] = useShowDecorations()
  const [, landBump] = useState(0)
  /** The seed counter's breakdown by plant, open or not. */
  const [seedsOpen, setSeedsOpen] = useState(false)
  const [initialBrowse] = useState(() => {
    try {
      const v = window.sessionStorage.getItem(OPEN_WORLDS_KEY) === '1'
      window.sessionStorage.removeItem(OPEN_WORLDS_KEY)
      return v
    } catch {
      return false
    }
  })
  const session = useRef<WorldSession | null>(null)
  /** The season whose weather is applied, and the season instance last warned about. */
  const appliedSeason = useRef(-1)
  const warnedFor = useRef(-1)
  const weatherBucket = useRef(-1)
  const onSession = useCallback((s: WorldSession) => {
    session.current = s
  }, [])
  // --- the journal: photos, postcards, memories (src/journal) ---
  const viewport = useRef<ViewportApi | null>(null)
  const [api, setApi] = useState<ViewportApi | null>(null)
  const onApi = useCallback((a: ViewportApi | null) => {
    viewport.current = a
    setApi(a)
  }, [])
  /** The inhabitants as the journal was opened: their names, natures and what they're doing. */
  const [journalAgents, setJournalAgents] = useState<Inhabitant[]>([])
  const [journalName, setJournalName] = useState('Untitled world')
  const [photo, setPhoto] = useState(false)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [journalOpen, setJournalOpen] = useState(false)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  /** Events a photo taken now belongs to: the suggestion it was taken for. */
  const photoFor = useRef<WorldEvent | null>(null)
  /**
   * Which journal this world's records go to: the saved world's own id (renames keep it;
   * a duplicate gets its own), or a key of its own while it has never been saved —
   * moved to the world's id on its first save (rekeyWorld).
   */
  const [worldKey, setWorldKey] = useState(newLocalKey)
  const localKey = useRef(worldKey)
  const replaced = useRef(true)
  const worldKeyRef = useRef(worldKey)
  /**
   * This world's chronicle. `pending` holds what it saw before the journal's own records for the
   * world were read (an IndexedDB read: a moment, but not none) — kept back, then checked against
   * them, so nothing already in the journal is recorded twice and nothing new is lost.
   */
  const chronicle = useRef<{ c: Chronicle; pending: WorldEvent[] | null } | null>(null)
  const lastSuggested = useRef(new Map<string, number>())
  const syncWorldKey = useCallback(() => {
    const s = session.current
    const key = s?.id ? `world:${s.id}` : localKey.current
    const was = worldKeyRef.current
    if (key === was) return
    worldKeyRef.current = key
    // Its first save: the same world, so its records follow it, and so does its chronicle — renamed,
    // not started again. A world opened or started instead starts its own.
    if (!replaced.current && was.startsWith('local:') && key.startsWith('world:')) {
      void rekeyWorld(was, key, s?.name ?? 'A world').catch(() => undefined)
      chronicle.current?.c.rename(key)
    } else chronicle.current = null
    replaced.current = false
    setWorldKey(key)
  }, [])

  /** The unsaved-changes warning, open for leaving or for a fresh lawn. */
  const [unsaved, setUnsaved] = useState<null | { action: 'leave' | 'fresh' }>(null)
  const leaveNow = useCallback(() => navigate({ section: 'project', page: 'play' }), [navigate])

  // The browser's Back, which used to leave with no warning. The game puts a
  // guard entry on the history; Back pops it, and lands here — where, if
  // there is anything to lose, the guard goes back on and the warning opens.
  // With nothing to lose, Back carries on as Back.
  useEffect(() => {
    const isGuard = () => (window.history.state as { wildformGame?: boolean } | null)?.wildformGame === true
    if (!isGuard()) window.history.pushState({ wildformGame: true }, '', window.location.pathname)
    const onPop = () => {
      if (isGuard()) return
      const s = session.current
      if (s?.dirty) {
        window.history.pushState({ wildformGame: true }, '', window.location.pathname)
        setUnsaved({ action: 'leave' })
      } else window.history.back()
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // --- the voice: new log events, said playfully ---
  const seen = useRef<Set<string> | null>(null)
  const nextToast = useRef(0)
  const lastLeft = useRef(BUDGET)
  const wasMerged = useRef(false)
  const wasGoal = useRef(false)
  const say = useCallback((text: string) => {
    const id = nextToast.current++
    setToasts((t) => [...t.slice(-2), { id, text }])
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4800)
  }, [])

  const onReport = useCallback(
    (r: GameReport) => {
      setReport(r)
      syncWorldKey()
      const keys = r.events.map((e) => `${e.step}|${e.text}`)
      // The first report (a fresh or loaded world) says nothing about its history.
      if (!seen.current) {
        seen.current = new Set(keys)
        lastLeft.current = r.left
        wasMerged.current = r.merged
        wasGoal.current = r.goal
        return
      }
      r.events.forEach((e, k) => {
        if (seen.current!.has(keys[k])) return
        seen.current!.add(keys[k])
        // Climber and Spreader plantings get a line about the spot (onPlanted); the log's generic one would repeat it.
        if (/^(Climber|Spreader) planted$/.test(e.text)) return
        const line = narrate(e.text)
        if (line) say(line)
      })
      for (const n of [10, 3, 0]) if (lastLeft.current > n && r.left <= n && r.placed > 0) say(LOW_BLOCKS[n])
      lastLeft.current = r.left
      if (r.merged && !wasMerged.current) say(MERGED)
      wasMerged.current = r.merged
      if (r.goal && !wasGoal.current) {
        setCelebrate(true)
        setRunning(false)
        // Whatever beat the opening was on, the player has done the whole thing.
        setBeat(BEATS.length)
        safeSet(TUTORIAL_KEY, '1')
      }
      wasGoal.current = r.goal
    },
    [say, syncWorldKey],
  )

  const worldName = () => session.current?.name ?? 'Untitled world'

  const offer = useCallback(async (e: WorldEvent) => {
    const t = Date.now()
    const kind = e.type === 'discovery' ? 'discovery' : e.type
    if (t - (lastSuggested.current.get(kind) ?? -Infinity) < SUGGEST_COOLDOWN) return
    lastSuggested.current.set(kind, t)
    // The scene now, kept: a brief moment is gone by the time the player looks. One picture, not a recording.
    let moment: Suggestion['moment'] = null
    try {
      moment = (await viewport.current?.capture(1600)) ?? null
    } catch {
      moment = null
    }
    setSuggestions((q) => (q.some((s) => s.event.id === e.id) ? q : [...q, { event: e, moment }].slice(0, SUGGEST_QUEUE + 1)))
  }, [])

  /** Into the journal, and a postcard offered for the milestones among them. */
  const record = useCallback(
    (c: Chronicle, events: WorldEvent[]) => {
      if (!events.length) return
      void putEvents(events)
        .then(() => touchWorld({ key: c.world, name: session.current?.name ?? 'Untitled world', at: Date.now(), saved: c.world.startsWith('world:') }))
        .catch(() => undefined)
      for (const e of events) if (suggestible(e)) void offer(e)
      // Someone woke: said once, in the game's own voice — not every tick, and not for one already up.
      for (const e of events) if (e.type === 'inhabitant_awakened' && !e.quiet && e.key !== 'first-awakening') say(`${e.name} woke up!`)
    },
    [offer, say],
  )

  // The chronicle for this world, started — and primed with the world as it stands — at once, then
  // reconciled with what the journal already holds for it. Primed on its first look instead (in the
  // frame loop), it waited for a frame, and an idle world draws none; started only once the journal
  // was read, it missed whatever happened during the read. Either way growth run straight after
  // starting was primed as "already there", and none of it was suggested.
  useEffect(() => {
    // Renamed on its first save — or this effect run again for another reason: already the right one.
    if (chronicle.current?.c.world === worldKey) return
    const c = new Chronicle(worldKey)
    // Inhabitants are picked up on first sight, by observe.
    const state = { c, pending: c.prime(game) as WorldEvent[] | null }
    chronicle.current = state
    // Whether this is still the chronicle in use is the test, not a cleanup flag: the effect running
    // again for another reason returns above, and a flag cleared by its cleanup left the records
    // never read and everything held back for good.
    void eventsOf(worldKey)
      .then((known) => {
        if (chronicle.current !== state) return
        const keys = new Set(known.map((e) => e.key))
        c.adopt(keys)
        const fresh = state.pending!.filter((e) => !keys.has(e.key))
        state.pending = null
        record(c, fresh)
      })
      .catch(() => {
        // No journal storage (a private window): the game plays on, with nothing remembered.
        if (chronicle.current === state) chronicle.current = null
      })
  }, [worldKey, game, record])

  const observe = useCallback(
    (g: Game, agents: Inhabitant[], nav: NavGraph | null) => {
      const ch = chronicle.current
      if (!ch || ch.c.world !== worldKeyRef.current) return
      const events = ch.c.observe(g, agents, nav)
      if (!events.length) return
      if (ch.pending) ch.pending.push(...events)
      else record(ch.c, events)
    },
    [record],
  )

  const seasonLabel = () => {
    const s = seasonAt(game.sim.step)
    return `${s.season.name} · Year ${s.year}`
  }
  const describe = (framed: { structure?: number; inhabitant?: number }) => {
    if (framed.inhabitant !== undefined) return nameFor(game.seed, framed.inhabitant)
    const l = game.living.find((x) => x.id === framed.structure)
    return l ? `The ${KIND_TITLES[l.kind].toLowerCase()}` : ''
  }
  const takePhoto = async (framed: { structures: number[]; inhabitants: number[] }) => {
    const api = viewport.current
    if (!api) throw new Error('The camera isn’t ready yet.')
    const shot = await api.capture(2400)
    const e = photoFor.current
    const base = e ? eventCaption(e) : { title: framed.inhabitants.length ? `${nameFor(game.seed, framed.inhabitants[0])} in ${seasonAt(game.sim.step).season.name.toLowerCase()}` : 'A day in Wildform', caption: '' }
    setDraft({
      ...shot,
      source: 'photo',
      title: base.title,
      caption: base.caption,
      seasonLabel: seasonLabel(),
      worldName: worldName(),
      events: e ? [e.id] : [],
      inhabitants: [...new Set([...framed.inhabitants, ...(e?.inhabitant !== undefined ? [e.inhabitant] : [])])],
      structures: [...new Set([...framed.structures, ...(e?.structure !== undefined ? [e.structure] : [])])],
    })
  }
  const saveCard = async (d: Draft, c: CardChoice) => {
    const bitmap = await decode(d.blob)
    const thumb = await thumbnail(bitmap)
    bitmap.close()
    const s = seasonAt(game.sim.step)
    const key = worldKeyRef.current || worldKey
    await savePostcard(
      {
        id: `pc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        world: key,
        at: Date.now(),
        step: game.sim.step,
        season: s.season.name,
        year: s.year,
        title: c.title,
        caption: c.caption,
        style: c.style,
        showSeason: c.showSeason,
        showWorld: c.showWorld,
        worldName: d.worldName,
        source: d.source,
        events: d.events,
        inhabitants: d.inhabitants,
        structures: d.structures,
        width: d.width,
        height: d.height,
        v: JOURNAL_VERSION,
      },
      { photo: d.blob, thumb },
    )
    await touchWorld({ key, name: worldName(), at: Date.now(), saved: key.startsWith('world:') })
    say('Kept in your journal.')
  }
  const enterPhoto = (e: WorldEvent | null = null) => {
    photoFor.current = e
    setPhoto(true)
  }
  const exitPhoto = useCallback(() => {
    photoFor.current = null
    setPhoto(false)
  }, [])

  /** A new or loaded world: paused, the voice starting over, the seasons picked up from its step. */
  const onReplaced = useCallback(() => {
    // A new journal key until the world's own is known; the old world's suggestions go.
    localKey.current = newLocalKey()
    replaced.current = true
    worldKeyRef.current = ''
    chronicle.current = null
    setSuggestions([])
    setRunning(false)
    setCelebrate(false)
    seen.current = null
    appliedSeason.current = -1
    weatherBucket.current = -1
    setRevision((v) => v + 1)
  }, [])

  // A new or opened world gets its journal key at once, not at the next report: growth in between
  // would otherwise be primed as "already there" — found when a world grown straight after
  // starting had none of its milestones suggested. WorldMenu's session is current by now (a
  // child's effects run before its parent's).
  useEffect(() => {
    if (worldKeyRef.current === '') syncWorldKey()
  }, [revision, syncWorldKey])

  // --- the seasons: weather from the step (seasons.ts) ---
  // Eased across each change (weatherAt), applied as growth advances, every
  // five steps while it is changing: a field update costs about 2.6 ms.
  const applyWeather = useCallback(
    (at: number) => {
      const bucket = Math.floor(at / 5)
      if (bucket === weatherBucket.current) return
      weatherBucket.current = bucket
      const w = weatherAt(at)
      const e = game.env
      if (Math.abs(e.rain - w.env.rain) < 1e-4 && Math.abs(e.sunAzimuth - w.env.sunAzimuth) < 1e-3 && Math.abs(game.warmth - w.warmth) < 1e-4) return
      game.setEnvironment(w.env, false)
      game.setWarmth(w.warmth)
    },
    [game],
  )
  const step = report?.step ?? 0
  const now = seasonAt(step)
  // Seeds planted: counted by the game at each successful planting (BuildGame.seeds), never by growth.
  const seeds = report?.seeds ?? game.seeds
  const seedTotal = seeds[0] + seeds[1] + seeds[2]
  // A world saved before seeds were counted shows what was planted since it was opened, as "n+".
  const seedsComplete = report?.seedsComplete ?? game.seedsComplete
  const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`
  const seasonCount = Math.floor(step / 500)
  useEffect(() => {
    if (!report) return
    const { season, index, left, next } = seasonAt(report.step)
    const n = Math.floor(report.step / 500)
    if (index !== appliedSeason.current) {
      // A change of season during play is announced; picking up a world's season (fresh or loaded) is not.
      const announce = appliedSeason.current >= 0
      appliedSeason.current = index
      applyWeather(report.step)
      if (announce) say(season.arrives)
    } else if (left <= WARNING_STEPS && warnedFor.current !== n) {
      warnedFor.current = n
      say(next.coming)
    }
  }, [report, say, applyWeather])

  // How each plant feels about the conditions: recomputed when the season or the building changes.
  const moods = useMemo(() => {
    void seasonCount
    void revision
    const s = moodScores(game)
    return s.map((v, k) => moodFace(v, MOOD_NORMAL[k], game.warmth))
  }, [game, seasonCount, revision])

  // The tutorial advances as each beat is done.
  useEffect(() => {
    if (!report || beat >= BEATS.length) return
    if (BEATS[beat].done(report, running)) {
      const next = beat + 1
      queueMicrotask(() => setBeat(next))
      if (next >= BEATS.length) safeSet(TUTORIAL_KEY, '1')
    }
  }, [report, running, beat])

  const exit = () => {
    const s = session.current
    if (s?.dirty) setUnsaved({ action: 'leave' })
    else leaveNow()
  }
  const freshLawn = () => {
    const s = session.current
    if (s?.dirty) setUnsaved({ action: 'fresh' })
    else void s?.startNew(true)
  }

  const left = report?.left ?? BUDGET
  const steps = [
    { label: 'Plant', done: !!report && (report.bySpecies[0] + report.bySpecies[1] > 0 || report.drapers > 0) },
    { label: 'Sprout', done: (report?.structures ?? 0) > 0 },
    { label: 'Grow up', done: (report?.matured ?? 0) > 0 },
    { label: 'Hold hands', done: !!report?.joined },
  ]
  const pickPlant = (id: number) => {
    setSpecies(id)
    setTool('plant')
  }
  /** A planting, rated from the light and water where it went. */
  // The season you can see: leaves, lawn, sky, light and weather in the air, following the real rain.
  const look = useCallback((step: number) => lookAt(step, game.env.rain), [game])

  const onPlanted = useCallback(
    (sp: number, cell: number) => {
      const w = game.sim.world
      say(plantLine(sp, verdict(w.suitability[sp][cell], w.sun[cell], WILD_SPECIES[sp].lightPreference, w.moistureMatch[sp][cell])))
    },
    [game, say],
  )

  const suggestion = !photo && !draft && !journalOpen ? suggestions[0] : undefined
  const dismiss = () => setSuggestions((q) => q.slice(1))

  return (
    <div className={`game${photo || draft ? ' is-photo' : ''}`}>
      <BuildViewport game={game} tool={tool} species={species} running={running} speed={speed} stepToken={0} revision={revision} surfaceView="off" onPlanted={onPlanted} onAdvance={applyWeather} look={look} inhabitants={showInhabitants} decorations={showDecorations} onReport={onReport} debug={debug} photo={photo || !!draft} onApi={onApi} observe={observe} />

      <div className="game-top-left">
        <button type="button" className="game-chip" onClick={exit} aria-label="Leave the game">
          ← Wildform
        </button>
        <div className="game-season" aria-label="Season and weather">
          <p className="game-season-name">
            <span aria-hidden="true">{now.season.emoji}</span> {now.season.name} <span className="game-season-year">· Year {now.year}</span>
          </p>
          <p className="game-season-weather">
            <span>
              {rainBadge(game.env.rain).emoji} {rainBadge(game.env.rain).word}
            </span>
            <span>☀️ {sunBadge(game.env.sunAzimuth)}</span>
          </p>
          <p className="game-season-next">
            {now.next.emoji} {now.next.name} in {now.left.toLocaleString()} steps
          </p>
        </div>
        <DebugPanel value={debug} onChange={setDebug} suitabilityFor={species === 1 ? 'Spreader' : species === 0 ? 'Climber' : 'Climber (the Draper hangs from edges and has no wall suitability of its own)'} step={report?.step ?? game.sim.step} />
      </div>

      <div className="game-objective" role="status">
        <p className="game-objective-title">{report?.goal ? 'They’re holding hands!' : 'Get these two buildings holding hands'}</p>
        <ol className="game-steps">
          {steps.map((s) => (
            <li key={s.label} className={s.done ? 'is-done' : ''}>
              <span aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ol>
      </div>

      <div className="game-top-right">
        <WorldMenu game={game} changes={report?.changes ?? game.changes} step={report?.step ?? game.sim.step} onReplaced={onReplaced} onSession={onSession} display={[
            { label: 'Show Inhabitants', checked: showInhabitants, onClick: () => setShowInhabitants(!showInhabitants) },
            { heading: 'Landscape', label: 'Show decorations', checked: showDecorations, onClick: () => setShowDecorations(!showDecorations) },
            { label: 'Density', value: DENSITY_NAMES[game.landscape.density], onClick: () => (game.setLandscape({ density: nextDensity(game.landscape.density) }), landBump((n) => n + 1)) },
            { label: 'New landscape', onClick: () => (newLandscape(game), landBump((n) => n + 1)) },
          ]} initialBrowse={initialBrowse} />
      </div>

      <div className="game-memories" role="group" aria-label="Photos and journal">
        <button type="button" className="game-chip" onClick={() => enterPhoto()} title="Photo Mode: stop time and frame a photo">
          <span aria-hidden="true">📷</span> Photo
        </button>
        <button
          type="button"
          className="game-chip"
          onClick={() => {
            setJournalAgents([...(viewport.current?.agents() ?? [])])
            setJournalName(session.current?.name ?? 'Untitled world')
            setJournalOpen(true)
          }}
          title="Your postcards, your inhabitants’ adventures, and what has grown"
        >
          <span aria-hidden="true">📖</span> Journal
        </button>
      </div>

      {suggestion && (
        <aside className="game-suggestion" role="status" aria-label="A moment worth remembering">
          <p className="game-suggestion-kicker">A moment worth remembering!</p>
          <p className="game-suggestion-title">{eventCaption(suggestion.event).title}</p>
          <div className="game-suggestion-actions">
            {suggestion.moment && (
              <button
                type="button"
                className="is-primary"
                onClick={() => {
                  const e = suggestion.event
                  const c = eventCaption(e)
                  setDraft({ ...suggestion.moment!, source: 'moment', title: c.title, caption: c.caption, seasonLabel: `${e.season} · Year ${e.year}`, worldName: worldName(), events: [e.id], inhabitants: e.inhabitant !== undefined ? [e.inhabitant] : [], structures: e.structure !== undefined ? [e.structure] : [] })
                  dismiss()
                }}
                title="The scene as it was when it happened, from your view then"
              >
                Keep this moment
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                enterPhoto(suggestion.event)
                dismiss()
              }}
            >
              Take a photo
            </button>
            <button type="button" onClick={dismiss} aria-label="Dismiss">
              Not now
            </button>
          </div>
        </aside>
      )}

      {photo && !draft && api && <PhotoMode api={api} describe={describe} onCapture={takePhoto} onExit={exitPhoto} />}
      {draft && (
        <PostcardEditor
          draft={draft}
          onSave={(c) => saveCard(draft, c)}
          onBack={() => {
            // From a suggested moment, back is back to the game; from a photo, back to composing.
            if (draft.source === 'moment') setPhoto(false)
            setDraft(null)
          }}
        />
      )}
      {journalOpen && <Journal world={worldKey} worldName={journalName} seed={game.seed} agents={journalAgents} onClose={() => setJournalOpen(false)} />}

      {beat < BEATS.length && !celebrate && (
        <div className="game-coach" role="dialog" aria-label={BEATS[beat].title}>
          <span className="game-coach-step">
            {beat + 1} / {BEATS.length}
          </span>
          <strong>{BEATS[beat].title}</strong>
          <p>{BEATS[beat].text}</p>
          <button
            type="button"
            onClick={() => {
              setBeat(BEATS.length)
              safeSet(TUTORIAL_KEY, '1')
            }}
          >
            I’ve got this
          </button>
        </div>
      )}

      <div className="game-toasts" aria-live="polite">
        {toasts.map((t) => (
          <p key={t.id} className="game-toast">
            {t.text}
          </p>
        ))}
      </div>

      <div className="game-toolbar" role="toolbar" aria-label="Tools">
        <div className="game-group">
          <button type="button" className={`game-tool${tool === 'build' ? ' is-active' : ''}`} onClick={() => setTool('build')} title="Click the lawn or a block to add one. Right-click removes.">
            <span className="game-tool-icon" aria-hidden="true">▣</span>
            Build
          </button>
          <button type="button" className={`game-tool${tool === 'remove' ? ' is-active' : ''}`} onClick={() => setTool('remove')} title="Click one of your blocks to take it away.">
            <span className="game-tool-icon" aria-hidden="true">✕</span>
            Remove
          </button>
          <span className={`game-blocks${left <= 3 ? ' is-low' : ''}`} title="Blocks you can still place">
            <strong>{left}</strong> blocks
          </span>
        </div>
        <div className="game-group">
          {PLANTS.map((p, k) => (
            <button key={p.id} type="button" className={`game-tool is-plant${tool === 'plant' && species === p.id ? ' is-active' : ''}`} style={{ ['--plant' as string]: p.swatch }} onClick={() => pickPlant(p.id)} title={`${p.hint} Right now: ${moods[k].word}.`}>
              <span className="game-mood" aria-label={`${p.name} feels: ${moods[k].word}`}>{moods[k].face}</span>
              <span className="game-tool-icon" aria-hidden="true">{p.arrow}</span>
              {p.name}
            </button>
          ))}
          <div className="game-seeds-wrap">
            <button
              type="button"
              className="game-blocks game-seeds"
              aria-expanded={seedsOpen}
              onClick={() => setSeedsOpen((o) => !o)}
              title={`Seeds you’ve planted — Climber ${seeds[0]}, Spreader ${seeds[1]}, Draper ${seeds[2]}${seedsComplete ? '' : ' (since this world was opened)'}`}
            >
              <strong>
                {seedTotal}
                {!seedsComplete && '+'}
              </strong>
              {seedTotal === 1 && seedsComplete ? 'seed' : 'seeds'}
            </button>
            {seedsOpen && (
              <div className="game-seeds-pop" role="status">
                <p className="game-seeds-head">Seeds planted</p>
                {PLANTS.map((p, k) => (
                  <p key={p.id} className="game-seeds-row">
                    <i style={{ background: p.swatch }} aria-hidden="true" />
                    {p.name}
                    <strong>{seeds[k]}</strong>
                  </p>
                ))}
                {!seedsComplete && <p className="game-seeds-note">This world was saved before seeds were counted: these are the ones planted since you opened it.</p>}
              </div>
            )}
          </div>
        </div>
        <div className="game-group">
          <button type="button" className={`game-play${running ? ' is-running' : ''}`} onClick={() => setRunning((v) => !v)} aria-label={running ? 'Pause' : 'Play'}>
            {running ? '❚❚' : '▶'}
          </button>
          <button type="button" className="game-speed" onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])} title="Speed">
            ⏩ {speed}×
          </button>
        </div>
      </div>

      <p className="game-mouse">Drag to look around · right-drag to move · scroll to zoom</p>

      {celebrate && report && (
        <div className="game-celebrate" role="dialog" aria-label="Goal complete">
          <div>
            <p className="game-celebrate-kicker">Goal complete</p>
            <h2>They’re holding hands!</h2>
            <p className="game-celebrate-stats">
              {plural(report.placed, 'block', 'blocks')} used · {plural(seedTotal, 'seed', 'seeds')}
              {!seedsComplete && '+'} planted · Year {now.year}, {now.season.name}
            </p>
            <p>The plants did the rest.</p>
            <div className="game-celebrate-actions">
              <button type="button" className="is-primary" onClick={() => setCelebrate(false)}>
                Keep growing
              </button>
              <button
                type="button"
                onClick={freshLawn}
              >
                Try a fresh lawn
              </button>
            </div>
          </div>
        </div>
      )}

      {unsaved && (
        <UnsavedDialog
          current={() => session.current}
          action={unsaved.action}
          onStay={() => setUnsaved(null)}
          onGo={() => {
            const action = unsaved.action
            setUnsaved(null)
            if (action === 'leave') leaveNow()
            else {
              setCelebrate(false)
              void session.current?.startNew(true)
            }
          }}
        />
      )}
    </div>
  )
}
