import {privateLayout,remember,flush} from './workspace'
import type {Layout} from './types'
import { Collection, schemes, finishFor, type Scheme } from './Collection'
import type { Finish } from './furnish'
import type { Palette } from './interior'
import { useEffect, useRef, useState, useMemo } from 'react'
import ThreeFloorplannerViewer, {
  FurnitureItemData,
} from './ThreeFloorplannerViewer'
import type { ThreeDFloorplannerBlueprint } from './geminiService'

const DEFAULT_HOME1: ThreeDFloorplannerBlueprint = {
  plotDimensions: '30\' 0" × 50\' 0"',
  totalAreaSqFt: 1450,
  scale: 1.0,
  walls: [
    { start: [-6, -9], end: [6, -9], thickness: 0.22 },
    { start: [6, -9], end: [6, 9], thickness: 0.22 },
    { start: [6, 9], end: [-6, 9], thickness: 0.22 },
    { start: [-6, 9], end: [-6, -9], thickness: 0.22 },
    { start: [-6, -2], end: [6, -2], thickness: 0.16 },
    { start: [1, -2], end: [1, 4], thickness: 0.16 },
    { start: [1, 4], end: [6, 4], thickness: 0.16 },
    { start: [-6, 4], end: [1, 4], thickness: 0.16 },
    { start: [-1, 4], end: [-1, 9], thickness: 0.16 },
  ],
  rooms: [
    {
      name: 'Living Hall & Foyer',
      type: 'living',
      areaSqFt: 380,
      polygon: [
        [-5.8, -8.8],
        [5.8, -8.8],
        [5.8, -2.2],
        [0.8, -2.2],
        [0.8, -2],
        [-5.8, -2],
      ],
    },
    {
      name: 'Chef Kitchen & Dining',
      type: 'kitchen',
      areaSqFt: 260,
      polygon: [
        [-5.8, -1.8],
        [0.8, -1.8],
        [0.8, 3.8],
        [-5.8, 3.8],
      ],
    },
    {
      name: 'Master Suite Bedroom',
      type: 'bedroom',
      areaSqFt: 320,
      polygon: [
        [1.2, -1.8],
        [5.8, -1.8],
        [5.8, 3.8],
        [1.2, 3.8],
      ],
    },
    {
      name: 'Guest Bedroom',
      type: 'bedroom',
      areaSqFt: 240,
      polygon: [
        [-0.8, 4.2],
        [5.8, 4.2],
        [5.8, 8.8],
        [-0.8, 8.8],
      ],
    },
    {
      name: 'Bath & Powder Room',
      type: 'bathroom',
      areaSqFt: 90,
      polygon: [
        [-5.8, 4.2],
        [-1.2, 4.2],
        [-1.2, 8.8],
        [-5.8, 8.8],
      ],
    },
  ],
  doors: [
    { position: [-4.88, -9], width: 1.2, type: 'door' },
    { position: [-2, -2], width: 0.9, type: 'door' },
    { position: [1, 1], width: 0.9, type: 'door' },
    // Bath entrance on the guest-bedroom partition. Keep the kitchen wall solid.
    { position: [-1, 5.6], width: 1, type: 'door' },
    { position: [1.72, 4], width: 0.9, type: 'door' },
  ],
  windows: [
    { position: [3, -9], width: 1.6, type: 'window' },
    { position: [-3, -9], width: 1.6, type: 'window' },
    { position: [6, 1], width: 1.6, type: 'window' },
    { position: [6, 6], width: 1.4, type: 'window' },
    { position: [-6, 1], width: 1.4, type: 'window' },
  ],
}

