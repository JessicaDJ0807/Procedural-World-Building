import { defaultGenome, repair, type Genome } from '../creatures/genome'
import type { DebugShow } from '../creatures/CreatureViewport'
import type { Drive } from '../creatures/lab'
import { bool, int, isRecord, num, pick, type ConfigSpec } from './spec'
import { ACTIONS, type Action, type WalkPath } from '../creatures/design/animate'
import { starterSet, defaultDesign } from '../creatures/design/generate'
import { COLOUR_SETS, PALETTES, type ColourSet } from '../creatures/design/palettes'
import { LIFE_DEFAULTS, parseLife, type LifeSettings } from '../creatures/design/life'
import { parseDesign, type Design } from '../creatures/design/params'
import type { CameraPreset, ViewMode } from '../creatures/design/views'

/**
 * What a Topic 11 world stores: the genome, and how the lab was set up to
 * look at it.
 *
 * The genome is the creature. Skeleton, mesh, gait and senses are rebuilt
 * from it in a few milliseconds, so nothing derived is stored — the same
 * reasoning as Topic 10's site. The live state (where it stands, how hungry
 * it is) is not stored either: a saved creature wakes up rested, at the
 * start of its habitat.
 */
export type CreatureTab = 'body' | 'anatomy' | 'motion' | 'behavior' | 'variation'
export const TABS: CreatureTab[] = ['body', 'anatomy', 'motion', 'behavior', 'variation']

/** The Creatures page holds two labs: the anatomy lab (A–E) and the Design Lab. */
export type CreatureMode = 'lab' | 'design'

export type DesignSection = 'body' | 'crown' | 'personality' | 'animation' | 'gallery' | 'life'
export const DESIGN_SECTIONS: DesignSection[] = ['body', 'crown', 'personality', 'animation', 'gallery', 'life']

/**
 * The Design Lab's state: the creatures on the table and how they are being
 * looked at. The creatures are parameter records (src/creatures/design/params.ts);
 * their moods and poses are not stored — a loaded gallery starts at rest.
 */
export type DesignState = {
  section: DesignSection
  creatures: Design[]
  selected: number
  view: ViewMode
  ink: boolean
  camera: CameraPreset
  action: Action
  walkPath: WalkPath
  speed: number
  gallerySeed: number
  /** Readable palettes (the default) or the originals, to compare (palettes.ts). */
  colours: ColourSet
  /** The habitat's garden, and how its life runs and is shown (life.ts). */
  habitatSeed: number
  life: LifeSettings
}

export function defaultDesignState(): DesignState {
  return { section: 'body', creatures: starterSet(), selected: 0, view: 'one', ink: false, camera: 'studio', action: 'idle', walkPath: 'place', speed: 1, gallerySeed: 1, colours: 'readable', habitatSeed: 1, life: { ...LIFE_DEFAULTS } }
}

function parseDesignState(raw: unknown): DesignState {
  const d = defaultDesignState()
  if (!isRecord(raw)) return d
  const list = Array.isArray(raw.creatures) ? raw.creatures.slice(0, 8).map((c, i) => parseDesign(c, d.creatures[i % d.creatures.length] ?? defaultDesign(), PALETTES.length)) : d.creatures
  const creatures = list.length >= 1 ? list : d.creatures
  return {
    section: pick(raw.section, DESIGN_SECTIONS, d.section),
    creatures,
    selected: int(raw.selected, 0, creatures.length - 1, 0),
    view: pick(raw.view, ['one', 'all', 'habitat'] as const, d.view),
    ink: bool(raw.ink, d.ink),
    camera: pick(raw.camera, ['studio', 'wildform'] as const, d.camera),
    action: pick(raw.action, ACTIONS, d.action),
    walkPath: pick(raw.walkPath, ['place', 'circle'] as const, d.walkPath),
    speed: num(raw.speed, 0.1, 2, d.speed),
    gallerySeed: int(raw.gallerySeed, 1, 9999, d.gallerySeed),
    // A world saved before the habitat existed has none of these: the defaults.
    colours: pick(raw.colours, COLOUR_SETS, d.colours),
    habitatSeed: int(raw.habitatSeed, 1, 9999, d.habitatSeed),
    life: parseLife(raw.life),
  }
}

