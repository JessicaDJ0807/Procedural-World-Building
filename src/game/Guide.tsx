import { useEffect, useRef } from 'react'
import type { Plan } from '../build/guidedStart'
import { STEPS, card, type Scene, type Tutorial } from './onboarding'

/**
 * The opening's faces: a new world's setup card, the story's text card, the tutorial's coach card
 * and a hint card. Each is small and sits at the edge of the screen; none blocks the world except
 * the story, which is short and always skippable. The decisions — which card, which step — are
 * onboarding.ts's.
 */

/**
 * A new world's setup, over the world itself (so what it shows is what you get): Guided Start
 * (recommended) or Minimal, Regenerate Buildings for another Guided layout on the same land, and
 * Begin. The camera can still be turned to look the buildings over; nothing can be planted or
 * built until Begin. One small card, not a settings screen.
 */
export function SetupCard({ kind, plan, sleepers, onKind, onRegenerate, onBegin, onLeave }: { kind: 'guided' | 'minimal'; plan: Plan | null; sleepers: number; onKind: (k: 'guided' | 'minimal') => void; onRegenerate: () => void; onBegin: () => void; onLeave: () => void }) {
  const begin = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    begin.current?.focus({ preventScroll: true })
  }, [])
  const busy = kind === 'guided' && !plan
  const c = plan?.chosen
  const m = c?.metrics
  const tallWest = c?.clusters[0].archetype === 'vertical'
  const sides = tallWest ? ['west', 'east'] : ['east', 'west']
  // Only what the layout's checks established: every gap within a living bridge's reach, by the game's
  // own bridge search (layout.ts' reach graph) — not that the plants will cross it.
  const links = c ? c.clusters.filter((g) => !g.home).length : 0
  const what =
    kind === 'minimal'
      ? 'The lawn’s two small blocks, eight columns apart — more of the building is yours to do.'
      : busy
        ? 'Composing the buildings…'
        : plan?.fallback === 'lawn' || !m || !c
          ? 'No layout passed its checks, so this is the lawn’s two blocks instead.'
          : links > 0
            ? `A tall home to the ${sides[0]}, a terraced one to the ${sides[1]}, and ${links === 1 ? 'a smaller building' : 'smaller buildings'} between. Every gap is within a living bridge’s reach — the plants can join them on their own, if they grow in the right places.`
            : `A tall home to the ${sides[0]} and a terraced one to the ${sides[1]}, ${Math.round(m.gap)} blocks apart — within a living bridge’s reach.`
  const options: { k: 'guided' | 'minimal'; title: string; text: string }[] = [
    { k: 'guided', title: 'Guided Start', text: 'Buildings made for growing on.' },
    { k: 'minimal', title: 'Minimal Start', text: 'Two small blocks. Build the rest yourself.' },
  ]
  return (
    <section className="game-setup" role="dialog" aria-modal="false" aria-labelledby="game-setup-title">
      <p id="game-setup-title" className="game-setup-title game-display">
        A new world
      </p>
      <div className="game-setup-options" role="radiogroup" aria-label="Starting buildings">
        {options.map((o) => (
          <button key={o.k} type="button" role="radio" aria-checked={kind === o.k} className={`game-setup-option${kind === o.k ? ' is-chosen' : ''}`} onClick={() => kind !== o.k && onKind(o.k)}>
            <strong>
              {o.title}
              {o.k === 'guided' && <span className="game-setup-badge">Recommended</span>}
            </strong>
            <span>{o.text}</span>
          </button>
        ))}
      </div>
      <p className="game-setup-what" aria-live="polite">
        {what}
        {!busy && sleepers > 0 && ` ${sleepers} little inhabitants asleep in their nests.`}
      </p>
      <div className="game-setup-actions">
        <button type="button" className="game-coach-skip" onClick={onLeave}>
          Leave
        </button>
        {kind === 'guided' && (
          <button type="button" className="game-coach-button" onClick={onRegenerate} disabled={busy} title="Another layout of buildings on the same land">
            ↻ Regenerate Buildings
          </button>
        )}
        <button ref={begin} type="button" className="play-button is-primary" onClick={onBegin} disabled={busy}>
          Begin
        </button>
      </div>
      {plan && kind === 'guided' && (
        <p className="game-setup-seed">
          Layout {plan.layoutSeed} · world {plan.worldSeed}
        </p>
      )}
    </section>
  )
}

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
 * along. Next where a step is passed by choice (looking around; building,
 * which a player may not want yet; the plants); Skip always.
 */
export function CoachCard({ t, spot, onNext, onSkip, onShow }: { t: Tutorial; spot: boolean; onNext: () => void; onSkip: () => void; onShow: (() => void) | null }) {
  const c = card(t, spot)
  if (!c || t.step === 'done' || t.step === 'skipped') return null
  const n = STEPS.indexOf(t.step)
  const next = t.step === 'look' ? 'Continue' : t.step === 'build' ? 'Not now' : t.step === 'plants' ? 'Start exploring' : null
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
      <div className="game-coach-actions">
        {onShow && (
          <button type="button" className="game-coach-button" onClick={onShow}>
            Show me
          </button>
        )}
        {next && (
          // "Not now" is a way out, not the thing to do: never the primary button.
          <button type="button" className={`game-coach-button${t.step === 'build' ? '' : ' is-primary'}`} onClick={onNext}>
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
