import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { exportImage } from './exportImage'

/** Local, self-contained GLB/glTF preview. External resources are deliberately rejected. */
export default function ModelViewer({ file }: { file: File }) {
  const host = useRef<HTMLDivElement>(null)
  const renderState = useRef<{ renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!host.current) return
    let disposed = false
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#e8edf2')
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 10000)
    const renderer = new THREE.WebGLRenderer({ antialias: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    host.current.appendChild(renderer.domElement)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    scene.add(new THREE.HemisphereLight(0xffffff, 0x73716c, 3))
    const light = new THREE.DirectionalLight(0xffffff, 3)
    light.position.set(10, 20, 10)
    scene.add(light)
    renderState.current = { scene, camera, renderer }
    const resize = new ResizeObserver(() => {
      if (!host.current) return
      const { clientWidth: width, clientHeight: height } = host.current
      renderer.setSize(width, height)
      camera.aspect = width / Math.max(height, 1)
      camera.updateProjectionMatrix()
    })
    resize.observe(host.current)
    const disposeObject = (object: THREE.Object3D) => object.traverse(child => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose()
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        materials.forEach(material => {
          Object.values(material).forEach(value => { if (value instanceof THREE.Texture) value.dispose() })
          material.dispose()
        })
      }
    })
    const manager = new THREE.LoadingManager()
    manager.setURLModifier(url => {
      if (!url.startsWith('data:') && !url.startsWith('blob:')) throw new Error('External model resources are unsupported. Export a self-contained GLB.')
      return url
    })
    file.arrayBuffer().then(buffer => {
      if (file.size > 100 * 1024 * 1024) throw new Error('Model exceeds 100 MB.')
      return new GLTFLoader(manager).parseAsync(buffer, '')
    }).then(gltf => {
      if (disposed) { disposeObject(gltf.scene); return }
      const bounds = new THREE.Box3().setFromObject(gltf.scene)
      if (bounds.isEmpty()) throw new Error('Model contains no visible geometry.')
      const center = bounds.getCenter(new THREE.Vector3())
      const radius = Math.max(bounds.getSize(new THREE.Vector3()).length(), 1)
      gltf.scene.position.sub(center)
      scene.add(gltf.scene)
      camera.position.set(radius, radius * 0.7, radius)
      camera.far = radius * 100
      camera.updateProjectionMatrix()
      controls.target.set(0, 0, 0)
      setReady(true)
    }).catch(reason => { if (!disposed) setError(reason.message || 'Unable to load this model.') })
    renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera) })
    return () => {
      disposed = true
      resize.disconnect()
      renderer.setAnimationLoop(null)
      controls.dispose()
      disposeObject(scene)
      renderer.dispose()
      renderer.domElement.remove()
      renderState.current = null
    }
  }, [file])
  return <section>
    <p>{file.name} · Orbit with drag; scroll to zoom. Model dimensions follow the source asset.</p>
    {error && <p role="alert">{error}</p>}
    <button disabled={!ready} onClick={() => {
      const state = renderState.current
      if (state) exportImage(state.renderer, state.scene, state.camera).catch(reason => setError(reason.message))
    }}>Download image</button>
    <div ref={host} style={{ height: '65vh', minHeight: 400 }} />
  </section>
}
