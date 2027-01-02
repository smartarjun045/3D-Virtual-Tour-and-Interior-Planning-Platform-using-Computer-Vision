import { studioModels } from './studioModels'
import { atelier, isAtelier } from './atelier'
import type { HomeAssets } from './homeMaterials'
import * as THREE from 'three'
import { markFinishRole } from './finishMaterials'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
export interface FurnitureItemData {
  id: string
  name: string
  category:
    | 'bed'
    | 'sofa'
    | 'tv'
    | 'table'
    | 'chair'
    | 'lamp'
    | 'wardrobe'
    | 'rug'
    | 'bath'
    | 'toilet'
    | 'desk'
    | 'shower'
    | 'counter'
    | 'plant'
  roomType: string
  position?: [number, number, number]
  rotation?: number
}
function createSofa3D(color = 0x475569, isSectional = false): THREE.Group {
  const group = new THREE.Group()
  const fabricMat = new THREE.MeshStandardMaterial({ color, roughness: 0.65 })
  const cushionMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color).multiplyScalar(1.12),
    roughness: 0.6,
  })
  const woodLegMat = new THREE.MeshStandardMaterial({
    color: 0x332211,
    roughness: 0.4,
  })

  const width = isSectional ? 2.8 : 2.4
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.35, 0.95),
    fabricMat,
  )
  base.position.y = 0.25
  base.castShadow = true
  group.add(base)

  const back = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.55, 0.22),
    fabricMat,
  )
  back.position.set(0, 0.65, -0.36)
  back.castShadow = true
  group.add(back)

  const armL = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.45, 0.95),
    fabricMat,
  )
  armL.position.set(-(width / 2) + 0.12, 0.52, 0)
  armL.castShadow = true
  group.add(armL)

  const armR = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.45, 0.95),
    fabricMat,
  )
  armR.position.set(width / 2 - 0.12, 0.52, 0)
  armR.castShadow = true
  group.add(armR)

  const cushionCount = isSectional ? 4 : 3
  for (let i = 0; i < cushionCount; i++) {
    const xOff = (i - (cushionCount - 1) / 2) * 0.7
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.66, 0.14, 0.7),
      cushionMat,
    )
    seat.position.set(xOff, 0.48, 0.06)
    seat.castShadow = true
    group.add(seat)
  }

  if (isSectional) {
    const chaise = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.35, 1.1),
      fabricMat,
    )
    chaise.position.set(1.0, 0.25, 0.9)
    chaise.castShadow = true
    group.add(chaise)
  }

  const legGeo = new THREE.CylinderGeometry(0.035, 0.02, 0.15, 8)
  const legOffsets = [
    [-width / 2 + 0.2, -0.4],
    [width / 2 - 0.2, -0.4],
    [-width / 2 + 0.2, 0.4],
    [width / 2 - 0.2, 0.4],
  ]
  legOffsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, woodLegMat)
    leg.position.set(lx, 0.075, lz)
    group.add(leg)
  })

  return group
}

function createTvConsole3D(woodColor = 0x2e1e14): THREE.Group {
  const group = new THREE.Group()
  const woodMat = new THREE.MeshStandardMaterial({
    color: woodColor,
    roughness: 0.4,
  })
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.48, 0.45),
    woodMat,
  )
  cabinet.position.y = 0.24
  cabinet.castShadow = true
  group.add(cabinet)

  const standMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.8,
    roughness: 0.2,
  })
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.22), standMat)
  base.position.set(0, 0.5, 0)
  group.add(base)

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 0.2, 8),
    standMat,
  )
  pole.position.set(0, 0.6, 0)
  group.add(pole)

  const tvFrameMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.2,
    metalness: 0.9,
  })
  const tvFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 0.95, 0.05),
    tvFrameMat,
  )
  tvFrame.position.set(0, 1.15, 0)
  tvFrame.castShadow = true
  group.add(tvFrame)

  const screenMat = new THREE.MeshPhysicalMaterial({
    color: 0x263643,
    roughness: 0.22,
    metalness: 0.38,
    clearcoat: 1.0,
  })
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(1.54, 0.89, 0.02),
    screenMat,
  )
  screen.position.set(0, 1.15, 0.026)
  group.add(screen)

  return group
}

function createCoffeeTable3D(isMarble = true): THREE.Group {
  const group = new THREE.Group()
  const topColor = isMarble ? 0xf1ede6 : 0x3d271d
  const topMat = new THREE.MeshStandardMaterial({
    color: topColor,
    roughness: 0.25,
    metalness: isMarble ? 0.1 : 0.0,
  })
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.65), topMat)
  top.position.y = 0.38
  top.castShadow = true
  group.add(top)

  const legColor = isMarble ? 0xd4af37 : 0x18181b
  const legMat = new THREE.MeshStandardMaterial({
    color: legColor,
    metalness: 0.8,
    roughness: 0.25,
  })
  const legGeo = new THREE.CylinderGeometry(0.02, 0.015, 0.35, 8)
  const offsets = [
    [-0.5, -0.22],
    [0.5, -0.22],
    [-0.5, 0.22],
    [0.5, 0.22],
  ]
  offsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, legMat)
    leg.position.set(lx, 0.175, lz)
    group.add(leg)
  })

  return group
}

