import { clamp, type Traits } from './params'

/**
 * Personality → demeanour: the four stable traits turned into the numbers the
 * pose and the animation actually use.
 *
 * Every trait has to show — on the body at rest, not only in a label — so
 * each one moves at least one thing you can see in a still frame (posture,
 * crown angle, body shape) and at least one you can see in motion (tempo,
 * bounce, how often it looks round, whether it hesitates). The weights are
 * hand-set and small: a trait shifts the creature's manner, it does not
 * replace its species' way of moving.
 *
 * Pure and cheap, so the editor can show the same numbers the animator uses.
 */
export type Demeanour = {
  /** −1 hunched and withdrawn … +1 upright and open. Leans the torso, lifts the head. */
  upright: number
  /** 0 … 1: the body draws in — shorter, wider, arms close. Caution and discomfort. */
  compact: number
  /** Radians the crown parts lift (+) or droop (−) from how they grew. */
  crownPerk: number
  /** Multiplies every bob, hop and step lift. */
  bounce: number
  /** Multiplies the speed of every cycle: breathing, steps, glances. */
  tempo: number
  /** Multiplies the size of every gesture: head turns, arm swing, tilts. */
  amplitude: number
  /** Glances round per second, at idle. */
  lookRate: number
  /** Chance per second, walking, of stopping to check. */
  hesitation: number
  /** Multiplies the crown's response to movement: its secondary motion. */
  crownMotion: number
  /** Walking speed, units per second. */
  walkSpeed: number
}

export function demeanour(t: Traits): Demeanour {
  const unease = 1 - t.comfort
  return {
    upright: clamp(0.25 + 0.55 * t.curiosity - 0.45 * t.caution - 0.5 * unease, -1, 1),
    compact: clamp(0.65 * t.caution + 0.75 * unease - 0.35, 0, 1),
    crownPerk: 0.4 * t.curiosity + 0.1 * t.energy - 0.85 * unease - 0.12 * t.caution,
    bounce: Math.max(0.15, 0.35 + 0.95 * t.energy - 0.25 * t.caution - 0.3 * unease),
    tempo: Math.max(0.5, 0.75 + 0.55 * t.energy - 0.12 * t.caution - 0.25 * unease),
    amplitude: Math.max(0.35, 1 - 0.45 * t.caution - 0.2 * unease),
    lookRate: 0.12 + 0.55 * t.curiosity,
    hesitation: 0.45 * t.caution * t.caution,
    crownMotion: 0.45 + 0.9 * t.energy,
    walkSpeed: 0.42 * (0.7 + 0.6 * t.energy) * (1 - 0.3 * t.caution),
  }
}

/** One line per number, for the editor. */
export const DEMEANOUR_INFO: { key: keyof Demeanour; label: string; format: (v: number) => string; from: string }[] = [
  { key: 'upright', label: 'Posture', format: (v) => (v >= 0 ? `+${v.toFixed(2)} upright` : `${v.toFixed(2)} hunched`), from: '+curiosity, −caution, −discomfort' },
  { key: 'compact', label: 'Drawn in', format: (v) => `${Math.round(v * 100)}%`, from: '+caution, +discomfort' },
  { key: 'crownPerk', label: 'Crown', format: (v) => (Math.abs(v) < Math.PI / 180 ? 'level' : `${v >= 0 ? '+' : ''}${Math.round((v * 180) / Math.PI)}° ${v >= 0 ? 'perked' : 'drooped'}`), from: '+curiosity, +energy, −discomfort' },
  { key: 'bounce', label: 'Bounce', format: (v) => `${v.toFixed(2)}×`, from: '+energy, −caution' },
  { key: 'tempo', label: 'Tempo', format: (v) => `${v.toFixed(2)}×`, from: '+energy, −discomfort' },
  { key: 'amplitude', label: 'Gestures', format: (v) => `${v.toFixed(2)}×`, from: '−caution' },
  { key: 'lookRate', label: 'Glances', format: (v) => `${v.toFixed(2)}/s`, from: '+curiosity' },
  { key: 'hesitation', label: 'Hesitates', format: (v) => `${v.toFixed(2)}/s`, from: '+caution²' },
  { key: 'crownMotion', label: 'Crown motion', format: (v) => `${v.toFixed(2)}×`, from: '+energy' },
  { key: 'walkSpeed', label: 'Walk', format: (v) => `${v.toFixed(2)} u/s`, from: '+energy, −caution' },
]
