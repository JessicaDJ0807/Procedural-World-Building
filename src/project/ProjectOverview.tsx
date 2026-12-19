import { ProjectLayout } from './ProjectLayout'
import type { Route } from '../routes'
import { WILD_SPECIES } from '../wildform/species'
import { DRAPER_SWATCH } from '../build/draperMesh'

type ProjectOverviewProps = { navigate: (route: Route) => void }

/** The core loop, as the player meets it. */
const LOOP = ['build', 'plant', 'grow', 'interact', 'mutate', 'adapt']

/** What the player does, in order. */
const ACTIONS = [
  'shape the buildings with rigid blocks — as many as they like, but never joining the two homes',
  'place plants where they will matter',
  'live through the seasons — or, in the Lab, set the rain and the sun themselves',
  'run the growth, and watch the plants interact',
  'see living architecture grow where they meet',
  'modify the building, and grow again',
  'keep what happens — photograph it as a postcard, and look back in the World Journal at what each inhabitant did and what grew',
]

const BEHAVIOURS = [
  { name: 'Climber', arrow: '↑', swatch: WILD_SPECIES[0].look.swatch, text: 'Climbs surfaces and follows architectural edges.' },
  { name: 'Spreader', arrow: '↔', swatch: WILD_SPECIES[1].look.swatch, text: 'Expands across surfaces and seeks light.' },
  { name: 'Draper', arrow: '↓', swatch: DRAPER_SWATCH, text: 'Hangs from elevated edges and grows downward with gravity.' },
]

/** What living architecture grows today, in Build. */
const OUTCOMES = ['bridges', 'balconies', 'scaffolds', 'terraces', 'canopies', 'suspended walkways', 'hanging pods', 'root columns']

/** Not built: environments that would change the constraints. */
const FUTURE = ['Mountain — slopes and height to bridge', 'Beach — wind, sand and salt', 'Wetland — standing water and soft ground', 'Dense urban site — little light, tight gaps between buildings']

/**
 * What Wildform is, for someone arriving cold: the idea in a line, what the
 * player does, the plant behaviours, what their meeting grows, the current
 * challenge, and where it could go. The figures are captured from Build —
 * the stepping-stone run from docs/project/build.md at step 1,100 — and from
 * the Site. History belongs on Progress, reasons on Decisions.
 */