const DEFAULT_HOME2: ThreeDFloorplannerBlueprint = {
  plotDimensions: '40\' 0" × 60\' 0"',
  totalAreaSqFt: 2380,
  scale: 1.0,
  walls: [
    { start: [-8, -11], end: [8, -11], thickness: 0.25 },
    { start: [8, -11], end: [8, 11], thickness: 0.25 },
    { start: [8, 11], end: [-8, 11], thickness: 0.25 },
    { start: [-8, 11], end: [-8, -11], thickness: 0.25 },
    { start: [-8, -1], end: [8, -1], thickness: 0.18 },
    { start: [2, -1], end: [2, 5], thickness: 0.18 },
    { start: [2, 5], end: [8, 5], thickness: 0.18 },
    { start: [-8, 5], end: [2, 5], thickness: 0.18 },
    { start: [-2, 5], end: [-2, 11], thickness: 0.18 },
  ],
  rooms: [
    {
      name: 'Grand Living & Lounge',
      type: 'living',
      areaSqFt: 620,
      polygon: [
        [-7.8, -10.8],
        [7.8, -10.8],
        [7.8, -1.2],
        [1.8, -1.2],
        [1.8, -1],
        [-7.8, -1],
      ],
    },
    {
      name: 'Modern Island Kitchen',
      type: 'kitchen',
      areaSqFt: 380,
      polygon: [
        [-7.8, -0.8],
        [1.8, -0.8],
        [1.8, 4.8],
        [-7.8, 4.8],
      ],
    },
    {
      name: 'Primary Suite 1',
      type: 'bedroom',
      areaSqFt: 450,
      polygon: [
        [2.2, -0.8],
        [7.8, -0.8],
        [7.8, 4.8],
        [2.2, 4.8],
      ],
    },
    {
      name: 'Guest Bedroom 2',
      type: 'bedroom',
      areaSqFt: 340,
      polygon: [
        [-1.8, 5.2],
        [7.8, 5.2],
        [7.8, 10.8],
        [-1.8, 10.8],
      ],
    },
    {
      name: 'Spa Bathroom Suite',
      type: 'bathroom',
      areaSqFt: 180,
      polygon: [
        [-7.8, 5.2],
        [-2.2, 5.2],
        [-2.2, 10.8],
        [-7.8, 10.8],
      ],
    },
  ],
  doors: [
    { position: [-6.88, -11], width: 1.3, type: 'door' },
    { position: [-2, -1], width: 1.0, type: 'door' },
    { position: [-4, 5], width: 1, type: 'door' },
    { position: [3.12, 5], width: 1, type: 'door' },
    { position: [2, 2], width: 0.9, type: 'door' },
  ],
  windows: [
    { position: [4, -11], width: 1.8, type: 'window' },
    { position: [-4, -11], width: 1.8, type: 'window' },
    { position: [8, 2], width: 1.8, type: 'window' },
  ],
}