function createDiningSet3D(): THREE.Group {
  const group = new THREE.Group()
  const tableTopMat = new THREE.MeshStandardMaterial({
    color: 0x6e4a2e,
    roughness: 0.4,
  })
  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.08, 0.95),
    tableTopMat,
  )
  tableTop.position.y = 0.74
  tableTop.castShadow = true
  group.add(tableTop)

  const legMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.7,
    roughness: 0.3,
  })
  const legGeo = new THREE.BoxGeometry(0.08, 0.7, 0.8)
  const legL = new THREE.Mesh(legGeo, legMat)
  legL.position.set(-0.65, 0.35, 0)
  group.add(legL)
  const legR = new THREE.Mesh(legGeo, legMat)
  legR.position.set(0.65, 0.35, 0)
  group.add(legR)

  const chairWoodMat = new THREE.MeshStandardMaterial({
    color: 0x543822,
    roughness: 0.5,
  })
  const chairPositions: [number, number, number, number][] = [
    [-0.45, 0, 0.68, 0],
    [0.45, 0, 0.68, 0],
    [-0.45, 0, -0.68, Math.PI],
    [0.45, 0, -0.68, Math.PI],
  ]

  chairPositions.forEach(([cx, cy, cz, rot]) => {
    const chairGroup = new THREE.Group()
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.04, 0.42),
      chairWoodMat,
    )
    seat.position.y = 0.44
    chairGroup.add(seat)

    const padding = new THREE.MeshStandardMaterial({
      color: 0xd5be96,
      roughness: 0.85,
    })
    block(chairGroup, padding, 0.433, 0.068, 0.42, 0, 0.473, 0, 0.032)
    block(
      chairGroup,
      padding,
      0.44,
      0.205,
      0.081,
      0,
      0.771,
      0.219,
      0.04,
    ).rotation.x = 0.14
    for (const sign of [-1, 1])
      block(
        chairGroup,
        chairWoodMat,
        0.028,
        0.376,
        0.032,
        0.173 * sign,
        0.62,
        0.201,
        0.009,
      ).rotation.x = 0.13

    const clegGeo = new THREE.CylinderGeometry(0.02, 0.015, 0.42, 6)
    const coffsets = [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ]
    coffsets.forEach(([lx, lz]) => {
      const cleg = new THREE.Mesh(clegGeo, legMat)
      cleg.position.set(lx, 0.21, lz)
      chairGroup.add(cleg)
    })

    chairGroup.position.set(cx, cy, cz)
    chairGroup.rotation.y = rot
    group.add(chairGroup)
  })

  return group
}

function createFloorLamp3D(): THREE.Group {
  const group = new THREE.Group()
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.8,
    roughness: 0.2,
  })
  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0xffedd5,
    roughness: 0.3,
    emissive: 0xffd180,
    emissiveIntensity: 0.4,
  })

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.25, 0.04, 16),
    poleMat,
  )
  base.position.y = 0.02
  group.add(base)

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 1.45, 8),
    poleMat,
  )
  pole.position.y = 0.74
  group.add(pole)

  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.26, 0.32, 16),
    shadeMat,
  )
  shade.position.y = 1.45
  group.add(shade)

  const warmLight = new THREE.PointLight(0xffb74d, 0.8, 4, 1.5)
  warmLight.position.set(0, 1.45, 0)
  group.add(warmLight)

  return group
}

function createWardrobe3D(woodColor = 0x3d271d): THREE.Group {
  const group = new THREE.Group()
  const woodMat = new THREE.MeshStandardMaterial({
    color: woodColor,
    roughness: 0.4,
  })
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.0, 0.55), woodMat)
  body.position.y = 1.0
  body.castShadow = true
  group.add(body)

  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.9,
    roughness: 0.1,
  })
  const h1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8),
    handleMat,
  )
  h1.position.set(-0.06, 1.0, 0.29)
  group.add(h1)

  const h2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.2, 8),
    handleMat,
  )
  h2.position.set(0.06, 1.0, 0.29)
  group.add(h2)

  return group
}

function createRug3D(color = 0x2563eb): THREE.Group {
  const group = new THREE.Group()
  const rugMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.9,
    metalness: 0.0,
  })
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.02, 1.8), rugMat)
  rug.position.y = 0.012
  rug.receiveShadow = true
  group.add(rug)
  return group
}

