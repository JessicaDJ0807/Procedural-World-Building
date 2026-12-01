// Checks on a captured clip, from the file and from the capture's own per-frame log:
// container and stream (ffprobe), black frames and long freezes (ffmpeg's blackdetect /
// freezedetect), the time basis (every frame exactly 1/fps of virtual time, each with a frame of
// the game's loop run), and the camera's smoothness (its actual pose, read back after the game's
// own limits, frame by frame).
import { execFileSync, spawnSync } from 'node:child_process'

export function probe(file) {
  const out = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }))
  const v = out.streams.find((x) => x.codec_type === 'video')
  const [n, d] = v.avg_frame_rate.split('/').map(Number)
  return {
    codec: v.codec_name,
    profile: v.profile,
    pixFmt: v.pix_fmt,
    width: v.width,
    height: v.height,
    fps: +(n / d).toFixed(3),
    frames: +v.nb_read_frames,
    duration: +(+out.format.duration).toFixed(3),
    bitrateMbps: +(out.format.bit_rate / 1e6).toFixed(1),
    sizeMB: +(out.format.size / 1e6).toFixed(1),
    colour: `${v.color_space ?? '?'}/${v.color_primaries ?? '?'}/${v.color_transfer ?? '?'}`,
  }
}

function filterLog(file, filter) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', filter, '-an', '-f', 'null', '-'], { encoding: 'utf8' })
  return r.stderr
}

export function black(file) {
  const log = filterLog(file, 'blackdetect=d=0.03:pix_th=0.06')
  return [...log.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [+m[1], +m[2]])
}

/**
 * Stretches of ≥ 1 s with little change over the whole frame. Not frozen frames: freezedetect
 * averages over the frame, so a small subject changing (P03's eight ticks, its overlays coming
 * on) reads as one span. Holds show here too. A hint where to look, not a defect.
 */
export function freezes(file) {
  const log = filterLog(file, 'freezedetect=n=0.0006:d=1')
  const starts = [...log.matchAll(/freeze_start: ([\d.]+)/g)].map((m) => +m[1])
  const ends = [...log.matchAll(/freeze_end: ([\d.]+)/g)].map((m) => +m[1])
  return starts.map((s, i) => [+s.toFixed(2), ends[i] !== undefined ? +ends[i].toFixed(2) : 'end'])
}

/** From the capture's log: the virtual clock's step every frame, and the camera's motion. */
export function frameLog(log, fps) {
  const dt = 1000 / fps
  const deltas = log.slice(1).map((l, i) => l.now - log[i].now)
  const badDelta = deltas.filter((d) => Math.abs(d - dt) > 1e-6).length
  const noFrame = log.filter((l) => l.callbacks < 1).length
  // The delta the game's own loop used (BuildViewport's dev timing): frames where it drew, and
  // what each was told had passed. The virtual clock stepping evenly is not enough on its own —
  // a woken loop once took an idle gap as one frame's time.
  // Frames before the game exists (the front door) carry no timing and are left out.
  const gameDeltas = log.slice(1).map((l, i) => (l.gameFrames == null || log[i].gameFrames == null ? [0, 0] : [l.gameFrames - log[i].gameFrames, l.gameSeconds - log[i].gameSeconds]))
  const drawn = gameDeltas.filter(([n]) => n > 0)
  const offDelta = drawn.filter(([n, d]) => Math.abs(d / n - dt / 1000) > 1e-6).length
  // Camera: velocity per frame (units/frame), and the change in velocity — a jolt shows as a spike.
  const pos = log.filter((l) => l.pose).map((l) => [...l.pose.position, ...l.pose.target])
  const vel = pos.slice(1).map((p, i) => p.map((x, k) => x - pos[i][k]))
  const speed = vel.map((v) => Math.hypot(...v))
  const accel = vel.slice(1).map((v, i) => Math.hypot(...v.map((x, k) => x - vel[i][k])))
  const maxSpeed = Math.max(0, ...speed)
  const maxAccel = Math.max(0, ...accel)
  // Planned moves here are smootherstep / sine eased: their largest frame-to-frame change in
  // velocity is a small fraction of the top speed. A jump (a clamp, a glide taking over) is a
  // change comparable to the speed itself.
  const jolts = accel.map((a, i) => [i + 1, a]).filter(([, a]) => a > Math.max(0.02, maxSpeed * 0.25)).map(([i, a]) => ({ frame: i, accel: +a.toFixed(4) }))
  // A jump: a frame moving far more than the clip's usual motion. Relative to the top speed alone a
  // jump hides, being the top speed itself (B03's first takes cut in and out unflagged).
  const moving = speed.filter((v) => v > 1e-4).sort((a, b) => a - b)
  const typical = moving.length ? moving[Math.floor(moving.length / 2)] : 0
  for (const [i, v] of speed.entries()) if (v > Math.max(0.3, typical * 8)) jolts.push({ frame: i + 1, jump: +v.toFixed(3) })
  return {
    frames: log.length,
    virtualStepMs: +dt.toFixed(3),
    framesOffStep: badDelta,
    framesWithoutGameFrame: noFrame,
    gameFramesDrawn: drawn.length,
    gameFramesOffDelta: offDelta,
    camera: { maxSpeedPerFrame: +maxSpeed.toFixed(4), maxAccelPerFrame2: +maxAccel.toFixed(5), jolts: jolts.slice(0, 10) },
    steps: [log[0]?.step, log[log.length - 1]?.step],
    events: log.filter((l) => l.note?.event).map((l) => `${l.t.toFixed(2)} s: ${l.note.event}`),
  }
}

export function validate(file, log, fps, expect = { width: 1920, height: 1080 }) {
  const p = probe(file)
  const f = frameLog(log, fps)
  const b = black(file)
  const fr = freezes(file)
  const issues = []
  if (p.width !== expect.width || p.height !== expect.height) issues.push(`resolution ${p.width}×${p.height}`)
  if (Math.abs(p.fps - fps) > 0.01) issues.push(`frame rate ${p.fps}`)
  if (p.codec !== 'h264' || p.pixFmt !== 'yuv420p') issues.push(`encoding ${p.codec}/${p.pixFmt}`)
  if (p.frames !== log.length) issues.push(`${p.frames} frames in the file, ${log.length} captured`)
  if (f.framesOffStep) issues.push(`${f.framesOffStep} frames off the 1/${fps} s time step`)
  if (f.gameFramesOffDelta) issues.push(`${f.gameFramesOffDelta} game frames advanced by other than 1/${fps} s`)
  if (f.framesWithoutGameFrame) issues.push(`${f.framesWithoutGameFrame} frames where the game's loop did not run`)
  if (f.camera.jolts.length) issues.push(`camera jolts at frames ${f.camera.jolts.map((j) => j.frame).join(', ')}`)
  if (b.length) issues.push(`black frames at ${b.map((x) => x.join('–')).join(', ')} s`)
  return { ok: issues.length === 0, issues, probe: p, timing: f, black: b, freezes: fr }
}
