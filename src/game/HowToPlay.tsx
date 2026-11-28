import { useEffect, useRef, type ReactNode } from 'react'

/**
 * How to Play: the game in a few friendly lines, the same on the welcome page
 * and inside the game. Not the Lab or How It Works — nothing here is about how
 * the simulation is built, only what the player can do and what to expect.
 */
const SECTIONS: { title: string; body: ReactNode }[] = [
  {
    title: 'The idea',
    body: 'A few buildings standing apart, and sleeping inhabitants who can’t reach each other. You plant; the plants grow; where they meet, they build. Help the green carry everyone across.',
  },
  {
    title: 'Looking around',
    body: 'Drag to turn the view, right-drag (or two fingers) to move it, scroll or pinch to zoom. F fills the screen, and F or Esc brings the page back.',
  },
  {
    title: 'Plants',
    body: (
      <>
        Pick one and click a building wall. <strong>Climber</strong> grows upward and loves edges. <strong>Spreader</strong> spreads sideways and loves sun. <strong>Draper</strong> hangs down from edges. Each wall suits each plant differently — the plant tells you when you plant it.
      </>
    ),
  },
  {
    title: 'Time',
    body: 'Nothing grows while time is stopped. ▶ starts it, ❚❚ pauses, ⏩ cycles 1×, 4× and 16×.',
  },
  {
    title: 'Living architecture',
    body: 'Where different plants meet and pile up, they grow bridges, balconies, terraces, pods and more. You can’t choose which — that’s the fun.',
  },
  {
    title: 'Inhabitants',
    body: 'Each sleeps in a nest on its building and wakes once the green round its nest is thick enough to live in. Awake, they explore on their own — but only where something grows.',
  },
  {
    title: 'Building',
    body: 'Build adds blocks for plants to grow on — as many as you like; Remove, or a right-click, takes yours away. Blocks can reach toward the other home but never join it: that connection has to be living.',
  },
  {
    title: 'Seasons',
    body: 'Spring, summer, autumn, winter. The weather changes with them, and so does what grows well.',
  },
  {
    title: 'Saving',
    body: 'Save (top right) keeps your world, plants and inhabitants and all; it needs you signed in. Continue, on the welcome page, brings a saved world back.',
  },
  {
    title: 'Photos and the journal',
    body: '📷 Photo stops time so you can frame a postcard. 📖 Journal keeps your postcards, your inhabitants’ adventures and what has grown. When something worth remembering happens, a small card offers to keep it; if you’re busy, it waits in the Journal until you leave the world.',
  },
]

export type HelpAction = { label: string; primary?: boolean; run: () => void }

/** The How to Play sheet, as a dialog: Esc or the close button returns to whatever was underneath. */
export function HowToPlay({ open, onClose, actions }: { open: boolean; onClose: () => void; actions: HelpAction[] }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="howto" aria-labelledby="howto-title" onClose={onClose} onCancel={onClose}>
      {open && (
        <>
          <header className="howto-head">
            <h2 id="howto-title" className="game-display">
              How to play
            </h2>
            <button type="button" className="howto-close" onClick={onClose} aria-label="Close">
              ×
            </button>
          </header>
          <dl className="howto-list">
            {SECTIONS.map((s) => (
              <div key={s.title}>
                <dt className="game-display">{s.title}</dt>
                <dd>{s.body}</dd>
              </div>
            ))}
          </dl>
          <div className="howto-actions">
            {actions.map((a) => (
              <button key={a.label} type="button" className={`play-button${a.primary ? ' is-primary' : ''}`} onClick={a.run}>
                {a.label}
              </button>
            ))}
          </div>
        </>
      )}
    </dialog>
  )
}