function createChair3D(color = 0xd97706): THREE.Group {
  const group = new THREE.Group()
  const oakMat = new THREE.MeshStandardMaterial({
    color: 0xc49a6c,
    roughness: 0.5,
  })
  const cushionMat = new THREE.MeshStandardMaterial({ color, roughness: 0.6 })

  const seat = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.12, 0.65),
    cushionMat,
  )
  seat.position.y = 0.42
  seat.castShadow = true
  group.add(seat)

  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(
      0.41,
      0.36,
      0.49,
      48,
      1,
      true,
      Math.PI * 0.45,
      Math.PI * 1.1,
    ),
    cushionMat,
  )
  shell.position.y = 0.641
  cushionMat.side = THREE.DoubleSide
  group.add(shell)
  const rim = []
  for (let i = 0; i <= 48; i++) {
    const a = Math.PI * (0.45 + (1.1 * i) / 48)
    rim.push(new THREE.Vector3(0.41 * Math.sin(a), 0.88, 0.41 * Math.cos(a)))
  }
  group.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 48, 0.039, 8),
      cushionMat,
    ),
  )
  block(
    group,
    cushionMat,
    0.52,
    0.42,
    0.22,
    0,
    0.705,
    -0.209,
    0.11,
  ).rotation.x = -0.15
  for (const side of [-1, 1])
    block(
      group,
      cushionMat,
      0.105,
      0.29,
      0.49,
      side * 0.313,
      0.59,
      0.036,
      0.052,
    )
  const legGeo = new THREE.CylinderGeometry(0.025, 0.018, 0.38, 8)
  const offsets = [
    [-0.26, -0.26],
    [0.26, -0.26],
    [-0.26, 0.26],
    [0.26, 0.26],
  ]
  offsets.forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(legGeo, oakMat)
    leg.position.set(lx, 0.19, lz)
    group.add(leg)
  })

  return group
}

// ─── BATHROOM MESH GENERATORS ───────────────────────────────────────

function createBathtub3D(): THREE.Group {
  const group = new THREE.Group()
  const porcelainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.1,
    metalness: 0.1,
  })
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.95,
    roughness: 0.1,
  })

  const profile = [
    [0, 0],
    [0.63, 0],
    [0.67, 0.04],
    [0.76, 0.54],
    [0.75, 0.59],
    [0.73, 0.61],
    [0.69, 0.6],
    [0.67, 0.56],
    [0.56, 0.17],
    [0.5, 0.13],
    [0, 0.13],
  ]
  const tubOuter = new THREE.Mesh(
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      48,
    ),
    porcelainMat,
  )
  tubOuter.scale.set(1.4, 1.0, 0.8)
  tubOuter.position.y = 0
  tubOuter.castShadow = true
  group.add(tubOuter)

  const faucet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.35, 8),
    chromeMat,
  )
  faucet.position.set(0.9, 0.65, 0)
  group.add(faucet)

  return group
}

function createBathroomVanity3D(): THREE.Group {
  const group = new THREE.Group()
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
  })
  const sinkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.1,
  })
  const mirrorMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.0,
    metalness: 0.95,
    clearcoat: 1.0,
  })

  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.8, 0.5),
    cabinetMat,
  )
  cabinet.position.y = 0.4
  cabinet.castShadow = true
  group.add(cabinet)

  const sink = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.38), sinkMat)
  sink.position.set(0, 0.82, 0)
  group.add(sink)

  const mirror = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.9, 0.04),
    mirrorMat,
  )
  mirror.position.set(0, 1.45, -0.22)
  group.add(mirror)

  return group
}

function createToilet3D(): THREE.Group {
  const group = new THREE.Group()
  const ceramicMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.15,
  })

  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.2, 0.42, 16),
    ceramicMat,
  )
  bowl.position.set(0, 0.21, 0.15)
  bowl.scale.set(0.8, 1, 1.2)
  bowl.castShadow = true
  group.add(bowl)
  const seat = new THREE.Mesh(
    new THREE.TorusGeometry(0.181, 0.029, 14, 40),
    ceramicMat,
  )
  seat.rotation.x = Math.PI / 2
  seat.scale.set(0.9, 1.38, 1)
  seat.position.set(0, 0.44, 0.156)
  group.add(seat)
  const inset = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.14, 0.01, 42),
    new THREE.MeshStandardMaterial({ color: 0x95b1bb }),
  )
  inset.position.set(0, 0.421, 0.156)
  inset.scale.z = 1.48
  group.add(inset)
  block(group, ceramicMat, 0.452, 0.04, 0.233, 0, 0.754, -0.15, 0.015)

  const tank = new THREE.Mesh(
    new THREE.BoxGeometry(0.44, 0.5, 0.22),
    ceramicMat,
  )
  tank.position.set(0, 0.5, -0.15)
  tank.castShadow = true
  group.add(tank)

  return group
}

