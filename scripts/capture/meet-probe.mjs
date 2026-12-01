#!/usr/bin/env node
// Probe for the plants-meeting retake (R17): the bridge-gap world of E01–E03 (RECIPES.bridge[0]).
// Its node forms at step 60 low on the right tower's inner face (living.ts' node is in simulation
// units: ÷ 3 for the town's), which E01–E03's cameras (bearing 8–18°) saw edge-on. Grows the world
// and photographs it at each of `steps` from several bearings, aimed into the gap, to choose a view.
//   node scripts/capture/meet-probe.mjs <distance> <elevation> <steps,…> <bearings,…>
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { openPlay } from './session.mjs'
import { aim } from './camera.mjs'
import { recipe, clean } from './storyboard.mjs'

const OUT = new URL('../../final-review/scout/framing/', import.meta.url).pathname
const [d = '3.4', e = '12', st = '50,60,360', bs = '300,315,330', tx = '-0.7', ty = '0.85'] = process.argv.slice(2)
const steps = st.split(',').map(Number), bearings = bs.split(',').map(Number)
const target = [+tx, +ty, -0.5]
const s = await openPlay({ base: 'http://localhost:5199', fps: 30, scale: 1, width: 960, height: 540 })
try {
  await recipe(s, 'RECIPES.bridge[0]', 'Two-column gap')
  await clean(s)
  await s.run((r) => r.api.closeUps(true))
  mkdirSync(OUT, { recursive: true })
  const tmp = join(OUT, '_tmp_meet')
  rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true })
  let k = 0
  for (const step of steps) {
    await s.eval(`(() => { const g = window.__buildGame; while (g.sim.step < ${step}) window.__buildGrowTo(g.sim.step + 1) })()`)
    for (const b of bearings) {
      await s.camera(aim(target, { bearing: b, elevation: +e, distance: +d }))
      await s.advance(2)
      await s.shot(null, join(tmp, `${k++}.png`))
    }
  }
  const name = `meet_d${d}_e${e}_x${tx}`
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', join(tmp, '%d.png'), '-vf', `scale=480:-1,tile=${bearings.length}x${steps.length}`, '-frames:v', '1', join(OUT, `${name}.jpg`)])
  rmSync(tmp, { recursive: true, force: true })
  console.log(`${join(OUT, name + '.jpg')}  (rows: steps ${steps.join(', ')}; columns: bearings ${bearings.join(', ')})`)
} finally {
  await Promise.race([s.close(), new Promise((r) => setTimeout(r, 5000))])
  process.exit(0)
}
