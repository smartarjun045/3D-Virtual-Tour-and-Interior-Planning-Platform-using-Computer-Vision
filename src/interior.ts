import { gallery, defaultArt } from './gallery'
import { loadHomeAssets } from './homeMaterials'
import { markFinishRole } from './finishMaterials'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { block, furnish, type Finish, type FurnitureItemData } from './furnish'
import type { ThreeDFloorplannerBlueprint as Plan } from './geminiService'

type Point = [number, number]
export type Palette = Record<string, Finish>
type Barrier = {
  x: number
  z: number
  cos: number
  sin: number
  w: number
  d: number
}
const clamp = T.MathUtils.clamp

function texture(kind: string) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')!
  let seed = 12
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 512, 512)
  if (kind === 'garden') {
    const sky = ctx.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0, '#8ebdd9')
    sky.addColorStop(0.47, '#fff8e9')
    sky.addColorStop(0.54, '#99ac81')
    sky.addColorStop(1, '#51673f')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 120; i++) {
      const x = rand() * 512,
        y = 235 + rand() * 42
      ctx.fillStyle = ['#79956f', '#a3b57e', '#687f5e', '#c1c892'][i % 4]
      for (let j = 0; j < 38; j++) {
        ctx.beginPath()
        ctx.arc(
          x + rand() * 31 - 15,
          y + rand() * 33 - 16,
          rand() * 5,
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
    }
  } else if (kind === 'shadow') {
    const fade = ctx.createRadialGradient(256, 256, 0, 256, 256, 256)
    fade.addColorStop(0, '#0009')
    fade.addColorStop(0.62, '#0004')
    fade.addColorStop(1, '#0000')
    ctx.clearRect(0, 0, 512, 512)
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 512, 512)
  } else {
    if (kind === 'Oak' || kind === 'grain') {
      for (let j = 0; j < 16; j++) {
        const offset = (j % 2) * 128
        for (let x = -offset; x < 512; x += 256) {
          ctx.fillStyle = 'rgba(87,48,14,' + rand() * 0.18 + ')'
          ctx.fillRect(x, j * 32, 256, 32)
          if (kind === 'Oak') {
            ctx.strokeStyle = '#4b2a125e'
            ctx.strokeRect(x, j * 32, 256, 32)
          }
          for (let n = 0; n < 42; n++) {
            const y = j * 32 + rand() * 32
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.bezierCurveTo(
              x + 64,
              y + rand() * 7 - 3,
              x + 161,
              y + rand() * 8 - 4,
              x + 256,
              y,
            )
            ctx.strokeStyle = 'rgba(92,46,10,' + rand() * 0.15 + ')'
            ctx.stroke()
          }
        }
      }
    }
    if (kind === 'Stone') {
      ctx.strokeStyle = '#938e82'
      ctx.lineWidth = 2
      for (let i = 0; i < 4; i++)
        ctx.strokeRect((i % 2) * 256, Math.floor(i / 2) * 256, 256, 256)
    }
    const data = ctx.getImageData(0, 0, 512, 512)
    for (let i = 0; i < data.data.length; i += 4) {
      const noise =
        rand() * (kind === 'fabric' ? 50 : 15) +
        (kind === 'fabric' && i % 8 === 0 ? 16 : 0)
      for (let k = 0; k < 3; k++) data.data[i + k] -= noise
    }
    ctx.putImageData(data, 0, 0)
  }
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.anisotropy = 4
  if (kind === 'Oak' || kind === 'Stone') t.repeat.set(0.37, 0.37)
  return t
}

export function segments(plan: Plan) {
  const walls = plan.walls
    .map(({ start: [x, z], end: [u, v], thickness = 0.16 }, i) => {
      const length = Math.hypot(u - x, v - z)
      return {
        x,
        z,
        length,
        i,
        cos: (u - x) / length,
        sin: (v - z) / length,
        d: thickness || 0.16,
        holes: [] as { at: number; w: number; door: boolean; index: number }[],
      }
    })
    .filter((w) => w.length > 0.03)
  for (const door of [true, false]) {
    const openings = (door ? plan.doors : plan.windows) || []
    openings.forEach(({ position: [x, z], width, wall_index }, index) => {
      const candidates = walls
        .map((wall) => {
          const dx = x - wall.x,
            dz = z - wall.z
          const at = clamp(dx * wall.cos + dz * wall.sin, 0, wall.length)
          const dist = Math.hypot(dx - at * wall.cos, dz - at * wall.sin)
          return { wall, at, score: dist - (wall.i === wall_index ? 0.08 : 0) }
        })
        .sort((a, b) => a.score - b.score)
      if (!candidates.length) return
      const { wall, at } = candidates[0]
      const w = Math.min(
        wall.length,
        Math.max(0.2, width || (door ? 0.95 : 1.5)),
      )
      wall.holes.push({
        at: clamp(at, w / 2, wall.length - w / 2),
        w,
        door,
        index,
      })
    })
  }
  return walls
}

export function clearPath(x: number, z: number, barriers: Barrier[]) {
  return barriers.every((b) => {
    const dx = x - b.x,
      dz = z - b.z
    return (
      Math.abs(dx * b.cos + dz * b.sin) > b.w / 2 + 0.16 ||
      Math.abs(dz * b.cos - dx * b.sin) > b.d / 2 + 0.16
    )
  })
}