const DEFAULT_HOME3: ThreeDFloorplannerBlueprint = {
  plotDimensions: '25\' 0" × 50\' 0"',
  totalAreaSqFt: 1280,
  scale: 1.0,
  walls: [
    { start: [-5, -10], end: [5, -10], thickness: 0.22 },
    { start: [5, -10], end: [5, 10], thickness: 0.22 },
    { start: [5, 10], end: [-5, 10], thickness: 0.22 },
    { start: [-5, 10], end: [-5, -10], thickness: 0.22 },
    { start: [-5, -2], end: [5, -2], thickness: 0.16 },
    { start: [1, -2], end: [1, 4], thickness: 0.16 },
    { start: [-5, 4], end: [5, 4], thickness: 0.16 },
    { start: [-2, 4], end: [-2, 10], thickness: 0.16 },
  ],
  rooms: [
    {
      name: 'Central Living & Dining',
      type: 'living',
      areaSqFt: 350,
      polygon: [
        [-4.8, -9.8],
        [4.8, -9.8],
        [4.8, -2.2],
        [0.8, -2.2],
        [-4.8, -2.2],
      ],
    },
    {
      name: 'Kitchen & Breakfast Counter',
      type: 'kitchen',
      areaSqFt: 220,
      polygon: [
        [-4.8, -1.8],
        [0.8, -1.8],
        [0.8, 3.8],
        [-4.8, 3.8],
      ],
    },
    {
      name: 'Bathroom',
      type: 'bathroom',
      polygon: [
        [-4.8, 4.2],
        [-2.2, 4.2],
        [-2.2, 9.8],
        [-4.8, 9.8],
      ],
    },
    {
      name: 'Guest Bedroom',
      type: 'bedroom',
      polygon: [
        [-1.8, 4.2],
        [4.8, 4.2],
        [4.8, 9.8],
        [-1.8, 9.8],
      ],
    },
    {
      name: 'Bedroom Suite',
      type: 'bedroom',
      areaSqFt: 280,
      polygon: [
        [1.2, -1.8],
        [4.8, -1.8],
        [4.8, 3.8],
        [1.2, 3.8],
      ],
    },
  ],
  doors: [
    { position: [-3.88, -10], width: 1.1, type: 'door' },
    { position: [-3.5, 4], width: 1, type: 'door' },
    { position: [1.75, 4], width: 1, type: 'door' },
    { position: [-1.5, -2], width: 0.9, type: 'door' },
    { position: [1, 1], width: 0.9, type: 'door' },
  ],
  windows: [
    { position: [3, -10], width: 1.4, type: 'window' },
    { position: [-3, -10], width: 1.4, type: 'window' },
  ],
}

import { CATALOG_ITEMS, type CatalogItemDef } from './catalogue'
export { CATALOG_ITEMS, type CatalogItemDef } from './catalogue'

