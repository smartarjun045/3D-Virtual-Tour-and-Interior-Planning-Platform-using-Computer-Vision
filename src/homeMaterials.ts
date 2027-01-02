import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { tintFinish } from './finishMaterials'
import type { Finish } from './furnish'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const channels = {
  Oak: 'oak',
  Stone: 'stone',
  grain: 'veneer',
  fabric: 'cloth',
  Plaster: 'plaster',
}
export type HomeAssets = ReturnType<typeof loadHomeAssets>
export function loadHomeAssets(ready: () => void) {
  const root = import.meta.env.BASE_URL + 'interior/'
  const loader = new T.TextureLoader()
  const meshes = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const requested = new Set<string>()
  const failed = new Set<string>()
  let loaded = false
  let refresh = 0
  const models = new Map<string, T.Group>()
  const maps = new Map<string, T.Texture>()
  const surfaces = new Map<
    T.Texture,
    { normal: T.Texture; rough: T.Texture; strength: number }
  >()
  let disposed = false
  async function texture(file: string, repeat = 1, color = false) {
    const t = await loader.loadAsync(root + file + '.webp')
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.repeat.set(repeat, repeat)
    t.anisotropy = 4
    if (color) t.colorSpace = T.SRGBColorSpace
    if (disposed) t.dispose()
    else maps.set(file, t)
    return t
  }
  function release(group: T.Group) {
    group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.geometry.dispose()
      for (const entry of Object.values(o.material))
        if (entry instanceof T.Texture) entry.dispose()
      o.material.dispose()
    })
  }
  async function model(name: string) {
    const { scene } = await meshes.loadAsync(root + name + '.glb')
    if (disposed) release(scene)
    else models.set(name, scene)
  }
  async function surface([key, name]: [string, string]) {
    const scale =
      key === 'Oak' ? 0.27 : key === 'Stone' ? 0.4 : key === 'fabric' ? 1.65 : 1
    const [color, normal, rough] = await Promise.all([
      texture(name, scale, true),
      texture(name + '-n', scale),
      texture(name + '-r', scale),
    ])
    if (disposed) return
    maps.set(key, color)
    surfaces.set(color, {
      normal,
      rough,
      strength: key === 'Plaster' ? 0.23 : key === 'fabric' ? 0.45 : 0.86,
    })
  }
  // Wait one microtask so a discarded React StrictMode mount doesn't start any requests.
  queueMicrotask(async () => {
    if (disposed) return
    const jobs = [
      ...Object.entries(channels).map(surface),
      texture('garden', 1, true),
      ...['plant', 'sofa', 'pillow'].map(model),
    ]
    const results = await Promise.allSettled(jobs)
    if (disposed) return
    for (const result of results)
      if (result.status === 'rejected')
        console.warn('Using built-in home detail', result.reason)
    loaded = true
    ready()
  })
  function apply(m: T.MeshStandardMaterial) {
    const surface = m.map && surfaces.get(m.map)
    if (!surface || m.normalMap) return
    m.normalMap = surface.normal
    m.normalScale.setScalar(surface.strength)
    m.roughnessMap = surface.rough
    m.roughness = m.map === maps.get('Stone') ? 0.64 : 0.96
    m.bumpMap = null
    if (m.map === maps.get('grain')) {
      m.userData.finishGain = 1.72
      m.color.multiplyScalar(1.72)
    }
  }
  function copy(name: string, material: T.Material, accent?: T.Material) {
    const group = models.get(name)?.clone()
    if (!group) return
    group.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry = o.geometry.clone()
        if (name === 'plant') {
          o.material = o.material.clone()
          if (o.name.endsWith('_pot')) o.material.userData.finishRole = 'accent'
          if (o.name.endsWith('_plant'))
            o.material.userData.finishRole = 'color'
          if (
            o.name.endsWith('_pot') &&
            accent instanceof T.MeshStandardMaterial
          )
            o.material.color.copy(accent.color)
          if (
            o.name.endsWith('_plant') &&
            material instanceof T.MeshStandardMaterial
          )
            o.material.color.copy(material.color)
        } else o.material = accent && o.name.endsWith('01') ? accent : material
      }
      o.name = ''
    })
    return group
  }
  // Only load models used in this preview or floor plan. Batch scene refreshes.
  function studio(file: string, finish: Finish) {
    const key = 'collection/' + file
    if (!requested.has(key)) {
      requested.add(key)
      void model(key)
        .catch(() => failed.add(file))
        .finally(() => {
          if (disposed || !loaded || refresh) return
          refresh = requestAnimationFrame(() => {
            refresh = 0
            if (!disposed) ready()
          })
        })
    }
    const source = models.get(key)
    if (!source) return
    const copy = source.clone()
    const bounds = new T.Box3().setFromObject(copy, true)
    const center = bounds.getCenter(new T.Vector3())
    copy.position.sub(new T.Vector3(center.x, bounds.min.y, center.z))
    const group = new T.Group()
    group.userData.studio = file
    group.add(copy)
    let primary: T.Material | undefined,
      largest = -1
    copy.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const count =
        o.geometry.index?.count ?? o.geometry.attributes.position.count
      if (count > largest) {
        largest = count
        primary = o.material
      }
    })
    copy.traverse((o) => {
      o.name = ''
      if (!(o instanceof T.Mesh)) return
      const main = o.material === primary
      o.geometry = o.geometry.clone()
      o.material = o.material.clone()
      o.material.userData.finishRole = main ? 'color' : 'accent'
      o.material.userData.finishGain = 2
    })
    tintFinish(group, finish)
    return group
  }
  function dispose() {
    cancelAnimationFrame(refresh)
    disposed = true
    models.forEach(release)
    maps.forEach((m) => m.dispose())
    models.clear()
    maps.clear()
    surfaces.clear()
  }
  return { maps, apply, copy, dispose, studio, failed }
}
