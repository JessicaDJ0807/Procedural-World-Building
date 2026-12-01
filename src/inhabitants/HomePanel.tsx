import type { Inhabitant } from './agent'
import { CHECK_NAMES, LIFE_NAMES, habitat, nestWords, type HabitatCheck, type Life } from './homes'
import type { StudioSim } from './scenarios'
import { residentName } from '../journal/names'

const STAGES: Life[] = ['dormant', 'waking', 'awake']
const CHECKS: HabitatCheck[] = ['greenery', 'mature', 'surface', 'clearance', 'region', 'room']

/**
 * Where it is in its life — before the state machine: asleep, waking, awake. Drawn above the state
 * graph so the two are never confused: the stages happen once, in order; the states, all the time.
 */
export function LifeStrip({ a }: { a: Inhabitant }) {
  return (
    <ol className="inh-life" aria-label="Its life">
      {STAGES.map((s) => (
        <li key={s} className={a.life === s ? 'is-current' : STAGES.indexOf(s) < STAGES.indexOf(a.life) ? 'is-past' : ''} aria-current={a.life === s ? 'step' : undefined}>
          {s === 'dormant' ? 'Asleep' : s === 'waking' ? 'Waking' : 'Awake'}
        </li>
      ))}
      <li className={`inh-life-then${a.life === 'awake' ? ' is-current' : ''}`}>then the state machine below, for good</li>
    </ol>
  )
}

/**
 * Its home: which building, which nest, and — asleep — whether its nest is somewhere it could wake
 * to, check by check, read from the same function Play uses (homes.ts' `habitat`). What the player
 * is told about the nest, in the player's words, underneath.
 */
export function HomeCard({ sim, a }: { sim: StudioSim; a: Inhabitant }) {
  const r = sim.game.residents.find((x) => x.id === a.id)
  const others = sim.agents.filter((x) => x !== a && x.life !== 'dormant').map((x) => x.pos)
  const h = a.life === 'dormant' && a.nest ? (sim.population?.habitats.get(a.id) ?? habitat(sim.game, sim.nav, a.nest, others)) : null
  const words = nestWords(residentName(sim.game, a.id), a.life, h)
  return (
    <section className="home-card" aria-label="Its home">
      <p className="home-title">
        <strong>{residentName(sim.game, a.id)}</strong> · {LIFE_NAMES[a.life].toLowerCase()}
      </p>
      <dl className="studio-facts">
        <dt>Home</dt>
        <dd>{a.home === 0 ? 'The west building' : a.home === 1 ? 'The east building' : `Building ${a.home + 1}`}</dd>
        <dt>Nest</dt>
        <dd>
          {a.nest?.id} · {a.nest ? `${a.nest.pos[1] > 0.5 ? `on the ledge ${a.nest.pos[1].toFixed(0)} units up` : 'at the wall’s foot'}, facing ${a.nest.normal[0] > 0.5 ? 'east' : a.nest.normal[0] < -0.5 ? 'west' : a.nest.normal[2] > 0.5 ? 'south' : 'north'}` : ''}
        </dd>
        {r?.awakenedAt !== null && r?.awakenedAt !== undefined && (
          <>
            <dt>Woke</dt>
            <dd>At step {r.awakenedAt}</dd>
          </>
        )}
      </dl>
      {h && (
        <>
          <ul className="home-checks" aria-label="What it needs to wake">
            {CHECKS.map((k) => (
              <li key={k} className={h.checks[k] ? 'is-met' : h.missing === k ? 'is-missing' : ''}>
                <span aria-hidden="true">{h.checks[k] ? '✓' : '·'}</span> {CHECK_NAMES[k]}
                {k === 'greenery' && <em> {h.green} cells</em>}
                {k === 'mature' && <em> {h.mature}</em>}
                {k === 'region' && h.exit >= 0 && <em> {h.region}</em>}
              </li>
            ))}
          </ul>
          <p className="home-words">
            In Play: “{words.title}”{words.detail && <> — “{words.detail}”</>}
          </p>
        </>
      )}
    </section>
  )
}
