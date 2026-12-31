import * as T from 'three'
import { block } from './furnish'
import { markFinishRole } from './finishMaterials'
import type { FloorplannerRoom } from './geminiService'

export function defaultArt(room: FloorplannerRoom) {
  return /living|hall|lounge|bed|master|suite/i.test(
    room.type + ' ' + room.name,
  )
    ? 'Landscape'
    : 'None'
}

// A continuous relief landscape split into three framed panels.
export function gallery(style: string, color: string, frame: T.Material) {
  const group = new T.Group()
  const ink = (value: string) =>
    new T.MeshStandardMaterial({ color: value, roughness: 0.91 })
  const paper = ink('#fff0d5'),
    ochre = ink('#dc8649'),
    clay = ink('#b87557'),
    lake = ink(color),
    pine = ink('#243f38')
  markFinishRole(lake, 'color')
  for (let i = -1; i <= 1; i++) {
    const panel = new T.Group()
    group.add(panel)
    panel.position.x = i * 0.624
    block(panel, frame, 0.59, 0.83, 0.039, 0, 0, 0, 0.009)
    block(panel, paper, 0.559, 0.798, 0.012, 0, 0, 0.02)
    const disc = new T.Mesh(
      new T.CircleGeometry(0.103, 48),
      i === 0 ? ochre : clay,
    )
    disc.position.set(0.054, 0.131, 0.029)
    if (i === 0 || style === 'Abstract') panel.add(disc)
    for (let j = 0; j < 3; j++) {
      const path = new T.Shape()
      path.moveTo(-0.239, -0.357)
      for (let k = 0; k <= 48; k++) {
        const x = (k / 48) * 0.478 - 0.239
        const u = x + i * 0.624
        const h =
          style === 'Abstract'
            ? 0.16 * Math.cos(x * 9 + i + j)
            : 0.08 * Math.sin(u * 5 + 2 * j) +
              0.026 * Math.sin(u * 11 + 3 * j) +
              0.009 * Math.cos(u * 34 + j)
        path.lineTo(x, h + 0.019 - 0.106 * j)
      }
      path.lineTo(0.239, -0.357)
      path.closePath()
      const ridge = new T.Mesh(new T.ShapeGeometry(path), [clay, lake, pine][j])
      ridge.position.z = 0.032 + 0.003 * j
      panel.add(ridge)
    }
  }
  return group
}