function inside(x: number, z: number, poly: Point[]) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i],
      [u, v] = poly[j]
    if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) hit = !hit
  }
  return hit
}

export function studio(
  canvas: HTMLCanvasElement,
  plan: Plan,
  select: (id: string) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, 1, 0.035, 500)
  let evening = false
  let itemsNow: FurnitureItemData[] = [],
    paletteNow: Palette = {}
  let highQuality = false
  let composer: EffectComposer | undefined
  let ao: GTAOPass | undefined
  let output: OutputPass | undefined
  function film() {
    if (!composer) {
      const target = new T.WebGLRenderTarget(1, 1, {
        type: T.HalfFloatType,
        samples: Math.min(renderer.capabilities.maxSamples, 2),
      })
      composer = new EffectComposer(renderer, target)
      ao = new GTAOPass(scene, camera)
      ao.updateGtaoMaterial({
        radius: 0.57,
        thickness: 0.32,
        samples: 12,
        scale: 1.12,
      })
      ao.updatePdMaterial({ radius: 5, samples: 12 })
      ao.blendIntensity = 0.82
      output = new OutputPass()
      composer.addPass(new RenderPass(scene, camera))
      composer.addPass(ao)
      composer.addPass(output)
      composer.setSize(canvas.clientWidth, canvas.clientHeight)
    }
    composer.render()
  }
  function quality(on: boolean) {
    highQuality = on && renderer.extensions.has('EXT_color_buffer_float')
    invalidate()
    return highQuality
  }
  const env = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  const reflection = pmrem.fromScene(env, 0.04)
  env.dispose()
  pmrem.dispose()
  scene.environment = reflection.texture
  scene.environmentIntensity = 0.43
  scene.background = new T.Color('#e7e5de')
  const model = new T.Group(),
    ceiling = new T.Group()
  const sun = new T.DirectionalLight(0xffecd4, 2.15)
  const sky = new T.HemisphereLight(0xfffaff, 0xe5c1a6, 1.32)
  scene.add(model, ceiling, sun, sun.target, sky)
  const layout = segments(plan)
  const points = [
    ...plan.walls.flatMap((w) => [w.start, w.end]),
    ...plan.rooms.flatMap((r) => r.polygon),
  ]
  const extent = new T.Box2().setFromPoints(
    points.map((p) => new T.Vector2(...p)),
  )
  const center = extent.getCenter(new T.Vector2()),
    span = extent.getSize(new T.Vector2())
  const radius = Math.max(4, span.length() / 2)
  sun.position.set(center.x + 6, 12, center.y - 10)
  sun.target.position.set(center.x, 0, center.y)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -radius,
    right: radius,
    top: radius,
    bottom: -radius,
    far: radius + 40,
  })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.radius = 3
  sun.shadow.normalBias = 0.009
  sun.shadow.bias = -0.0002
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI * 0.49
  controls.minDistance = 1
  controls.maxDistance = radius * 7
  const maps = new Map<string, T.Texture>()
  const assets = loadHomeAssets(() => {
    const outside = assets.maps.get('garden')
    if (outside) {
      garden.material.map = outside
      garden.material.needsUpdate = true
    }
    rebuild(itemsNow, paletteNow)
    canvas.dataset.materials = 'ready'
  })
  function map(kind: string) {
    const loaded = assets.maps.get(kind)
    if (loaded) return loaded
    if (!maps.has(kind)) maps.set(kind, texture(kind))
    return maps.get(kind)!
  }
  const garden = new T.Mesh(
    new T.SphereGeometry(radius * 2.3, 48, 32),
    new T.MeshBasicMaterial({ map: map('garden'), side: T.BackSide }),
  )
  garden.position.set(center.x, 0, center.y)
  scene.add(garden)
  const barriers: Barrier[] = []
  let walking = false,
    dirty = true,
    yaw = 0,
    pitch = 0
  const eyeHeight = 1.58
  const walkFov = () =>
    clamp(
      (2 * Math.atan(Math.tan(Math.PI / 4) / camera.aspect) * 180) / Math.PI,
      58,
      76,
    )
  const keys = new Set<string>()
  let frame = 0,
    settleTimer = 0,
    videoFrame = 0,
    last = 0,
    disposed = false,
    recording = false,
    cancelVideo: (() => void) | undefined
  function invalidate() {
    dirty = true
    if (!frame && !recording && !disposed)
      frame = requestAnimationFrame(draw)
    if (highQuality && !recording) {
      if (settleTimer) window.clearTimeout(settleTimer)
      settleTimer = window.setTimeout(() => {
        settleTimer = 0
        if (highQuality && !recording && !disposed) film()
      }, 180)
    }
  }
  controls.addEventListener('change', invalidate)
  function clear(group: T.Group) {
    const resources = new Set<T.BufferGeometry | T.Material>()
    group.traverse((m) => {
      if (m instanceof T.Mesh) {
        resources.add(m.geometry)
        for (const mat of [m.material].flat()) resources.add(mat)
      }
    })
    resources.forEach((r) => r.dispose())
    group.clear()
  }

  function rebuild(items: FurnitureItemData[], palette: Palette) {
    itemsNow = items
    paletteNow = palette
    clear(model)
    clear(ceiling)
    barriers.length = 0
    const mat = (color: string, kind?: string) =>
      new T.MeshStandardMaterial({
        color,
        map: kind ? map(kind) : null,
        roughness: 0.76,
      })
    const trim = mat('#f6eddb'),
      metal = mat('#b68b4d')
    metal.metalness = 0.72
    metal.roughness = 0.32
    const glass = new T.MeshPhysicalMaterial({
      color: 0xb8e2f1,
      opacity: 0.2,
      transparent: true,
      depthWrite: false,
      roughness: 0.11,
    })
    const slab = mat('#bba890')
    const height = 2.9
    plan.rooms.forEach(({ polygon }, i) => {
      if (polygon.length < 3) return
      const shape = new T.Shape(polygon.map(([x, z]) => new T.Vector2(x, -z)))
      const id = 'floor' + i,
        f = palette[id] || {}
      const geo = new T.ShapeGeometry(shape)
      geo.rotateX(-Math.PI / 2)
      const floorMaterial = markFinishRole(
        mat(
          f.color ||
            (f.style === 'Stone'
              ? '#fff9ed'
              : assets.maps.has('Oak')
                ? '#fff5ec'
                : '#d3a777'),
          f.style || 'Oak',
        ),
        'color',
      )
      const floor = new T.Mesh(geo, floorMaterial)
      floor.name = id
      model.add(floor)
      const lid = new T.Mesh(
        geo,
        mat(palette['ceiling' + i]?.color || '#fff8ec'),
      )
      lid.material.side = T.BackSide
      lid.position.y = height
      lid.name = 'ceiling' + i
      markFinishRole(lid.material, 'color')
      lid.castShadow = true
      lid.material.shadowSide = T.DoubleSide
      ceiling.add(lid)
      const bounds = new T.Box2().setFromPoints(
        polygon.map((p) => new T.Vector2(...p)),
      )
      const mid = bounds.getCenter(new T.Vector2())
      if (inside(mid.x, mid.y, polygon)) {
        const lamp = new T.Group()
        lamp.name = 'light' + i
        const light = palette[lamp.name] || {}
        lamp.position.set(mid.x, height, mid.y)
        ceiling.add(lamp)
        if (light.style !== 'None' && i < 7) {
          const fill = new T.PointLight(light.color || 0xffdfb4, 1, 5.2, 1.75)
          fill.position.y = light.style === 'Pendant' ? -0.74 : -0.23
          fill.userData.ceilingLight = true
          fill.userData.finishRole = 'color'
          lamp.add(fill)
        }
        const shade = markFinishRole(mat(light.color || '#ffe4b2'), 'color')
        shade.emissive.copy(shade.color).multiplyScalar(0.65)
        shade.userData.finishEmissive = 0.65
        if (light.style === 'Pendant') {
          block(lamp, metal, 0.016, 0.44, 0.016, 0, -0.22, 0)
          const bulb = new T.Mesh(new T.SphereGeometry(0.185, 32, 16), shade)
          bulb.position.y = -0.55
          lamp.add(bulb)
        } else if (light.style !== 'None') {
          const disk = new T.Mesh(
            new T.CylinderGeometry(0.34, 0.34, 0.07, 48),
            shade,
          )
          disk.position.y = -0.04
          lamp.add(disk)
        }
      }
    })
    // Find a wall facing the room. Prefer the headboard wall in bedrooms.
    plan.rooms.forEach((room, i) => {
      const id = 'art' + i,
        spec = palette[id] || {}
      const style = spec.style || defaultArt(room)
      if (style === 'None') return
      const bounds = new T.Box2().setFromPoints(
        room.polygon.map((p) => new T.Vector2(...p)),
      )
      const mid = bounds.getCenter(new T.Vector2())
      const bed = items.find(
        (item) => item.category === 'bed' && item.roomType === room.name,
      )?.position
      const px = bed?.[0] ?? bounds.min.x,
        pz = bed ? bed[2] - 1.25 : mid.y
      const candidates = layout
        .flatMap((w) => {
          if (w.length < 2.2) return []
          const at = clamp(
            (px - w.x) * w.cos + (pz - w.z) * w.sin,
            1.08,
            w.length - 1.08,
          )
          const x = w.x + w.cos * at,
            z = w.z + w.sin * at
          const side = (mid.y - z) * w.cos - (mid.x - x) * w.sin > 0 ? 1 : -1
          const u = -side * w.sin,
            v = side * w.cos
          if (w.holes.some((h) => Math.abs(at - h.at) < 1.1 + h.w / 2))
            return []
          if (
            ![-0.95, 0, 0.95].every((dx) =>
              inside(
                x + 0.43 * u + w.cos * dx,
                z + 0.43 * v + w.sin * dx,
                room.polygon,
              ),
            )
          )
            return []
          return [{ x, z, u, v, d: w.d, score: Math.hypot(px - x, pz - z) }]
        })
        .sort((a, b) => a.score - b.score)
      if (!candidates.length) return
      const { x, z, u, v, d } = candidates[0]
      const art = gallery(
        style,
        spec.color || '#547e7b',
        mat('#553a29', 'grain'),
      )
      art.name = id
      art.position.set(
        x + u * (d / 2 + 0.021),
        bed ? 1.87 : 1.65,
        z + v * (d / 2 + 0.021),
      )
      art.rotation.y = Math.atan2(u, v)
      model.add(art)
    })
    // Bridge narrow drafting gaps along the edges of inset room polygons.
    for (const { x, z, cos, sin, length, d, i, holes } of layout) {
      const wall = new T.Group()
      model.add(wall)
      wall.position.set(x, 0, z)
      wall.rotation.y = -Math.atan2(sin, cos)
      wall.name = 'wall' + i
      const f = palette[wall.name] || {}
      const paint = mat(
        f.color || '#ece3d5',
        f.style === 'Timber' ? 'grain' : 'Plaster',
      )
      markFinishRole(paint, 'color')
      block(wall, slab, length, 0.12, d + 0.26, length / 2, -0.065, 0)
      const cap = block(
        ceiling,
        trim,
        length + 0.018,
        0.065,
        d + 0.42,
        x + (cos * length) / 2,
        height + 0.033,
        z + (sin * length) / 2,
      )
      cap.rotation.y = wall.rotation.y
      cap.castShadow = true
      cap.name = wall.name
      function solid(a: number, b: number) {
        if (b - a < 0.001) return
        const mid = (a + b) / 2
        // Soften the junction with the skirting and cornice.
        const face = block(wall, paint, b - a, height, d, mid, height / 2, 0)
        face.geometry.dispose()
        face.geometry = new T.BoxGeometry(b - a, height, d, 1, 20, 1)
        const colors: number[] = []
        const position = face.geometry.attributes.position
        for (let j = 0; j < position.count; j++) {
          const t = position.getY(j) + height / 2
          const v =
            1 - 0.45 * Math.exp(-t * 5) - 0.24 * Math.exp((t - height) * 5)
          colors.push(v, v, v)
        }
        face.geometry.setAttribute(
          'color',
          new T.Float32BufferAttribute(colors, 3),
        )
        face.material = paint.clone()
        face.material.vertexColors = true
        block(wall, trim, b - a, 0.105, d + 0.038, mid, 0.053, 0)
        block(wall, trim, b - a, 0.082, d + 0.074, mid, height - 0.04, 0)
        block(wall, trim, b - a, 0.02, d + 0.111, mid, height - 0.012, 0)
        barriers.push({
          x: x + cos * mid,
          z: z + sin * mid,
          cos,
          sin,
          w: b - a,
          d,
        })
      }
      let start = 0
      for (const { at, w, door, index } of holes.sort((a, b) => a.at - b.at)) {
        if (at - w / 2 < start - 0.001) continue
        solid(start, at - w / 2)
        start = at + w / 2
        const top = door ? 2.26 : 2.36,
          bottom = door ? 0 : 0.83
        block(wall, paint, w, height - top, d, at, (height + top) / 2, 0)
        const frame = new T.Group()
        frame.name = (door ? 'door' : 'window') + index
        wall.add(frame)
        frame.position.x = at
        const spec = palette[frame.name] || {}
        const finish = markFinishRole(
          mat(spec.color || (door ? '#916342' : '#534e47'), 'grain'),
          'color',
        )
        for (const s of [-1, 1])
          block(
            frame,
            finish,
            0.058,
            top - bottom,
            d + 0.07,
            s * (w / 2 - 0.029),
            (top + bottom) / 2,
            0,
          )
        block(frame, finish, w, 0.062, d + 0.07, 0, top - 0.031, 0)
        if (door) {
          if (spec.style === 'Passage') continue
          const leaf = new T.Group()
          frame.add(leaf)
          const width = Math.max(0.05, w - 0.12)
          leaf.position.x = -width / 2
          leaf.rotation.y = spec.style === 'Closed' ? 0 : Math.PI * 0.5
          block(leaf, finish, width, 2.17, 0.048, width / 2, 1.1, 0, 0.009)
          for (const side of [-1, 1]) {
            for (const y of [0.52, 1.58])
              block(
                leaf,
                finish,
                width * 0.78,
                0.86,
                0.022,
                width / 2,
                y,
                side * 0.029,
                0.009,
              )
            block(
              leaf,
              metal,
              0.16,
              0.032,
              0.09,
              width - 0.14,
              1,
              side * 0.067,
              0.012,
            )
          }
          if (spec.style !== 'Closed') {
            // The open leaf projects into the room perpendicular to the frame.
            const hinge = at - width / 2
            barriers.push({
              x: x + cos * hinge + (sin * width) / 2,
              z: z + sin * hinge - (cos * width) / 2,
              cos: -sin,
              sin: cos,
              w: width,
              d: 0.055,
            })
            continue
          }
        } else {
          block(wall, paint, w, bottom, d, at, bottom / 2, 0)
          block(frame, trim, w + 0.12, 0.065, d + 0.19, 0, bottom, 0)
          block(frame, glass, w, top - bottom, 0.014, 0, (top + bottom) / 2, 0)
          if (spec.style !== 'Picture')
            block(
              frame,
              finish,
              0.042,
              top - bottom,
              0.07,
              0,
              (top + bottom) / 2,
              0,
            )
          if (spec.style === 'Grid')
            for (const y of [1.34, 1.86])
              block(frame, finish, w, 0.035, 0.07, 0, y, 0)
          const curtain = new T.Group()
          curtain.name = 'curtain' + index
          const cloth = palette[curtain.name] || {}
          if (cloth.style !== 'None') {
            frame.add(curtain)
            const side = plan.rooms.some((r) =>
              inside(
                x + at * cos - sin * 0.42,
                z + at * sin + cos * 0.42,
                r.polygon,
              ),
            )
              ? 1
              : -1
            curtain.position.z = side * (d / 2 + 0.16)
            block(curtain, metal, w + 0.6, 0.035, 0.035, 0, 2.61, 0)
            const drape = markFinishRole(
              mat(cloth.color || '#dbc5a6', 'fabric'),
              'color',
            )
            drape.side = T.DoubleSide
            for (const s of [-1, 1]) {
              const width =
                cloth.style === 'Drawn' ? w / 2 + 0.24 : w * 0.18 + 0.21
              const geo = new T.PlaneGeometry(width, 2.52, 80, 8)
              const p = geo.attributes.position
              for (let n = 0; n < p.count; n++) {
                const u = p.getX(n) / width + 0.5
                p.setZ(n, 0.049 * Math.sin(u * Math.PI * 12 + p.getY(n) * 0.25))
                p.setX(n, p.getX(n) * (1 - p.getY(n) * 0.035))
              }
              geo.computeVertexNormals()
              const panel = new T.Mesh(geo, drape)
              panel.position.set(s * (w / 2 + 0.22 - width / 2), 1.33, 0)
              curtain.add(panel)
            }
          }
        }
        barriers.push({ x: x + cos * at, z: z + sin * at, cos, sin, w, d })
      }
      solid(start, length)
    }
    for (const item of items) {
      const g = furnish(
        item,
        palette[item.id] || {},
        map('fabric'),
        map('grain'),
        assets,
      )
      if (
        item.category === 'lamp' &&
        !g.getObjectByProperty('type', 'PointLight') &&
        model.children.filter((o) => o.userData.practical).length < 3
      ) {
        const lamp = new T.PointLight(0xffc789, 1, 3.8, 2)
        lamp.position.set(item.name === 'Arched floor lamp' ? 0.5 : 0, 1.25, 0)
        g.userData.practical = true
        g.add(lamp)
      }
      g.name = item.id
      model.add(g)
      const bounds = new T.Box3().setFromObject(g)
      const sz = bounds.getSize(new T.Vector3()),
        c = bounds.getCenter(new T.Vector3())
      if (item.category !== 'rug') {
        const shadow = new T.Mesh(
          new T.PlaneGeometry(sz.x * 1.55, sz.z * 1.65),
          new T.MeshBasicMaterial({
            map: map('shadow'),
            transparent: true,
            depthWrite: false,
          }),
        )
        shadow.rotation.x = -Math.PI / 2
        shadow.position.set(c.x, 0.026, c.z)
        shadow.raycast = () => {}
        model.add(shadow)
        barriers.push({ x: c.x, z: c.z, w: sz.x, d: sz.z, cos: 1, sin: 0 })
      }
    }
    model.traverse((m) => {
      if (m instanceof T.Mesh) {
        if (m.material instanceof T.MeshStandardMaterial)
          assets.apply(m.material)
        m.castShadow = !m.material.transparent
        m.receiveShadow = true
      }
    })
    light(evening)
    if (walking && !clearPath(camera.position.x, camera.position.z, barriers)) {
      const near = plan.rooms.findIndex((r) =>
        inside(camera.position.x, camera.position.z, r.polygon),
      )
      view(near)
    }
    renderer.shadowMap.needsUpdate = true
    invalidate()
  }

  function previewFinish(id: string, finish: Finish) {
    const roots = [model.getObjectByName(id), ceiling.getObjectByName(id)]
    for (const root of roots) {
      root?.traverse((object) => {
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
          const role = material.userData.finishRole
          const color =
            role === 'color'
              ? finish.color
              : role === 'accent'
                ? finish.accent
                : undefined
          if (!color || !(material instanceof T.MeshStandardMaterial)) continue
          material.color.set(color)
          if (typeof material.userData.finishEmissive === 'number')
            material.emissive
              .copy(material.color)
              .multiplyScalar(material.userData.finishEmissive)
        }
      })
    }
    invalidate()
  }

  function roomSpot(index: number) {
    const poly = plan.rooms[index].polygon
    const box = new T.Box2().setFromPoints(poly.map((p) => new T.Vector2(...p)))
    const mid = box.getCenter(new T.Vector2())
    const size = box.getSize(new T.Vector2())
    let best = Infinity
    let spot = { x: mid.x, z: mid.y }
    for (let i = 1; i < 20; i++)
      for (let j = 1; j < 20; j++) {
        const x = box.min.x + (size.x * i) / 20,
          z = box.min.y + (size.y * j) / 20
        const score = Math.hypot(i - 15, j - 17)
        if (score < best && inside(x, z, poly) && clearPath(x, z, barriers)) {
          spot = { x, z }
          best = score
        }
      }
    return {
      ...spot,
      index,
      yaw: Math.atan2(spot.x - mid.x, spot.z - mid.y),
      valid: Number.isFinite(best),
    }
  }
  function view(index: number) {
    renderer.shadowMap.needsUpdate = true
    walking = index >= 0 && !!plan.rooms[index]?.polygon.length
    controls.enabled = !walking
    ceiling.visible = garden.visible = walking
    stop()
    if (walking) {
      const spot = roomSpot(index)
      camera.position.set(spot.x, eyeHeight, spot.z)
      yaw = spot.yaw
      pitch = 0
      camera.rotation.set(pitch, yaw, 0, 'YXZ')
      camera.fov = walkFov()
    } else {
      camera.fov = 48
      controls.target.set(center.x, 0.65, center.y)
      const distance =
        (radius * 1.17) /
        Math.sin(
          Math.atan(
            Math.tan((Math.PI * 48) / 360) * Math.min(1, camera.aspect),
          ),
        )
      camera.position
        .copy(controls.target)
        .addScaledVector(new T.Vector3(0.36, 1, 0.63).normalize(), distance)
      controls.update()
    }
    camera.updateProjectionMatrix()
    invalidate()
  }
  function dropPosition(
    clientX: number,
    clientY: number,
    rect: DOMRect,
  ): { roomIndex: number; position: [number, number, number] } | null {
    if (!rect.width || !rect.height) return null
    const raycaster = new T.Raycaster()
    raycaster.setFromCamera(
      new T.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    )
    const point = raycaster.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), 0),
      new T.Vector3(),
    )
    if (!point || !clearPath(point.x, point.z, barriers)) return null
    const roomIndex = plan.rooms.findIndex((room) =>
      inside(point.x, point.z, room.polygon),
    )
    if (roomIndex < 0) return null
    return {
      roomIndex,
      position: [point.x, 0, point.z],
    }
  }
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    composer?.setSize(w, h)
    camera.aspect = w / h
    if (!walking) view(-1)
    else camera.fov = walkFov()
    camera.updateProjectionMatrix()
    invalidate()
  })
  resize.observe(canvas)
  const events = new AbortController(),
    opts = { signal: events.signal }
  let drag: { x: number; y: number; id: number; moved: boolean } | undefined
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return
      canvas.focus({ preventScroll: true })
      canvas.setPointerCapture(e.pointerId)
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (drag?.id !== e.pointerId || !e.buttons) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) < 4) return
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: true }
      if (walking) {
        yaw -= clamp(
          (dx / Math.max(360, canvas.clientWidth)) * 2.45,
          -0.19,
          0.19,
        )
        pitch = clamp(
          pitch - clamp(
            (dy / Math.max(240, canvas.clientHeight)) * 2.45,
            -0.19,
            0.19,
          ),
          -0.78,
          0.78,
        )
        invalidate()
      }
    },
    opts,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (drag?.id !== e.pointerId) return
      const moved = drag.moved
      drag = undefined
      if (moved) return
      const r = canvas.getBoundingClientRect()
      const ray = new T.Raycaster()
      ray.setFromCamera(
        new T.Vector2(
          ((e.clientX - r.left) * 2) / r.width - 1,
          1 - ((e.clientY - r.top) * 2) / r.height,
        ),
        camera,
      )
      let node: T.Object3D | null =
        ray.intersectObjects(walking ? [model, ceiling] : [model], true)[0]
          ?.object || null
      while (node && !node.name) node = node.parent
      select(node?.name || '')
    },
    opts,
  )
  for (const event of ['lostpointercapture', 'pointercancel'] as const) {
    canvas.addEventListener(
      event,
      (e) => {
        if (drag?.id === e.pointerId) drag = undefined
      },
      opts,
    )
  }
  function stop() {
    keys.clear()
    drag = undefined
  }
  document.addEventListener('visibilitychange', stop, opts)
  window.addEventListener('blur', stop, opts)
  function key(k: string, down: boolean) {
    if (recording) return
    if (down) keys.add(k)
    else keys.delete(k)
    invalidate()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !walking ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target instanceof HTMLElement &&
          e.target.matches('input,textarea,select,[contenteditable]'))
      )
        return
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'ArrowLeft',
          'ArrowRight',
          'ArrowUp',
          'ArrowDown',
        ].includes(e.code)
      ) {
        e.preventDefault()
        key(e.code, true)
      }
    },
    opts,
  )
  window.addEventListener('keyup', (e) => key(e.code, false), opts)

  function draw(now: number) {
    frame = 0
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60
    last = now
    if (walking && keys.size && !recording) {
      const axis = (a: string, b: string) =>
        Number(keys.has(a)) - Number(keys.has(b))
      yaw += axis('ArrowLeft', 'ArrowRight') * dt * 1.18
      const v = new T.Vector3(
        axis('KeyD', 'KeyA'),
        0,
        axis('KeyS', 'KeyW') + axis('ArrowDown', 'ArrowUp'),
      )
        .normalize()
        .applyAxisAngle(new T.Vector3(0, 1, 0), yaw)
        .multiplyScalar(dt * 1.55)
      const p = camera.position
      const ok = (x: number, z: number) =>
        extent.containsPoint(new T.Vector2(x, z)) && clearPath(x, z, barriers)
      if (ok(p.x + v.x, p.z)) p.x += v.x
      if (ok(p.x, p.z + v.z)) p.z += v.z
      dirty = true
    }
    if (dirty) {
      if (walking) {
        camera.position.y = eyeHeight
        camera.rotation.set(pitch, yaw, 0, 'YXZ')
      }
      renderer.render(scene, camera)
      dirty = false
    }
    if (keys.size && !recording && !disposed)
      frame = requestAnimationFrame(draw)
    else last = 0
  }
  function light(dusk: boolean) {
    evening = dusk
    sun.position.set(center.x + 10, dusk ? 3.8 : 7.2, center.y - 12)
    sun.color.set(dusk ? 0xff9450 : 0xffe6c7)
    sun.intensity = dusk ? 0.85 : 3.75
    sky.color.set(dusk ? 0x8995ca : 0xe4efff)
    sky.intensity = dusk ? 0.24 : 0.69
    scene.environmentIntensity = dusk ? 0.15 : 0.38
    renderer.toneMappingExposure = dusk ? 1.22 : 1.18
    scene.background = new T.Color(dusk ? '#475674' : '#e7e5de')
    garden.material.color
      .set(dusk ? 0x776aa5 : 0xffffff)
      .multiplyScalar(dusk ? 0.7 : 2.4)
    ceiling.traverse((l) => {
      if (l instanceof T.PointLight) l.intensity = dusk ? 7.2 : 2.2
    })
    model.traverse((l) => {
      if (l instanceof T.PointLight) l.intensity = dusk ? 1.7 : 0.55
    })
    renderer.shadowMap.needsUpdate = true
    invalidate()
  }
  function image() {
    if (canvas.dataset.materials !== 'ready')
      throw Error('Materials are still loading. Please try again shortly.')
    const out = document.createElement('canvas')
    out.width = 1920
    out.height = 1080
    const ctx = out.getContext('2d', { alpha: false })
    if (!ctx) throw Error('Unable to prepare an image on this device.')
    const size = renderer.getSize(new T.Vector2())
    const aspect = camera.aspect
    const ratio = renderer.getPixelRatio()
    const shot = camera.clone()
    if (!walking && aspect > 16 / 9) {
      shot.position
        .sub(controls.target)
        .multiplyScalar((aspect * 9) / 16)
        .add(controls.target)
      shot.lookAt(controls.target)
    }
    shot.clearViewOffset()
    shot.aspect = 16 / 9
    shot.updateProjectionMatrix()
    try {
      renderer.setPixelRatio(1)
      renderer.setSize(1920, 1080, false)
      if (canvas.width !== 1920 || canvas.height !== 1080)
        throw Error('Image capture is unavailable at this size on this device.')
      renderer.render(scene, shot)
      ctx.drawImage(canvas, 0, 0)
    } finally {
      renderer.setPixelRatio(ratio)
      renderer.setSize(size.x, size.y, false)
      composer?.setSize(size.x, size.y)
      invalidate()
    }
    return new Promise<Blob>((resolve, reject) =>
      out.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(Error('Image export failed.')),
        'image/jpeg',
        0.96,
      ),
    )
  }
  function video() {
    if (canvas.dataset.materials !== 'ready')
      throw Error('Materials are still loading. Please try again shortly.')
    if (
      typeof MediaRecorder === 'undefined' ||
      typeof canvas.captureStream !== 'function'
    )
      throw Error('Video export is not supported in this browser.')
    const mimeType = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ].find((type) => MediaRecorder.isTypeSupported(type))
    if (!mimeType) throw Error('This browser does not support video export.')
    if (recording) throw Error('A video export is already in progress.')
    const shots = plan.rooms.map((_, index) => roomSpot(index))
    if (!shots.length || shots.some((shot) => !shot.valid))
      throw Error('A clear camera position could not be found in every room.')

    const size = renderer.getSize(new T.Vector2())
    const ratio = renderer.getPixelRatio()
    const aspect = camera.aspect
    const position = camera.position.clone()
    const quaternion = camera.quaternion.clone()
    const fov = camera.fov
    const startYaw = yaw
    const startPitch = pitch
    const wasWalking = walking
    const enabled = controls.enabled
    const pointerEvents = canvas.style.pointerEvents
    const wasCeilingVisible = ceiling.visible
    const wasGardenVisible = garden.visible
    const wasModelVisible = model.visible
    const wasSunVisible = sun.visible
    const wasSkyVisible = sky.visible
    const background = scene.background
    const chunks: Blob[] = []
    let stream: MediaStream | undefined
    let recorder: MediaRecorder | undefined
    let finished = false
    const areas = plan.rooms.map(({ polygon }) => {
      let area = 0
      polygon.forEach(([x, z], index) => {
        const next = polygon[(index + 1) % polygon.length]
        area += x * next[1] - next[0] * z
      })
      return Math.abs(area) / 2
    })
    const smallestArea = Math.min(...areas)
    const largestArea = Math.max(...areas)
    const roomDurations = areas.map((area) =>
      largestArea > smallestArea
        ? 8000 +
          Math.round(
            ((area - smallestArea) / (largestArea - smallestArea)) * 2000,
          )
        : 9000,
    )
    const cutDuration = 350
    const totalDuration =
      roomDurations.reduce((total, duration) => total + duration, 0) +
      cutDuration * (shots.length - 1)

    recording = true
    keys.clear()
    controls.enabled = false
    canvas.style.pointerEvents = 'none'
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    last = 0

    return new Promise<Blob>((resolve, reject) => {
      function restore() {
        controls.enabled = enabled
        canvas.style.pointerEvents = pointerEvents
        camera.position.copy(position)
        camera.quaternion.copy(quaternion)
        camera.aspect = aspect
        camera.fov = fov
        camera.updateProjectionMatrix()
        walking = wasWalking
        yaw = startYaw
        pitch = startPitch
        ceiling.visible = wasCeilingVisible
        garden.visible = wasGardenVisible
        model.visible = wasModelVisible
        sun.visible = wasSunVisible
        sky.visible = wasSkyVisible
        scene.background = background
        renderer.setPixelRatio(ratio)
        renderer.setSize(size.x, size.y, false)
        composer?.setSize(size.x, size.y)
        stream?.getTracks().forEach((track) => track.stop())
        recording = false
        cancelVideo = undefined
        if (!disposed) invalidate()
      }
      function finish(error?: Error, blob?: Blob) {
        if (finished) return
        finished = true
        if (videoFrame) cancelAnimationFrame(videoFrame)
        videoFrame = 0
        if (recorder?.state === 'recording') recorder.stop()
        restore()
        if (error) reject(error)
        else if (blob?.size) resolve(blob)
        else reject(Error('Video export did not produce a file.'))
      }
      cancelVideo = () =>
        finish(Error('Video export was interrupted because the viewer closed.'))
      try {
        renderer.setPixelRatio(1)
        renderer.setSize(1024, 576, false)
        if (canvas.width !== 1024 || canvas.height !== 576)
          throw Error('Video capture is unavailable at this size on this device.')
        walking = true
        ceiling.visible = garden.visible = true
        camera.aspect = 16 / 9
        camera.fov = walkFov()
        camera.updateProjectionMatrix()
        composer?.setSize(1024, 576)
        stream = canvas.captureStream(30)
        recorder = new MediaRecorder(stream, { mimeType })
        recorder.addEventListener('dataavailable', (event) => {
          if (event.data.size) chunks.push(event.data)
        })
        recorder.addEventListener('error', () =>
          finish(Error('Video recording failed. Try another export format.')),
        )
        recorder.addEventListener('stop', () =>
          finish(undefined, new Blob(chunks, { type: mimeType })),
        )
        recorder.start(250)
        const started = performance.now()
        function capture(now: number) {
          const elapsed = Math.min(totalDuration, now - started)
          if (elapsed >= totalDuration) {
            const lastShot = shots[shots.length - 1]
            camera.position.set(lastShot.x, eyeHeight, lastShot.z)
            yaw = lastShot.yaw + 0.75
            pitch = 0
            camera.rotation.set(pitch, yaw, 0, 'YXZ')
            model.visible = wasModelVisible
            ceiling.visible = wasCeilingVisible
            garden.visible = wasGardenVisible
            sun.visible = wasSunVisible
            sky.visible = wasSkyVisible
            scene.background = background
            renderer.render(scene, camera)
            recorder?.stop()
            return
          }

          let index = 0
          let phase = elapsed
          while (
            index < shots.length - 1 &&
            phase >= roomDurations[index] + cutDuration
          ) {
            phase -= roomDurations[index] + cutDuration
            index++
          }
          if (phase >= roomDurations[index]) {
            model.visible = false
            ceiling.visible = false
            garden.visible = false
            sun.visible = false
            sky.visible = false
            scene.background = new T.Color('#000000')
            renderer.render(scene, camera)
          } else {
            model.visible = wasModelVisible
            ceiling.visible = garden.visible = true
            sun.visible = wasSunVisible
            sky.visible = wasSkyVisible
            scene.background = background
            const shot = shots[index]
            const progress = phase / roomDurations[index]
            const eased = progress * progress * (3 - 2 * progress)
            camera.position.set(shot.x, eyeHeight, shot.z)
            yaw = shot.yaw - 0.75 + 1.5 * eased
            pitch = 0
            camera.rotation.set(pitch, yaw, 0, 'YXZ')
          }
          if (phase < roomDurations[index]) renderer.render(scene, camera)
          videoFrame = requestAnimationFrame(capture)
        }
        videoFrame = requestAnimationFrame(capture)
      } catch (reason) {
        finish(
          reason instanceof Error ? reason : Error('Video recording failed.'),
        )
      }
    })
  }
  function dispose() {
    disposed = true
    cancelVideo?.()
    if (frame) cancelAnimationFrame(frame)
    if (settleTimer) window.clearTimeout(settleTimer)
    events.abort()
    resize.disconnect()
    controls.dispose()
    clear(model)
    clear(ceiling)
    maps.forEach((t) => t.dispose())
    garden.geometry.dispose()
    garden.material.dispose()
    assets.dispose()
    ao?.dispose()
    ao?.gtaoMaterial.dispose()
    ao?.blendMaterial.dispose()
    output?.dispose()
    composer?.dispose()
    reflection.dispose()
    sun.shadow.dispose()
    renderer.dispose()
  }
  return {
    rebuild,
    previewFinish,
    view,
    dropPosition,
    key,
    light,
    quality,
    image,
    video,
    dispose,
  }
}
