import * as THREE from 'three'

/** Render a crisp, control-free image and restore the interactive viewport. */
export async function exportImage(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  const size = renderer.getSize(new THREE.Vector2())
  const ratio = renderer.getPixelRatio()
  const aspect = camera.aspect
  let blobPromise: Promise<Blob>
  try {
    renderer.setPixelRatio(1)
    renderer.setSize(1920, 1080, false)
    camera.aspect = 16 / 9
    camera.updateProjectionMatrix()
    renderer.render(scene, camera)
    blobPromise = new Promise((resolve, reject) => renderer.domElement.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('Image capture failed. Try a smaller model.'))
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
  link.download = 'home-image.png'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
