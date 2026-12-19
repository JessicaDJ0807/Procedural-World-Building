import { useEffect, useState, type ReactElement } from 'react'
import { AuthBar } from './AuthBar'
import { MapsPage } from './pages/MapsPage'
import { ObjectViewerPage } from './pages/ObjectViewerPage'
import { DistributionPage } from './pages/DistributionPage'
import { PathPage } from './pages/PathPage'
import { FlowPage } from './pages/FlowPage'
import { BranchingPage } from './pages/BranchingPage'
import { AgentsPage } from './pages/AgentsPage'
import { CityPage } from './pages/CityPage'
import { CreaturesPage } from './pages/CreaturesPage'
import { ShaderPage } from './pages/ShaderPage'
import { VoxelPage } from './pages/VoxelPage'
import { PlaygroundHome } from './pages/PlaygroundHome'
import { WildformPage } from './wildform/WildformPage'
import { BuildPage } from './build/BuildPage'
import { GamePage } from './game/GamePage'
import { PlayPage } from './game/PlayPage'
import { ArchitecturePage } from './architecture/ArchitecturePage'
import { InhabitantsPage } from './inhabitants/InhabitantsPage'
import { CreatureDesignPage } from './inhabitants/CreatureDesignPage'
import { ProjectHowItWorks } from './project/ProjectHowItWorks'
import { SitePage } from './site/SitePage'
import { ProjectOverview } from './project/ProjectOverview'
import { ProjectProgress } from './project/ProjectProgress'
import { ProjectDecisions } from './project/ProjectDecisions'
import {
  DEFAULT_PLAYGROUND,
  DEFAULT_PROJECT,
  PLAYGROUND,
  PROJECT,
  SECTIONS,
  sameRoute,
  useRoute,
  type PlaygroundId,
  type ProjectId,
  type Route,
} from './routes'
import './App.css'
import { isTyping } from './keys'

const PLAYGROUND_PAGES: Record<PlaygroundId, () => ReactElement> = {
  objects: () => <ObjectViewerPage />,
  maps: () => <MapsPage />,
  voxels: () => <VoxelPage />,
  shaders: () => <ShaderPage />,
  distributions: () => <DistributionPage />,
  paths: () => <PathPage />,
  flow: () => <FlowPage />,
  branching: () => <BranchingPage />,
  agents: () => <AgentsPage />,
  city: () => <CityPage />,
  creatures: () => <CreaturesPage />,
}

const PROJECT_PAGES: Record<ProjectId, (navigate: (route: Route) => void) => ReactElement> = {
  overview: (navigate) => <ProjectOverview navigate={navigate} />,
  explore: (navigate) => (
    <div className="archive-page">
      <div className="archive-banner" role="note">
        <span>
          <strong>Archived:</strong> the midterm prototype. Wildform is now a game that does all of this on architecture you make.
        </span>
        <button type="button" onClick={() => navigate({ section: 'project', page: 'play' })}>
          Play
        </button>
        <button type="button" onClick={() => navigate({ section: 'project', page: 'progress' })}>
          Back to Progress
        </button>
      </div>
      <WildformPage />
    </div>
  ),
  play: (navigate) => <PlayPage navigate={navigate} />,
  build: () => <BuildPage />,
  how: (navigate) => <ProjectHowItWorks navigate={navigate} />,
  architecture: (navigate) => <ArchitecturePage navigate={navigate} />,
  inhabitants: (navigate) => <InhabitantsPage navigate={navigate} />,
  creatures: (navigate) => <CreatureDesignPage navigate={navigate} />,
  site: (navigate) => (
    <div className="archive-page">
      <div className="archive-banner" role="note">
        <span>
          <strong>Archived:</strong> phase 02 — the growth model tested on a real campus, from NYC Open Data under the real
          sun, before Wildform became a game. It runs the earlier ivy, moss and vine model, not the game&rsquo;s plants.
        </span>
        <button type="button" onClick={() => navigate({ section: 'project', page: 'play' })}>
          Play
        </button>
        <button type="button" onClick={() => navigate({ section: 'project', page: 'progress' })}>
          Back to Progress
        </button>
      </div>
      <SitePage />
    </div>
  ),
  progress: (navigate) => <ProjectProgress navigate={navigate} />,
  decisions: (navigate) => <ProjectDecisions navigate={navigate} />,
}

