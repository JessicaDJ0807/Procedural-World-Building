import { ProjectLayout } from '../project/ProjectLayout'
import { PLAYGROUND, type Route } from '../routes'
import './playgroundHome.css'

/**
 * The Playground's front page: every topic as a card — a frame from the page,
 * its number and title, a sentence on what it takes apart, and where the same
 * technique shows up in Wildform, if it does.
 *
 * Before this, clicking "Playground" landed in the newest topic, mid-instrument:
 * three columns of controls for a technique the visitor hadn't chosen. A topic is
 * driven, so it keeps its edge-to-edge workspace; the page that chooses between
 * them is read, so it sits in the Project's reading shell instead.
 */
export function PlaygroundHome({ navigate }: { navigate: (route: Route) => void }) {
  return (
    <ProjectLayout
      wide
      title="Playground"
      lede={
        <>
          <p>The course, one technique at a time. Each topic takes a single idea apart with every parameter on screen — and every one of them still runs.</p>
          <p className="playground-home-note">
            These are the pieces. <button type="button" className="playground-home-link" onClick={() => navigate({ section: 'project', page: 'overview' })}>Wildform</button> puts them together.
          </p>
        </>
      }
    >
      <ul className="playground-cards">
        {PLAYGROUND.map((entry) => (
          <li key={entry.id}>
            <button type="button" className="playground-card" onClick={() => navigate({ section: 'playground', page: entry.id })}>
              <img className="playground-card-image" src={entry.image} alt={entry.alt} loading="lazy" width={640} height={360} />
              <span className="playground-card-body">
                <span className="playground-card-topic">{entry.topic}</span>
                <span className="playground-card-title">{entry.title}</span>
                <span className="playground-card-blurb">{entry.blurb}</span>
                {entry.wildform && (
                  <span className="playground-card-wildform">
                    <span className="playground-card-wildform-label">In Wildform</span> {entry.wildform}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </ProjectLayout>
  )
}