function createShowerCubicle3D(): THREE.Group {
  const group = new THREE.Group()
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.4,
    transmission: 0.85,
    roughness: 0.1,
  })
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.2,
  })

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.1), baseMat)
  base.position.y = 0.05
  group.add(base)

  const frame = new THREE.MeshStandardMaterial({
    color: '#3c4343',
    metalness: 0.64,
    roughness: 0.28,
  })
  for (const side of [-1, 1]) {
    block(group, glassMat, 0.016, 2, 1.1, side * 0.54, 1.05, 0)
    for (const z of [-0.54, 0.54])
      block(group, frame, 0.025, 2, 0.025, side * 0.54, 1.05, z)
    block(group, frame, 0.024, 0.035, 1.1, side * 0.54, 2.06, 0)
  }
  block(group, glassMat, 1.08, 2, 0.016, 0, 1.05, -0.54)
  block(group, glassMat, 0.63, 2, 0.016, -0.22, 1.05, 0.54)
  block(group, frame, 0.025, 0.34, 0.045, 0.045, 1, 0.55)
  block(group, frame, 0.032, 1.28, 0.032, 0, 1.25, -0.45)
  block(group, frame, 0.032, 0.032, 0.42, 0, 1.89, -0.25)
  block(group, frame, 0.26, 0.035, 0.26, 0, 1.86, -0.05, 0.014)
  return group
}

function createDesk3D(): THREE.Group {
  const group = new THREE.Group()
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x473322,
    roughness: 0.4,
  })
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    metalness: 0.8,
    roughness: 0.2,
  })

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.7), woodMat)
  top.position.y = 0.74
  top.castShadow = true
  group.add(top)

  const legGeo = new THREE.BoxGeometry(0.06, 0.72, 0.6)
  const l1 = new THREE.Mesh(legGeo, metalMat)
  l1.position.set(-0.55, 0.36, 0)
  group.add(l1)

  const l2 = new THREE.Mesh(legGeo, metalMat)
  l2.position.set(0.55, 0.36, 0)
  group.add(l2)
  block(group, woodMat, 0.48, 0.19, 0.58, 0.27, 0.61, 0, 0.013)
  block(group, metalMat, 0.15, 0.021, 0.02, 0.27, 0.615, 0.303, 0.009)
  block(group, metalMat, 0.44, 0.02, 0.28, -0.17, 0.786, 0.07, 0.009)
  block(
    group,
    metalMat,
    0.44,
    0.282,
    0.021,
    -0.17,
    0.928,
    -0.094,
    0.01,
  ).rotation.x = -0.16
  block(
    group,
    new THREE.MeshStandardMaterial({ color: '#45605e' }),
    0.411,
    0.246,
    0.008,
    -0.17,
    0.929,
    -0.079,
    0.003,
  ).rotation.x = -0.16
  return group
}

export function block(
  parent: THREE.Object3D,
  mat: THREE.Material,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  r = 0,
) {
  const mesh = new THREE.Mesh(
    r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d),
    mat,
  )
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

export type Finish = {
  color?: string
  style?: string
  size?: number
  accent?: string
}
export function options(item: FurnitureItemData) {
  const model = studioModels.get(item.name)
  if (model)
    return [
      'Standard',
      'Compact',
      'Wide',
      ...(model.upgrade
        ? [
            'Original',
            ...(item.category === 'table'
              ? ['Coffee', 'Dining', 'Nightstand', 'Vanity', 'Round']
              : []),
          ]
        : []),
    ]
  if (isAtelier(item.name)) return ['Standard', 'Compact', 'Wide']
  if (item.category === 'bed') return ['King', 'Queen', 'Single', 'Canopy']
  if (item.category === 'sofa') return ['Sectional', 'Three seat', 'Loveseat']
  if (item.category === 'table')
    return ['Coffee', 'Dining', 'Nightstand', 'Vanity', 'Round']
  return ['Standard', 'Compact', 'Wide']
}
export function initial(item: FurnitureItemData) {
  if (studioModels.has(item.name)) return 'Standard'
  const name = item.name.toLowerCase()
  if (item.category === 'table' && name === 'table') return 'Coffee'
  if (item.category === 'table')
    return /vanity/.test(name)
      ? 'Vanity'
      : /night/.test(name)
        ? 'Nightstand'
        : /bistro/.test(name)
          ? 'Round'
          : /coffee/.test(name)
            ? 'Coffee'
            : 'Dining'
  if (item.category === 'bed' && /queen|guest/.test(name)) return 'Queen'
  if (item.category === 'sofa' && !/sectional|l-sofa|lounge/.test(name))
    return 'Three seat'
  return options(item)[0]
}
// Fold the fabric over the mattress edges, with a rolled hem and uneven creases.
function cover(
  group: THREE.Group,
  material: THREE.MeshStandardMaterial,
  width: number,
  start: number,
  end: number,
  y: number,
  drop: number,
) {
  const geo = new THREE.PlaneGeometry(1, 1, 104, 56)
  const p = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const x = (u - 0.5) * (width + drop * 2),
      z = start + v * (end - start)
    const fold = Math.max(0, Math.abs(x) - width / 2 + 0.075)
    const edge =
      Math.sign(x) *
      (Math.min(Math.abs(x), width / 2 - 0.075) + 0.105 * Math.tanh(fold * 11))
    const wrinkle =
      0.008 * Math.sin(24 * x + 4 * z) +
      0.005 * Math.cos(51 * x - 9 * z) +
      0.014 * Math.sin(10 * x - 3 * z)
    const drape = Math.max(0, z - 1.02)
    p.setXYZ(
      i,
      edge + wrinkle * fold,
      y +
        wrinkle +
        0.022 * Math.exp(-v * 20) -
        Math.pow(fold, 1.26) -
        drape * 0.78,
      Math.min(z, 1.02) + 0.09 * Math.tanh(10 * drape) + wrinkle * 0.44,
    )
    uv.setXY(i, u * width, v * (end - start))
  }
  geo.computeVertexNormals()
  const cloth = material.clone()
  cloth.side = THREE.DoubleSide
  group.add(new THREE.Mesh(geo, cloth))
}