export type CreatureSettings = {
  mode: CreatureMode
  design: DesignState
  tab: CreatureTab
  /** The seed the creature was rolled from: Reset returns to `origin`. */
  seed: number
  genome: Genome
  /** What Reset restores: the creature this seed rolled, before any edits or mutations. */
  origin: Genome
  /** The genome the current one was mutated from, if it was. */
  parent: Genome | null
  generation: number
  mutation: number
  drive: Drive
  inPlace: boolean
  animSpeed: number
  follow: boolean
  show: DebugShow
}

const NONE: DebugShow = { skeleton: false, joints: false, attachments: false, sensors: false, target: false, path: false }

/**
 * The overlays each system opens with — the ones that explain it. The
 * toggles can change them afterwards; switching tabs restores these.
 */
export const TAB_SHOW: Record<CreatureTab, DebugShow> = {
  body: { ...NONE },
  anatomy: { ...NONE, attachments: true },
  motion: { ...NONE, skeleton: true, path: true },
  behavior: { ...NONE, sensors: true, target: true },
  variation: { ...NONE },
}

export function defaultCreatureSettings(): CreatureSettings {
  return {
    mode: 'lab',
    design: defaultDesignState(),
    tab: 'body',
    seed: 1,
    genome: defaultGenome(),
    origin: defaultGenome(),
    parent: null,
    generation: 0,
    mutation: 0.4,
    drive: 'walk',
    inPlace: true,
    animSpeed: 1,
    follow: true,
    show: { ...TAB_SHOW.body },
  }
}

/** A stored genome back into a valid one: known keys only, each of the right type, then repaired. */
export function parseGenome(raw: unknown): Genome {
  const d = defaultGenome()
  if (!isRecord(raw)) return d
  const out = { ...d } as Record<string, unknown>
  for (const key of Object.keys(d) as (keyof Genome)[]) {
    if (typeof raw[key] === typeof d[key]) out[key] = raw[key]
  }
  return repair(out as Genome)
}

function parse(raw: unknown): { settings: CreatureSettings; repairs: string[] } {
  const d = defaultCreatureSettings()
  if (!isRecord(raw)) return { settings: d, repairs: ['the document had no settings; defaults were used'] }
  const show = isRecord(raw.show) ? raw.show : {}
  const tab = pick(raw.tab, TABS, d.tab)
  const fallback = TAB_SHOW[tab]
  return {
    settings: {
      mode: pick(raw.mode, ['lab', 'design'] as const, d.mode),
      design: parseDesignState(raw.design),
      tab,
      seed: int(raw.seed, 1, 9999, d.seed),
      genome: parseGenome(raw.genome),
      origin: parseGenome(raw.origin),
      parent: isRecord(raw.parent) ? parseGenome(raw.parent) : null,
      generation: int(raw.generation, 0, 9999, 0),
      mutation: num(raw.mutation, 0.05, 1, d.mutation),
      drive: pick(raw.drive, ['idle', 'walk', 'run'] as const, d.drive),
      inPlace: bool(raw.inPlace, d.inPlace),
      animSpeed: num(raw.animSpeed, 0.1, 2, d.animSpeed),
      follow: bool(raw.follow, d.follow),
      show: {
        skeleton: bool(show.skeleton, fallback.skeleton),
        joints: bool(show.joints, fallback.joints),
        attachments: bool(show.attachments, fallback.attachments),
        sensors: bool(show.sensors, fallback.sensors),
        target: bool(show.target, fallback.target),
        path: bool(show.path, fallback.path),
      },
    },
    repairs: [],
  }
}

export const creatureSpec: ConfigSpec<CreatureSettings> = {
  topic: 'creatures',
  schemaVersion: 1,
  defaults: defaultCreatureSettings,
  parse,
  summary: (s) =>
    s.mode === 'design'
      ? `Design Lab · ${s.design.creatures.length} creatures · ${s.design.creatures.map((c) => c.name).join(', ')}`
      : `${s.genome.legs} legs · ${s.genome.topology} · ${s.genome.symmetry}${s.generation ? ` · generation ${s.generation}` : ''} · seed ${s.seed}`,
}
