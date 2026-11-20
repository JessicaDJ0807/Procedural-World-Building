import { useCallback, useRef, useState, type ReactNode } from 'react'
import { InfoTip } from '../../InfoTip'
import { Slider } from '../../Slider'
import { Workspace } from '../../Workspace'
import type { DesignSection, DesignState } from '../../config/creatureConfig'
import { ACTIONS, ACTION_LABEL, type Action } from './animate'
import { DESIGN_EXPLANATIONS } from './explanations'
import { DesignViewport, type DesignViewportHandle, type Tick } from './DesignViewport'
import { MASK, WILDFORM_CAMERA } from './views'
import { PRESETS, PRESET_BLURB, PRESET_LABEL, fromPreset, gallery, noriStudy, regenerate, starterSet } from './generate'
import { paletteSet } from './palettes'
import { GUISE_NAMES, KINDS, KIND_NAMES, LIFE_NAMES, LIFE_RANGES, READABILITY, READABILITY_NAMES, type Kind, type LifeSettings } from './life'
import { ZONE_NAMES } from './habitat'
import {
  ATTACHES,
  ATTACH_LABEL,
  BODY_RANGES,
  BODY_SHAPES,
  CROWN_LABEL,
  CROWN_LETTER,
  CROWN_RANGES,
  CROWN_TERMS,
  CROWN_TYPES,
  PRESET_IDS,
  SHAPE_LABEL,
  TRAIT_KEYS,
  TRAIT_RANGES,
  repair,
  type Body,
  type Crown,
  type Design,
  type PresetId,
  type Range,
  type Traits,
} from './params'
import { DEMEANOUR_INFO, demeanour } from './personality'
import type { Comparison } from './silhouette'
import { download, fromJson, readShelf, shelve, toJson, unshelve, type Shelved } from './storage'
import './design.css'

const SECTIONS: { id: DesignSection; n: string; title: string }[] = [
  { id: 'body', n: '1', title: 'Body' },
  { id: 'crown', n: '2', title: 'Crown' },
  { id: 'personality', n: '3', title: 'Traits' },
  { id: 'animation', n: '4', title: 'Motion' },
  { id: 'gallery', n: '5', title: 'Gallery' },
  { id: 'life', n: '6', title: 'Life' },
]

type Props = {
  state: DesignState
  update: (fn: (s: DesignState) => DesignState) => void
  library: ReactNode
  header: ReactNode
}

/** Two designs are the same preset if every parameter but name and seed matches it. */
function presetOf(d: Design): PresetId | null {
  for (const id of PRESET_IDS) {
    const p = PRESETS[id]
    if (JSON.stringify([p.body, p.crown, p.traits, p.palette]) === JSON.stringify([d.body, d.crown, d.traits, d.palette])) return id
  }
  return null
}

