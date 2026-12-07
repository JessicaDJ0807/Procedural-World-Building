# The source tree

Jessica Hsiao · Procedural World Building

Every source file with a line on what it does — moved here from the root
README, which keeps only the top level. Back to the [README](../../README.md).

```
src/
├── main.tsx                  Entry point
├── App.tsx                   Two-row nav shell, page switching, focus mode
├── routes.ts                 The route model: both destination tables, path ↔ state, useRoute
├── Slider.tsx                Labelled range input, shared by both pages
├── InfoTip.tsx               Hover explanation, portalled out of the scrolling panel
├── ribbon.ts                 Strips along a centreline that cannot fold — rivers and roads
├── LayerPanel.tsx            Layer stack editor (Topic 2)
├── pages/
│   ├── PlaygroundHome.tsx    The Playground's front page: every topic as a card
│   ├── playgroundHome.css    Its cards
│   ├── ObjectViewerPage.tsx  Topic 1 — viewer and its control panel
│   ├── MapsPage.tsx          Topic 2 — the Noise | Simulate switch, and the shared Noise-tab state
│   ├── NoiseLabPage.tsx      Topic 2 Noise tab — map, terrain, profile, pipeline, presets
│   ├── NoisePage.tsx         Topic 2 Simulate — automata, erosion, and the original generator
│   ├── VoxelPage.tsx         Topic 3 — viewport, sidebar, and CSG state
│   ├── ShaderPage.tsx        Topic 4 — strategy selector and parameters
│   ├── DistributionPage.tsx  Topic 5 — layer rules, debug view, probe
│   ├── PathPage.tsx          Topic 6 — path editor and elevation profile
│   ├── FlowPage.tsx          Topic 7 — field and particle controls
│   ├── BranchingPage.tsx     Topic 8 — grammar, geometry, distribution, LOD, display
│   ├── AgentsPage.tsx        Topic 9 — presets, parameters, inspector, state diagram, measurements
│   ├── CityPage.tsx          Topic 10 — five experiment tabs, decision list, probe, measurements
│   └── CreaturesPage.tsx     Topic 11 — the creature lab (five system tabs, gait diagram, rules, genotype, inspector) and the switch to the Design Lab
├── SceneCanvas.tsx           Topic 1 Three.js scene, render loop, disposal
├── RotationGizmo.tsx         Draggable XYZ orientation widget
├── shapes.ts                 Shape definitions and geometry factory
├── theme.ts                  Shared accent colour and hex parsing
├── palette.ts                Colour ramps, OKLab interpolation, ramp fitting
├── NoiseMapPreview.tsx       Sidebar source map, click to inspect a cell
├── NoiseViewport.tsx         3D scene — height field, point cloud, or planet
├── noise.ts                  PRNG, sampling, shaping ops, blend modes, compositing
├── automata.ts               Cellular automaton over the composited field
├── erosion.ts                Droplet hydraulic erosion over the height field
├── density.ts                Distance-field primitives, CSG operations, scenes (Topic 3)
├── mesher.ts                 Blocks, greedy, marching cubes, surface nets, dual contouring
├── VoxelViewport.tsx         3D scene for the meshed solid
├── CsgPanel.tsx              Shape stack editor (Topic 3)
├── ShaderViewport.tsx        Topic 4 WebGL context, render loop, pointer input
├── gpu/                      GPU simulations (Topic 4)
│   ├── core.ts               Ping-pong render targets, passes, ramp textures
│   ├── simulation.ts         The contract every strategy implements
│   ├── ripples.ts            Wave equation
│   ├── reactionDiffusion.ts  Gray–Scott
│   ├── erosion.ts            Virtual-pipe hydraulic erosion
│   ├── boids.ts              Fish schooling
│   ├── shading.ts            One surface shaded eight ways: the comparison's scene
│   └── index.ts              The strategy registry
├── study/                    Shared by the Topic 5–8 studies
│   ├── terrain.ts            Small eroded terrain: height, slope, distance to water
│   └── study.css             Viewport overlays, segmented picker, swatches
├── maplab/                   Topic 2's Noise tab
│   ├── noiseLab.ts           White, Perlin and cellular noise; layers and blends; the pipeline; its pseudocode; presets
│   ├── LabMap.tsx            The noise map, with the profile row
│   ├── LabProfile.tsx        The row cut through the terrain
│   └── maplab.css            The two-view bench, presets, the pseudocode block
├── distributions/            Topic 5
│   ├── rules.ts              The factors, the three layers, their defaults
│   ├── props.ts              Tree, bush and rock geometry, roughened by hash
│   ├── scatter.ts            Jittered candidates, acceptance, per-instance variation
│   └── DistributionViewport.tsx  Terrain, instanced assets, masks, hover probe
├── paths/                    Topic 6
│   ├── spline.ts             2D Catmull–Rom at even arc length, corridor stamp, smoothing
│   ├── road.ts               Projection, grade, cut and fill
│   ├── river.ts              Downhill trace, descending profile, carve
│   └── PathViewport.tsx      Terrain, ribbons, draggable handles, debug projection
├── flow/                     Topic 7
│   ├── field.ts              Current, vortices, curl noise, stirs; the divergence check
│   ├── particles.ts          Typed-array particles, midpoint step, segment writer
│   └── FlowViewport.tsx      Accumulation buffer, arrow and handle overlays, pointer
├── branching/                Topic 8
│   ├── lsystem.ts            Parallel rewriting, with a symbol cap
│   ├── skeleton.ts           The 3D turtle: segments, generations, taper, leaf sites
│   ├── treeGeometry.ts       Tapered tubes and leaf clumps as typed arrays
│   ├── lod.ts                Four levels per tree, canopy blobs, chooseLod with hysteresis
│   ├── distribution.ts       Five point processes, Clark–Evans ratio
│   ├── ForestRenderer.ts     Instanced buckets, per-tree culling and level, stats
│   ├── presets.ts            Settings shape, palettes, grammar library, presets
│   ├── BranchingViewport.tsx Scene, camera, LOD rings; one effect per stage
│   └── branching.css         Grammar editor, preset grid, derivation and LOD tables
├── agents/                   Topic 9
│   ├── environment.ts        The walled field, seeded gaps and rocks, blocks; Dijkstra for measuring only
│   ├── trail.ts              The shared trail: deposit, evaporation, diffusion, concentration
│   ├── simulation.ts         The four-state machine, active-walker steering, fixed-step loop
│   ├── presets.ts            Independent, Collective, Rapid Adaptation
│   ├── colours.ts            State and trail colours, shared by the map and the legend
│   ├── AgentViewport.tsx     Canvas 2D: heatmap, agents, senses, picking and blocks
│   └── agents.css            Inspector, state diagram, sparkline, the phone layout
├── city/                     Topic 10 — algorithms are pure modules, reusable outside the page
│   ├── ground.ts             The tilted site terrain, behind a five-question Ground interface
│   ├── roads.ts              Road growth: priority queue, five local rules, grid/organic/layered goals, tidying
│   ├── blocks.ts             Blocks as faces of the planar road graph, inset to the kerb
│   ├── plots.ts              Regular and irregular subdivision, frontage, dead-end crossings
│   ├── geometry.ts           Split a concave polygon by a line, oriented box, inset, simplicity
│   ├── fields.ts             Five zoning maps: density, vegetation, moisture, elevation, distance
│   ├── zoning.ts             The seven-rule decision, hard or soft threshold, random control, coherence
│   ├── building.ts           A parametric building as a list of box and prism parts
│   ├── site.ts               Footprints fitted to plots, the type ladder, vegetation
│   ├── explanations.ts       Concept, algorithm, parameters and Wildform use, per experiment
│   ├── cityMeshes.ts         Draped roads and plots, instanced buildings and trees
│   ├── CityViewport.tsx      One scene, two stages (site, studio); one effect per layer; plot and agent picking
│   ├── city.css              Tabs, decision list, probe, simulation panel, the phone layout
│   └── sim/                  Experiments F–H — the simulation, kept apart from its drawing
│       ├── graph.ts          The road network as a graph: A* for trips, Dijkstra trees for distribution
│       ├── places.ts         Buildings and parks as places with a door, a junction, homes and jobs
│       ├── inhabitants.ts    Schedules (home → work → park → home), routes, walking
│       ├── resources.ts      Plants, networks, allocation by policy (nearest first or shared)
│       ├── urban.ts          CitySim: three modes, five coupling rules, fixed one-minute step, statistics
│       ├── simMeshes.ts      Instanced travellers, pipes, flow beads, plants and status pins
│       └── SimPanel.tsx      Transport controls, statistics panel, rules, inspector, legend
├── creatures/                Topic 11 — pure modules (genome to pose to behaviour), drawn last
│   ├── genome.ts             The genes and their ranges, random roll, repair, mutation
│   ├── skeleton.ts           Genome to phenotype: joint hierarchy, anchors, limbs, senses, skin rings, traits
│   ├── ik.ts                 Two-bone inverse kinematics by the law of cosines
│   ├── gait.ts               Gaits as duty factors and phase offsets, per leg count
│   ├── animate.ts            Root motion, follow-the-leader spine, slither, planted feet, early steps, Verlet antennae
│   ├── behavior.ts           Habitat, perception from the body, the six-rule decision list, energy and hunger
│   ├── lab.ts                Studio or habitat, fixed 1/60 s steps, parent beside offspring, the stats report
│   ├── vec.ts                Plain 3-vectors and frames, so the pure modules never import three.js
│   ├── creatureMeshes.ts     Skinned body, instanced limbs and knuckles, eyes, wings, debug markers, picking
│   ├── labMeshes.ts          Habitat meshes; sensor, target and path overlays
│   ├── CreatureViewport.tsx  Renderer, fixed-step loop, walk-in-place offset, camera follow, joint picking
│   ├── explanations.ts       Concept, algorithm, parameters and Wildform use, per system
│   ├── creatures.css         Tabs, stat tiles, footfall diagram, rules, genotype, the phone layout
│   └── design/               The Design Lab — forest inhabitants of one species, for Wildform
│       ├── params.ts         The design record (body, crown, palette, traits), its ranges, repair, parsing
│       ├── generate.ts       Four presets, the gallery dealer, regenerate, the starter set
│       ├── morphology.ts     Six species profiles swept through cross-sections into one continuous body
│       ├── palettes.ts       Readable palettes (pale body, dark limbs) and the muted originals, measured against Wildform's ground
│       ├── personality.ts    Traits to a demeanour: posture, crown perk, bounce, tempo, glances, hesitation
│       ├── geometry.ts       Tapered tube, ribbon, lathe, ellipsoid — each vertex with a bend weight
│       ├── crowns.ts         Six crown generators, each a different shape class, with spring constants
│       ├── model.ts          A design built: a skinned body, the face and crown on its surface, limbs, the 80% rule
│       ├── animate.ts        Five actions × the demeanour, mood, crown springs, per-vertex bend
│       ├── silhouette.ts     Ink masks compared by intersection over union
│       ├── storage.ts        The browser shelf, JSON export and import
│       ├── views.ts          Wildform's camera and the mask settings
│       ├── look.ts           Rim light, camouflage and the contact shadow: one shader patch per creature
│       ├── habitat.ts        The garden's layout and its five grounds
│       ├── life.ts           Behaviour machine, camouflage, playful chase, meetings and growth events (pure)
│       ├── habitatMesh.ts    The garden drawn: wall and ivy, planters, moss, flowers, meadow
│       ├── structureMesh.ts  Bridge, arch, pod, column — grown along their curves, a bridge from both ends
│       ├── particles.ts      The growth events' pooled particles: motes, leaves, glows
│       ├── habitatScene.ts   Life driving the animators; structures, effects and debug overlays
│       ├── explanations.ts   Concept, algorithm, parameters and Wildform use, per section
│       ├── DesignViewport.tsx  One, gallery or habitat; colour or ink; readability views; the loupe, picking
│       ├── DesignLab.tsx     The editor: six sections, presets, keep, statistics
│       └── design.css        Crown and preset pickers, palettes, comparison table, overlays
├── AuthBar.tsx               Header sign-in / sign-out
├── Workspace.tsx             Three resizable columns: library, canvas, inspector
├── ViewControls.tsx          Floating View popover over the viewport, display-only controls
├── ControlSection.tsx        Collapsible sidebar group
├── ConfigPanel.tsx           The worlds library — the left column on every topic
├── hashNoise.ts              Table-free value noise, used by Topics 5–7
├── cameraControls.ts         One mouse convention for every 3D view: drag rotates, right-drag moves
├── green/                    The growth model underneath: cells, fields, and the Site's three species
│   ├── building.ts           The invented building as a spec; any spec into cells and neighbours
│   ├── fields.ts             Sunlight (shadow rays), moisture (walls and roofs), geometry; how they combine
│   ├── growth.ts             Seeded tips of three species that grow, branch, stall, die and compete
│   ├── species.ts            Ivy, moss, flowering vine: needs, growth traits, colours
│   ├── params.ts             Growth parameters and species defaults, shared by the Site
│   ├── buildingMesh.ts       Shell with a texel per cell, merged detail boxes
│   ├── vegetation.ts         Stems, leaf shapes, the age shader and instance batches
│   ├── fromFootprints.ts     Cells for real buildings, from outlines and heights
│   ├── sunPath.ts            The real sun's path over a day, and each cell's sun hours
│   └── green.css             Shared sidebar, legend and ramp styles for Build, Explore and Site
├── build/                    Project Build: the gameplay prototype
│   ├── town.ts               The grid, existing blocks and their roles, masses, the lawn scenario, who owns a block
│   ├── layout.ts             Guided Start's grammar: Staggered Row and Compact Pair, the reach graph, the grid's checks, scores
│   ├── guidedStart.ts        Guided Start's selection: candidates built as worlds, floors, the fallback
│   ├── townMesh.ts           The rigid rules: walls, windows, roofs, arches, stilts, ledges
│   ├── townBuilding.ts       The town as growth cells for the plants
│   ├── lawn.ts               The lawn, and its drawn surface for anything laid on it
│   ├── landscape.ts          The land round the town: terrain, fields, forest, stream, paths, scatter
│   ├── features.ts           Lines through the land: nearest-segment index, rounding, A* routing
│   ├── landscapeDecor.ts     The land drawn: trees, decorations, water, paths, their seasons
│   ├── landscapePrefs.ts     Show decorations: a display preference shared by Play and the Lab
│   ├── LandLinesPanel.tsx    The Lab's river and footpath sliders
│   ├── GuidedStartPanel.tsx  The Lab's Guided Start experiment: parameters, candidates, why
│   ├── living.ts             Mutation nodes and what grows from each combination
│   ├── draperLiving.ts       The Draper's meetings, read from its curtain: root column, hanging pod, suspended walkway
│   ├── livingMesh.ts         Living architecture drawn, grown in stages
│   ├── surfaces.ts           Pitched roofs and living architecture as surfaces plants grow on
│   ├── draper.ts             The Draper: edges, gravity-led strands, rooting, the veil, spreading
│   ├── draperMesh.ts         Drapers drawn: stems, hanging leaves, the lip
│   ├── groundCover.ts        Ground spread from wall feet, roots and Draper roots
│   ├── sky.ts                The clear-day sky
│   ├── seasonFx.ts           The seasons made visible: leaf tint, lawn, sky, light, weather particles
│   ├── rescue.ts             A rescue's ground: the record, the lawn route, the patch, the pull
│   ├── debugLayer.ts         Play's Debug overlays: the simulation's own data, drawn over the scene
│   ├── reviewOverlays.ts     The final review's overlays: candidates, skeletons, nav graph, grid, roofs, fields
│   ├── siteDebug.ts          The site's overlays and layer view: elevation, lines, bounds, placement verdicts
│   ├── debugReadout.ts       The Debug panel's inspectors and history, read from the simulation
│   ├── game.ts               One game, carried through every edit; the goal; seeds planted; its start
│   ├── worldState.ts         A world as data: what is saved, read back and checked
│   ├── WorldMenu.tsx         Save, Save as, New world, My worlds, unsaved changes
│   ├── BuildViewport.tsx     The scene, tools and picking
│   ├── BuildPage.tsx         The Lab's sidebar: goal, mode, plant behavior, interaction, environment, growth, living architecture, events
│   └── build.css             The viewport and the Lab's sidebar, shared with Play
├── game/                     Project Play: Wildform as a game, full-screen
│   ├── PlayPage.tsx          The welcome page: Begin a New World, Continue, How to Play
│   ├── GamePage.tsx          The game: HUD, the opening, the voice, seasons, seeds, the win
│   ├── onboarding.ts         The opening's state machine, story, hints, stored record, first spot, first block
│   ├── Guide.tsx             A new world's setup card, the story card, the tutorial's coach, a hint card
│   ├── HowToPlay.tsx         How to Play, on the welcome page and in Help
│   ├── narrator.ts           Logged events said playfully; planting verdicts
│   ├── seasons.ts            The four seasons, eased; the badge's words; moods
│   ├── seasonLook.ts         What each season looks like
│   ├── UnsavedDialog.tsx     The warning before unsaved work is lost
│   ├── DebugPanel.tsx        The Debug panel: nine folding sections, inspectors, seeds, recording
│   ├── demoPresets.ts        The final review's demonstration presets: temporary worlds from fixed seeds
│   └── game.css              The game's look
├── inhabitants/              Project Inhabitants: creatures that live on the green, and their studio
│   ├── nav.ts                Where they can walk: the walkable rule, regions, routes
│   ├── mind.ts               Needs, nature and the goals scored: what it wants, and where
│   ├── agent.ts              One inhabitant and its state machine — the transition table every change is checked against
│   ├── inhabitantMesh.ts     The model and its animations, built from a look
│   ├── look.ts               A look: colours, eyes, crown; the four coats and the four defaults; new names; reading one back safely
│   ├── lookStore.ts          Designs kept in the browser; which four are the originals
│   ├── LookViewport.tsx      Creature Design's view: close up or a lineup, in any pose
│   ├── CreatureDesignPage.tsx  Project Creature Design: colours, eyes, crowns
│   ├── population.ts         Play's and the Lab's inhabitants: the residents, who wakes and who settles when
│   ├── settlement.ts         Settlement: every site scored, whether someone can move in, their pod
│   ├── newcomers.ts          A settler's look, name and nature from one seed, most distinct of 16
│   ├── SettlementPanel.tsx   The studio's Settlement experiment: rules on sliders, verdict, roster
│   ├── LookControls.tsx      Creature Design's colour, eye and crown controls, shared with the Journal
│   ├── homes.ts              Homes, nests and waking: home buildings, nest placement, the habitat check
│   ├── nestMesh.ts           The nests, drawn; their leaves green up with the habitat
│   ├── HomePanel.tsx         The studio's home card and the life strip above the state graph
│   ├── visibility.ts         Show Inhabitants, a stored display preference
│   ├── scenarios.ts          The studio's test scenes, each a real game
│   ├── space.ts              Room for a body: measured from the model; apart from each other, out of the walls and parapets
│   ├── rescue.ts             Rescue: planning a plant for a fallen one, its status read off the world, tending
│   ├── RescuePanel.tsx       The rescue card: stranded, Give Plant, its plant's progress
│   ├── StudioViewport.tsx    The studio's stage: scenes, overlays, click to send
│   ├── StateGraph.tsx        The state machine, drawn from that table
│   ├── MindPanel.tsx         Goals scored with their reasons; experiments; history
│   ├── InhabitantsPage.tsx   The studio: portrait, scenes, inspector, notes
│   ├── inhabitants.css       The studio's look
│   └── looks.css             Creature Design's look
├── journal/                  Play's postcards and World Journal
│   ├── model.ts              Events, postcards, worlds: the records, versioned
│   ├── chronicle.ts          What happened, read off the world: events keyed to be recorded once
│   ├── names.ts              Inhabitants' names by seed; a nature in a word
│   ├── wording.ts            Memories, milestones and formations in words
│   ├── store.ts              IndexedDB, per world: events, postcards, images
│   ├── postcard.ts           The four postcard styles, drawn on a canvas
│   ├── PhotoMode.tsx         Photo Mode's bar: presets, lens, shutter
│   ├── PostcardEditor.tsx    Style, title, caption; save or download
│   ├── Journal.tsx           The World Journal: postcards, inhabitants, architecture
│   └── journal.css           Their look; the interface hidden in Photo Mode
├── architecture/             Project Architecture: the atlas of living structures
│   ├── entries.ts            The eight kinds in words, shared with the journal
│   ├── specimens.ts          Recipes, each grown as a real game until its structure forms
│   ├── SpecimenViewport.tsx  The studio: views, timeline, labels, camera
│   ├── ArchitecturePage.tsx  The page: plates, stage, variations, texts
│   ├── architecture.css      The catalogue plate and its pale studio
│   └── views.ts              View modes and their colours
├── wildform/                 The Wildform simulation Build runs, and the archived midterm Explore page
│   ├── names.ts              Every name the page shows: title, species, mutation
│   ├── species.ts            Climber and Spreader: needs, directions, looks
│   ├── world.ts              The building, its fields, and the architecture plants add
│   ├── growth.ts             The two species in stacks of layers: substrate, shade, withering
│   ├── grammar.ts            Interaction rules: sites and conditions → mutation
│   ├── sim.ts                One run: steps, mutations, events, the Midterm Demo
│   ├── platformMesh.ts       The Living Platform as geometry, grown in
│   ├── wildVegetation.ts     The two species drawn by shape
│   ├── leafPlacement.ts      Where leaves sit off their surface, and the top of what grows: shared with the inhabitants
│   ├── WildViewport.tsx      Scene, views, annotations, timeline re-runs
│   ├── WildformPage.tsx      The presentation sidebar
│   └── wildform.css          The midterm page's look
├── site/                     Project Site: Roosevelt Island from NYC Open Data
│   ├── siteData.ts           The snapshot's types, loader and area helpers
│   ├── campus.ts             The Cornell Tech buildings as growth-model cells
│   ├── campus.worker.ts      Builds the campus and traces the sun off the main thread
│   ├── campusSim.ts          The growth model on the campus: a year of light, warmth, die-back
│   ├── SiteHistory.tsx       Coverage over the run, by species, winters shaded
│   ├── facadeSurfaces.ts     Surface types and what each means to a plant
│   ├── facade.ts             Procedural façades: rules per archetype → cell types and geometry
│   ├── sunClock.ts           The real sun for any date and New York clock time, for the scene's light
│   ├── SunDial.tsx           The sun-path dial over the scene
│   ├── siteVegetation.ts     Plant masses drawn from the cells, the far level of detail
│   ├── siteStructure.ts      Stems, growth front and leaf clusters, the middle level
│   ├── siteLeaves.ts         Real leaves on the campus, near the camera only
│   ├── roadside.ts           The roadside study's ground: 1 m cells, surfaces, shadows, runoff
│   ├── roadsideLayer.ts      The roadside on screen and its simulation
│   ├── siteAtmosphere.ts     Golden hour: sky, haze, the sun coloured by its height, glass, trees
│   ├── siteContext.ts        The real buildings across the river, as one hazy mesh
│   ├── siteLandscape.ts      The south's lawns and parks: land cover, relief, trees, shrubs
│   ├── siteLook.ts           Ground colours and the sun ramps
│   ├── SiteViewport.tsx      Island, ground layers, extruded buildings, picking
│   ├── SitePage.tsx          Site summary, Cornell Tech list, selection, layers
│   └── site.css              The Site page's sidebar, tooltip and compass
├── showcase/                 Five demonstration worlds, four documents each
│   ├── worlds.ts             The presets, built from each topic's own defaults
│   ├── validate.ts           Whether a preset is storable and renderable
│   └── seed.ts               Wrote them into the account; now unmounted
├── config/
│   ├── spec.ts               The per-topic contract and shared validators
│   ├── objectConfig.ts       Topic 1's saved shape
│   ├── noiseConfig.ts        Topic 2's saved shape
│   ├── voxelConfig.ts        Topic 3's saved shape
│   ├── shaderConfig.ts       Topic 4's saved shape
│   ├── distributionConfig.ts Topic 5's saved shape
│   ├── pathConfig.ts         Topic 6's saved shape
│   ├── flowConfig.ts         Topic 7's saved shape
│   ├── branchingConfig.ts    Topic 8's saved shape, and its slider definitions
│   ├── agentConfig.ts        Topic 9's saved shape: seed, parameters, placed blocks
│   ├── cityConfig.ts         Topic 10's saved shape: seed and every experiment's parameters; slider definitions
│   └── creatureConfig.ts     Topic 11's saved shape: genome, origin, parent, overlays per tab; the Design Lab's gallery and view
├── project/                  The Project section — separate from the topics, not a topic itself
│   ├── ProjectLayout.tsx     Reading shell: measured column (or wide page), own scroller
│   ├── ProjectOverview.tsx   The idea, the question, the system as a flow, scope
│   ├── ProjectProgress.tsx   Pipeline, five one-rule experiments, presets, decisions
│   ├── ProjectHowItWorks.tsx Every mechanism, stage by stage, with its technique, numbers and code
│   ├── ProjectDecisions.tsx  The design decisions, one card each, with open questions
│   └── project.css           The Project section's own styling
├── firebase/                 App init, auth context and provider, Firestore, Storage
├── App.css                   Shell, panel, and canvas styling
└── index.css                 Global reset

docs/
├── README.md                 Study notebook index — start here
├── topics/                   One chapter per topic
│   ├── topic-1-objects.md
│   ├── topic-2-maps.md
│   ├── topic-3-voxels.md
│   ├── topic-4-shaders.md
│   ├── topic-5-distributions.md
│   ├── topic-6-paths.md
│   ├── topic-7-vector-fields.md
│   ├── topic-8-branching.md
│   ├── topic-9-agent-systems.md
│   ├── topic-10-city.md
│   └── topic-11-creatures.md
├── analysis/                 Measurement and comparison reports
│   ├── energy-and-idle-cost.md
│   └── topic-3-meshing-and-chunking.md
├── project/                  The project, and infrastructure and setup
│   ├── how-it-works.md
│   ├── wildform.md
│   ├── play.md
│   ├── guided-start.md
│   ├── onboarding.md
│   ├── journal.md
│   ├── build.md
│   ├── architecture.md
│   ├── inhabitants.md
│   ├── green-architecture.md
│   ├── roosevelt-island.md
│   ├── final-project-ideas.md
│   ├── showcase-worlds.md
│   ├── visual-system.md
│   ├── app-structure.md
│   ├── firebase-setup.md
│   └── firebase-integration-report.md
└── images/                   Screenshots, captured from the running app

public/
├── playground/               The Playground's card thumbnails, captured from the running topics
├── green/                    Figures for Progress and Decisions, captured from the first Explore
├── project/                  Figures for Overview, Progress and Decisions: Build and Site captures, served copies of docs figures
└── site/                     The Roosevelt Island snapshot, the far shores' buildings, the south's landscape

tests/
├── landscape.test.ts         The land: seeded, the town's ground untouched, gentle hills, a mixed forest, the stream in its banks, paths, saving
├── inhabitants.test.ts       Goals and states: rest, shelter in rain, natures, replanning when growth withers, only listed transitions
├── space.test.ts             Room for a body: the measured body, settling apart, taken spots, the bridge scene's overlaps, roof parapets, no shaking
├── rescue.test.ts            Rescue: A–E, bare lawn never walkable, touching isn't joining, save and load, untouched without one
├── homes.test.ts             Homes: four per world, nests on their buildings, no waking without local green, waking once, winter, save and older worlds
├── debug.test.ts             The Debug layer reads the game's own answers and changes nothing
├── review.test.ts            The final review's recorders change nothing; formations meet their rule; presets repeat
├── onboarding.test.ts        The opening: tutorial steps on the game's reports, the build step, skipping, a stuck seed, the stored record, a first spot that grows and wakes
├── guidedStart.test.ts       Guided Start over 33 plans: seeded, varied, compact, separate with a plant-only path, nobody's home between, places to plant, nests, no budget, no block shortcut, setup, save and load, older worlds, the fallbacks
├── journal.test.ts           The journal's events: quiet on opening, dated by formation, once each, renamed on first save, inhabitants' firsts, names
├── seeds.test.ts             Seed counting: planting, refusals, growth, undo, save and load (npm test)
├── agents.test.ts            Topic 9: determinism, no agent in a wall, states, evaporation, emergence, blocks, saved shape
├── city.test.ts              Topic 10: polygon split, planar roads on land, plots off roads, threshold, coherence, buildings, saved shape
├── citySim.test.ts           Topic 10 F–H: A* vs Dijkstra, replay, schedules, travellers on roads, allocation, policies, closures
├── creatures.test.ts         Topic 11: repair, the skeleton tree, IK, gait tables, planted feet, slither, perception, rules, replay, mutation
├── creatureDesign.test.ts    Topic 11 Design Lab: determinism, repair, 1.1-unit height, every crown, the 80% rule, traits, animation, JSON, IoU, saved shape
└── creatureLife.test.ts      Topic 11 Design Lab life: starter six unchanged, palette contrast, play and growth in three gardens, camouflage, phases, bridges from both ends

scripts/
├── run-tests.mjs             Bundles tests/*.test.ts with rolldown and runs them on node:test
├── fetch-roosevelt-island.mjs  Fetches NYC Open Data and writes the snapshot
├── fetch-roosevelt-context.mjs The Manhattan and Queens buildings across the river, as scenery
└── fetch-roosevelt-landscape.mjs The south's trees, lawns, paths and ground heights, as scenery

firestore.rules               Owner-scoped Firestore access rules
storage.rules                 Owner-scoped Storage access rules
CLAUDE.md                     Working agreements, for AI assistants and humans
```

Adding a topic is one page component in `src/pages/`, one entry in the
`PLAYGROUND` array in `routes.ts` — which is also its card on the Playground's front page —
one line in `PLAYGROUND_PAGES` in `App.tsx`, and one chapter in `docs/topics/`.
Topics are added to the Playground; the Project is not where new coursework
goes.
