import { useEffect, useRef, useState } from 'react'
import type { CameraPreset, ViewportApi } from '../build/BuildViewport'

/**
 * Photo Mode's controls: the game's own camera (orbit, pan, zoom — as always),
 * three presets that frame something real in this world, a field of view, and
 * the shutter. Everything else in Play is hidden by the page while this shows;
 * the photo itself is drawn from the scene (BuildViewport's `capture`), so no
 * button ever appears in it.
 */
export function PhotoMode({ api, describe, onCapture, onExit }: {
  api: ViewportApi
  /** A name for what a preset framed: the structure's kind, the inhabitant's name. */
  describe: (framed: { structure?: number; inhabitant?: number }) => string
  onCapture: (framed: { structures: number[]; inhabitants: number[] }) => Promise<void>
  onExit: () => void
}) {
  const [fov, setFov] = useState(() => api.fov())
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const counters = useRef<Record<CameraPreset, number>>({ overview: 0, architecture: 0, inhabitant: 0 })
  const framed = useRef<{ structures: number[]; inhabitants: number[] }>({ structures: [], inhabitants: [] })

  useEffect(() => {
    api.closeUps(true)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      api.closeUps(false)
    }
  }, [api, onExit])

  const preset = (p: CameraPreset) => {
    const n = counters.current[p]++
    const got = api.preset(p, n)
    if (!got) {
      setNote(p === 'architecture' ? 'No living architecture here yet.' : 'No inhabitants to photograph yet.')
      return
    }
    framed.current = { structures: got.structure !== undefined ? [got.structure] : [], inhabitants: got.inhabitant !== undefined ? [got.inhabitant] : [] }
    setNote(p === 'overview' ? 'The whole world' : describe(got))
  }

  const shoot = async () => {
    setBusy(true)
    try {
      await onCapture(framed.current)
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'The photo couldn’t be taken.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="photo-mode" role="toolbar" aria-label="Photo Mode">
      <div className="photo-row">
        <span className="photo-kicker">Photo Mode</span>
        <span className="photo-hint">Drag to orbit · right-drag to pan · scroll or pinch to zoom · time is stopped</span>
      </div>
      <div className="photo-row">
        <div className="photo-presets" role="group" aria-label="Camera presets">
          <button type="button" onClick={() => preset('overview')}>World</button>
          <button type="button" onClick={() => preset('architecture')} title="Each press, the next structure">Architecture</button>
          <button type="button" onClick={() => preset('inhabitant')} title="Each press, the next inhabitant">Inhabitant</button>
        </div>
        <label className="photo-fov">
          <span>Lens</span>
          <input
            type="range"
            min={18}
            max={60}
            step={1}
            value={fov}
            onChange={(e) => setFov(api.fov(Number(e.target.value)))}
            aria-valuetext={`${fov}° field of view`}
          />
        </label>
        <button type="button" className="photo-shutter" onClick={shoot} disabled={busy} aria-label="Take the photo">
          <span aria-hidden="true">●</span> {busy ? 'Taking…' : 'Take photo'}
        </button>
        <button type="button" onClick={onExit}>
          Done
        </button>
      </div>
      {note && (
        <p className="photo-note" role="status">
          {note}
        </p>
      )}
    </div>
  )
}
