import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { furnish, type Finish, type FurnitureItemData } from './furnish'
import { loadHomeAssets } from './homeMaterials'
import type { CatalogItemDef } from './BlueprintEditor'

export function showroom(canvas: HTMLCanvasElement, ready: () => void) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  renderer.setSize(600, 420, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.16
  const scene = new T.Scene()
  const env = new RoomEnvironment()
  const generator = new T.PMREMGenerator(renderer)
  const lightmap = generator.fromScene(env, 0.04)
  scene.environment = lightmap.texture
  scene.environmentIntensity = 0.58
  generator.dispose()
  env.dispose()
  const sun = new T.DirectionalLight(0xfff3e0, 2.3)
  sun.position.set(4, 6, 4)
  scene.add(sun, new T.HemisphereLight(0xf5f7ff, 0xb3a891, 1))
  const camera = new T.PerspectiveCamera(34, 600 / 420, 0.005, 100)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.maxPolarAngle = Math.PI * 0.54
  const render = () => renderer.render(scene, camera)
  orbit.addEventListener('change', render)
  const assets = loadHomeAssets(ready)
  let current: T.Group | undefined
  function clear() {
    if (!current) return
    scene.remove(current)
    current.traverse((m) => {
      if (m instanceof T.Mesh) {
        m.geometry.dispose()
        m.material.dispose()
      }
    })
  }
  function show(item: CatalogItemDef, finish: Finish = {}) {
    clear()
    const f: FurnitureItemData = {
      name: item.name,
      id: 'product',
      category: item.category,
      roomType: item.targetRoom,
    }
    current = furnish(
      f,
      finish,
      assets.maps.get('fabric') || new T.Texture(),
      assets.maps.get('grain') || new T.Texture(),
      assets,
    )
    current.traverse((m) => {
      if (m instanceof T.Mesh && m.material instanceof T.MeshStandardMaterial)
        assets.apply(m.material)
    })
    scene.add(current)
    const box = new T.Box3().setFromObject(current)
    const center = box.getCenter(new T.Vector3())
    const size = box.getSize(new T.Vector3())
    const rug = item.category === 'rug'
    const distance =
      Math.max(
        size.x * 2.55,
        size.y * 2.35,
        size.z * 2.4,
        Math.hypot(size.x, size.z) * 2.04,
      ) +
      size.y * 0.21
    orbit.target.copy(center)
    camera.position
      .copy(center)
      .addScaledVector(
        new T.Vector3(0.64, rug ? 1.25 : 0.48, 1).normalize(),
        distance,
      )
    orbit.minDistance = distance * 0.45
    orbit.maxDistance = distance * 1.7
    orbit.update()
    render()
    return [size.x, size.z, size.y].map((v) => Math.round(v * 100)).join(' × ')
  }
  return {
    show,
    dispose() {
      clear()
      assets.dispose()
      lightmap.dispose()
      orbit.dispose()
      renderer.dispose()
    },
  }
}

export default function ProductView({
  item,
  finish,
}: {
  item: CatalogItemDef
  finish: Finish
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof showroom> | null>(null)
  const [ready, setReady] = useState(false)
  const [size, setSize] = useState('')
  useEffect(() => {
    const instance = showroom(canvas.current!, () => setReady(true))
    engine.current = instance
    return () => instance.dispose()
  }, [])
  useEffect(() => {
    if (ready && engine.current) setSize(engine.current.show(item, finish))
  }, [ready, item, finish])
  return (
    <div className="product-view">
      <canvas ref={canvas} aria-label={'Rotate ' + item.name} />
      <span>
        {ready
          ? 'Drag to rotate · Scroll or pinch to zoom'
          : 'Loading 3D model…'}
      </span>
      {size && <small>{size} cm · W × D × H</small>}
    </div>
  )
}
