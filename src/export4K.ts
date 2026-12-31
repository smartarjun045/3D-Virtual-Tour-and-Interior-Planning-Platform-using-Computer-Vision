import * as THREE from 'three'

/** Render exactly 3840×2160, then restore the interactive viewport even on failure. */
export async function export4K(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const size = renderer.getSize(new THREE.Vector2())
  const ratio = renderer.getPixelRatio()
  const aspect = camera.aspect
  let blobPromise: Promise<Blob>
  try {
    renderer.setPixelRatio(1)
    renderer.setSize(3840, 2160, false)
    camera.aspect = 3840 / 2160
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    blobPromise = new Promise((resolve, reject) => renderer.domElement.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('4K capture failed. Try a smaller model.'))
    }, 'image/png'))
  } finally {
    renderer.setPixelRatio(ratio)
    renderer.setSize(size.x, size.y, false)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
  }
  const url = URL.createObjectURL(await blobPromise)
  const link = document.createElement('a')
  link.href = url
  link.download = 'home-3840x2160.png'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