function stillLife(group: THREE.Group, y: number) {
  const ceramic = new THREE.MeshStandardMaterial({
    color: '#9f6949',
    roughness: 0.4,
  })
  const profile = [
    [0, 0],
    [0.08, 0],
    [0.103, 0.072],
    [0.099, 0.124],
    [0.043, 0.177],
    [0.037, 0.25],
    [0.029, 0.25],
    [0.03, 0.19],
    [0, 0.14],
  ]
  const vase = new THREE.Mesh(
    new THREE.LatheGeometry(
      profile.map((p) => new THREE.Vector2(...p)),
      36,
    ),
    ceramic,
  )
  vase.position.set(-0.31, y, 0.02)
  group.add(vase)
  const green = new THREE.MeshStandardMaterial({ color: '#435239' })
  const flower = new THREE.MeshStandardMaterial({ color: '#f2dfc2' })
  for (let i = -2; i <= 2; i++) {
    const stalk = new THREE.Group()
    stalk.position.set(-0.31, y + 0.21, 0.02)
    stalk.rotation.set(Math.sin(i * 4) * 0.37, 0, i * 0.28)
    group.add(stalk)
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.002, 0.003, 0.27, 6),
      green,
    )
    stem.position.y = 0.135
    stalk.add(stem)
    for (let j = 0; j < 6; j++) {
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(1, 10, 6),
        j === 5 ? flower : green,
      )
      leaf.scale.set(0.022, 0.045, 0.009)
      leaf.position.set(j % 2 ? 0.021 : -0.021, 0.09 + j * 0.036, 0)
      leaf.rotation.z = j % 2 ? -0.72 : 0.72
      stalk.add(leaf)
    }
  }
  for (let i = 0; i < 2; i++) {
    const cover = new THREE.MeshStandardMaterial({
      color: i ? '#e1bb87' : '#31453b',
    })
    const paper = new THREE.MeshStandardMaterial({ color: '#fff3df' })
    const book = new THREE.Group()
    book.position.set(0.23, y + 0.024 + 0.05 * i, 0)
    book.rotation.y = 0.31 * i
    group.add(book)
    block(book, paper, 0.284, 0.036, 0.189, 0, 0, 0)
    for (const side of [-1, 1])
      block(book, cover, 0.3, 0.006, 0.2, 0, side * 0.021, 0, 0.002)
    block(book, cover, 0.009, 0.04, 0.2, -0.145, 0, 0, 0.003)
  }
}

