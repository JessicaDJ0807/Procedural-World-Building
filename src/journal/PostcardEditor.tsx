import { useEffect, useRef, useState } from 'react'
import type { PostcardStyle } from './model'
import { STYLES, cardFonts, composeCard, decode, download, fileName, toBlob } from './postcard'

/** What a postcard is made from: the photo, and what is known about the moment. */
export type Draft = {
  blob: Blob
  width: number
  height: number
  source: 'photo' | 'moment'
  title: string
  caption: string
  /** "Autumn · Year 2": from the step it was taken at. */
  seasonLabel: string
  worldName: string
  events: string[]
  inhabitants: number[]
  structures: number[]
}

export type CardChoice = { style: PostcardStyle; title: string; caption: string; showSeason: boolean; showWorld: boolean }

/**
 * The postcard editor: the photo in one of four styles, a title and a short
 * caption, and whether to show the season and the world's name. The preview is
 * the card itself (postcard.ts), drawn as it will be downloaded or saved.
 */
export function PostcardEditor({ draft, onSave, onBack }: { draft: Draft; onSave: (c: CardChoice) => Promise<void>; onBack: () => void }) {
  const [choice, setChoice] = useState<CardChoice>({ style: 'classic', title: draft.title, caption: draft.caption, showSeason: true, showWorld: draft.worldName !== '' })
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null)
  const [status, setStatus] = useState<{ text: string; bad?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const preview = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let live = true
    let bm: ImageBitmap | null = null
    void Promise.all([decode(draft.blob), cardFonts()]).then(([b]) => {
      bm = b
      if (live) setBitmap(b)
      else b.close()
    })
    return () => {
      live = false
      bm?.close()
    }
  }, [draft.blob])

  const card = () => composeCard(bitmap!, choice.style, { title: choice.title, caption: choice.caption, season: choice.showSeason ? draft.seasonLabel : null, world: choice.showWorld ? draft.worldName : null })

  // The preview: the card, drawn again when anything changes (a frame later, so typing stays quick).
  useEffect(() => {
    if (!bitmap || !preview.current) return
    const id = requestAnimationFrame(() => {
      const c = card()
      const p = preview.current
      if (!p) return
      p.width = c.width
      p.height = c.height
      p.getContext('2d')!.drawImage(c, 0, 0)
      c.width = c.height = 0
    })
    return () => cancelAnimationFrame(id)
    // card reads choice and bitmap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bitmap, choice])

  const set = (patch: Partial<CardChoice>) => setChoice((c) => ({ ...c, ...patch }))

  const save = async () => {
    setBusy(true)
    setStatus(null)
    try {
      await onSave(choice)
      setStatus({ text: 'Saved to your journal.' })
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : 'It couldn’t be saved.', bad: true })
    } finally {
      setBusy(false)
    }
  }
  const exportPng = async () => {
    if (!bitmap) return
    try {
      const c = card()
      const blob = await toBlob(c)
      c.width = c.height = 0
      download(blob, fileName(choice.title))
      setStatus({ text: 'Downloaded.' })
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : 'It couldn’t be downloaded.', bad: true })
    }
  }

  return (
    <div className="postcard-editor" role="dialog" aria-modal="true" aria-label="Make a postcard">
      <div className="postcard-sheet">
        <div className="postcard-preview">
          {bitmap ? <canvas ref={preview} aria-label="The postcard" /> : <p className="postcard-wait">Developing…</p>}
          <p className="postcard-source">{draft.source === 'moment' ? 'The scene as it was at the moment it happened, from your view then.' : 'Your photo.'}</p>
        </div>
        <div className="postcard-form">
          <h2>Make a postcard</h2>
          <fieldset className="postcard-styles">
            <legend>Style</legend>
            {STYLES.map((s) => (
              <button key={s.id} type="button" aria-pressed={choice.style === s.id} className={choice.style === s.id ? 'is-active' : ''} onClick={() => set({ style: s.id })} title={s.blurb}>
                {s.name}
              </button>
            ))}
          </fieldset>
          <label className="postcard-field">
            <span>Title</span>
            <input value={choice.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <label className="postcard-field">
            <span>Caption <em>optional</em></span>
            <textarea value={choice.caption} maxLength={140} rows={2} onChange={(e) => set({ caption: e.target.value })} />
          </label>
          <label className="postcard-check">
            <input type="checkbox" checked={choice.showSeason} onChange={(e) => set({ showSeason: e.target.checked })} />
            Show the season — {draft.seasonLabel}
          </label>
          <label className="postcard-check">
            <input type="checkbox" checked={choice.showWorld} onChange={(e) => set({ showWorld: e.target.checked })} />
            Show the world’s name — {draft.worldName || 'Untitled world'}
          </label>
          <div className="postcard-actions">
            <button type="button" className="is-primary" onClick={save} disabled={busy || !bitmap}>
              {busy ? 'Saving…' : 'Save to journal'}
            </button>
            <button type="button" onClick={exportPng} disabled={!bitmap}>
              Download PNG
            </button>
            <button type="button" onClick={onBack}>
              Back
            </button>
          </div>
          {status && (
            <p className={`postcard-status${status.bad ? ' is-bad' : ''}`} role="status">
              {status.text}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
