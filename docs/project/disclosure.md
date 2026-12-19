# Disclosure: downloaded content and AI

What in this project was not made from scratch here: data and fonts that were
downloaded, libraries the code runs on, and the AI tools used to build it.

## Contents

- [What is generated](#what-is-generated)
- [Downloaded data](#downloaded-data)
- [Fonts](#fonts)
- [Libraries](#libraries)
- [AI tools](#ai-tools)

## What is generated

**No 3D models, textures, environment maps, sounds or images were downloaded.**
Every mesh in the app — terrain, buildings, plants, living structures, trees,
creatures — is built in code from parameters and a seed. The one lighting
environment, three.js's `RoomEnvironment`, is itself procedural geometry from
the three.js library. Every figure in `docs/images/`, `public/playground/`,
`public/project/` and `public/green/` is a capture of the running app, not a
mock-up or a generated image.

## Downloaded data

Only the **Site** page (Cornell Tech on Roosevelt Island) uses real-world
data. Three scripts in `scripts/` fetch it once and save a snapshot in
`public/site/`; the app reads only the snapshot. The snapshot is from
2026-10-12.

| Source | Used for | Terms |
| --- | --- | --- |
| **NYC Open Data** — Building Footprints, planimetric Open Space, Roadbed, Median, Sidewalk and Parking Lot, Borough Boundaries, DOB Job Application Filings, Forestry Tree Points, Planimetric Elevation Points | building outlines and roof heights, ground surfaces, the shoreline, campus building names, trees and relief | NYC Open Data terms of use |
| **OpenStreetMap** | the south of the island, where the city's layers stop: lawns, planted beds, woods, grassland, the shingle shore, park outlines and footpaths; trees where the city has none | © OpenStreetMap contributors, Open Database License — credited on the Site page |

The dataset IDs and what each gives are listed in
[Roosevelt Island → Sources](roosevelt-island.md#sources).

## Fonts

| Font | Used for | Source and licence |
| --- | --- | --- |
| **Fredoka** | rounded display type: Play, the Inhabitants studio, the World Journal | Google Fonts, SIL Open Font License |
| **Caveat** | handwriting on postcards | Google Fonts, SIL Open Font License |

Everything else uses the system font stack. Both fonts are loaded from Google
Fonts at runtime (`index.html`), not stored in the repository.

## Libraries

Installed from npm (`package.json`); none is modified.

| Library | Licence | Role |
| --- | --- | --- |
| three.js | MIT | WebGL rendering, geometry, materials, `RoomEnvironment` |
| React, React DOM | MIT | the user interface |
| Firebase JS SDK | Apache 2.0 | Google sign-in and saved worlds (Firestore), hosting |
| Vite, TypeScript, ESLint | MIT / Apache 2.0 | build, type-checking and linting — development only |

The procedural algorithms — noise, erosion, meshers, growth, A\*, Chaikin
smoothing, L-systems, utility AI, the living-architecture grammar — are
written in this repository, not taken from a library. Where an algorithm
follows a published method (Perlin noise, marching cubes, dual contouring,
Gray–Scott reaction–diffusion, Parish and Müller's city generation, Reynolds'
boids), the topic chapter names it.

## AI tools

This project was built with **Claude Code**, Anthropic's AI coding
assistant, from mid-September 2026 onward — the commit *Write the working
agreements down where agents will read them* (16 September) is where its
standing instructions, `CLAUDE.md`, begin.

**What the AI did.** Working from my direction, Claude Code wrote most of the
code, the documentation in `docs/` and this README, the tests, and the
scripts that capture the figures and the final-review footage from the
running app. It ran the measurements quoted in the docs — coverage, timings,
goal rates over seeds — by writing scripts against the simulation, and drove
the app in headless Chrome to check changes visually.

**What I did.** I chose the project's direction from my idea notebook and
made the design decisions behind each pivot — from generated worlds to a
growth simulation, from a simulation to a game, from a budget to a rule,
from weather sliders to seasons. I set what each feature should do, reviewed
the running app and its screenshots, asked for changes when something looked
or played wrong, and decided what was kept.

**Also AI-assisted.** The Firebase CLI's agent skills (pinned in
`skills-lock.json`) were installed to help set up sign-in and hosting.

**Not AI-generated.** No image, model, texture or sound in the project comes
from an image or media generator. Every visual is rendered by the app's own
code.