export function DesignLab({ state: s, update, library, header }: Props) {
  const viewport = useRef<DesignViewportHandle | null>(null)
  const [tick, setTick] = useState<Tick | null>(null)
  const [playing, setPlaying] = useState(true)
  const [cameraToken, setCameraToken] = useState(0)
  const [comparison, setComparison] = useState<{ result: Comparison; names: string[] } | null>(null)
  const [shelf, setShelf] = useState<Shelved[]>(() => readShelf())
  const [notice, setNotice] = useState<string | null>(null)
  const [triggerToken, setTriggerToken] = useState(0)
  const [triggerKind, setTriggerKind] = useState<Kind | 'auto'>('auto')
  const PALETTES = paletteSet(s.colours)
  const setLife = (patch: Partial<LifeSettings>) => update((c) => ({ ...c, life: { ...c.life, ...patch } }))
  const check = (label: string, value: boolean, onChange: (v: boolean) => void, info: string) => (
    <label className="design-check" title={info}>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  )
  const fileRef = useRef<HTMLInputElement>(null)

  const sel = Math.min(s.selected, s.creatures.length - 1)
  const d = s.creatures[sel]
  const set = <K extends keyof DesignState>(key: K, value: DesignState[K]) => update((c) => ({ ...c, [key]: value }))
  const setDesign = (next: Design) => update((c) => ({ ...c, creatures: c.creatures.map((x, i) => (i === sel ? repair(next) : x)) }))
  const setBody = <K extends keyof Body>(k: K, v: Body[K]) => setDesign({ ...d, body: { ...d.body, [k]: v } })
  const setCrown = <K extends keyof Crown>(k: K, v: Crown[K]) => setDesign({ ...d, crown: { ...d.crown, [k]: v } })
  const setTrait = (k: keyof Traits, v: number) => setDesign({ ...d, traits: { ...d.traits, [k]: v } })
  const say = (text: string) => {
    setNotice(text)
    window.setTimeout(() => setNotice((n) => (n === text ? null : n)), 2600)
  }
  const onTick = useCallback((t: Tick) => setTick(t), [])

  const slider = (r: Range, value: number, onChange: (v: number) => void, info = r.info, label = r.label) => (
    <Slider key={label} label={label} info={info} value={value} display={r.format(value)} min={r.min} max={r.max} step={r.step} onChange={onChange} />
  )
  const segmented = <T extends string>(label: string, value: T, options: [T, string][], onChange: (v: T) => void) => (
    <div className="segmented creature-segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={`segmented-option${value === v ? ' is-active' : ''}`} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  )

  const regenerateGallery = (seed: number, n = s.creatures.length) => {
    setComparison(null)
    update((c) => ({ ...c, gallerySeed: seed, creatures: gallery(seed, n), selected: Math.min(c.selected, n - 1) }))
  }
  const setCount = (n: number) => {
    setComparison(null)
    update((c) => {
      if (n <= c.creatures.length) return { ...c, creatures: c.creatures.slice(0, n), selected: Math.min(c.selected, n - 1) }
      const extra = gallery(c.gallerySeed + 500, n).slice(c.creatures.length, n)
      return { ...c, creatures: [...c.creatures, ...extra] }
    })
  }

  const exportJson = (designs: Design[], name: string) => {
    download(`${name}.json`, new Blob([toJson(designs)], { type: 'application/json' }))
    say(`Exported ${name}.json`)
  }
  const importJson = async (file: File) => {
    const { designs, error } = fromJson(await file.text())
    if (error) return say(`Could not import: ${error}`)
    if (designs.length === 1) {
      setDesign(designs[0])
      say(`Imported ${designs[0].name} into this slot`)
    } else {
      setComparison(null)
      update((c) => ({ ...c, creatures: designs.length >= 4 ? designs : [...designs, ...c.creatures.slice(designs.length)], selected: 0 }))
      say(`Imported ${designs.length} creatures`)
    }
  }

  const ex = DESIGN_EXPLANATIONS[s.section]
  const dem = demeanour(d.traits)
  const terms = CROWN_TERMS[d.crown.type]
  const matched = presetOf(d)

  return (
    <Workspace
      topic="creatures"
      library={library}
      inspector={
        <aside className="control-sidebar creature-sidebar design-sidebar" aria-label="Design Lab controls">
          {header}
          <div className="creature-tabs" role="tablist" aria-label="Design sections">
            {SECTIONS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={s.section === t.id}
                className={`creature-tab${s.section === t.id ? ' is-active' : ''}`}
                onClick={() =>
                  update((c) => ({ ...c, section: t.id, view: t.id === 'gallery' ? 'all' : t.id === 'life' ? 'habitat' : c.section === 'gallery' || c.section === 'life' ? 'one' : c.view }))
                }
              >
                <span className="creature-tab-letter">{t.n}</span>
                <span className="creature-tab-title">{t.title}</span>
              </button>
            ))}
          </div>
          <p className="creature-lede">{ex.lede}</p>

          <div className="design-identity">
            <span className="design-swatch" style={{ background: PALETTES[d.palette].body }} aria-hidden="true" />
            <input className="design-name" value={d.name} maxLength={24} aria-label="Name" onChange={(e) => setDesign({ ...d, name: e.target.value || d.name })} />
            <label className="creature-seed">
              <InfoTip text="The seed decides the details no slider names: which leaf is longer, where a twig forks, which way an asymmetric crown leans. Typing a seed re-rolls the body and crown from it, keeping the name, personality, body shape, crown type and palette.">Seed</InfoTip>
              <input
                type="number"
                min={1}
                max={99999}
                value={d.seed}
                aria-label="Seed"
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value))
                  if (Number.isFinite(v) && v >= 1 && v <= 99999) setDesign(regenerate(d, v))
                }}
              />
            </label>
          </div>
          <div className="design-actions">
            <button type="button" className="reset-button is-primary" title="Re-roll the body and crown from the next seed; keep the name, personality, shape, crown type and palette" onClick={() => setDesign(regenerate(d, (d.seed % 99999) + 1))}>
              Regenerate
            </button>
            <button type="button" className="reset-button" title="Re-roll everything about its looks — shape, crown type and palette too" onClick={() => setDesign(regenerate(d, (d.seed % 99999) + 1, true))}>
              Surprise
            </button>
            <button
              type="button"
              className="reset-button"
              title="Copy this creature's seed"
              onClick={() => {
                void navigator.clipboard?.writeText(String(d.seed)).then(
                  () => say(`Copied seed ${d.seed}`),
                  () => say(`Seed ${d.seed}`),
                )
              }}
            >
              Copy seed
            </button>
          </div>

          <h3 className="control-group">
            <InfoTip text="Starting points, not species: each sets a body, a crown, a palette and a personality. Applying one keeps the name and seed; change anything afterwards — any body with any crown and any personality.">Presets</InfoTip>
          </h3>
          <div className="design-presets">
            {PRESET_IDS.map((id) => (
              <button key={id} type="button" className={`design-preset${matched === id ? ' is-active' : ''}`} title={PRESET_BLURB[id]} onClick={() => setDesign(fromPreset(id, d.seed, d.name))}>
                {PRESET_LABEL[id]}
              </button>
            ))}
          </div>
          {d.preset && matched !== d.preset && (
            <button type="button" className="reset-button" onClick={() => setDesign(fromPreset(d.preset!, d.seed, d.name))}>
              Reset to {PRESET_LABEL[d.preset]}
            </button>
          )}

          {s.section === 'body' && (
            <>
              <Group title="Shape" info="Six body morphologies, each one continuous body with the face on it — no head on a belly. A morphology is seven cross-sections up the body (width, depth, lean, sideways offset), how round its ends are, how knotted and how lopsided, where the face sits and how much of a look the upper body takes: a sprout (Pip), a mushroom stalk (Momo), a crooked trunk (Twig), a teardrop (Nori), a root (Lumi), a flattened pod (Tavi).">
                <div className="design-shapes">{segmented('Body shape', d.body.shape, BODY_SHAPES.map((x) => [x, SHAPE_LABEL[x]]), (v) => setBody('shape', v))}</div>
                {slider(BODY_RANGES.height, d.body.height, (v) => setBody('height', v))}
                {slider(BODY_RANGES.width, d.body.width, (v) => setBody('width', v))}
                {slider(BODY_RANGES.depth, d.body.depth, (v) => setBody('depth', v))}
                {slider(BODY_RANGES.head, d.body.head, (v) => setBody('head', v))}
                {slider(BODY_RANGES.lean, d.body.lean, (v) => setBody('lean', v))}
                {slider(BODY_RANGES.asymmetry, d.body.asymmetry, (v) => setBody('asymmetry', v))}
              </Group>
              <Group title="Limbs" info="Twigs a shade darker than the body: tapered, with a rounded foot or a nub of a hand. Legs lift the body; arms hang from the shoulders and never reach the ground.">
                {slider(BODY_RANGES.legs, d.body.legs, (v) => setBody('legs', v))}
                {slider(BODY_RANGES.arms, d.body.arms, (v) => setBody('arms', v))}
              </Group>
              <Group title="Face" info="Two dark beads with a glint and a small mouth, placed on the body's surface at the species' face height and turned to face along its normal, on a pale front that runs from the belly to the brow. The face is the same on every creature; only size and spacing move.">
                {slider(BODY_RANGES.eyeSize, d.body.eyeSize, (v) => setBody('eyeSize', v))}
                {slider(BODY_RANGES.eyeSpacing, d.body.eyeSpacing, (v) => setBody('eyeSpacing', v))}
              </Group>
              <Group title="Palette" info="Pale bodies and bark-dark limbs, so one large part contrasts with any ground in Wildform (the Readable set, 6. Life; the muted originals are there to compare). Identity should still come from the silhouette: switch to Silhouette view to check that it does.">
                <div className="design-palettes" role="radiogroup" aria-label="Palette">
                  {PALETTES.map((p, i) => (
                    <button key={p.name} type="button" role="radio" aria-checked={d.palette === i} className={`design-palette${d.palette === i ? ' is-active' : ''}`} title={p.name} onClick={() => setDesign({ ...d, palette: i })}>
                      <i style={{ background: p.body }} />
                      <i style={{ background: p.face }} />
                      <i style={{ background: p.crown }} />
                      <i style={{ background: p.accent }} />
                    </button>
                  ))}
                </div>
              </Group>
            </>
          )}

          {s.section === 'crown' && (
            <>
              <Group title="Crown type" info="Six generators, each owning a different shape class so they differ with the colour off: broad blades, thin spirals, beads on stalks, one dome, a curtain that falls, a forked outline.">
                <div className="design-crowns" role="radiogroup" aria-label="Crown type">
                  {CROWN_TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={d.crown.type === t}
                      className={`design-crown${d.crown.type === t ? ' is-active' : ''}`}
                      onClick={() => {
                        const [lo, hi] = CROWN_TERMS[t].count
                        setDesign({ ...d, crown: { ...d.crown, type: t, count: Math.min(hi, Math.max(lo, d.crown.count)) } })
                      }}
                    >
                      <b>{CROWN_LETTER[t]}</b> {CROWN_LABEL[t]}
                    </button>
                  ))}
                </div>
              </Group>
              <Group title="Attachment" info="Where on the head the crown grows from: a collar there is the one botanical mark every creature shares.">
                {segmented('Attachment', d.crown.attach, ATTACHES.map((a) => [a, ATTACH_LABEL[a]]), (v) => setCrown('attach', v))}
              </Group>
              <Group title="Form" info="The same six numbers drive every type; what each means changes with the type, and the labels follow.">
                {slider(CROWN_RANGES.size, d.crown.size, (v) => setCrown('size', v))}
                <Slider
                  label={terms.countLabel}
                  info={`From ${terms.count[0]} to ${terms.count[1]} for this type.`}
                  value={d.crown.count}
                  display={String(d.crown.count)}
                  min={terms.count[0]}
                  max={terms.count[1]}
                  step={1}
                  onChange={(v) => setCrown('count', v)}
                />
                {slider(CROWN_RANGES.spread, d.crown.spread, (v) => setCrown('spread', v), terms.spread, d.crown.type === 'pods' ? `Arrangement · ${d.crown.spread < 1 / 3 ? 'cluster' : d.crown.spread < 2 / 3 ? 'fan' : 'ring'}` : 'Spread')}
                {slider(CROWN_RANGES.curl, d.crown.curl, (v) => setCrown('curl', v), terms.curl)}
                {slider(CROWN_RANGES.tilt, d.crown.tilt, (v) => setCrown('tilt', v))}
                {slider(CROWN_RANGES.asymmetry, d.crown.asymmetry, (v) => setCrown('asymmetry', v))}
                <label className="control control-toggle">
                  <span className="control-label">
                    <InfoTip text="One optional detail per type.">{terms.accent}</InfoTip>
                  </span>
                  <input type="checkbox" checked={d.crown.accent} onChange={(e) => setCrown('accent', e.target.checked)} />
                </label>
              </Group>
            </>
          )}

          {s.section === 'personality' && (
            <>
              <Group title="Traits" info="Stable: they belong to the creature and are saved with it. Each one changes posture or crown at rest, and tempo or manner in motion.">
                {TRAIT_KEYS.map((k) => slider(TRAIT_RANGES[k], d.traits[k], (v) => setTrait(k, v)))}
              </Group>
              <Group title="What the traits do" info="The demeanour: the numbers the animation actually reads, computed from the traits above. Every action uses them.">
                <div className="design-demeanour">
                  {DEMEANOUR_INFO.map((x) => (
                    <div key={x.key} title={`from ${x.from}`}>
                      <span>{x.label}</span>
                      <strong>{x.format(dem[x.key])}</strong>
                    </div>
                  ))}
                </div>
              </Group>
              <Group title="Mood now" info="Temporary, and never saved: what the current action does to it. Excitement perks the crown and bounces the step; drowsiness closes the eyes and droops the crown.">
                <MoodLine tick={tick} />
              </Group>
            </>
          )}

          {s.section === 'animation' && (
            <>
              <Group title="Action" info="Each action fades into the next over a quarter of a second. All of them run through the personality: the same walk is quicker on an energetic creature, smaller on a cautious one.">
                {segmented<Action>('Action', s.action, ACTIONS.map((a) => [a, ACTION_LABEL[a]]), (v) => set('action', v))}
              </Group>
              <div className="creature-transport">
                <button type="button" className="reset-button" onClick={() => setPlaying((p) => !p)}>
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button type="button" className="reset-button" onClick={() => setCameraToken((t) => t + 1)}>
                  Reset view
                </button>
              </div>
              <Slider label="Animation speed" info="Animated seconds per real second." value={s.speed} display={`${s.speed.toFixed(2)}×`} min={0.1} max={2} step={0.05} onChange={(v) => set('speed', v)} />
              <Group title="Walk" info="In place, the walk is seen on the spot; on the circle, the turning is what swings the crown. The gallery always walks in place, so nobody walks into a neighbour.">
                {segmented('Walk path', s.walkPath, [['place', 'In place'], ['circle', 'Circle']], (v) => set('walkPath', v))}
              </Group>
              <div className="readout creature-readout">
                <MoodLine tick={tick} />
                <br />
                walking {dem.walkSpeed.toFixed(2)} u/s · tempo {dem.tempo.toFixed(2)}× · bounce {dem.bounce.toFixed(2)}×
              </div>
            </>
          )}

          {s.section === 'gallery' && (
            <>
              <Group title="Gallery" info="A set of creatures dealt from one seed: crown types and body shapes without replacement, so six creatures show six crowns; personalities from the four presets with a little jitter. The same seed always deals the same set.">
                <Slider label="Creatures" value={s.creatures.length} display={String(s.creatures.length)} min={4} max={8} step={1} onChange={setCount} />
                <div className="design-identity">
                  <label className="creature-seed">
                    Gallery seed
                    <input
                      type="number"
                      min={1}
                      max={9999}
                      value={s.gallerySeed}
                      aria-label="Gallery seed"
                      onChange={(e) => {
                        const v = Math.round(Number(e.target.value))
                        if (Number.isFinite(v) && v >= 1 && v <= 9999) regenerateGallery(v)
                      }}
                    />
                  </label>
                  <button type="button" className="reset-button is-primary" onClick={() => regenerateGallery((s.gallerySeed % 9999) + 1)}>
                    Regenerate
                  </button>
                </div>
                <div className="design-chips" role="listbox" aria-label="Creatures">
                  {s.creatures.map((c, i) => (
                    <button key={i} type="button" role="option" aria-selected={i === sel} className={`design-chip${i === sel ? ' is-active' : ''}`} onClick={() => set('selected', i)}>
                      <i style={{ background: PALETTES[c.palette].body }} />
                      {c.name}
                      <span>{CROWN_LETTER[c.crown.type]}</span>
                    </button>
                  ))}
                </div>
                <p className="hint">Click a creature, here or in the view, to edit it in the other sections.</p>
              </Group>
              <Group title="Body study" info="Nori on three head-and-belly bodies, side by side: Peanut (head and belly nearly the same size, a soft waist), Mochi (a big head melting into a smaller belly, almost no waist) and Pear-belly (the first Nori's pear proportions, the join softened, the head tipped to one side). Same crown, palette, face and personality on all three; only the body differs. The six again puts the starter creatures back.">
                <div className="design-keep">
                  <button type="button" className="reset-button is-primary" onClick={() => {
                    setComparison(null)
                    update((c) => ({ ...c, creatures: noriStudy(), selected: 0, view: 'all' }))
                  }}>
                    Nori × 3 bodies
                  </button>
                  <button type="button" className="reset-button" onClick={() => {
                    setComparison(null)
                    update((c) => ({ ...c, creatures: starterSet(), selected: 0, view: 'all' }))
                  }}>
                    The six again
                  </button>
                </div>
              </Group>
              <Group
                title="Silhouette comparison"
                info={`Each creature drawn alone in ink, in its rest pose, from three views at Wildform's 16° — ${MASK.viewNames.join(', ')} — at ${MASK.px} px for ${MASK.span} units, so a 1.1-unit body is 50 px tall. Distinctness is 1 − the overlap (intersection over union) of two masks, averaged over the views: 0 is the same shape, 1 shares no pixel.`}
              >
                <button
                  type="button"
                  className="reset-button"
                  onClick={() => {
                    const result = viewport.current?.measure(s.creatures)
                    if (result) setComparison({ result, names: s.creatures.map((c) => c.name) })
                  }}
                >
                  Measure silhouettes
                </button>
                {comparison && <ComparisonTable c={comparison.result} names={comparison.names} />}
              </Group>
            </>
          )}

          {s.section === 'life' && (
            <>
              <Group title="Habitat" info="A small garden of Wildform to live in: a low wall grown over with ivy, two planters with clusters of growth on them, a patch of moss, a patch of flowers and seed heads, and meadow. The seed lays it out; a new garden keeps the creatures and clears what grew.">
                <div className="design-identity">
                  <label className="creature-seed">
                    Garden seed
                    <input type="number" min={1} max={9999} value={s.habitatSeed} aria-label="Garden seed" onChange={(e) => {
                      const v = Math.round(Number(e.target.value))
                      if (Number.isFinite(v) && v >= 1 && v <= 9999) set('habitatSeed', v)
                    }} />
                  </label>
                  <button type="button" className="reset-button is-primary" onClick={() => set('habitatSeed', (s.habitatSeed % 9999) + 1)}>
                    New garden
                  </button>
                </div>
                <label className="design-select">
                  <InfoTip text="What the trigger grows: by situation (as any meeting decides — after playing, a bridge or arch; a quiet meeting, a pod or column, by the ground), or one form, to author it.">Trigger grows</InfoTip>
                  <select value={triggerKind} onChange={(e) => setTriggerKind(e.target.value as Kind | 'auto')}>
                    <option value="auto">by situation</option>
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        a {KIND_NAMES[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="reset-button" title="Make the two nearest creatures meet now: the growth event runs from its anticipation" onClick={() => {
                  set('view', 'habitat')
                  setTriggerToken((t) => t + 1)
                }}>
                  Trigger a meeting
                </button>
              </Group>
              <Group title="Readability" info="Readable palettes give each creature a pale body and bark-dark limbs, so one large part contrasts with whatever ground it stands on: measured against eleven of Wildform's ground tones, the stronger part's value contrast on the worst ground is 2.50–2.78× for the readable set and 1.36–1.66× for the originals. Values greys the view so only value contrast is left; Spotlight washes the garden out. Contrast assist strengthens the rim light and contact shadow and keeps camouflage lighter.">
                {segmented('Palettes', s.colours, [['readable', 'Readable'], ['original', 'Original']], (v) => set('colours', v))}
                {segmented('Readability view', s.life.readability, READABILITY.map((r) => [r, READABILITY_NAMES[r]] as [typeof r, string]), (v) => {
                  setLife({ readability: v })
                  set('view', 'habitat')
                })}
                {check('Contrast assist', s.life.contrast, (v) => setLife({ contrast: v }), 'A stronger rim of light and contact shadow; camouflage held to 30% of the ground instead of 55%.')}
              </Group>
              <Group title="Camouflage" info="Still creatures may blend partway into the ground they stand on — wall vines, planter clusters, moss, flowers or meadow: the body and face drift toward its tone (55% at most), the eyes narrow, the crown lies flat, the body settles. Cautious, unsociable ones hide most often; playful ones pop out within a few seconds. A hidden creature is noticed a quarter as often.">
                {check('Camouflage', s.life.camouflage, (v) => setLife({ camouflage: v }), 'Still creatures may blend partway into the ground.')}
              </Group>
              <Group title="Playful chase" info="One notices another within its detection radius and goes over; the other runs off — an invitation — or doesn't. A chase has tags, look-backs and an end; a chase that ends where they meet usually grows something. Who plays is their nature: playfulness, curiosity and sociability up, caution down.">
                {check('Playful chase', s.life.chase, (v) => setLife({ chase: v }), 'Creatures notice each other and may play chase.')}
                <Slider label="How often" info="× the chance, each second, that one notices another nearby and goes over." value={s.life.frequency} display={`${s.life.frequency.toFixed(2)}×`} {...LIFE_RANGES.frequency} onChange={(v) => setLife({ frequency: v })} />
                <Slider label="Chase length" info="Seconds of chasing before they stop." value={s.life.duration} display={`${s.life.duration} s`} {...LIFE_RANGES.duration} onChange={(v) => setLife({ duration: v })} />
                <Slider label="Chase speed" info="× each creature's own walking speed." value={s.life.pace} display={`${s.life.pace.toFixed(1)}×`} {...LIFE_RANGES.pace} onChange={(v) => setLife({ pace: v })} />
                <Slider label="Detection radius" info="How far one notices another, in units — a creature is 1.1 tall." value={s.life.radius} display={`${s.life.radius.toFixed(2)} u`} {...LIFE_RANGES.radius} onChange={(v) => setLife({ radius: v })} />
              </Group>
              <Group title="Meetings" info="Where two meet — at the end of a chase most often, an approach or a bump more rarely — something can grow between them, in four phases: anticipation, contact, emergence, aftermath. After a chase: a living bridge, or a root arch in the moss or flowers; a quiet meeting: a hanging pod by the wall, a planter or the flowers, or a root column. Six at most; the oldest returns to the ground.">
                {check('Grow on meeting', s.life.growth, (v) => setLife({ growth: v }), 'Meetings can grow structures.')}
                <Slider label="Effects" info="How strong the growth events' effects are: 0 shows none." value={s.life.effects} display={`${s.life.effects.toFixed(2)}×`} {...LIFE_RANGES.effects} onChange={(v) => setLife({ effects: v })} />
                {check('Particles', s.life.particles, (v) => setLife({ particles: v }), 'Pollen, leaves, petals and glows. Off, structures still grow and settle.')}
              </Group>
              <Group title="Debug" info="Labels name each creature's state, who it is with, and its camouflage; detection rings show how far each notices another; growth paths show the curves a structure grows along, its contact point and its phase.">
                {check('Behavior labels', s.life.labels, (v) => setLife({ labels: v }), "Each creature's state and camouflage.")}
                {check('Detection radius', s.life.detection, (v) => setLife({ detection: v }), 'A ring round each creature.')}
                {check('Growth paths and contact', s.life.growthDebug, (v) => setLife({ growthDebug: v }), "Each growing structure's curves, its contact point and its phase.")}
              </Group>
              <LifeNow tick={tick} />
            </>
          )}

          <h3 className="control-group">
            <InfoTip text="Parameters, not meshes: a design is rebuilt from its record in a couple of milliseconds, and a JSON file of it stays readable and editable. The shelf lives in this browser; the worlds library on the left saves the whole lab to your account.">Keep</InfoTip>
          </h3>
          <div className="design-keep">
            <button type="button" className="reset-button is-primary" onClick={() => {
              setShelf(shelve(d))
              say(`Saved ${d.name} to this browser`)
            }}>
              Save {d.name}
            </button>
            <button type="button" className="reset-button" onClick={() => exportJson([d], `${d.name.toLowerCase()}-${d.seed}`)}>
              Export JSON
            </button>
            <button type="button" className="reset-button" onClick={() => exportJson(s.creatures, `gallery-${s.gallerySeed}`)}>
              Export gallery
            </button>
            <button type="button" className="reset-button" onClick={() => fileRef.current?.click()}>
              Import JSON
            </button>
            <button
              type="button"
              className="reset-button"
              onClick={async () => {
                const blob = await viewport.current?.capture()
                if (blob) download(`${s.view === 'habitat' ? `habitat-${s.habitatSeed}` : s.view === 'all' ? `gallery-${s.gallerySeed}` : `${d.name.toLowerCase()}-${d.seed}`}${s.ink ? '-silhouette' : ''}.png`, blob)
              }}
            >
              Screenshot
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importJson(f)
                e.target.value = ''
              }}
            />
          </div>
          {notice && <p className="hint design-notice" role="status">{notice}</p>}
          {shelf.length > 0 && (
            <ul className="design-shelf" aria-label="Saved in this browser">
              {shelf.map((x) => (
                <li key={x.id}>
                  <button type="button" className="design-shelf-load" title={`Load into ${d.name}'s slot`} onClick={() => setDesign(x.design)}>
                    <i style={{ background: PALETTES[x.design.palette].body }} />
                    {x.design.name}
                    <span>
                      {SHAPE_LABEL[x.design.body.shape]} · {CROWN_LABEL[x.design.crown.type].toLowerCase()}
                    </span>
                  </button>
                  <button type="button" className="design-shelf-del" aria-label={`Delete ${x.design.name}`} onClick={() => setShelf(unshelve(x.id))}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          <h3 className="control-group">
            <InfoTip text="Counted from the scene. Triangles are for the whole creature, crown included; animation cost is per creature per 1/60 s step, crown springs and bends included.">Statistics</InfoTip>
          </h3>
          <Stats tick={tick} selected={sel} count={s.creatures.length} />

          <section className="creature-explain" aria-label="How it works">
            <h3 className="control-group">How it works</h3>
            <dl>
              <dt>Concept</dt>
              <dd>{ex.concept}</dd>
              <dt>Algorithm</dt>
              <dd>{ex.algorithm}</dd>
              <dt>Parameters</dt>
              <dd>{ex.parameters}</dd>
              <dt>In Wildform</dt>
              <dd>{ex.application}</dd>
            </dl>
          </section>
        </aside>
      }
    >
      <DesignViewport
        handle={viewport}
        designs={s.creatures}
        selected={sel}
        view={s.view}
        ink={s.ink}
        camera={s.camera}
        cameraToken={cameraToken}
        action={s.action}
        walkPath={s.walkPath}
        playing={playing}
        speed={s.speed}
        colours={s.colours}
        habitatSeed={s.habitatSeed}
        life={s.life}
        triggerToken={triggerToken}
        triggerKind={triggerKind === 'auto' ? null : triggerKind}
        onSelect={(i) => set('selected', i)}
        onTick={onTick}
      />
      <div className="study-overlay design-toolbar" role="toolbar" aria-label="View">
        {segmented('Creatures shown', s.view, [['one', 'One'], ['all', 'Gallery'], ['habitat', 'Habitat']], (v) => set('view', v))}
        {segmented('Rendering', s.ink ? 'ink' : 'colour', [['colour', 'Colour'], ['ink', 'Silhouette']], (v) => set('ink', v === 'ink'))}
        {segmented('Camera', s.camera, [['studio', 'Studio'], ['wildform', 'Wildform']], (v) => {
          set('camera', v)
          setCameraToken((t) => t + 1)
        })}
        <button type="button" className="design-toolbar-reset" onClick={() => setCameraToken((t) => t + 1)} title="Back to the camera preset">
          Reset view
        </button>
      </div>
      <div className="study-overlay design-status" role="status">
        <strong>{d.name}</strong> ·{' '}
        {s.view === 'habitat' && tick?.life?.agents[sel] ? (
          <>
            {LIFE_NAMES[tick.life.agents[sel].state].toLowerCase()}
            {tick.life.agents[sel].partner && ` with ${tick.life.agents[sel].partner}`}
            {tick.life.agents[sel].guise !== 'normal' && ` · ${GUISE_NAMES[tick.life.agents[sel].guise]}`} · on {ZONE_NAMES[tick.life.agents[sel].zone as keyof typeof ZONE_NAMES]}
          </>
        ) : (
          ACTION_LABEL[s.action].toLowerCase()
        )}
        {tick?.mood.hesitating && ' · hesitating'}
        {s.camera === 'wildform' && tick?.pixelHeight != null && (
          <>
            <br />
            <span className="creature-dim">
              Wildform camera: {WILDFORM_CAMERA.fov}° lens, {Math.round((WILDFORM_CAMERA.elevation * 180) / Math.PI)}° down, {WILDFORM_CAMERA.distance} u · {s.view === 'all' ? 'the tallest is' : 'stands'} about <strong>{tick.pixelHeight} px</strong> tall here
            </span>
          </>
        )}
      </div>
    </Workspace>
  )
}

function Group({ title, info, children }: { title: string; info: string; children: ReactNode }) {
  return (
    <>
      <h3 className="control-group">
        <InfoTip text={info}>{title}</InfoTip>
      </h3>
      {children}
    </>
  )
}

function MoodLine({ tick }: { tick: Tick | null }) {
  if (!tick) return <span className="creature-dim">—</span>
  const m = tick.mood
  return (
    <span className="design-mood">
      excitement <Meter v={m.arousal} /> drowsiness <Meter v={m.drowsiness} />
      {m.hesitating && <strong> hesitating</strong>}
    </span>
  )
}

function Meter({ v }: { v: number }) {
  return (
    <span className="design-meter" title={`${Math.round(v * 100)}%`}>
      <i style={{ width: `${Math.round(v * 100)}%` }} />
    </span>
  )
}

function Stats({ tick, selected, count }: { tick: Tick | null; selected: number; count: number }) {
  const tris = tick?.triangles ?? []
  const mine = tris[selected]
  const mean = tris.length ? Math.round(tris.reduce((a, b) => a + b, 0) / tris.length) : null
  const tiles = [
    { label: 'Triangles', value: mine != null ? mine.toLocaleString() : '—' },
    { label: `Mean of ${count}`, value: mean != null ? mean.toLocaleString() : '—' },
    { label: 'Step, ms', value: tick && tick.stepMs ? tick.stepMs.toFixed(3) : '—' },
    { label: 'Speed, u/s', value: tick ? tick.speed.toFixed(2) : '—' },
  ]
  return (
    <div className="creature-stats">
      {tiles.map((t) => (
        <div key={t.label} className="creature-stat">
          <span className="creature-stat-value">{t.value}</span>
          <span className="creature-stat-label">{t.label}</span>
        </div>
      ))}
    </div>
  )
}

function ComparisonTable({ c, names }: { c: Comparison; names: string[] }) {
  const shade = (x: number) => `color-mix(in srgb, var(--accent-strong) ${Math.round((1 - Math.min(1, x / 0.6)) * 70)}%, transparent)`
  return (
    <>
      <table className="design-matrix">
        <thead>
          <tr>
            <th />
            {names.map((n) => (
              <th key={n} title={n}>
                {n.slice(0, 3)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {c.matrix.map((row, i) => (
            <tr key={i}>
              <th>{names[i]}</th>
              {row.map((x, j) => (
                <td key={j} style={{ background: i === j ? undefined : shade(x) }} title={i === j ? '' : `${names[i]} / ${names[j]}: ${x.toFixed(2)}`}>
                  {i === j ? '' : x.toFixed(2)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="hint">
        Darker is more alike. Closest pair:{' '}
        {(() => {
          let bi = 0
          for (let i = 1; i < c.nearest.length; i++) if (c.nearest[i].distinct < c.nearest[bi].distinct) bi = i
          const n = c.nearest[bi]
          return (
            <strong>
              {names[bi]} and {names[n.index]}, {n.distinct.toFixed(2)}
            </strong>
          )
        })()}
        . Heights at mask scale: {c.heights.map((h, i) => `${names[i]} ${h}`).join(', ')} px.
      </p>
    </>
  )
}

/** The habitat now: each creature's state, and what has happened lately. */
function LifeNow({ tick }: { tick: Tick | null }) {
  const life = tick?.life
  return (
    <Group title="Now" info="Each creature's state, who it is with, its camouflage and the ground under it; then the latest happenings — play, and each growth event's phases — newest last. Counts are since the habitat opened.">
      {!life ? (
        <p className="hint">Open the habitat to watch them.</p>
      ) : (
        <>
          <ul className="design-life">
            {life.agents.map((a) => (
              <li key={a.name}>
                <strong>{a.name}</strong> {LIFE_NAMES[a.state].toLowerCase()}
                {a.partner && ` · ${a.partner}`}
                {a.guise !== 'normal' && <em> · {GUISE_NAMES[a.guise]}</em>}
              </li>
            ))}
          </ul>
          <ol className="design-log">
            {life.log.map((h, i) => (
              <li key={`${h.at}-${i}`} className={`is-${h.kind}`}>
                <span>{h.at.toFixed(0)} s</span> {h.text}
              </li>
            ))}
          </ol>
          <p className="hint">
            {life.stats.noticed} approaches · {life.stats.played} chases · {life.stats.declined} declined · {life.stats.tags} tags · {life.stats.grown} grown{life.stats.noRoom ? ` · ${life.stats.noRoom} with no room` : ''} · {life.structures} standing · {life.particles} particles
          </p>
        </>
      )}
    </Group>
  )
}
