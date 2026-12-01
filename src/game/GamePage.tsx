import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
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
import { castForGame } from '../inhabitants/lookStore'
import { BuildGame, MINIMAL } from '../build/game'
import { newLayoutSeed, planGuidedStart, type Plan } from '../build/guidedStart'
import type { LayoutParams } from '../build/layout'
import { WorldMenu, type WorldSession } from '../build/WorldMenu'
import { DebugPanel, type DebugActions, type OrbitSetting } from './DebugPanel'
import { DEBUG_OFF, type DebugOptions } from '../build/debugLayer'
import { PRESETS, buildPreset, presetOverlays, type PresetId } from './demoPresets'
import type { RecordingView, CameraPose } from '../build/BuildViewport'
import { UnsavedDialog } from './UnsavedDialog'
import { useShowInhabitants } from '../inhabitants/visibility'
import { newLandscape, nextDensity, useShowDecorations } from '../build/landscapePrefs'
import { DENSITY_NAMES } from '../build/landscape'
import { WILD_SPECIES } from '../wildform/species'
import type { Route } from '../routes'
import { MERGED, OPEN_WORLDS_KEY, narrate, plantLine, verdict } from './narrator'
import { deserializeWorld, serializeWorld } from '../build/worldState'
import { HINTS, advance, blockSuggestion, grows, guidance, spotCandidates, loadPrefs, savePrefs, startTutorial, storyScenes, type HintId, type Prefs, type Scene, type Signal, type Spot, type Tutorial } from './onboarding'
import { CoachCard, HintCard, MomentPill, SetupCard, StoryCard } from './Guide'
import { CARDS, IDLE, MOMENT_MS, SETTLE_MS, TRAY_MAX, settle, visible, type CardId, type Held, type Waiting } from './notices'
import { isTyping } from '../keys'
import { HowToPlay } from './HowToPlay'
import { lookAt } from './seasonLook'
import { MOOD_NORMAL, WARNING_STEPS, moodFace, moodScores, rainBadge, seasonAt, sunBadge, weatherAt } from './seasons'
import '../build/build.css'
import './game.css'

const PLANTS = [
  { id: 0, name: 'Climber', arrow: '↑', swatch: WILD_SPECIES[0].look.swatch, hint: 'Goes up. Loves edges.' },
  { id: 1, name: 'Spreader', arrow: '↔', swatch: WILD_SPECIES[1].look.swatch, hint: 'Goes sideways. Loves sun.' },
  { id: DRAPER, name: 'Draper', arrow: '↓', swatch: DRAPER_SWATCH, hint: 'Hangs off edges. Very dramatic.' },
]

const SPEEDS = [1, 4, 16]
/** The Debug panel's saved cameras, per browser. */
const POSES_KEY = 'wildform.debug.poses'

type Toast = { id: number; text: string }

/**
 * A moment the game offers to remember: the event, the scene kept at the time (if it could be), and
 * a hint said with it when the hint came from the same event (the seasons, with the first season's
 * moment) — one card, where there used to be two.
 */
type Suggestion = { event: WorldEvent; moment: { blob: Blob; width: number; height: number } | null; hint?: HintId }
/** At most one suggestion of a kind this often, real seconds: a run of new structures is one offer, not five. */
const SUGGEST_COOLDOWN = 45_000
/** Suggestions waiting behind the one showing, at most. */
const SUGGEST_QUEUE = 2

/** A moment into the Journal's waiting list: only with a scene to keep (a capture that failed has none), and the oldest out past TRAY_MAX. */
const toTray = (tray: Suggestion[], s: Suggestion) => (s.moment ? [...tray, s].slice(-TRAY_MAX) : tray)

/**
 * The cards' clock (notices.ts). Dev only: a test can run it slower (`window.__noticeClock`) —
 * headless Chrome takes seconds a frame, and a 20 s pill there is gone within a few frames, before
 * a check can look at it. Everything the cards time reads this, so the test's clock is consistent.
 */
const noticeNow = () => (import.meta.env.DEV && (window as unknown as { __noticeClock?: () => number }).__noticeClock?.()) || Date.now()