export function furnish(
  item: FurnitureItemData,
  finish: Finish,
  fabric: THREE.Texture,
  grain: THREE.Texture,
  assets?: HomeAssets,
) {
  let style = finish.style || initial(item)
  const detail = studioModels.get(item.name)
  if (detail && ['Standard', 'Wide', 'Compact'].includes(style)) {
    const mesh = assets?.studio(detail.file, finish)
    if (mesh) {
      mesh.scale.setScalar((detail.scale ?? 1) * (finish.size ?? 1))
      mesh.scale.x *= style === 'Wide' ? 1.25 : style === 'Compact' ? 0.74 : 1
      mesh.position.set(item.position?.[0] ?? 0, 0, item.position?.[2] ?? 0)
      mesh.rotation.y = item.rotation ?? 0
      return mesh
    }
  }
  if (
    detail &&
    (!finish.style || style === 'Original' || style === 'Standard')
  ) {
    style =
      item.name === 'Table'
        ? 'Coffee'
        : item.name === 'Bistro'
          ? 'Round'
          : item.name === 'Nightstand'
            ? 'Nightstand'
            : 'Standard'
  }
  const primary = finish.color
  const wood = markFinishRole(
    new THREE.MeshStandardMaterial({
      color: finish.accent || '#885835',
      map: grain,
    }),
    'accent',
  )
  const linen = markFinishRole(
    new THREE.MeshStandardMaterial({
      color: primary || '#657b73',
      map: fabric,
      bumpMap: fabric,
      bumpScale: 0.008,
    }),
    'color',
  )
  const ivory = markFinishRole(
    new THREE.MeshStandardMaterial({
      color: finish.accent || '#fff5e4',
      map: fabric,
    }),
    'accent',
  )
  const brass = new THREE.MeshStandardMaterial({
    color: '#c99a58',
    metalness: 0.78,
    roughness: 0.3,
  })
  let g = new THREE.Group()
  const box = (
    m: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    r = 0,
  ) => block(g, m, w, h, d, x, y, z, r)
  const bespoke = isAtelier(item.name)
  if (bespoke)
    g = atelier(item.name, finish, fabric, grain, assets?.maps.get('Stone'))
  else
    switch (item.category) {
      case 'bed': {
        const w = style === 'Single' ? 1.08 : style === 'Queen' ? 1.65 : 2
        box(wood, w - 0.2, 0.23, 1.83, 0, 0.13, 0, 0.05)
        box(linen, w + 0.11, 0.25, 2.12, 0, 0.32, 0, 0.065)
        for (let i = 0; i < 8; i++)
          box(
            linen,
            w / 8 - 0.004,
            1.19,
            0.16,
            ((i - 3.5) * w) / 8,
            0.61,
            -1.02,
            0.064,
          )
        // Piped bolster and brass inlay across the upholstered bed base.
        box(brass, w + 0.04, 0.012, 2.1, 0, 0.238, 0, 0.005)
        const bolster = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.105, w * 0.46, 8, 24),
          ivory,
        )
        bolster.rotation.z = Math.PI / 2
        bolster.position.set(0, 0.862, -0.258)
        g.add(bolster)
        for (const sign of [-1, 1]) {
          const cord = new THREE.Mesh(
            new THREE.TorusGeometry(0.106, 0.005, 8, 36),
            linen,
          )
          cord.rotation.y = Math.PI / 2
          cord.position.set(sign * w * 0.211, 0.862, -0.258)
          g.add(cord)
        }
        box(ivory, w, 0.29, 2, 0, 0.53, 0.045, 0.1)
        box(linen, w + 0.038, 0.149, 1.46, 0, 0.682, 0.343, 0.069)
        cover(g, linen, w, -0.39, 1.31, 0.774, 0.39)
        cover(g, ivory, w + 0.045, 0.45, 0.88, 0.822, 0.43)
        const pair = assets?.copy('pillow', ivory, ivory)
        if (pair) {
          pair.scale.set(w * 0.85, 1.12, 1)
          pair.position.set(0, 0.67, -0.75)
          g.add(pair)
          const accent = assets?.copy('pillow', linen, linen)
          if (accent) {
            accent.scale.set(w * 0.57, 0.78, 0.77)
            accent.position.set(0, 0.72, -0.46)
            g.add(accent)
          }
        }
        for (const s of [-1, 1]) {
          if (!pair && (w > 1.2 || s === 1))
            box(
              ivory,
              w > 1.2 ? w * 0.46 : 0.82,
              0.22,
              0.5,
              w > 1.2 ? s * w * 0.245 : 0,
              0.765,
              -0.63,
              0.109,
            ).rotation.x = 0.34
          if (style === 'Canopy') {
            for (const t of [-1, 1])
              box(wood, 0.055, 2.32, 0.055, (s * w) / 2, 1.16, t)
            box(wood, w, 0.06, 0.06, 0, 2.3, s)
            box(wood, 0.06, 0.06, 2, (s * w) / 2, 2.3, 0)
          }
        }
        break
      }
      case 'sofa': {
        const sofa = assets?.copy('sofa', linen)
        if (sofa) {
          const width =
            style === 'Loveseat' ? 1.84 : style === 'Sectional' ? 2.83 : 2.39
          sofa.scale.set(width / 1.81, 1.22, 1.22)
          g.add(sofa)
          if (style === 'Sectional') {
            box(linen, 0.82, 0.29, 0.88, width / 2 - 0.65, 0.24, 0.775, 0.088)
            box(linen, 0.84, 0.19, 0.88, width / 2 - 0.65, 0.41, 0.775, 0.09)
          }
          const ochre = ivory.clone()
          ochre.color.set(finish.accent || '#c07743')
          const cushions = assets?.copy('pillow', ivory, ochre)
          if (cushions) {
            cushions.position.set(-width * 0.19, 0.48, -0.17)
            cushions.scale.set(0.95, 0.93, 1)
            g.add(cushions)
          }
          if (cushions) {
            const second = cushions.clone()
            second.rotation.y = -0.33
            second.scale.set(0.75, 0.81, 0.84)
            second.position.set(width * 0.19, 0.48, -0.12)
            g.add(second)
          }
          break
        }
        g = createSofa3D(
          new THREE.Color(primary || '#677060').getHex(),
          style === 'Sectional',
        )
        if (style === 'Loveseat') g.scale.x = 0.72
        for (const s of [-1, 1]) {
          box(
            ivory,
            0.46,
            0.45,
            0.19,
            s * 0.76,
            0.79,
            0.01,
            0.094,
          ).rotation.set(-0.22, s * 0.35, s * 0.16)
          box(linen, 0.67, 0.58, 0.25, s * 0.34, 0.77, -0.18, 0.11).rotation.x =
            -0.15
        }
        break
      }
      case 'counter': {
        for (let i = -1; i <= 1; i++) {
          box(linen, 0.79, 0.84, 0.59, i * 0.8, 0.44, 0, 0.014)
          box(brass, 0.28, 0.018, 0.04, i * 0.8, 0.76, 0.31)
          box(wood, 0.79, 0.61, 0.34, i * 0.8, 1.91, -0.12, 0.014)
        }
        const stone = new THREE.MeshStandardMaterial({
          map: assets?.maps.get('Stone') || null,
          color: 0xfff7ec,
        })
        box(stone, 2.45, 0.062, 0.66, 0, 0.89, 0, 0.018)
        box(stone, 2.4, 0.705, 0.024, 0, 1.256, -0.28)
        const strip = new THREE.MeshStandardMaterial({
          color: 0xffdeb2,
          emissive: 0xffc187,
          emissiveIntensity: 1.5,
        })
        box(strip, 2.33, 0.017, 0.029, 0, 1.595, -0.008)
        const task = new THREE.PointLight(0xffd1a1, 0.48, 1.23, 1.65)
        task.position.set(0, 1.46, 0.03)
        g.add(task)
        const glass = new THREE.MeshPhysicalMaterial({
          color: 0x222626,
          roughness: 0.16,
          clearcoat: 0.4,
        })
        box(glass, 0.601, 0.54, 0.048, 0.8, 0.44, 0.311, 0.024)
        box(brass, 0.433, 0.028, 0.046, 0.8, 0.623, 0.338, 0.007)
        for (let i = 0; i < 2; i++)
          box(wood, 0.038, 0.58, 0.33, i * 2.41 - 1.205, 1.919, -0.12, 0.006)
        box(brass, 0.59, 0.013, 0.4, -0.65, 0.928, 0)
        box(wood, 0.48, 0.015, 0.32, -0.65, 0.937, 0)
        box(brass, 0.03, 0.31, 0.03, -0.65, 1.06, -0.21)
        box(brass, 0.03, 0.03, 0.22, -0.65, 1.2, -0.105)
        break
      }
      case 'plant': {
        const leaves = linen.clone()
        leaves.color.set(primary || '#fcffdf')
        const plant = assets?.copy('plant', leaves, ivory)
        if (plant) {
          const bounds = new THREE.Box3().setFromObject(plant)
          const scale = 1.2 / (bounds.max.y - bounds.min.y)
          plant.scale.setScalar(scale)
          plant.position.y = -bounds.min.y * scale
          g.add(plant)
          break
        }
        const pot = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.15, 0.4, 32),
          ivory,
        )
        pot.position.y = 0.2
        g.add(pot)
        linen.color.set(primary || '#476039')
        for (let i = 0; i < 26; i++) {
          const leaf = new THREE.Mesh(
            new THREE.SphereGeometry(1, 16, 12),
            linen,
          )
          leaf.scale.set(0.09, 0.38 + (i % 4) * 0.06, 0.032)
          leaf.rotation.order = 'YXZ'
          leaf.rotation.set(0.19 + i * 0.041, i * 2.4, 0)
          leaf.position.y = 0.38
          leaf.translateY(leaf.scale.y * 0.89)
          g.add(leaf)
        }
        break
      }
      case 'table':
        if (style === 'Coffee')
          g = createCoffeeTable3D(!/wood/i.test(item.name))
        else if (style === 'Vanity') g = createBathroomVanity3D()
        else if (style === 'Nightstand') {
          box(wood, 0.54, 0.51, 0.45, 0, 0.27, 0, 0.018)
          box(brass, 0.14, 0.025, 0.045, 0, 0.38, 0.23)
          const light = new THREE.MeshStandardMaterial({
            color: 0xfff3dc,
            emissive: 0xffcd82,
            emissiveIntensity: 0.7,
          })
          const globe = new THREE.Mesh(
            new THREE.SphereGeometry(0.135, 24, 18),
            light,
          )
          globe.position.y = 0.82
          g.add(globe)
          const glow = new THREE.PointLight(0xffbc74, 0.8, 2.6, 1.7)
          glow.position.set(0, 0.91, 0.02)
          g.add(glow)
          box(brass, 0.105, 0.17, 0.105, 0, 0.62, 0, 0.03)
        } else if (style === 'Round') {
          for (const [radius, h, y] of [
            [0.55, 0.06, 0.75],
            [0.08, 0.7, 0.36],
            [0.32, 0.03, 0.02],
          ]) {
            const m = new THREE.Mesh(
              new THREE.CylinderGeometry(radius, radius, h, 48),
              wood,
            )
            m.position.y = y
            g.add(m)
          }
        } else g = createDiningSet3D()
        break
      case 'tv':
        g = createTvConsole3D()
        break
      case 'wardrobe':
        g = createWardrobe3D()
        for (let i = -11; i <= 11; i++)
          box(wood, 0.022, 1.95, 0.018, i * 0.05, 1, 0.28)
        break
      case 'lamp':
        g = createFloorLamp3D()
        break
      case 'chair':
        g = createChair3D(/lounge/i.test(item.name) ? 0xa7553d : 0xad906c)
        break
      case 'bath':
        g = createBathtub3D()
        break
      case 'toilet':
        g = createToilet3D()
        break
      case 'shower':
        g = createShowerCubicle3D()
        break
      case 'desk':
        g = createDesk3D()
        break
      case 'rug':
        g = createRug3D(0xbba187)
        for (const side of [-1, 1]) {
          for (let i = 0; i < 32; i++)
            box(
              ivory,
              0.132,
              0.009,
              0.012,
              side * 1.328,
              0.012,
              (i - 15.5) * 0.055,
              0.004,
            )
          for (let i = 0; i < 3; i++)
            box(ivory, 0.015, 0.005, 1.77, side * (1.18 - i * 0.035), 0.022, 0)
        }
        break
    }
  const soft = ['sofa', 'chair', 'rug'].includes(item.category)
  const custom =
    bespoke || ['bed', 'sofa', 'plant', 'counter'].includes(item.category)
  let first: THREE.Material | undefined
  g.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return
    const m = obj.material
    first ||= m
    if (!custom && m === first && primary) m.color.set(primary)
    if (!custom && m !== first && finish.accent) m.color.set(finish.accent)
    if (!m.userData.finishRole && !custom)
      m.userData.finishRole = m === first ? 'color' : 'accent'
    if (
      custom &&
      item.category === 'sofa' &&
      m instanceof THREE.MeshStandardMaterial &&
      m.color.getHex() === new THREE.Color(primary || '#677060').getHex()
    )
      m.userData.finishRole = 'color'
    if (
      item.category === 'table' &&
      style === 'Coffee' &&
      m === first &&
      assets?.maps.has('Stone')
    )
      m.map = assets.maps.get('Stone')
    if (
      m instanceof THREE.MeshStandardMaterial &&
      !bespoke &&
      !m.map &&
      m.roughness >= 0.4
    ) {
      m.map = soft ? fabric : grain
    }
    if (obj.geometry.type === 'BoxGeometry') {
      const { width: w, height: h, depth: d } = obj.geometry.parameters
      obj.geometry = new RoundedBoxGeometry(
        w,
        h,
        d,
        2,
        soft ? Math.min(w, h, d) * 0.35 : 0.014,
      )
    }
  })
  if (style === 'Coffee') stillLife(g, 0.412)
  if (style === 'Dining') {
    stillLife(g, 0.782)
    const plate = new THREE.MeshStandardMaterial({
      color: '#fff1dc',
      roughness: 0.28,
    })
    for (const side of [-1, 1])
      for (const x of [-0.48, 0.48]) {
        const dish = new THREE.Mesh(
          new THREE.CylinderGeometry(0.139, 0.112, 0.019, 42),
          plate,
        )
        dish.position.set(x, 0.791, side * 0.294)
        g.add(dish)
        box(brass, 0.013, 0.007, 0.16, x + 0.174, 0.787, side * 0.303, 0.003)
        box(brass, 0.013, 0.007, 0.16, x - 0.174, 0.787, side * 0.303, 0.003)
      }
  }
  if (item.category === 'tv') {
    for (let i = -18; i <= 18; i++)
      box(wood, 0.037, 0.396, 0.024, i * 0.052, 0.247, 0.232, 0.007)
    for (const side of [-1, 1])
      box(brass, 0.16, 0.012, 0.03, side * 0.29, 0.34, 0.255, 0.004)
  }
  if (!bespoke && item.category === 'counter') {
    for (let i = 0; i < 4; i++) {
      const burner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.102, 0.102, 0.016, 32),
        brass,
      )
      burner.position.set(
        0.51 + (i % 2) * 0.29,
        0.931,
        -0.15 + Math.floor(i / 2) * 0.29,
      )
      g.add(burner)
    }
    for (let i = 0; i < 3; i++)
      box(brass, 0.016, 0.21, 0.035, 0.8 * i - 0.53, 1.8, 0.06, 0.004)
  }
  g.scale.x *= style === 'Wide' ? 1.25 : style === 'Compact' ? 0.74 : 1
  g.scale.multiplyScalar(finish.size || 1)
  g.position.set(item.position?.[0] || 0, 0, item.position?.[2] || 0)
  g.rotation.y = item.rotation || 0
  return g
}
