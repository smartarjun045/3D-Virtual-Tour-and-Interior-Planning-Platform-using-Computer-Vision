/** Subdivide a wall around openings so doors/windows do not sit on solid walls. */
export function wallSegments(length: number, height: number, openings: { center: number; width: number; bottom: number; top: number }[]) {
  const holes = openings.map(hole => ({
    left: Math.max(0, hole.center - hole.width / 2),
    right: Math.min(length, hole.center + hole.width / 2),
    bottom: Math.max(0, hole.bottom), top: Math.min(height, hole.top)
  })).filter(hole => hole.left < hole.right && hole.bottom < hole.top)
  const xs = [...new Set([0, length, ...holes.flatMap(hole => [hole.left, hole.right])])].sort((a, b) => a - b)
  const ys = [...new Set([0, height, ...holes.flatMap(hole => [hole.bottom, hole.top])])].sort((a, b) => a - b)
  const result: { x: number; y: number; width: number; height: number }[] = []
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2
      if (!holes.some(hole => x > hole.left && x < hole.right && y > hole.bottom && y < hole.top)) {
        result.push({ x, y, width: xs[i + 1] - xs[i], height: ys[j + 1] - ys[j] })
      }
    }
  }
  return result
}