const newLocalKey = () => `local:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/** This browser's storage for the player's onboarding, or none (a private window that blocks it). */
function storage() {
  try {
    return window.localStorage
  } catch {
    return null
  }
}


/**
 * Wildform, the game: Build's simulation, full-screen, with a HUD instead of
 * a sidebar and a voice instead of a log. Everything the player does goes
 * through the same BuildGame and BuildViewport as the Lab; only the
 * presentation is the game's.
 */
export function GamePage({ navigate }: { navigate: (route: Route) => void }) {
  const game = useMemo(() => {
    const g = new BuildGame()
    // New worlds' residents wear the player's designs (Creature Design), read as each world is made.
    g.cast = castForGame
    return g
  }, [])
  // Plant (a Climber) to begin with: planting is the game's first verb, and the lawn clicked while
  // looking around no longer lays a block nobody meant to.
  const [tool, setTool] = useState<Tool>('plant')
  const [species, setSpecies] = useState(0)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(4)
  // The Debug layer: display and timing only, kept for this visit — never saved with a world.
  const [debug, setDebug] = useState<DebugOptions>(DEBUG_OFF)
  /** Recording (the Debug panel's Presentation): the game's own UI hidden, and the panel too (` brings it back). */
  const [recording, setRecording] = useState({ hideUI: false, hidePanel: false })
  /** The recording turntable: on or off, degrees a second, and which way (1 anticlockwise from above). */
  const [orbit, setOrbit] = useState<OrbitSetting>({ on: false, speed: 6, dir: 1 })
  /** A demonstration or seeded world just loaded: the next replaced world isn't a new world's setup. */
  const demoWorld = useRef(false)
  /** Saved cameras for recording, kept in this browser. */
  const [poses, setPoses] = useState<(CameraPose | null)[]>(() => {
    try {
      const v = JSON.parse(window.localStorage.getItem(POSES_KEY) ?? '[]')
      return Array.isArray(v) ? [0, 1, 2].map((k) => v[k] ?? null) : [null, null, null]
    } catch {
      return [null, null, null]
    }
  })
  const [, setLandTick] = useState(0)
  const [revision, setRevision] = useState(0)
  const [report, setReport] = useState<GameReport | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [celebrate, setCelebrate] = useState(false)
  // --- the opening: the story, the tutorial and the hints (onboarding.ts) — the player's, not the world's ---
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs(storage()))
  const prefsRef = useRef(prefs)
  useEffect(() => {
    prefsRef.current = prefs
  })
  const updatePrefs = useCallback((f: (p: Prefs) => Prefs) => {
    const next = f(prefsRef.current)
    prefsRef.current = next
    savePrefs(storage(), next)
    setPrefs(next)
  }, [])
  /** The story showing, and whether the tutorial follows it. */
  const [story, setStory] = useState<{ scenes: Scene[]; i: number; then: boolean } | null>(null)
  const [tutorial, setTutorial] = useState<Tutorial | null>(null)
  const tutorialRef = useRef(tutorial)
  useEffect(() => {
    tutorialRef.current = tutorial
  })
  const send = useCallback((sig: Signal) => setTutorial((t) => (t ? advance(t, sig) : t)), [])
  const [spot, setSpot] = useState<Spot | null>(null)
  /**
   * A new world's setup, before anything happens in it: Guided or Minimal Start, Regenerate
   * Buildings, Begin. Over the real world, drawn by the real renderer — what it shows is what the
   * world will be. `then`: the guidance that follows Begin (the story, the tutorial, or none).
   */
  const [setup, setSetup] = useState<{ kind: 'guided' | 'minimal'; plan: Plan | null; then: 'story' | 'tutorial' | null } | null>(null)
  const setupRef = useRef(setup)
  /** The plan that made this world's starting architecture, this visit (Debug shows why it was chosen); null for one opened from a save. */
  const [startPlan, setStartPlan] = useState<Plan | null>(null)
  /** The last Guided layout's blocks: Regenerate passes over one that shares most of them. */
  const lastLayout = useRef<Uint8Array | null>(null)
  /** The start chosen last, this visit: a new world's setup opens on it (Guided at first). */
  const startKind = useRef<'guided' | 'minimal'>('guided')
  /** The player's blocks and each plant's seeds at the last report: a rise is a placement the game confirmed. */
  const placedSeen = useRef<number | null>(null)
  const speciesSeen = useRef<[number, number, number] | null>(null)
  const [hints, setHints] = useState<{ id: HintId; structure?: number; signedOut?: boolean }[]>([])
  const [helpOpen, setHelpOpen] = useState(false)
  /** The world's first crossing, as it happens: who, for the moment it is shown. */
  const [crossing, setCrossing] = useState<{ id: number; name: string } | null>(null)
  /** Seeds planted at the last report: a rise is a planting the game confirmed. */
  const seedsSeen = useRef<number | null>(null)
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
  /**
   * Moments offered: the queue shown one at a time (as a pill), and those that waited their time or
   * didn't fit, kept in the Journal to keep later. One state, so a moment moves between them in one step.
   * Only for this visit: each holds a capture, and none is saved with the world.
   */
  const [moments, setMoments] = useState<{ queue: Suggestion[]; tray: Suggestion[] }>({ queue: [], tray: [] })
  /** The card on screen (notices.ts), settled on a quarter-second tick from what is waiting. */
  const [held, setHeld] = useState<Held>(IDLE)
  const heldRef = useRef<Held>(IDLE)
  const waiting = useRef<Pick<Waiting, 'takeover' | 'ready'>>({ takeover: true, ready: Object.fromEntries(CARDS.map((c) => [c, null])) as Record<CardId, null> })
  const expireCard = useRef((c: CardId) => void c)
  /** Until when the player's hands are on the world: held while a button is down on it, and SETTLE_MS after. */
  const busyUntil = useRef(-Infinity)
  /** The card pointed at or focused: its clock stops (notices.ts LIFETIME). */
  const cardHeld = useRef(false)
  useEffect(() => {
    const id = window.setInterval(() => {
      const r = settle(heldRef.current, { ...waiting.current, busyUntil: busyUntil.current, hovered: cardHeld.current }, noticeNow())
      if (r.expire) {
        expireCard.current(r.expire)
        // Gone now, as far as the tick knows, until the render that follows says what is next.
        waiting.current = { ...waiting.current, ready: { ...waiting.current.ready, [r.expire]: null } }
      }
      // Dev only: every change of card, with the time — for headless checks of the rules.
      if (import.meta.env.DEV && (r.expire || r.held.key !== heldRef.current.key)) {
        const w = window as unknown as { __noticeLog?: unknown[] }
        ;(w.__noticeLog ??= []).push({ t: noticeNow(), key: r.held.key, since: r.held.since, expire: r.expire })
      }
      if (r.held !== heldRef.current) {
        // Another card: no pointerleave comes when the one pointed at is replaced, so its hold goes with it.
        if (r.held.key !== heldRef.current.key) cardHeld.current = false
        heldRef.current = r.held
        setHeld(r.held)
      }
    }, 250)
    // On the world itself — its canvas — not on the HUD over it.
    const down = (e: PointerEvent) => {
      if (e.target instanceof HTMLCanvasElement) busyUntil.current = Infinity
    }
    const up = () => {
      if (busyUntil.current === Infinity) busyUntil.current = noticeNow() + SETTLE_MS
    }
    const wheel = (e: WheelEvent) => {
      if (e.target instanceof HTMLCanvasElement && busyUntil.current !== Infinity) busyUntil.current = noticeNow() + SETTLE_MS
    }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    window.addEventListener('wheel', wheel, { capture: true, passive: true })
    return () => {
      window.clearInterval(id)
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      window.removeEventListener('wheel', wheel, true)
    }
  }, [])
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
  const chronicle = useRef<{ c: Chronicle; pending: WorldEvent[] | null; store: boolean } | null>(null)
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
      // The tutorial hears what the game reports: a planting it counted, growth, someone awake.
      const planted = r.seeds[0] + r.seeds[1] + r.seeds[2]
      if (seedsSeen.current !== null && planted > seedsSeen.current) {
        const before = speciesSeen.current
        const sp = before ? r.seeds.findIndex((n, k) => n > before[k]) : -1
        send({ type: 'plant_placed', species: sp >= 0 ? sp : undefined })
      }
      seedsSeen.current = planted
      speciesSeen.current = [...r.seeds]
      if (placedSeen.current !== null && r.placed > placedSeen.current) send({ type: 'block_placed' })
      placedSeen.current = r.placed
      send({ type: 'growth', cells: r.grown, step: r.step })
      const woke = game.residents.filter((x) => x.awakenedAt !== null).sort((p, q) => p.awakenedAt! - q.awakenedAt!)[0]
      if (woke) send({ type: 'inhabitant_awakened', id: woke.id, name: nameFor(game.seed, woke.id) })
      const keys = r.events.map((e) => `${e.step}|${e.text}`)
      // The first report (a fresh or loaded world) says nothing about its history.
      if (!seen.current) {
        seen.current = new Set(keys)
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
      if (r.merged && !wasMerged.current) say(MERGED)
      wasMerged.current = r.merged
      if (r.goal && !wasGoal.current) {
        // Celebrated without stopping time: the world carries on behind the card.
        setCelebrate(true)
        // Whatever step the tutorial was on, the player has done the whole thing.
        setTutorial((t) => (t ? { ...t, step: 'done' } : t))
      }
      wasGoal.current = r.goal
    },
    [say, syncWorldKey, send, game],
  )

  const worldName = () => session.current?.name ?? 'Untitled world'

  /** A hint, queued once: not if it has been seen, or is already waiting. */
  const offerHint = useCallback((id: HintId, structure?: number) => {
    if (prefsRef.current.hints.includes(id)) return
    const signedOut = !!session.current?.signedOut
    setHints((q) => (q.some((h) => h.id === id) ? q : [...q, { id, structure, signedOut }]))
  }, [])

  /** A moment offered, with the hint its event brings (if any) said on the same card — or, if the moment isn't offered, on its own. */
  const offer = useCallback(async (e: WorldEvent, hint?: HintId) => {
    const t = Date.now()
    const kind = e.type === 'discovery' ? 'discovery' : e.type
    if (t - (lastSuggested.current.get(kind) ?? -Infinity) < SUGGEST_COOLDOWN) {
      if (hint) offerHint(hint)
      return
    }
    lastSuggested.current.set(kind, t)
    // The scene now, kept: a brief moment is gone by the time the player looks. One picture, not a recording.
    let moment: Suggestion['moment']
    try {
      moment = (await viewport.current?.capture(1600)) ?? null
    } catch {
      moment = null
    }
    const s: Suggestion = { event: e, moment, hint: hint && !prefsRef.current.hints.includes(hint) ? hint : undefined }
    setMoments((m) => {
      if (m.queue.some((x) => x.event.id === e.id) || m.tray.some((x) => x.event.id === e.id)) return m
      // More than the queue holds: the extra goes straight to the Journal's waiting moments, not lost.
      return m.queue.length > SUGGEST_QUEUE ? { ...m, tray: toTray(m.tray, s) } : { ...m, queue: [...m.queue, s] }
    })
  }, [offerHint])

  /**
   * What the game makes of a world's milestones as they happen (never those found already there,
   * which are `quiet`): the first crossing celebrated, the later lessons offered as hints.
   */
  const milestones = useCallback(
    (events: WorldEvent[], offered: boolean) => {
      for (const e of events) {
        if (e.quiet) continue
        if (e.key === 'first-crossing' && e.inhabitant !== undefined) setCrossing({ id: e.inhabitant, name: e.name ?? nameFor(game.seed, e.inhabitant) })
        if (e.type === 'discovery') offerHint('mutation', e.structure)
        // A season offered as a moment says its hint on the same card (offer); otherwise on its own.
        if (e.type === 'season' && !(offered && suggestible(e))) offerHint('season')
        // An early moment worth keeping the world for: saving, mentioned once — unless this build can't save at all.
        if ((e.key === 'first-awakening' || e.type === 'discovery') && !session.current?.id && !session.current?.blocked?.startsWith('Saving needs Firebase')) offerHint('save')
      }
    },
    [game, offerHint],
  )

  /** Into the journal (when there is one), a postcard offered for the milestones among them, and the milestones celebrated. */
  const record = useCallback(
    (c: Chronicle, events: WorldEvent[], store = true) => {
      if (!events.length) return
      milestones(events, store)
      if (store) {
        void putEvents(events)
          .then(() => touchWorld({ key: c.world, name: session.current?.name ?? 'Untitled world', at: Date.now(), saved: c.world.startsWith('world:') }))
          .catch(() => undefined)
        for (const e of events) if (suggestible(e)) void offer(e, e.type === 'season' ? 'season' : undefined)
      }
      // Someone woke: said once, in the game's own voice — not every tick, and not for one already up.
      for (const e of events) if (e.type === 'inhabitant_awakened' && !e.quiet && e.key !== 'first-awakening') say(`${e.name} woke up!`)
    },
    [offer, say, milestones],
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
    const state = { c, pending: c.prime(game) as WorldEvent[] | null, store: true }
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
        // No journal storage (a private window): the game plays on with nothing remembered — but the
        // chronicle keeps watching, so a first crossing is still celebrated and hints still come.
        if (chronicle.current !== state) return
        state.store = false
        const held = state.pending ?? []
        state.pending = null
        record(c, held, false)
      })
  }, [worldKey, game, record])

  const observe = useCallback(
    (g: Game, agents: Inhabitant[], nav: NavGraph | null) => {
      const ch = chronicle.current
      if (!ch || ch.c.world !== worldKeyRef.current) return
      const events = ch.c.observe(g, agents, nav)
      if (!events.length) return
      if (ch.pending) ch.pending.push(...events)
      else record(ch.c, events, ch.store)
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
  /** A moment, as a postcard to write: the scene captured when it happened. */
  const keepMoment = (s: Suggestion) => {
    if (!s.moment) return
    const e = s.event
    const c = eventCaption(e)
    setDraft({ ...s.moment, source: 'moment', title: c.title, caption: c.caption, seasonLabel: `${e.season} · Year ${e.year}`, worldName: worldName(), events: [e.id], inhabitants: e.inhabitant !== undefined ? [e.inhabitant] : [], structures: e.structure !== undefined ? [e.structure] : [] })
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
    setMoments({ queue: [], tray: [] })
    setRunning(false)
    setCelebrate(false)
    setCrossing(null)
    seen.current = null
    seedsSeen.current = null
    speciesSeen.current = null
    placedSeen.current = null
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

  // --- the opening: story, tutorial, hints ---
  /** A twin of the world as it is now (a serialized copy): growth there is the world's own. */
  const twin = useCallback(() => {
    const w = serializeWorld(game)
    const t = new BuildGame()
    t.load(deserializeWorld(w.head, w.body))
    return t
  }, [game])
  /**
   * A good first spot (onboarding.ts' firstSpot), searched one trial a tick so the world keeps moving
   * — in one go it held the page for 1.8 s in a headless dev build. A newer search (a new world)
   * makes an older one stop.
   */
  const searching = useRef(0)
  const findSpot = useCallback(() => {
    const run = ++searching.current
    setSpot(null)
    const t0 = performance.now()
    const queue = spotCandidates(game)
    const next = () => {
      if (run !== searching.current) return
      const c = queue.shift()
      if (!c) return
      if (grows(twin, c.cell)) {
        if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__spotMs = Math.round(performance.now() - t0)
        setSpot(c)
      } else window.setTimeout(next, 0)
    }
    window.setTimeout(next, 0)
  }, [game, twin])
  const startStory = useCallback(
    (then: boolean) => {
      // Its third card looks at the spot if one has been found by then (the search runs meanwhile), else at both buildings.
      const sleepers = game.residents.filter((r) => r.awakenedAt === null).length
      setStory({ scenes: storyScenes(sleepers, sleepers > 0, game.buildingCount), i: 0, then })
    },
    [game],
  )
  // --- a new world's setup: Guided or Minimal Start, Regenerate Buildings, Begin ---
  /** The plan last made for this world's Guided Start: back from Minimal, it comes back rather than a new one. */
  const guidedPlan = useRef<Plan | null>(null)
  /**
   * The world's starting architecture, chosen: Guided (planned for this world's seed and land,
   * guidedStart.ts — a new layout seed when regenerating, the previous layout passed over) or
   * Minimal (the lawn's two blocks). Only while the world is pristine (BuildGame.setStart refuses
   * otherwise): the terrain, the seed and the land stay as they are.
   */
  const chooseStart = useCallback(
    (kind: 'guided' | 'minimal', regenerate = false) => {
      const cur = setupRef.current
      if (!cur || !game.pristine) return
      let plan: Plan | null = null
      if (kind === 'guided') {
        const kept = guidedPlan.current
        if (!regenerate && kept && kept.worldSeed === game.seed) plan = kept
        else {
          // Dev only: a layout seed to start from, so a headless check can drive a known layout.
          const dev = import.meta.env.DEV ? (window as unknown as { __layoutSeed?: number }).__layoutSeed : undefined
          const layoutSeed = !regenerate && typeof dev === 'number' ? dev : newLayoutSeed()
          plan = planGuidedStart({ worldSeed: game.seed, layoutSeed, landscape: game.landscape, avoid: regenerate ? (lastLayout.current ?? undefined) : undefined })
        }
        if (plan.chosen) lastLayout.current = plan.chosen.cells
        guidedPlan.current = plan
        if (!game.setStart(plan.start)) return
      } else if (!game.setStart(MINIMAL)) return
      startKind.current = kind
      setStartPlan(plan)
      const next = { ...cur, kind, plan }
      setupRef.current = next
      setSetup(next)
      onReplaced()
      viewport.current?.focus({ kind: 'overview' }, 0.8)
      if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__setup = { kind, variant: plan?.chosen?.variant, hops: plan?.chosen?.metrics.hops.map((h) => [h.a, h.b, h.strength, h.faces, h.gap]), layoutSeed: plan?.layoutSeed, candidate: plan?.chosen?.index, fallback: plan?.fallback, ms: plan && Math.round(plan.ms), metrics: plan?.chosen?.metrics }
    },
    [game, onReplaced],
  )
  /** Opens the setup on a new world (nothing has happened in it), then the guidance `then` after Begin. False if it can't. */
  const openSetup = useCallback(
    (then: 'story' | 'tutorial' | null) => {
      if (!game.pristine) return false
      // Already open (the first world's setup, asked for twice as the page settles): only what follows it changes.
      const cur = setupRef.current
      if (cur) {
        const next = { ...cur, then: then ?? cur.then }
        setupRef.current = next
        setSetup(next)
        return true
      }
      guidedPlan.current = null
      const s = { kind: startKind.current, plan: null, then }
      setupRef.current = s
      setSetup(s)
      // A frame for the card to appear before the plan's few hundred milliseconds.
      window.setTimeout(() => chooseStart(startKind.current), 30)
      return true
    },
    [game, chooseStart],
  )
  const beginWorld = useCallback(() => {
    const cur = setupRef.current
    setupRef.current = null
    setSetup(null)
    if (!cur) return
    findSpot()
    if (cur.then === 'story') startStory(true)
    else if (cur.then === 'tutorial') setTutorial(startTutorial())
  }, [findSpot, startStory])

  // A new world (Begin a New World, or /play opened directly) opens on its setup, then with whatever
  // guidance the player hasn't had; Continue — a saved world — with neither. Once, when the camera is ready.
  const opened = useRef(false)
  useEffect(() => {
    if (!api || opened.current) return
    if (initialBrowse) {
      opened.current = true
      return
    }
    const g = guidance(prefsRef.current)
    // After the first frame. Marked as started only when it starts: marked first, a new camera API inside the 60 ms (the
    // viewport mounting twice in development) cancelled the timer, and the opening never began.
    const id = window.setTimeout(() => {
      if (opened.current) return
      opened.current = true
      openSetup(g.story ? 'story' : g.tutorial ? 'tutorial' : null)
    }, 60)
    return () => window.clearTimeout(id)
  }, [api, initialBrowse, openSetup])

  // Each story card moves the camera to what it is about.
  useEffect(() => {
    if (!story || !api) return
    const view = story.scenes[story.i].view
    if (view === 'wide') {
      api.focus({ kind: 'wide' }, 0)
      api.focus({ kind: 'overview' }, 6)
    } else if (view === 'nest') {
      const r = spot?.resident ?? game.residents.find((x) => x.awakenedAt === null)?.id
      if (r !== undefined) api.focus({ kind: 'nest', resident: r }, 3)
    } else if (view === 'spot' && spot) api.focus({ kind: 'cell', cell: spot.cell }, 2.5)
    else api.focus({ kind: 'overview' }, 3)
  }, [story, api, spot, game])
  const endStory = useCallback(
    (skipped: boolean) => {
      const then = story?.then ?? false
      setStory(null)
      api?.focus({ kind: 'overview' }, 1.5)
      updatePrefs((p) => ({ ...p, story: p.story === 'unseen' ? (skipped ? 'skipped' : 'seen') : p.story }))
      if (then) setTutorial(startTutorial())
    },
    [story, api, updatePrefs],
  )
  const nextScene = useCallback(() => {
    if (!story) return
    if (story.i + 1 >= story.scenes.length) endStory(false)
    else setStory({ ...story, i: story.i + 1 })
  }, [story, endStory])
  const skipStory = useCallback(() => endStory(true), [endStory])

  // The tutorial finished or skipped: remembered for the player (once per run) — and from then on
  // it is over (`guiding` below), though the finished state stays until a world or a replay replaces it.
  const finished = useRef<Tutorial | null>(null)
  useEffect(() => {
    if (!tutorial || (tutorial.step !== 'done' && tutorial.step !== 'skipped') || finished.current === tutorial) return
    finished.current = tutorial
    const how = tutorial.step
    updatePrefs((p) => ({ ...p, tutorial: how }))
    if (how === 'done') say('You’ve got the hang of it. Happy growing!')
  }, [tutorial, updatePrefs, say])
  /** The tutorial, while it is running. */
  const guiding = tutorial && tutorial.step !== 'done' && tutorial.step !== 'skipped' ? tutorial : null

  // The ring on the suggested spot: in the story's third card, and while the tutorial is getting the
  // first seed in (or that seed is stuck). Gone once it's planted.
  const ring = !!spot && ((story && story.scenes[story.i].view === 'spot') || (!story && guiding && (guiding.step === 'look' || guiding.step === 'plant' || (guiding.step === 'grow' && guiding.stuck))))
  useEffect(() => {
    api?.mark(ring && spot ? spot.cell : null)
  }, [api, ring, spot])
  useEffect(() => {
    // Dev only: where the opening suggests planting, and the tutorial's state — for headless checks.
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__onboarding = { spot, tutorial, story: story && { i: story.i, n: story.scenes.length }, hints: hints.map((h) => h.id) }
  })

  // Another world in place of this one. Opened from My worlds: its own story, so no guidance. A new
  // one, while the tutorial runs: the tutorial starts over on it, with a spot of its own.
  const firstRevision = useRef(true)
  useEffect(() => {
    if (firstRevision.current) {
      firstRevision.current = false
      return
    }
    // The setup's own change of buildings: the same new world, still being set up.
    if (setupRef.current) return
    setHints([])
    // A demonstration world (the Debug panel): set up already — no setup card, no tutorial over it.
    if (demoWorld.current) {
      demoWorld.current = false
      setStory(null)
      setTutorial(null)
      searching.current++
      setSpot(null)
      return
    }
    if (session.current?.id) {
      setStartPlan(null)
      setStory(null)
      setTutorial(null)
      searching.current++
      setSpot(null)
      return
    }
    const id = window.setTimeout(() => {
      // The page's first world is the opening's to set up (with the story or the tutorial after it).
      if (!opened.current) return
      // A new world: its setup first, and the tutorial starts over after Begin if it was running.
      const t = tutorialRef.current
      const going = !!t && t.step !== 'done' && t.step !== 'skipped'
      if (openSetup(going ? 'tutorial' : null)) {
        if (going) setTutorial(null)
        searching.current++
        setSpot(null)
        return
      }
      findSpot()
      if (going) setTutorial(startTutorial())
    }, 60)
    return () => window.clearTimeout(id)
  }, [revision, findSpot, openSetup])

  const replayTutorial = () => {
    setHelpOpen(false)
    setStory(null)
    findSpot()
    setTutorial(startTutorial())
  }
  const replayStory = () => {
    setHelpOpen(false)
    findSpot()
    startStory(!!guiding)
    setTutorial(null)
  }
  const seenHint = useCallback((id: HintId) => updatePrefs((p) => (p.hints.includes(id) ? p : { ...p, hints: [...p.hints, id] })), [updatePrefs])
  const hint = hints[0]
  const dismissHint = useCallback(() => {
    if (hint) seenHint(hint.id)
    setHints((q) => q.slice(1))
  }, [hint, seenHint])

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

  // `: the Debug panel back, when recording hid it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '`' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      e.preventDefault()
      setRecording((r) => ({ ...r, hidePanel: !r.hidePanel }))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The turntable follows the panel's setting — and comes back on a remounted viewport, which starts still.
  useEffect(() => {
    api?.orbit(orbit.on ? orbit.speed * orbit.dir : 0)
  }, [api, orbit])
  // O: the turntable on and off, for when recording has hidden the panel. It starts one only in
  // recording mode — a player's stray O shouldn't set the camera turning with nothing on screen to
  // say why — and always stops one.
  const recordingOn = recording.hideUI || recording.hidePanel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'o' && e.key !== 'O') || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return
      setOrbit((o) => (o.on || recordingOn ? { ...o, on: !o.on } : o))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [recordingOn])

  // --- the Debug panel's worlds and views: presets, seeds, the recording cameras ---
  /**
   * Replaces the world with one `apply` makes, detached from any saved record (WorldMenu's adopt),
   * then sets what the preset or seeds ask for. The setup card, if open, closes: this world is set up.
   */
  const loadWorld = useCallback(
    async (name: string, apply: () => Plan | null, after?: (plan: Plan | null) => void) => {
      const s = session.current
      if (!s) return
      let plan: Plan | null = null
      const ok = await s.adopt(name, () => {
        setupRef.current = null
        setSetup(null)
        demoWorld.current = true
        plan = apply()
      })
      if (!ok) return
      guidedPlan.current = plan
      lastLayout.current = (plan as Plan | null)?.chosen?.cells ?? null
      setStartPlan(plan)
      after?.(plan)
    },
    [],
  )
  const recordingView = useCallback(
    (k: RecordingView | 'close'): boolean => {
      const v = viewport.current
      if (!v) return false
      if (k !== 'close') {
        v.closeUps(false)
        v.view(k)
        return true
      }
      const sel = debug.select
      if (sel?.kind === 'structure') return v.focus({ kind: 'structure', id: sel.id }, 1.2)
      if (sel?.kind === 'inhabitant') return v.focus({ kind: 'inhabitant', id: sel.id }, 1.2)
      const cell = v.debugReadout(debug)?.tip?.decision.cell
      if (cell === undefined) return false
      // A tip's eight neighbours are a quarter of a growth unit apart: framed from about two units
      // off the wall (scene units are growth units ÷ 3), a little above, with the near limit lifted.
      const b = game.building
      const t: [number, number, number] = [b.px[cell] / 3, b.py[cell] / 3, b.pz[cell] / 3]
      const n = [b.nx[cell], b.ny[cell], b.nz[cell]]
      v.closeUps(true)
      v.setPose({ target: t, position: [t[0] + n[0] * 1.6 + 0.35, t[1] + n[1] * 1.6 + 0.55, t[2] + n[2] * 1.6 + 0.35] }, 1.2)
      return true
    },
    [debug, game],
  )
  const recordingViewRef = useRef(recordingView)
  useEffect(() => {
    recordingViewRef.current = recordingView
  })
  const regenerate = useCallback(
    (o: { world: number; land: number; layout: number | null; params: Partial<LayoutParams> }, keepCamera = false) =>
      loadWorld(
        `Seed ${o.world}${o.layout !== null ? ` · layout ${o.layout}` : ''}`,
        () => {
          const landscape = { ...game.landscape, seed: o.land }
          const plan = o.layout !== null ? planGuidedStart({ worldSeed: o.world, layoutSeed: o.layout, landscape, params: o.params }) : null
          game.newWorld(o.world, plan ? plan.start : MINIMAL)
          if (o.land !== o.world) game.setLandscape({ seed: o.land })
          return plan
        },
        () => {
          if (!keepCamera) viewport.current?.view('iso', 0.8)
        },
      ),
    [game, loadWorld],
  )
  const debugActions: DebugActions = {
    readout: () => viewport.current?.debugReadout(debug) ?? null,
    preset: (id: PresetId) => {
      const p = PRESETS.find((x) => x.id === id)!
      void loadWorld(`Demo: ${p.title.replace(/^\S+ · /, '')}`, () => buildPreset(game, id).plan, () => {
        setDebug((d) => presetOverlays(p, d))
        setSpeed(p.run.speed)
        setRunning(p.run.running)
        // A tick or two once the trace is on (the Debug layer turns it on in its first frame), so a
        // paused preset has a decision to show; then the view, after the new world's first frames.
        if (p.ticks) window.setTimeout(() => setDebug((d) => ({ ...d, stepToken: d.stepToken + p.ticks! })), 250)
        // A close-up waits for what it frames (the first decision, a slow first frame): tried a few times.
        let tries = 0
        const frame = () => {
          if (!recordingViewRef.current(p.view) && ++tries < 12) window.setTimeout(frame, 300)
        }
        window.setTimeout(frame, p.ticks ? 500 : 120)
      })
    },
    nextLayout: (d) => {
      const r = game.start
      if (r.kind !== 'guided') return
      void regenerate({ world: game.seed, land: game.landscape.seed, layout: Math.max(0, r.layoutSeed + d), params: {} }, true)
    },
    regenerate: (o) => void regenerate(o),
    landSeed: game.landscape.seed,
    density: game.landscape.density,
    setLand: (o) => {
      game.setLandscape(o)
      setLandTick((t) => t + 1)
    },
    view: recordingView,
    savePose: (k) => {
      const v = viewport.current
      if (!v) return
      const next = poses.map((p, i) => (i === k ? v.pose() : p))
      setPoses(next)
      try {
        window.localStorage.setItem(POSES_KEY, JSON.stringify(next))
      } catch {
        // A private window: the poses last this visit.
      }
    },
    restorePose: (k) => {
      const p = poses[k]
      if (p) viewport.current?.setPose(p)
    },
    poses: poses.map((p) => !!p),
    recording,
    setRecording,
    orbit,
    setOrbit,
  }

  // Dev only: the Debug panel's own actions and Play's controls, for the final review's
  // frame-by-frame capture (scripts/capture). The same functions the panel's buttons call — a
  // capture loads a preset, sets overlays and hides the UI exactly as a person recording would.
  // What changes every render is read through a ref, so the hook itself is set once.
  // `commits` counts the renders committed (this effect runs after each, with the viewport's own
  // effects): a capture waits for it to move after setting state, rather than for a timer. A
  // zero-delay wait let a Play press land one frame late in one take and two in another.
  const reviewLive = useRef<{ actions: DebugActions; api: ViewportApi | null; state: Record<string, unknown>; commits: number } | null>(null)
  useEffect(() => {
    reviewLive.current = { actions: debugActions, api: viewport.current, state: { debug, running, speed, tool, species, recording, orbit, setup: !!setup, story: !!story }, commits: (reviewLive.current?.commits ?? 0) + 1 }
  })
  useEffect(() => {
    if (!import.meta.env.DEV) return
    ;(window as unknown as Record<string, unknown>).__review = {
      game,
      get actions() {
        return reviewLive.current?.actions
      },
      get api() {
        return reviewLive.current?.api
      },
      get state() {
        return reviewLive.current?.state
      },
      get commits() {
        return reviewLive.current?.commits ?? 0
      },
      setDebug: (patch: Partial<DebugOptions> | ((d: DebugOptions) => DebugOptions)) => setDebug((d) => (typeof patch === 'function' ? patch(d) : { ...d, ...patch })),
      // The panel's own way in for a world it makes (presets, seeds): detached from any save.
      loadWorld,
      setRunning,
      setSpeed,
      setTool,
      setSpecies,
    }
  }, [game, loadWorld])

  // F: the browser's full screen, in and out — Esc leaves it too, the browser's own way. Not while
  // typing (a postcard's caption, a world's name), where F is a letter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key !== 'f' && e.key !== 'F') || e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTyping(e.target)) return
      e.preventDefault()
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
      else if (document.fullscreenEnabled) void document.documentElement.requestFullscreen().catch(() => say('Full screen isn’t available here.'))
      else say('Full screen isn’t available in this browser.')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [say])

  // --- the cards: one at a time, by priority (notices.ts) ---
  /** On a card's container: pointed at or tabbed into, its clock stops. */
  const holdClock = {
    onPointerEnter: () => (cardHeld.current = true),
    onPointerLeave: () => (cardHeld.current = false),
    onFocus: () => (cardHeld.current = true),
    onBlur: (e: FocusEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) cardHeld.current = false
    },
  }
  const covered = photo || !!draft || journalOpen || helpOpen || !!unsaved
  const pill = moments.queue[0]
  const ready: Record<CardId, string | null> = {
    celebrate: celebrate && report ? 'goal' : null,
    crossing: crossing ? `crossing:${crossing.id}` : null,
    coach: guiding ? 'tutorial' : null,
    hint: hint ? `hint:${hint.id}` : null,
    moment: pill ? `moment:${pill.event.id}` : null,
  }
  const takeover = covered || !!story || !!setup
  const card = visible(held, { takeover, ready })
  // The build step's block, where the game would take one — worked out again each render, so it
  // follows the town as it changes (a homesOf and a ring of cells: well under a millisecond).
  const suggest = guiding?.step === 'build' ? blockSuggestion(game) : null
  const markedBlock = card === 'coach' && suggest ? suggest : null
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__suggest = suggest
  })
  useEffect(() => {
    api?.markBlock(markedBlock)
  }, [api, markedBlock?.[0], markedBlock?.[1], markedBlock?.[2]]) // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * What the pill says under its title, if anything: the hint its event brought (the seasons), or —
   * on the first one — where moments go. Marked seen when the pill goes, however it goes.
   */
  const pillLine = !pill ? null : pill.hint ? HINTS[pill.hint].text : !prefs.hints.includes('postcard') ? HINTS.postcard.text : null
  const pillSaid = () => {
    if (!pill) return
    if (pill.hint) seenHint(pill.hint)
    else if (pillLine) seenHint('postcard')
  }
  const dismissPill = () => {
    pillSaid()
    setMoments((m) => ({ ...m, queue: m.queue.slice(1) }))
  }
  // The tick's view of the screen, and what it does when a pill's time is up: into the Journal.
  useEffect(() => {
    waiting.current = { takeover, ready }
    // A card whose time is up (notices.ts LIFETIME): a moment into the Journal, a hint as read, a crossing as celebrated.
    expireCard.current = (c) => {
      if (c === 'moment') {
        pillSaid()
        setMoments((m) => (m.queue.length ? { queue: m.queue.slice(1), tray: toTray(m.tray, m.queue[0]) } : m))
      } else if (c === 'hint') dismissHint()
      else if (c === 'crossing') setCrossing(null)
    }
  })
  /** What the tutorial points at in the toolbar. */
  const coached = story || !guiding ? null : guiding.step === 'plant' ? 'climber' : guiding.step === 'grow' && !guiding.stuck ? (running ? 'speed' : 'play') : guiding.step === 'build' ? (tool === 'build' ? null : 'build') : guiding.step === 'plants' ? 'plants' : null
  const coach = (on: boolean) => (on ? ' is-coached' : '')
  const joining = () => game.living.find((l) => l.matured && l.ends.to)?.id ?? game.living.find((l) => l.ends.to)?.id

  return (
    <div className={`game${photo || draft ? ' is-photo' : ''}${story || setup ? ' is-story' : ''}${setup ? ' is-setup' : ''}${recording.hideUI ? ' is-recording' : ''}${recording.hidePanel ? ' is-recording-bare' : ''}`}>
      <BuildViewport game={game} tool={tool} species={species} running={running} speed={speed} stepToken={0} revision={revision} surfaceView="off" onPlanted={onPlanted} onSay={say} onAdvance={applyWeather} look={look} inhabitants={showInhabitants} decorations={showDecorations} onReport={onReport} debug={debug} photo={photo || !!draft || !!setup} onApi={onApi} observe={observe} />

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
        <DebugPanel value={debug} onChange={setDebug} suitabilityFor={species === 1 ? 'Spreader' : species === 0 ? 'Climber' : 'Climber (the Draper hangs from edges and has no wall suitability of its own)'} step={report?.step ?? game.sim.step} start={{ record: game.start, worldSeed: game.seed, plan: startPlan }} placed={report?.placed ?? 0} actions={debugActions} />
        {/* The one card that isn't a celebration, in the same column: the Debug panel opened above it pushes it down instead of being covered. */}
        <div className="game-slot" {...holdClock}>
          {card === 'coach' && guiding && (
            <CoachCard
              t={guiding}
              spot={guiding.step === 'build' ? !!suggest : !!spot}
              onNext={() => send({ type: 'next' })}
              onSkip={() => send({ type: 'skip' })}
              onShow={guiding.step === 'build' && suggest ? () => api?.focus({ kind: 'block', block: suggest }) : guiding.step === 'plant' && spot ? () => api?.focus({ kind: 'cell', cell: spot.cell }) : null}
            />
          )}
          {card === 'hint' && hint && (
            <HintCard
              title={HINTS[hint.id].title}
              text={HINTS[hint.id].text + (hint.id === 'save' && hint.signedOut ? ' Saving needs you signed in — leaving the game (← Wildform) offers it.' : '')}
              action={hint.id === 'mutation' && hint.structure !== undefined ? { label: 'Take a look', run: () => (api?.focus({ kind: 'structure', id: hint.structure! }), dismissHint()) } : null}
              onClose={dismissHint}
            />
          )}
          {card === 'moment' && pill && (
            <MomentPill
              key={pill.event.id}
              title={eventCaption(pill.event).title}
              line={pillLine}
              keep={
                pill.moment
                  ? { label: 'Keep', title: 'The scene as it was when it happened, from your view then', run: () => (pillSaid(), keepMoment(pill), setMoments((m) => ({ ...m, queue: m.queue.slice(1) }))) }
                  : { label: 'Photo', title: 'Photo Mode: stop time and frame a photo of it', run: () => (enterPhoto(pill.event), dismissPill()) }
              }
              ms={MOMENT_MS}
              onDismiss={dismissPill}
            />
          )}
        </div>
      </div>

      <div className="game-objective" role="status">
        <p className="game-objective-title">{report?.goal ? 'They’re holding hands!' : game.buildingCount === 3 ? 'Get all three buildings holding hands' : 'Get these two buildings holding hands'}</p>
        <ol className="game-steps">
          {steps.map((s) => (
            <li key={s.label} className={s.done ? 'is-done' : ''}>
              <span aria-hidden="true" />
              {s.label}
            </li>
          ))}
        </ol>
      </div>

      {/* One column on the right, like the left: the world bar, then Photo, Journal and Help under it —
          pushed down when the bar grows (a message, the Worlds menu) instead of drawn over it. */}
      <div className="game-right">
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
          {moments.tray.length > 0 && (
            <span className="game-chip-badge" aria-label={`, ${moments.tray.length} ${moments.tray.length === 1 ? 'moment' : 'moments'} waiting to be kept`}>
              {moments.tray.length}
            </span>
          )}
        </button>
        <button type="button" className="game-chip" onClick={() => setHelpOpen(true)} title="How to play, and the tutorial again" aria-haspopup="dialog">
          <span aria-hidden="true">?</span> Help
        </button>
      </div>
      </div>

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
      {journalOpen && (
        <Journal
          world={worldKey}
          worldName={journalName}
          seed={game.seed}
          agents={journalAgents}
          onClose={() => setJournalOpen(false)}
          waiting={moments.tray.map((m) => ({ id: m.event.id, title: eventCaption(m.event).title, when: `${m.event.season} · Year ${m.event.year}`, photo: m.moment!.blob }))}
          onKeepWaiting={(id) => {
            const m = moments.tray.find((x) => x.event.id === id)
            if (!m) return
            setJournalOpen(false)
            keepMoment(m)
            setMoments((q) => ({ ...q, tray: q.tray.filter((x) => x !== m) }))
          }}
          onLetGo={(id) => setMoments((q) => ({ ...q, tray: q.tray.filter((x) => x.event.id !== id) }))}
        />
      )}

      {story && <StoryCard scenes={story.scenes} index={story.i} onNext={nextScene} onSkip={skipStory} />}
      {setup && (
        <SetupCard
          kind={setup.kind}
          plan={setup.plan}
          sleepers={game.residents.filter((r) => r.awakenedAt === null).length}
          onKind={(k) => chooseStart(k)}
          onRegenerate={() => chooseStart('guided', true)}
          onBegin={beginWorld}
          onLeave={exit}
        />
      )}

      {card === 'crossing' && crossing && (
        <aside className="game-milestone" {...holdClock} role="status" aria-label={`${crossing.name} made it across`}>
          <p className="game-milestone-kicker">A first</p>
          <p className="game-milestone-title game-display">{crossing.name} made it across!</p>
          <p className="game-milestone-text">From one building to the other, on what you grew. Connecting them was only the beginning.</p>
          <div className="game-coach-actions">
            <button type="button" className="game-coach-button is-primary" onClick={() => api?.focus({ kind: 'inhabitant', id: crossing.id })}>
              Show me
            </button>
            <button type="button" className="game-coach-skip" onClick={() => setCrossing(null)}>
              Lovely
            </button>
          </div>
        </aside>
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
          <button
            type="button"
            className={`game-tool${tool === 'build' ? ' is-active' : ''}${coach(coached === 'build')}`}
            onClick={() => {
              setTool('build')
              offerHint('build')
            }}
            title="Click the lawn or a block to add one. Right-click removes."
          >
            <span className="game-tool-icon" aria-hidden="true">▣</span>
            Build
          </button>
          <button type="button" className={`game-tool${tool === 'remove' ? ' is-active' : ''}`} onClick={() => setTool('remove')} title="Click one of your blocks to take it away.">
            <span className="game-tool-icon" aria-hidden="true">✕</span>
            Remove
          </button>
        </div>
        <div className="game-group">
          {PLANTS.map((p, k) => (
            <button key={p.id} type="button" className={`game-tool is-plant${tool === 'plant' && species === p.id ? ' is-active' : ''}${coach(coached === 'plants' || (coached === 'climber' && p.id === 0))}`} aria-pressed={tool === 'plant' && species === p.id} style={{ ['--plant' as string]: p.swatch }} onClick={() => pickPlant(p.id)} title={`${p.hint} Right now: ${moods[k].word}.`}>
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
          <button type="button" className={`game-play${running ? ' is-running' : ''}${coach(coached === 'play')}`} onClick={() => setRunning((v) => !v)} aria-label={running ? 'Pause' : 'Play'}>
            {running ? '❚❚' : '▶'}
          </button>
          <button type="button" className={`game-speed${coach(coached === 'speed')}`} onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])} title="Speed">
            ⏩ {speed}×
          </button>
        </div>
      </div>

      <p className="game-mouse">
        {/* Each phrase kept whole when the line wraps beside the toolbar. */}
        {['Drag to look around', 'right-drag to move', 'scroll to zoom', 'F for full screen'].map((t, k) => (
          <span key={t}>
            {k > 0 && ' · '}
            <span className="game-mouse-phrase">{t}</span>
          </span>
        ))}
      </p>

      {card === 'celebrate' && report && (
        <div className="game-celebrate" role="dialog" aria-modal="false" aria-label="Goal complete">
          <div>
            <p className="game-celebrate-kicker">Goal complete</p>
            <h2>They’re holding hands!</h2>
            <p className="game-celebrate-stats">
              {plural(report.placed, 'block', 'blocks')} used · {plural(seedTotal, 'seed', 'seeds')}
              {!seedsComplete && '+'} planted · Year {now.year}, {now.season.name}
            </p>
            <p>The plants did the rest. Now the little ones can find each other.</p>
            <div className="game-celebrate-actions">
              <button type="button" className="is-primary" onClick={() => setCelebrate(false)}>
                Keep growing
              </button>
              {joining() !== undefined && (
                <button
                  type="button"
                  onClick={() => {
                    // The card goes, so it isn't in front of what the camera turns to.
                    const id = joining()
                    setCelebrate(false)
                    if (id !== undefined) api?.focus({ kind: 'structure', id })
                  }}
                >
                  See it
                </button>
              )}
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

      <HowToPlay
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        actions={[
          { label: 'Back to the game', primary: true, run: () => setHelpOpen(false) },
          { label: 'Replay the tutorial', run: replayTutorial },
          { label: 'Watch the intro again', run: replayStory },
        ]}
      />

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