function getTargetRoomCoordinates(
  blueprint: ThreeDFloorplannerBlueprint,
  targetType: string,
  category: string,
  indexOffset: number,
): { pos: [number, number, number]; rot: number; roomName: string } {
  const targetLower = targetType.toLowerCase()

  let match = blueprint.rooms.find((r) => {
    const rName = (r.name || '').toLowerCase()
    const rType = (r.type || '').toLowerCase()
    if (targetLower.includes('guest'))
      return rName.includes('guest') || rType.includes('guest')
    if (targetLower.includes('bath') || targetLower.includes('powder'))
      return (
        rName.includes('bath') ||
        rType.includes('bath') ||
        rName.includes('powder')
      )
    if (targetLower.includes('kitchen') || targetLower.includes('dining'))
      return (
        rName.includes('kitchen') ||
        rName.includes('dining') ||
        rType.includes('kitchen') ||
        rType.includes('dining')
      )
    if (targetLower.includes('master'))
      return (
        rName.includes('master') ||
        rName.includes('primary') ||
        (!rName.includes('guest') &&
          (rType.includes('bed') || rName.includes('bed')))
      )
    if (targetLower.includes('bed'))
      return rType.includes('bed') || rName.includes('bed')
    if (targetLower.includes('living'))
      return (
        rType.includes('living') ||
        rName.includes('living') ||
        rName.includes('hall') ||
        rName.includes('lounge')
      )
    return rType.includes(targetLower) || rName.includes(targetLower)
  })

  if (!match && targetLower === 'guest')
    match = blueprint.rooms.filter((r) => /bed/i.test(r.name + ' ' + r.type))[1]
  if (!match) {
    match =
      blueprint.rooms.find(
        (r) =>
          (r.type || '').toLowerCase().includes(targetType) ||
          (r.name || '').toLowerCase().includes(targetType),
      ) || blueprint.rooms[0]
  }

  if (!match || !match.polygon || match.polygon.length < 3) {
    return { pos: [0, 0.05, 0], rot: 0, roomName: 'Living Room' }
  }

  const xs = match.polygon.map((p) => p[0])
  const ys = match.polygon.map((p) => p[1])
  const minX = Math.min(...xs),
    maxX = Math.max(...xs)
  const minY = Math.min(...ys),
    maxY = Math.max(...ys)
  const centerX = (minX + maxX) / 2
  const centerY = (minY + maxY) / 2
  const width = Math.max(maxX - minX, 1)
  const depth = Math.max(maxY - minY, 1)

  let posX = centerX
  let posZ = centerY
  let rot = 0

  if (category === 'bed') {
    posX = centerX
    posZ = minY + Math.min(1.18, depth / 2)
    if (targetType === 'guest') posX = maxX - 1.42
    rot = 0
  } else if (category === 'sofa') {
    posX = centerX
    posZ = centerY + Math.min(1.56, depth * 0.28)
    rot = Math.PI
  } else if (category === 'tv') {
    posX = centerX
    posZ = minY + 0.54
    rot = 0
  } else if (category === 'bath') {
    posX = minX + 0.8
    posZ = centerY
    rot = Math.PI / 2
  } else if (category === 'toilet') {
    posX = maxX - 0.6
    posZ = maxY - 0.6
    rot = Math.PI
  } else if (category === 'shower') {
    posX = minX + 0.7
    posZ = maxY - 0.7
    rot = 0
  } else if (category === 'desk') {
    posX = centerX
    posZ = minY + 0.8
    rot = 0
  } else if (category === 'table' && targetType.includes('living')) {
    posX = centerX
    posZ = centerY
    rot = 0
  } else if (category === 'table') {
    posX = centerX
    posZ = centerY
    rot = 0
  } else if (category === 'lamp') {
    posX = minX + 0.8
    posZ = maxY - 0.8
    rot = 0
  } else if (category === 'wardrobe') {
    posX = maxX - 0.46
    posZ = maxY - 0.82
    rot = -Math.PI / 2
  } else if (category === 'rug') {
    posX = centerX
    posZ = centerY + 0.15
    rot = 0
  } else if (category === 'chair') {
    posX = maxX - 0.9
    posZ = centerY + 0.3
    rot = -Math.PI / 4
  }

  if (category === 'counter') {
    posZ = minY + 0.42
    posX = minX + 1.26
  }
  if (category === 'plant') {
    posX = maxX - 0.65
    posZ = minY + 0.68
  }
  if (indexOffset > 0) {
    posX += (indexOffset % 2 === 0 ? 0.75 : -0.75) * Math.min(indexOffset, 2)
  }

  return { pos: [posX, 0.05, posZ], rot, roomName: match.name }
}

interface BlueprintEditorProps {
  startProduct?: number
  startWalk?: boolean
  initialPalette?: Palette
  initialLayout?:Layout|null
  reviewOnly?:boolean
  propertyId?: string
  room?: string
  plan?: string
  rawBlueprint?: ThreeDFloorplannerBlueprint
  onSave?: () => void
  initialAdvisorOpen?: boolean
}

