import { studioModels } from './studioModels'
import { tintFinish } from './finishMaterials'
import { useEffect, useRef, useState } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { furnish, type Finish, type FurnitureItemData } from './furnish'
import { loadHomeAssets } from './homeMaterials'
import { CATALOG_ITEMS, modelCard, type CatalogItemDef } from './catalogue'

export function showroom(canvas: HTMLCanvasElement, ready: () => void) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  })
  renderer.setSize(600, 420, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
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
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -2.6,
    right: 2.6,
    top: 2.6,
    bottom: -2.6,
    near: 0.5,
    far: 16,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.006
  sun.shadow.radius = 4
  const ground = new T.Mesh(
    new T.PlaneGeometry(12, 12),
    new T.ShadowMaterial({ opacity: 0.24, depthWrite: false }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  const rim = new T.DirectionalLight(0xd5e7ff, 1.08)
  rim.position.set(-3, 4, -4)
  scene.add(rim, ground)
  scene.add(sun, new T.HemisphereLight(0xf5f7ff, 0xb3a891, 1))
  const camera = new T.PerspectiveCamera(34, 600 / 420, 0.005, 100)
  const orbit = new OrbitControls(camera, canvas)
  orbit.enablePan = false
  orbit.maxPolarAngle = Math.PI * 0.54
  const render = () => renderer.render(scene, camera)
  orbit.addEventListener('change', render)
  let lastItem: CatalogItemDef | undefined
  let lastFinish: Finish = {}
  let dimensions = ''
  let pending = 0
  const assets = loadHomeAssets(() => {
    lastItem = undefined
    ready()
  })
  ready()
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
    if (
      current &&
      lastItem === item &&
      finish.style === lastFinish.style &&
      finish.size === lastFinish.size &&
      (!lastFinish.color || finish.color) &&
      (!lastFinish.accent || finish.accent) &&
      tintFinish(current, finish)
    ) {
      lastFinish = finish
      if (!pending)
        pending = requestAnimationFrame(() => {
          pending = 0
          render()
        })
      return dimensions
    }
    lastItem = item
    lastFinish = finish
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
    const studio = studioModels.get(item.name)
    if (
      studio &&
      ['Standard', 'Compact', 'Wide'].includes(finish.style || 'Standard') &&
      !current.userData.studio
    ) {
      lastItem = undefined
      dimensions = ''
      return assets.failed.has(studio.file) ? 'error' : ''
    }
    current.traverse((m) => {
      if (m instanceof T.Mesh && m.material instanceof T.MeshStandardMaterial) {
        assets.apply(m.material)
        m.castShadow = !m.material.transparent
        m.receiveShadow = true
      }
    })
    scene.add(current)
    const box = new T.Box3().setFromObject(current, true)
    ground.position.y = box.min.y - 0.001
    renderer.shadowMap.needsUpdate = true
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
    dimensions = [size.x, size.z, size.y]
      .map((v) => Math.round(v * 100))
      .join(' × ')
    return dimensions
  }
  return {
    show,
    dispose() {
      cancelAnimationFrame(pending)
      clear()
      assets.dispose()
      lightmap.dispose()
      orbit.dispose()
      ground.geometry.dispose()
      ground.material.dispose()
      sun.shadow.dispose()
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
  const [fallback, setFallback] = useState(false)
  const [ready, setReady] = useState(false)
  const [assetRevision, setAssetRevision] = useState(0)
  const [size, setSize] = useState('')
  useEffect(() => {
    let instance: ReturnType<typeof showroom>
    try {
      instance = showroom(canvas.current!, () => {
        setReady(true)
        setAssetRevision((revision) => revision + 1)
      })
    } catch {
      setFallback(true)
      return
    }
    engine.current = instance
    return () => instance.dispose()
  }, [])
  useEffect(() => {
    if (ready && engine.current) setSize(engine.current.show(item, finish))
  }, [ready, assetRevision, item, finish])
  if (fallback || size === 'error')
    return (
      <>
        <div
          role="img"
          aria-label={item.name}
          style={{
            ...modelCard(
              Math.max(
                0,
                CATALOG_ITEMS.findIndex((x) => x.name === item.name),
              ),
            ),
            aspectRatio: '10 / 7',
          }}
        />
        <small>
          {fallback
            ? 'Static preview. Enable WebGL 2 to rotate and see finishes.'
            : '3D file unavailable. Reopen the item to retry.'}
        </small>
      </>
    )
  return (
    <div className="product-view">
      {!size && (
        <div
          className="studio-poster"
          style={modelCard(CATALOG_ITEMS.indexOf(item))}
        />
      )}
      <canvas
        style={{ display: size ? 'block' : 'none' }}
        ref={canvas}
        aria-label={'Rotate ' + item.name}
      />
      <span>
        {ready && size
          ? 'Drag to rotate · Scroll or pinch to zoom'
          : 'Loading 3D model…'}
      </span>
      {size && <small>{size} cm · W × D × H</small>}
    </div>
  )
}
