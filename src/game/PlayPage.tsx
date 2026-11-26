import { useEffect, useState } from 'react'
import type { Route } from '../routes'
import { GAME } from '../routes'
import { firebaseReady } from '../firebase/config'
import { useAuth } from '../firebase/authContext'
import { firestoreWorlds, type WorldsApi } from '../firebase/worlds'
import { OPEN_WORLDS_KEY } from './narrator'
import { HowToPlay } from './HowToPlay'
import './game.css'

/**
 * What the game is, in three steps: planting first (the first thing a new
 * player does), the inhabitants waking (why it matters), the plants building
 * (the surprise). Building is in the third, as the creative tool it is — not
 * the first thing to learn.
 */
const HOW = [
  { n: '1', title: 'Plant a little', text: 'Climbers go up, Spreaders go sideways, Drapers hang around. Start by a sleeping nest.' },
  { n: '2', title: 'Watch life awaken', text: 'When the green round a nest is thick enough to live in, its sleeper wakes up and wanders off to explore.' },
  { n: '3', title: 'Help them connect', text: 'Where plants meet, they grow bridges, balconies, towers — you don’t get to choose which. Too far to reach? Build them a stepping stone.' },
]

/**
 * Whether there's a saved world to continue: the signed-in player's list, read
 * once. Dev builds can stand in a store (`window.__wildformWorlds`), as the
 * world menu does, so this can be driven headless.
 */
type Saved = { state: 'checking' } | { state: 'none' } | { state: 'some' } | { state: 'signed-out' } | { state: 'unavailable' } | { state: 'unknown' }

function useSavedWorlds(): Saved {
  const auth = useAuth()
  const dev = import.meta.env.DEV ? (window as unknown as { __wildformWorlds?: { uid: string; api: WorldsApi } }).__wildformWorlds : undefined
  const uid = dev?.uid ?? auth.user?.uid ?? null
  const [listed, setListed] = useState<{ uid: string; count: number | null } | null>(null)
  useEffect(() => {
    if (!uid || (!dev && !firebaseReady)) return
    let live = true
    ;(dev?.api ?? firestoreWorlds)
      .listWorlds(uid)
      .then((w) => live && setListed({ uid, count: w.length }))
      // Couldn't tell (offline, rules): offer Continue, and let the world menu say what's wrong.
      .catch(() => live && setListed({ uid, count: null }))
    return () => {
      live = false
    }
  }, [uid, dev])
  if (!dev && !firebaseReady) return { state: 'unavailable' }
  if (!dev && auth.loading) return { state: 'checking' }
  if (!uid) return { state: 'signed-out' }
  if (!listed || listed.uid !== uid) return { state: 'checking' }
  return listed.count === null ? { state: 'unknown' } : listed.count > 0 ? { state: 'some' } : { state: 'none' }
}

/**
 * The game's front door, in the Project tabs: the premise in a line, Begin a
 * New World, Continue a saved one, How to Play, and the way to the Lab. The
 * game itself opens full-screen at /play.
 */
export function PlayPage({ navigate }: { navigate: (route: Route) => void }) {
  const [howOpen, setHowOpen] = useState(false)
  const saved = useSavedWorlds()
  const play = (worlds: boolean) => {
    try {
      if (worlds) window.sessionStorage.setItem(OPEN_WORLDS_KEY, '1')
    } catch {
      // Storage blocked: the game opens on a fresh lawn instead.
    }
    navigate(GAME)
  }
  const canContinue = saved.state === 'some' || saved.state === 'unknown'
  // Why Continue can't be pressed, said under it — not a disabled button with no reason.
  const why = saved.state === 'none' ? 'No saved worlds yet.' : saved.state === 'signed-out' ? 'Sign in (top right) to continue a saved world.' : saved.state === 'checking' ? 'Looking for your saved worlds…' : null
  return (
    <div className="play-page">
      <section className="play-hero">
        {/* Framed for this banner: the world on the right, open sky and lawn on the left for the text. */}
        <img src="/project/play-hero.jpg" alt="" />
        <div className="play-hero-text">
          <h1 className="game-display">Wildform</h1>
          <p className="play-premise">Two buildings that won’t talk to each other. Time to send in the plants.</p>
          <p className="play-premise-sub">Help their little inhabitants find their way together.</p>
          <div className="play-actions">
            <button type="button" className="play-button is-primary" onClick={() => play(false)}>
              Begin a New World
            </button>
            {/* Hidden where this build can't save at all; otherwise shown, and enabled only with a world to open. */}
            {saved.state !== 'unavailable' && (
              <button type="button" className="play-button" onClick={() => play(true)} disabled={!canContinue} aria-describedby={why ? 'play-continue-why' : undefined}>
                Continue
              </button>
            )}
            <button type="button" className="play-button is-quiet" onClick={() => setHowOpen(true)} aria-haspopup="dialog">
              How to Play
            </button>
          </div>
          {why && saved.state !== 'unavailable' && (
            <p id="play-continue-why" className="play-continue-why">
              {why}
            </p>
          )}
        </div>
      </section>
      <section className="play-how" aria-label="The game in three steps">
        {HOW.map((h) => (
          <div key={h.n}>
            <span className="game-display play-how-n">{h.n}</span>
            <strong className="game-display">{h.title}</strong>
            <p>{h.text}</p>
          </div>
        ))}
      </section>
      <p className="play-lab">
        Want every dial and number? The <button type="button" onClick={() => navigate({ section: 'project', page: 'build' })}>Lab</button> is the same game with the hood up.
      </p>
      <HowToPlay
        open={howOpen}
        onClose={() => setHowOpen(false)}
        actions={[
          { label: 'Begin a New World', primary: true, run: () => play(false) },
          { label: 'Close', run: () => setHowOpen(false) },
        ]}
      />
    </div>
  )
}
