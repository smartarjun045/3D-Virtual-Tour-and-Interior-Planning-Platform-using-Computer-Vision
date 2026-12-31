export type Spot = { x: number; z: number }
export type Shot = Spot & { index: number; yaw: number }
type Free = (x: number, z: number) => boolean
const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z)
const ease = (t: number) => t * t * (3 - 2 * t)
export const turn = (angle: number) =>
  Math.atan2(Math.sin(angle), Math.cos(angle))

// Search a bounded floor grid, then remove waypoints that can be bypassed safely.
export function route(a: Spot, b: Spot, free: Free, span: number) {
  const step = Math.max(0.135, span / 220)
  const visible = (from: Spot, to: Spot) => {
    const count = Math.max(1, Math.ceil(distance(from, to) / 0.045))
    for (let n = 1; n <= count; n++) {
      const t = n / count
      if (!free(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t))
        return false
    }
    return true
  }
  if (visible(a, b)) return [b]
  const nodes = [{ ...a, i: 0, j: 0, parent: -1 }]
  const seen = new Set([0])
  for (let k = 0; k < nodes.length && k < 52000; k++) {
    const p = nodes[k]
    if (distance(p, b) < step * 1.6 && visible(p, b)) {
      const path: Spot[] = [b]
      for (let i = k; i > 0; i = nodes[i].parent) path.push(nodes[i])
      const result: Spot[] = []
      let start = a
      while (path.length) {
        const i = path.findIndex((point) => visible(start, point))
        if (i < 0) return []
        start = path[i]
        result.push(start)
        path.length = i
      }
      return result
    }
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const i = p.i + di,
        j = p.j + dj,
        id = i * 10000 + j
      if (seen.has(id)) continue
      const point = { x: a.x + i * step, z: a.z + j * step }
      if (!visible(p, point)) continue
      seen.add(id)
      nodes.push({ ...point, i, j, parent: k })
    }
  }
  return []
}

export type Cue = Shot & { duration: number; fade: number }
export function sequence(shots: Shot[], free: Free, span: number) {
  const cues: Cue[] = []
  for (const shot of shots) {
    const previous = cues.at(-1)
    const entry = { ...shot, yaw: shot.yaw - 0.48 }
    if (previous) {
      const path = route(previous, shot, free, span)
      if (!path.length) {
        // Closed doors or blocked layouts get an edit through black, never a flight through a wall.
        cues.push(
          { ...previous, duration: 0.5, fade: 1 },
          { ...entry, duration: 0, fade: 1 },
          { ...entry, duration: 0.5, fade: 0 },
        )
      } else {
        for (const point of path) {
          const here = cues.at(-1)!
          const heading = Math.atan2(here.x - point.x, here.z - point.z)
          const angle = turn(heading - here.yaw)
          cues.push({
            ...here,
            yaw: heading,
            duration: Math.max(0.35, Math.abs(angle) * 1.3),
          })
          cues.push({
            ...point,
            index: shot.index,
            yaw: heading,
            duration: Math.max(0.5, distance(here, point) / 1.1),
            fade: 0,
          })
        }
        cues.push({
          ...entry,
          duration: Math.max(
            0.5,
            Math.abs(turn(entry.yaw - cues.at(-1)!.yaw)) * 1.3,
          ),
          fade: 0,
        })
      }
    } else cues.push({ ...entry, duration: 0, fade: 0 })
    cues.push({ ...shot, yaw: shot.yaw + 0.48, duration: 5.5, fade: 0 })
  }
  return cues
}

export function playback(cues: Cue[]) {
  let cursor = 1,
    elapsed = 0
  return (seconds: number) => {
    elapsed += seconds
    while (cursor < cues.length && elapsed >= cues[cursor].duration) {
      elapsed -= cues[cursor++].duration
    }
    const a = cues[cursor - 1],
      b = cues[cursor]
    if (!b) return { ...a, done: true }
    const t = ease(elapsed / b.duration)
    return {
      x: a.x + (b.x - a.x) * t,
      z: a.z + (b.z - a.z) * t,
      yaw: a.yaw + turn(b.yaw - a.yaw) * t,
      index: b.index,
      fade: a.fade + (b.fade - a.fade) * t,
      done: false,
    }
  }
}
