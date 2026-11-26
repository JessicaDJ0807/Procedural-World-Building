import { useEffect, useRef } from 'react'
import { STEPS, card, type Scene, type Tutorial } from './onboarding'

/**
 * The opening's faces: the story's text card, the tutorial's coach card and a
 * hint card. Each is small and sits at the edge of the screen; none blocks the
 * world except the story, which is short and always skippable. The decisions —
 * which card, which step — are onboarding.ts's.
 */

/** One card of the opening story over the world itself: Next (Enter, →) and Skip (Esc). */
export function StoryCard({ scenes, index, onNext, onSkip }: { scenes: Scene[]; index: number; onNext: () => void; onSkip: () => void }) {
  const next = useRef<HTMLButtonElement>(null)
  const last = index === scenes.length - 1
  useEffect(() => {
    next.current?.focus({ preventScroll: true })
  }, [index])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onSkip()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        onNext()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext, onSkip])
  return (
    <div className="game-story" role="dialog" aria-modal="false" aria-label="The story so far">
      {/* Keyed by card, so each fades in on its own. */}
      <p key={index} className="game-story-text game-display" aria-live="polite">
        {scenes[index].text}
      </p>
      <div className="game-story-actions">
        <span className="game-story-dots" aria-label={`${index + 1} of ${scenes.length}`}>
          {scenes.map((_, k) => (
            <i key={k} className={k === index ? 'is-current' : k < index ? 'is-past' : ''} />
          ))}
        </span>
        <button type="button" className="game-story-skip" onClick={onSkip}>
          Skip intro
        </button>
        <button ref={next} type="button" className="play-button is-primary" onClick={onNext}>
          {last ? 'Let’s begin' : 'Next'}
        </button>
      </div>
    </div>
  )
}

/** The plants, for the tutorial's last step. */
const PLANT_LINES = [
  { name: 'Climber', arrow: '↑', text: 'grows upward' },
  { name: 'Spreader', arrow: '↔', text: 'spreads across surfaces' },
  { name: 'Draper', arrow: '↓', text: 'hangs downward' },
]

/**
 * The tutorial's coach: which step, one line, one thing to do, and how far
 * along. Next where a step is passed by choice (looking around; meeting an
 * inhabitant, which may take a while; the plants); Skip always.
 */
export function CoachCard({ t, spot, onNext, onSkip, onShow }: { t: Tutorial; spot: boolean; onNext: () => void; onSkip: () => void; onShow: (() => void) | null }) {
  const c = card(t, spot)
  if (!c || t.step === 'done' || t.step === 'skipped') return null
  const n = STEPS.indexOf(t.step)
  const next = t.step === 'look' ? 'Continue' : t.step === 'meet' ? (t.awake ? 'Continue' : 'Carry on without waiting') : t.step === 'plants' ? 'Start exploring' : null
  return (
    <section className="game-coach" aria-label={`Tutorial, step ${n + 1} of ${STEPS.length}: ${c.title}`}>
      <span className="game-coach-step" aria-hidden="true">
        <span className="game-coach-dots">
          {STEPS.map((s, k) => (
            <i key={s} className={k === n ? 'is-current' : k < n ? 'is-past' : ''} />
          ))}
        </span>
        Step {n + 1} of {STEPS.length}
      </span>
      <strong aria-live="polite">{c.title}</strong>
      <p>{c.line}</p>
      {t.step === 'plants' && (
        <ul className="game-coach-plants">
          {PLANT_LINES.map((p) => (
            <li key={p.name}>
              <span aria-hidden="true">{p.arrow}</span> <strong>{p.name}</strong> {p.text}.
            </li>
          ))}
        </ul>
      )}
      <p className="game-coach-todo">{c.todo}</p>
      {t.step === 'plants' && <p className="game-coach-note">Plants can’t reach all the way across. Build adds blocks to grow on.</p>}
      <div className="game-coach-actions">
        {onShow && (
          <button type="button" className="game-coach-button" onClick={onShow}>
            Show me
          </button>
        )}
        {next && (
          <button type="button" className="game-coach-button is-primary" onClick={onNext}>
            {next}
          </button>
        )}
        <button type="button" className="game-coach-skip" onClick={onSkip}>
          Skip tutorial
        </button>
      </div>
    </section>
  )
}

/** A hint, once: a title, a line, maybe something to do, and a way to close it (× or Esc). */
export function HintCard({ title, text, action, onClose }: { title: string; text: string; action: { label: string; run: () => void } | null; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Only when nothing else is taking Escape: a dialog open over the game closes first.
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <aside className="game-coach game-hint" role="status" aria-label={title}>
      <button type="button" className="game-hint-close" onClick={onClose} aria-label="Dismiss hint">
        ×
      </button>
      <strong>{title}</strong>
      <p>{text}</p>
      {action && (
        <div className="game-coach-actions">
          <button type="button" className="game-coach-button is-primary" onClick={action.run}>
            {action.label}
          </button>
          <button type="button" className="game-coach-skip" onClick={onClose}>
            Got it
          </button>
        </div>
      )}
    </aside>
  )
}

/**
 * A moment worth remembering, as a pill: what happened, Keep, and ×. Never a card waiting for an
 * answer — left alone for its time (the line along its foot), it tucks into the Journal to keep later.
 * Pointing at it or tabbing into it stops that clock; the line shows full while it's stopped.
 */
export function MomentPill({ title, line, keep, ms, onDismiss }: { title: string; line: string | null; keep: { label: string; title: string; run: () => void }; ms: number; onDismiss: () => void }) {
  return (
    <aside
      className="game-pill"
      role="status"
      aria-label={`A moment worth remembering: ${title}`}
    >
      <div className="game-pill-row">
        <span className="game-pill-icon" aria-hidden="true">
          📸
        </span>
        <strong className="game-pill-title">{title}</strong>
        <button type="button" className="game-pill-keep" title={keep.title} onClick={keep.run}>
          {keep.label}
        </button>
        <button type="button" className="game-pill-close" aria-label="Not now" title="Not now" onClick={onDismiss}>
          ×
        </button>
      </div>
      {line && <p className="game-pill-line">{line}</p>}
      <span className="game-pill-time" style={{ animationDuration: `${ms}ms` }} aria-hidden="true" />
    </aside>
  )
}