export function ProjectOverview({ navigate }: ProjectOverviewProps) {
  const go = (page: 'play' | 'site' | 'progress' | 'decisions') => () => navigate({ section: 'project', page })

  return (
    <ProjectLayout
      wide
      title="Wildform"
      lede={
        <>
          <p className="project-tagline">Grow architecture by shaping how plants behave.</p>
          <p>
            Wildform is a procedural building game where players construct the starting architecture, plant different
            growth behaviors, and shape environmental conditions. Plants grow, interact, and generate new living
            structures that the player does not directly design.
          </p>
        </>
      }
      aside={
        <>
          <p className="project-question">The player controls the conditions, but not the exact final form.</p>
          <div className="project-actions">
            <button type="button" className="project-button is-primary" onClick={go('play')}>
              Play
            </button>
            <button type="button" className="project-button" onClick={go('progress')}>
              How it got here
            </button>
            <button type="button" className="project-button" onClick={go('decisions')}>
              The design decisions
            </button>
          </div>
        </>
      }
    >
      <section className="project-section" aria-label="A world grown in the game">
        <figure className="project-figure">
          <img
            src="/project/wildform-world.jpg"
            alt="A world in the game, seen from the lawn in spring: three clusters of buildings, cream and terracotta, covered in Climber and Spreader. On the left a scaffold spirals past the roof, a hanging pod clings to the wall and balconies stand out on root braces; a living bridge runs to the middle cluster, where a deck spreads across the roofs; on the right a suspended walkway hangs on cables to the last building, a second pod and teal Draper curtains beneath it. Ground cover spreads from the walls, and leaves and petals drift down."
          />
          <figcaption>
            A world grown in the game. The player placed the blocks and planted; the plants grew the rest — a scaffold past
            the roof, balconies, a bridge, two hanging pods and a suspended walkway, with Draper curtains beneath it.
          </figcaption>
        </figure>
      </section>

      <section className="project-section" aria-labelledby="loop-heading">
        <h2 id="loop-heading">How it plays</h2>
        <ol className="loop-chain" aria-label="The core loop">
          {LOOP.map((step) => (
            <li key={step}>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <div className="project-columns">
          <div>
            <p>Players begin with limited rigid building blocks and several procedural plant behaviors. They can:</p>
            <ul className="question-list">
              {ACTIONS.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          </div>
          <div>
            <p>
              The player does not directly design the final architecture. They decide where the rigid blocks go, where
              each plant starts, and when to act as the year turns — and the plants decide the rest.
            </p>
            <p>
              Building and growing are one loop, not two modes: editing the town mid-growth carries every plant onto the
              new building, and the new walls are open to growth.
            </p>
          </div>
        </div>
      </section>

      <section className="project-section" aria-labelledby="behaviour-heading">
        <h2 id="behaviour-heading">Growth behaviors</h2>
        <div className="behaviour-grid">
          {BEHAVIOURS.map((b) => (
            <div className="behaviour-card" key={b.name} style={{ ['--behaviour' as string]: b.swatch }}>
              <span className="behaviour-arrow" aria-hidden="true">
                {b.arrow}
              </span>
              <strong>{b.name}</strong>
              <span>{b.text}</span>
            </div>
          ))}
          <div className="behaviour-card is-derived">
            <span className="behaviour-arrow" aria-hidden="true">
              ≋
            </span>
            <strong>Layered</strong>
            <span>Not a plant species: a derived state, where one plant has grown over another and growth accumulates.</span>
          </div>
        </div>
      </section>

      <section className="project-section" aria-labelledby="living-heading">
        <h2 id="living-heading">Living architecture</h2>
        <div className="figure-pair is-text-first">
          <div>
            <p>
              When compatible growth meets — enough Climber and Spreader together, a plant grown over layered growth, or a
              Draper’s curtain hanging over Climber, Spreader or layered growth — a mutation node forms, and architecture grows from it: {OUTCOMES.join(', ')}. Which one, and its shape, come
              from what met there, the way the plants were growing, the walls nearby and the space in front.
            </p>
            <p>
              Once mature, a structure is part of the building: it shades the plants under it, gives Climbers something to
              climb, and gives Drapers an edge to hang from — new conditions for the next round of growth.
            </p>
          </div>
          <figure className="project-figure">
            <img
              src="/project/build-close.jpg"
              alt="Close on a living bridge where it meets the stepping-stone tower: a fibrous deck on root braces, Draper curtains hanging under it and down the west building's façade, the tower covered in Climber and Spreader."
            />
            <figcaption>A living bridge at the tower, with Draper curtains hanging from its deck and the façade beside it.</figcaption>
          </figure>
        </div>
      </section>

      <div className="project-columns">
        <section className="project-section" aria-labelledby="goal-heading">
          <h2 id="goal-heading">The current challenge</h2>
          <p className="project-question is-inline">
            Use limited rigid construction and procedural growth to connect separated buildings with living architecture.
          </p>
          <p>
            Two buildings stand eight columns apart on a lawn; a living bridge reaches about five. Blocks have to bring them
            within reach — and if blocks join them outright, they become one building and it doesn’t count.
          </p>
          <div className="project-actions">
            <button type="button" className="project-button is-primary" onClick={go('play')}>
              Try it
            </button>
          </div>
        </section>

        <section className="project-section" aria-labelledby="scale-heading">
          <h2 id="scale-heading">Before the game: a real campus</h2>
          <p>
            Before Wildform was a game, its growth model was tested on a real place: the six Cornell Tech buildings on
            Roosevelt Island, from NYC Open Data, with procedural façades, the real sun and a simulated year. That study —
            the <strong>Site</strong> — is archived now, out of the tabs: it runs the earlier ivy, moss and vine model,
            not the game’s plants. It is still here, and on Progress, as the research behind the rules.
          </p>
          <div className="project-actions">
            <button type="button" className="project-button" onClick={go('site')}>
              Open the Site (archived)
            </button>
            <button type="button" className="project-button" onClick={go('progress')}>
              How it got here
            </button>
          </div>
        </section>
      </div>

      <section className="project-section project-future" aria-labelledby="future-heading">
        <h2 id="future-heading">
          Future environments <span className="project-tag">Not built</span>
        </h2>
        <p className="project-note">
          The lawn is a baseline: flat, open, evenly lit. Other environments would bring their own constraints to build and
          grow against.
        </p>
        <ul className="question-list is-muted">
          {FUTURE.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      </section>
    </ProjectLayout>
  )
}
