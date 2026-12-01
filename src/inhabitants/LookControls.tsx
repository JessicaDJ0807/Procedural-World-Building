import type { ReactNode } from 'react'
import { CROWN_ACCENT, CROWN_NAMES, CROWN_TYPES, RANGES, type Look } from './look'
import './looks.css'

/**
 * Creature Design's controls — colours, eyes, crown — on their own, so the same tools edit a
 * design on the Creature Design page and a resident in a world (the Journal's inhabitant book).
 */

export function Slider({ label, value, range, format, onChange }: { label: string; value: number; range: { min: number; max: number; step: number }; format: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <label className="looks-slider">
      <span className="looks-slider-head">
        <span>{label}</span>
        <output>{format(value)}</output>
      </span>
      <input type="range" min={range.min} max={range.max} step={range.step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  )
}

export function Swatch({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="looks-swatch">
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
      <span>{label}</span>
    </label>
  )
}

export function Group({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="looks-group">
      <header>
        <h3>{title}</h3>
        {action}
      </header>
      {children}
    </section>
  )
}


const fmt = { times: (v: number) => `${v.toFixed(2)}×`, units: (v: number) => v.toFixed(3), pct: (v: number) => `${Math.round(v * 100)}%` }

/** Every appearance control, for one look; `update` gets the fields changed. */
export function LookControls({ look, update }: { look: Look; update: (patch: Partial<Look>) => void }) {
  const accent = CROWN_ACCENT[look.crown]
  return (
    <>
      <Group title="Colours">
        <div className="looks-swatches">
          <Swatch label="Coat" value={look.body} onChange={(v) => update({ body: v })} />
          <Swatch label="Belly" value={look.belly} onChange={(v) => update({ belly: v })} />
          <Swatch label="Feet" value={look.feet} onChange={(v) => update({ feet: v })} />
          <Swatch label="Eyes" value={look.eyes} onChange={(v) => update({ eyes: v })} />
          <Swatch label="Cheeks" value={look.cheeks} onChange={(v) => update({ cheeks: v })} />
        </div>
        <Slider label="Blush" value={look.cheekOpacity} range={RANGES.cheekOpacity} format={fmt.pct} onChange={(v) => update({ cheekOpacity: v })} />
      </Group>

      <Group title="Eyes">
        <Slider label="Size" value={look.eyeSize} range={RANGES.eyeSize} format={fmt.times} onChange={(v) => update({ eyeSize: v })} />
        <Slider label="Spacing" value={look.eyeSpacing} range={RANGES.eyeSpacing} format={fmt.units} onChange={(v) => update({ eyeSpacing: v })} />
        <Slider label="Height" value={look.eyeHeight} range={RANGES.eyeHeight} format={fmt.units} onChange={(v) => update({ eyeHeight: v })} />
      </Group>

      <Group title="Crown">
        <div className="looks-crowns" role="radiogroup" aria-label="Crown">
          {CROWN_TYPES.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={look.crown === c} className={look.crown === c ? 'is-active' : ''} onClick={() => update({ crown: c })}>
              {CROWN_NAMES[c]}
            </button>
          ))}
        </div>
        {look.crown !== 'none' && (
          <>
            <Slider label="Size" value={look.crownSize} range={RANGES.crownSize} format={fmt.times} onChange={(v) => update({ crownSize: v })} />
            <div className="looks-swatches">
              <Swatch label={look.crown === 'flower' ? 'Petals' : look.crown === 'mushroom' ? 'Cap' : 'Leaves'} value={look.crownColor} onChange={(v) => update({ crownColor: v })} />
              {look.crown !== 'tuft' && <Swatch label="Stem" value={look.stemColor} onChange={(v) => update({ stemColor: v })} />}
              {accent && <Swatch label={accent} value={look.crownAccent} onChange={(v) => update({ crownAccent: v })} />}
            </div>
          </>
        )}
      </Group>
    </>
  )
}
