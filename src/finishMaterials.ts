import type { Material } from 'three'

export function markFinishRole<M extends Material>(
  material: M,
  role: 'color' | 'accent',
) {
  material.userData.finishRole = role
  return material
}

import * as T from 'three'
import type { Finish } from './furnish'

export function tintFinish(root: T.Object3D, finish: Finish) {
  const painted = new Set<T.MeshStandardMaterial>()
  root.traverse((object) => {
    if (
      object instanceof T.PointLight &&
      object.userData.finishRole === 'color' &&
      finish.color
    )
      object.color.set(finish.color)
    if (!(object instanceof T.Mesh)) return
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material]
    for (const material of materials) {
      if (
        !(material instanceof T.MeshStandardMaterial) ||
        painted.has(material)
      )
        continue
      const role = material.userData.finishRole
      const color =
        role === 'color'
          ? finish.color
          : role === 'accent'
            ? finish.accent
            : undefined
      if (!color) continue
      painted.add(material)
      material.color
        .set(color)
        .multiplyScalar(material.userData.finishGain ?? 1)
      if (typeof material.userData.finishEmissive === 'number')
        material.emissive
          .copy(material.color)
          .multiplyScalar(material.userData.finishEmissive)
    }
  })
  return painted.size > 0
}