export default function BlueprintEditor({
  startProduct,
  startWalk,
  initialPalette,
  propertyId,initialLayout,reviewOnly=false,
  room = 'entire',
  plan,
  rawBlueprint,
  onSave,
  initialAdvisorOpen = false,
}: BlueprintEditorProps) {
  const [activeTab, setActiveTab] = useState<'3d' | '2d'>('3d')
  const [panel, setPanel] = useState<
    'catalogue' | 'advisor' | 'inventory' | null
  >(initialAdvisorOpen ? 'advisor' : startProduct != null ? 'catalogue' : null)
  const [theme, setTheme] = useState<Scheme>('Scandinavian')
  const [chosen, setChosen] = useState('')
  const [focus, setFocus] = useState<{ id: string; index: number }>()
  const [firstProduct, setFirstProduct] = useState(startProduct)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  const parsedBlueprint: ThreeDFloorplannerBlueprint = useMemo(() => {
    if (rawBlueprint) return rawBlueprint
    if (plan && typeof plan === 'string') {
      const trimmed = plan.trim()
      if (trimmed.startsWith('{')) {
        try {
          const parsed = JSON.parse(trimmed)
          if (
            parsed &&
            Array.isArray(parsed.walls) &&
            Array.isArray(parsed.rooms)
          ) {
            return parsed
          }
        } catch {}
      }
      if (plan.includes('home2') || plan.includes('verde')) return DEFAULT_HOME2
      if (plan.includes('home3') || plan.includes('courtyard'))
        return DEFAULT_HOME3
    }
    return DEFAULT_HOME1
  }, [plan, rawBlueprint])

  const storageKey=propertyId || 'unsaved-import'
  const [saved]=useState(()=> (!reviewOnly && privateLayout(storageKey)) ||
    (initialLayout && Array.isArray(initialLayout.items) ? initialLayout : undefined))
  const [palette, setPalette] = useState<Palette>(
    saved?.palette || initialPalette || {},
  )
  const paletteEditing = useRef(false)
  const [furnitureList, setFurnitureList] = useState<FurnitureItemData[]>(
    () => {
      if (saved) return saved.items
      const list: FurnitureItemData[] = []
      const add = (
        target: string,
        category: FurnitureItemData['category'],
        name: string,
      ) => {
        const coords = getTargetRoomCoordinates(
          parsedBlueprint,
          target,
          category,
          0,
        )
        list.push({
          id: 'furn-' + target + '-' + category,
          name,
          category,
          roomType: coords.roomName,
          position: coords.pos,
          rotation: coords.rot,
        })
      }
      const rooms = parsedBlueprint.rooms.map((r) =>
        (r.name + ' ' + r.type).toLowerCase(),
      )
      if (rooms.some((r) => /living|hall|lounge/.test(r))) {
        add('living', 'sofa', 'Sectional lounge')
        add('living', 'tv', 'Media console')
        add('living', 'table', 'Coffee table')
        add('living', 'rug', 'Woven rug')
        add('living', 'lamp', 'Floor lamp')
        add('living', 'plant', 'Palm')
      }
      if (
        rooms.some((r) => /master|primary|bed/.test(r) && !r.includes('guest'))
      ) {
        add('master', 'bed', 'Primary bed')
        add('master', 'wardrobe', 'Wardrobe')
        if (!rawBlueprint && !plan?.trim().startsWith('{')) {
          const bed = list.find((f) => f.id === 'furn-master-bed')!
          const [x, , z] = bed.position!
          for (const sign of [-1, 1])
            list.push({
              id: 'bedside' + sign,
              category: 'table',
              name: sign < 0 ? 'Left nightstand' : 'Right nightstand',
              roomType: bed.roomType,
              position: [x + sign * 1.36, 0, z - 0.73],
            })
        }
      }
      if (
        rooms.some((r) => r.includes('guest')) ||
        rooms.filter((r) => r.includes('bed')).length > 1
      )
        add('guest', 'bed', 'Guest queen bed')
      if (rooms.some((r) => /bath|powder/.test(r))) {
        add('bathroom', 'bath', 'Freestanding bath')
        add('bathroom', 'toilet', 'Toilet')
      }
      if (rooms.some((r) => /kitchen|dining/.test(r))) {
        add('kitchen', 'table', 'Dining table')
        if (rooms.some((r) => r.includes('kitchen')))
          add('kitchen', 'counter', 'Kitchen cabinets')
      }
      return list
    },
  )
  const initial = useRef({items:furnitureList,palette})
  useEffect(()=>{
    if(reviewOnly)return
    const changed = initial.current.items!==furnitureList || initial.current.palette!==palette
    remember(storageKey,{items:furnitureList,palette},changed)
    initial.current={items:furnitureList,palette}
  },[storageKey,furnitureList,palette,reviewOnly])
  useEffect(()=>()=>{if(!reviewOnly)void flush(storageKey)},[storageKey,reviewOnly])
  const planBounds = useMemo(() => {
    const points = parsedBlueprint.walls
      .flatMap((w) => [w.start, w.end])
      .concat(parsedBlueprint.rooms.flatMap((r) => r.polygon))
    if (!points.length) return '-12 -14 24 28'
    const xs = points.map((p) => p[0]),
      zs = points.map((p) => p[1])
    const x = Math.min(...xs) - 1,
      z = Math.min(...zs) - 1
    return [x, z, Math.max(...xs) - x + 1, Math.max(...zs) - z + 1].join(' ')
  }, [parsedBlueprint])

  type Snapshot = { items: FurnitureItemData[]; colors: Palette; style: Scheme }
  const [past, setPast] = useState<Snapshot[]>([])
  const [future, setFuture] = useState<Snapshot[]>([])
  const snapshot = { items: furnitureList, colors: palette, style: theme }
  function checkpoint() {
    setPast((p) => [...p.slice(-39), snapshot])
    setFuture([])
  }
  function restore(back: boolean) {
    const from = back ? past : future
    const next = from.at(-1)
    if (!next) return
    if (back) {
      setPast(from.slice(0, -1))
      setFuture([...future, snapshot])
    } else {
      setFuture(from.slice(0, -1))
      setPast([...past, snapshot])
    }
    setFurnitureList(next.items)
    setPalette(next.colors)
    setTheme(next.style)
    setChosen('')
  }
  function notice(message: string) {
    setToastMessage(message)
    window.setTimeout(() => setToastMessage(null), 2600)
  }
  function open(id: string) {
    const item = furnitureList.find((f) => f.id === id)
    setFocus({
      id,
      index: parsedBlueprint.rooms.findIndex((r) => r.name === item?.roomType),
    })
    setChosen(id)
    setPanel(null)
    setActiveTab('3d')
  }
  function apply(style: Scheme) {
    checkpoint()
    const colors = { ...palette }
    for (const item of furnitureList)
      colors[item.id] = {
        ...colors[item.id],
        ...finishFor(style, item.category),
      }
    parsedBlueprint.walls.forEach((_, i) => {
      colors['wall' + i] = { ...colors['wall' + i], color: schemes[style][0] }
    })
    parsedBlueprint.rooms.forEach((_, i) => {
      colors['floor' + i] = {
        ...colors['floor' + i],
        style: style === 'Luxury' ? 'Stone' : 'Oak',
      }
    })
    setPalette(colors)
    setTheme(style)
    setPanel(null)
    setActiveTab('3d')
    notice(style + ' finishes applied · Undo to revert')
  }
  function place(
    product: CatalogItemDef,
    index: number,
    finish: Finish,
    droppedAt?: [number, number, number],
    keepCatalogue = false,
  ) {
    const dest = parsedBlueprint.rooms[index]
    if (!dest) return
    const id = 'furniture-' + Date.now()
    const coords = getTargetRoomCoordinates(
      { ...parsedBlueprint, rooms: [dest] },
      product.targetRoom,
      product.category,
      0,
    )
    const pos: [number, number, number] = droppedAt
      ? [droppedAt[0], coords.pos[1], droppedAt[2]]
      : [...coords.pos]
    const xs = dest.polygon.map((p) => p[0]),
      zs = dest.polygon.map((p) => p[1])
    const occupied = furnitureList.filter(
      (f) => f.category !== 'rug' && f.position,
    )
    function free(x: number, z: number) {
      return occupied.every(
        (f) => Math.hypot(f.position![0] - x, f.position![2] - z) > 1.2,
      )
    }
    if (product.category !== 'rug' && !free(pos[0], pos[2])) {
      const choices: [number, number][] = []
      for (let x = Math.min(...xs) + 0.8; x < Math.max(...xs) - 0.65; x += 0.45)
        for (
          let z = Math.min(...zs) + 0.8;
          z < Math.max(...zs) - 0.65;
          z += 0.45
        )
          if (free(x, z) && contains(x, z, dest.polygon)) choices.push([x, z])
      const distance = ([x, z]: number[]) => Math.hypot(x - pos[0], z - pos[2])
      const best = choices.sort((a, b) => distance(a) - distance(b))[0]
      if (best) {
        pos[0] = best[0]
        pos[2] = best[1]
      }
    }
    checkpoint()
    setFurnitureList([
      ...furnitureList,
      {
        id,
        name: product.name,
        category: product.category,
        roomType: dest.name,
        position: pos,
        rotation: coords.rot,
      },
    ])
    setPalette({ ...palette, [id]: finish })
    setChosen(id)
    setFocus({ id, index })
    setActiveTab('3d')
    if (!keepCatalogue) setPanel(null)
    notice(product.name + ' added to ' + dest.name)
  }
  function contains(x: number, z: number, points: [number, number][]) {
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [a, b] = points[i],
        [u, v] = points[j]
      if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a)
        inside = !inside
    }
    return inside
  }
  function move(
    id: string,
    position: [number, number, number],
    rotation?: number,
  ) {
    const dest = parsedBlueprint.rooms.find((r) =>
      contains(position[0], position[2], r.polygon),
    )
    checkpoint()
    setFurnitureList(
      furnitureList.map((f) =>
        f.id === id
          ? {
              ...f,
              position,
              roomType: dest?.name || f.roomType,
              rotation: rotation ?? f.rotation,
            }
          : f,
      ),
    )
    setChosen(id)
  }
  function remove(id: string) {
    checkpoint()
    setFurnitureList(furnitureList.filter((f) => f.id !== id))
    setChosen('')
  }
  const view = (
    <ThreeFloorplannerViewer
      readOnly={reviewOnly}
      walk={room === 'walk' || startWalk}
      focus={focus}
      blueprint={parsedBlueprint}
      furnitureList={furnitureList}
      palette={palette}
      onPalette={(colors, commit) => {
        if (!paletteEditing.current) {
          checkpoint()
          paletteEditing.current = true
        }
        setPalette(colors)
        if (commit) paletteEditing.current = false
      }}
      onPaletteCommit={() => {
        paletteEditing.current = false
      }}
      onMoveFurniture={move}
      onRemoveFurniture={remove}
      onDropFurniture={(product, index, finish, position) =>
        place(product, index, finish, position, true)
      }
    />
  )
  if (room === 'walk') return view
  const toggle = (tab: typeof panel) => {
    setFirstProduct(undefined)
    setPanel(panel === tab ? null : tab)
  }
  const selected = furnitureList.find((f) => f.id === chosen)
  return (
    <section className="design-desk">
      <div className="desk-tools">
        <button
          aria-pressed={activeTab === '3d'}
          onClick={() => setActiveTab('3d')}
        >
          3D tour
        </button>
        <button
          aria-pressed={activeTab === '2d'}
          onClick={() => {
            setActiveTab('2d')
            setPanel(null)
          }}
        >
          2D plan
        </button>
        <button
          aria-pressed={panel === 'catalogue'}
          onClick={() => toggle('catalogue')}
        >
          Catalogue
        </button>
        <button
          aria-pressed={panel === 'advisor'}
          onClick={() => toggle('advisor')}
        >
          Style advisor
        </button>
        <button
          aria-pressed={panel === 'inventory'}
          onClick={() => toggle('inventory')}
        >
          Items ({furnitureList.length})
        </button>
        <button disabled={!past.length} onClick={() => restore(true)}>
          ↶ Undo
        </button>
        <button disabled={!future.length} onClick={() => restore(false)}>
          ↷ Redo
        </button>
        {onSave && <button onClick={onSave}>Save design</button>}
      </div>
      <div className="desk-stage">
        <div className="desk-room">
          <div hidden={activeTab !== '3d'}>{view}</div>
          {activeTab === '2d' && (
            <div className="plan-surface">
              <label>
                Move an item
                <select
                  value={chosen}
                  onChange={(e) => setChosen(e.target.value)}
                >
                  <option value="">Choose an item</option>
                  {furnitureList.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} · {f.roomType}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                {selected
                  ? 'Tap inside a room to move ' + selected.name + '.'
                  : 'Choose a dot or item, then tap its new location.'}
              </small>
              <svg
                aria-label="Furniture plan"
                viewBox={planBounds}
                onClick={(e) => {
                  if (!selected) return
                  const matrix = e.currentTarget.getScreenCTM()
                  if (!matrix) return
                  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                    matrix.inverse(),
                  )
                  if (
                    parsedBlueprint.rooms.some((r) =>
                      contains(p.x, p.y, r.polygon),
                    )
                  )
                    move(selected.id, [p.x, 0, p.y])
                }}
              >
                {parsedBlueprint.rooms.map((r, i) => (
                  <g key={i}>
                    <polygon
                      points={r.polygon.map((p) => p.join(',')).join(' ')}
                      fill={i % 2 ? '#e3ebdf' : '#f0e5d3'}
                    />
                    <text
                      x={
                        r.polygon.reduce((a, p) => a + p[0], 0) /
                        r.polygon.length
                      }
                      y={
                        r.polygon.reduce((a, p) => a + p[1], 0) /
                          r.polygon.length -
                        0.45
                      }
                      textAnchor="middle"
                      fill="#243e36"
                      fontSize=".32"
                    >
                      {r.name}
                    </text>
                  </g>
                ))}
                {parsedBlueprint.walls.map((w, i) => (
                  <line
                    key={i}
                    x1={w.start[0]}
                    y1={w.start[1]}
                    x2={w.end[0]}
                    y2={w.end[1]}
                    stroke="#2a443c"
                    strokeWidth={w.thickness || 0.15}
                  />
                ))}
                {[
                  ...(parsedBlueprint.doors || []),
                  ...(parsedBlueprint.windows || []),
                ].map((o, i) => (
                  <circle
                    key={i}
                    cx={o.position[0]}
                    cy={o.position[1]}
                    r=".16"
                    fill="#fff"
                  />
                ))}
                {furnitureList.map(
                  (f) =>
                    f.position && (
                      <circle
                        key={f.id}
                        onClick={(e) => {
                          e.stopPropagation()
                          setChosen(f.id)
                        }}
                        cx={f.position[0]}
                        cy={f.position[2]}
                        r={chosen === f.id ? 0.29 : 0.19}
                        fill={chosen === f.id ? '#bf5b32' : '#326459'}
                      >
                        <title>{f.name}</title>
                      </circle>
                    ),
                )}
              </svg>
            </div>
          )}
          {toastMessage && (
            <span role="status" className="desk-note">
              {toastMessage}
            </span>
          )}
        </div>
        {(panel === 'catalogue' || panel === 'advisor') && (
          <Collection
            key={panel}
            initialProduct={firstProduct}
            list={CATALOG_ITEMS}
            mode={panel}
            rooms={parsedBlueprint.rooms}
            items={furnitureList}
            theme={theme}
            apply={apply}
            place={place}
            close={() => setPanel(null)}
          />
        )}
        {panel === 'inventory' && (
          <aside className="collection">
            <div className="coll-title">
              In this home<button onClick={() => setPanel(null)}>×</button>
            </div>
            {parsedBlueprint.rooms.map((r, i) => (
              <div key={i} className="inventory">
                <h4>{r.name}</h4>
                {furnitureList
                  .filter((f) => f.roomType === r.name)
                  .map((f) => (
                    <button key={f.id} onClick={() => open(f.id)}>
                      {f.name} →
                    </button>
                  ))}
              </div>
            ))}
            <button className="place" onClick={() => toggle('catalogue')}>
              Browse catalogue
            </button>
          </aside>
        )}
      </div>
    </section>
  )
}
