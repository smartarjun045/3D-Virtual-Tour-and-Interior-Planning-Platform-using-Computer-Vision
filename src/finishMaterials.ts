import type { Material } from 'three'

export function markFinishRole<M extends Material>(
  material: M,
  role: 'color' | 'accent',
) {
  material.userData.finishRole = role
  return material
}