function App() {
  const [route, navigate] = useRoute()
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Leave browser and OS chords alone.
      if (event.metaKey || event.ctrlKey || event.altKey || isTyping(event.target)) return
      if (event.key === 'h' || event.key === 'H') {
        event.preventDefault()
        setFocused((current) => !current)
      } else if (event.key === 'Escape') {
        // Always an exit, never an entrance: a key that only ever restores the
        // UI is what makes hiding it safe to try.
        setFocused(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Each section remembers nothing: Playground opens on its front page of topic
  // cards and the Project on its Overview. A remembered sub-page would mean the same
  // click leading somewhere different depending on history, and these two are
  // front doors rather than places you were in the middle of.
  const enter = (section: (typeof SECTIONS)[number]['id']) =>
    navigate(section === 'playground' ? DEFAULT_PLAYGROUND : DEFAULT_PROJECT)

  // The game is full-screen: no header, no tabs, its own way out.
  if (route.section === 'game') return <GamePage navigate={navigate} />

  const sub =
    route.section === 'playground'
      ? [
          // The front page of cards first, so it is one click from inside any topic.
          { route: DEFAULT_PLAYGROUND, label: undefined as string | undefined, title: 'All topics', hint: 'Every topic, as a card' as string | undefined },
          ...PLAYGROUND.map((entry) => ({
            route: { section: 'playground', page: entry.id } as Route,
            label: entry.topic as string | undefined,
            title: entry.title,
            hint: entry.blurb as string | undefined,
          })),
        ]
      : PROJECT.map((entry) => ({
          route: { section: 'project', page: entry.id } as Route,
          // Project pages carry no topic number — the project is not a topic.
          label: undefined as string | undefined,
          title: entry.title,
          hint: entry.blurb,
        }))

  return (
    <div className={`app-shell${focused ? ' is-focused' : ''}`}>
      <header className="app-nav">
        <span className="app-brand">Procedural World Building</span>

        {/* The only two destinations at this level. Topic tabs never appear
            here: mixing them would put "Shaders" and "Project" side by side as
            if they were the same kind of thing. */}
        <nav className="section-nav" aria-label="Sections">
          {SECTIONS.map((section) => (
            <button
              key={section.id}
              type="button"
              className={`section-link${route.section === section.id ? ' is-active' : ''}`}
              aria-current={route.section === section.id ? 'true' : undefined}
              title={section.hint}
              onClick={() => enter(section.id)}
            >
              {section.title}
            </button>
          ))}
        </nav>

        <AuthBar />
      </header>

      <nav
        className={`app-subnav is-${route.section}`}
        aria-label={route.section === 'playground' ? 'Topics' : 'Project pages'}
      >
        {sub.map((entry) => (
          <button
            key={`${entry.route.section}-${entry.route.page}`}
            type="button"
            className={`topic-link${sameRoute(route, entry.route) ? ' is-active' : ''}`}
            aria-current={sameRoute(route, entry.route) ? 'page' : undefined}
            title={entry.hint}
            onClick={() => navigate(entry.route)}
          >
            {entry.label && <span className="topic-label">{entry.label}</span>}
            <span className="topic-title">{entry.title}</span>
          </button>
        ))}
      </nav>

      <main className="app-page">
        {route.section === 'playground'
          ? route.page === 'home'
            ? <PlaygroundHome navigate={navigate} />
            : PLAYGROUND_PAGES[route.page]()
          : PROJECT_PAGES[route.page](navigate)}
      </main>

      {/* Hiding every control with no visible way back would be a trap, so a
          reminder stays on screen — bright at first, then faint enough to
          ignore, and bright again on hover. */}
      {focused && (
        <button type="button" className="focus-hint" onClick={() => setFocused(false)}>
          <kbd>H</kbd> show controls
        </button>
      )}
    </div>
  )
}

export default App
