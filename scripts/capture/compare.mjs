#!/usr/bin/env node
// Does the frame-by-frame capture draw what the interactive game draws? One world (preset 7, not
// running, so nothing moves between the two), one camera, two frames from the same browser:
//   interactive — the virtual clock released: native requestAnimationFrame, real time, the
//                 render loop's own frame caps, exactly as a player's tab runs;
//   captured    — frozen, stepped by `tick` as run.mjs does.
// And the same captured frame from the software renderer, for how far a machine without a GPU
// would drift. Measured with ffmpeg's SSIM and PSNR; the frames are kept for looking at.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { openPlay } from './session.mjs'

const OUT = new URL('../../final-review/manifests/render-comparison/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })
const POSE = { target: [0, 1.6, -1], position: [11, 8.5, 13] }

async function frames(gl, scale) {
  const s = await openPlay({ gl, scale })
  try {
    await s.preset('complete')
    await s.run((r) => { r.actions.setRecording({ hideUI: true, hidePanel: true }); r.setRunning(false) })
    await s.camera(POSE)
    await s.advance(90)
    const captured = join(OUT, `captured_${gl}_x${scale}.png`)
    await s.shot(null, captured)
    let interactive = null
    if (gl === 'metal') {
      await s.release()
      await s.camera(POSE)
      await s.eval(`new Promise((r) => setTimeout(r, 2500))`)
      interactive = join(OUT, `interactive_${gl}_x${scale}.png`)
      await s.shot(null, interactive)
    }
    return { captured, interactive }
  } finally {
    await s.close()
  }
}

function similarity(a, b) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-i', a, '-i', b, '-lavfi', '[0][1]ssim;[0][1]psnr', '-f', 'null', '-'], { encoding: 'utf8' })
  const ssim = r.stderr.match(/SSIM .* All:([\d.]+)/)?.[1]
  const psnr = r.stderr.match(/PSNR .* average:([\d.inf]+)/)?.[1]
  return { ssim: ssim ? +ssim : null, psnrDb: psnr === 'inf' ? Infinity : psnr ? +psnr : null }
}

const metal = await frames('metal', 2)
const soft = await frames('swiftshader', 2)
const diff = join(OUT, 'difference_captured_vs_interactive.png')
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', metal.captured, '-i', metal.interactive, '-lavfi', '[0]format=gbrp[a];[1]format=gbrp[b];[a][b]blend=all_mode=difference,lutrgb=r=val*12:g=val*12:b=val*12', diff])
const report = {
  pose: POSE,
  world: 'preset complete (seed 7, layout 3), stopped',
  capturedVsInteractive: similarity(metal.captured, metal.interactive),
  metalVsSwiftshader: similarity(metal.captured, soft.captured),
  files: { ...metal, swiftshader: soft.captured, difference: diff },
}
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))
