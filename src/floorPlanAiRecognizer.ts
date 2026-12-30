import type { ThreeDFloorplannerBlueprint } from './geminiService'

export interface DetectedRoom {
  name: string
  dimensions: string
  areaSqFt: number
  confidence: number
  type:
    | 'living'
    | 'bedroom'
    | 'kitchen'
    | 'dining'
    | 'bathroom'
    | 'pooja'
    | 'store'
    | 'parking'
    | 'staircase'
    | 'ots'
}

export interface DetectedOpening {
  type: 'door' | 'window' | 'ots'
  room: string
  width: string
}

export interface AiRecognitionResult {
  planId: string
  title: string
  plotDimensions: string
  totalAreaSqFt: number
  aspectRatio: number
  confidence: number
  aiProvider: string
  aiModel: string
  datasetBenchmark: string
  rooms: DetectedRoom[]
  openings: DetectedOpening[]
  fixtures: string[]
  blueprintPlan: string
  usedLiveGeminiApi: boolean
  usedLiveOpenAiApi: boolean
  rawBlueprint: ThreeDFloorplannerBlueprint
}

const roomType = (name: string): DetectedRoom['type'] => {
  const value = name.toLowerCase()
  if (value.includes('bed')) return 'bedroom'
  if (value.includes('kitchen')) return 'kitchen'
  if (value.includes('dining')) return 'dining'
  if (value.includes('bath') || value.includes('toilet')) return 'bathroom'
  if (value.includes('pooja')) return 'pooja'
  if (value.includes('store')) return 'store'
  if (value.includes('park') || value.includes('garage')) return 'parking'
  if (value.includes('stair')) return 'staircase'
  if (value.includes('ots') || value.includes('shaft')) return 'ots'
  return 'living'
}

const estimateArea = (points: Array<[number, number]>) => {
  const open =
    points.length > 1 &&
    points[0][0] === points.at(-1)?.[0] &&
    points[0][1] === points.at(-1)?.[1]
      ? points.slice(0, -1)
      : points
  return Math.abs(
    open.reduce((total, point, index) => {
      const next = open[(index + 1) % open.length]
      return total + point[0] * next[1] - next[0] * point[1]
    }, 0) / 2,
  )
}

/** Convert image-space pixels into a centered, meter-sized Three.js plan. */
const normalizeForScene = (
  blueprint: ThreeDFloorplannerBlueprint,
): ThreeDFloorplannerBlueprint => {
  const points = [
    ...blueprint.walls.flatMap((wall) => [wall.start, wall.end]),
    ...blueprint.rooms.flatMap((room) => room.polygon),
  ]
  if (!points.length) return blueprint
  const xs = points.map((point) => point[0]),
    ys = points.map((point) => point[1])
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys)
  const span = Math.max(maxX - minX, maxY - minY, 1),
    scale = 20 / span
  const convert = ([x, y]: [number, number]): [number, number] => [
    (x - (minX + maxX) / 2) * scale,
    (y - (minY + maxY) / 2) * scale,
  ]
  return {
    ...blueprint,
    scale,
    walls: blueprint.walls.map((wall) => ({
      ...wall,
      start: convert(wall.start),
      end: convert(wall.end),
      thickness: wall.thickness || 0.15,
    })),
    rooms: blueprint.rooms.map((room) => ({
      ...room,
      polygon: room.polygon.map(convert),
    })),
    doors: (blueprint.doors || []).map((door) => ({
      ...door,
      position: convert(door.position),
    })),
    windows: (blueprint.windows || []).map((window) => ({
      ...window,
      position: convert(window.position),
    })),
  }
}

// Local plans use metres. Image recognition returns plan coordinates for normalization.
function validate(plan: ThreeDFloorplannerBlueprint) {
  const point = (p: unknown) =>
    Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)
  const dimension = (n?: number) => n == null || (Number.isFinite(n) && n > 0)
  if (
    !Array.isArray(plan?.walls) ||
    !plan.walls.length ||
    !Array.isArray(plan.rooms) ||
    !plan.rooms.length ||
    !plan.walls.every(
      (w) => point(w?.start) && point(w?.end) && dimension(w.thickness),
    ) ||
    !plan.rooms.every(
      (r) =>
        typeof r?.name === 'string' &&
        (!r.type || typeof r.type === 'string') &&
        Array.isArray(r.polygon) &&
        r.polygon.length >= 3 &&
        r.polygon.every(point),
    ) ||
    ![plan.windows ?? [], plan.doors ?? []].every(
      (arr) =>
        Array.isArray(arr) &&
        arr.every((o) => point(o?.position) && dimension(o.width)),
    )
  ) {
    throw new Error(
      'A complete floor plan needs walls and named room polygons with numeric coordinate pairs. Check your plan and retry.',
    )
  }
  return { ...plan, doors: plan.doors ?? [], windows: plan.windows ?? [] }
}

export async function recognizeFloorPlanWithAi(
  file: File,
  provider: 'auto' | 'gemini' | 'openai' = 'auto',
): Promise<AiRecognitionResult> {
  const local = /\.json$/i.test(file.name)
  let responseBlueprint: ThreeDFloorplannerBlueprint
  if (local) {
    responseBlueprint = validate(JSON.parse(await file.text()))
  } else {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('provider', provider)
    const response = await fetch('/api/floorplan/analyze', {
      method: 'POST',
      body: formData,
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok || !payload)
      throw new Error(
        typeof payload?.detail === 'string'
          ? payload.detail
          : 'Plan recognition unavailable. Start the recognition service or import a floor plan JSON in metres.',
      )
    responseBlueprint = validate(payload)
  }
  const providerName = local
    ? 'Local JSON'
    : responseBlueprint.ai_provider || 'Recognition service'
  const modelName = local
    ? 'Metric plan'
    : responseBlueprint.ai_model || 'Floor plan'
  const blueprint = local
    ? responseBlueprint
    : normalizeForScene(responseBlueprint)
  const rooms = blueprint.rooms.map((room, index) => ({
    name: room.name || `Room ${index + 1}`,
    dimensions: 'Detected from floor plan',
    areaSqFt: Math.round(
      room.areaSqFt || estimateArea(room.polygon) * 10.7639 || 0,
    ),
    confidence: 0,
    type: (room.type as DetectedRoom['type']) || roomType(room.name || ''),
  }))

  const openings = [
    ...(responseBlueprint.doors || []).map((door) => ({
      type: 'door' as const,
      room: 'Detected door',
      width: `${door.width || 0.9}m`,
    })),
    ...(responseBlueprint.windows || []).map((window) => ({
      type: 'window' as const,
      room: 'Detected window',
      width: `${window.width || 1.2}m`,
    })),
  ]

  const points = blueprint.rooms.flatMap((room) => room.polygon)
  const xs = points.map((point) => point[0]),
    ys = points.map((point) => point[1])
  const width = xs.length ? Math.max(...xs) - Math.min(...xs) : 0
  const height = ys.length ? Math.max(...ys) - Math.min(...ys) : 0

  const cleanFileName = file.name
    ? file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ')
    : 'Imported Floor Plan'
  const displayTitle =
    cleanFileName.charAt(0).toUpperCase() + cleanFileName.slice(1)

  return {
    planId: `plan-ai-${Date.now()}`,
    title: displayTitle || 'Imported Floor Plan',
    plotDimensions:
      responseBlueprint.plotDimensions ||
      `${width.toFixed(1)} × ${height.toFixed(1)} m`,
    totalAreaSqFt:
      responseBlueprint.totalAreaSqFt ||
      rooms.reduce((total, room) => total + room.areaSqFt, 0),
    aspectRatio: height ? Number((width / height).toFixed(2)) : 1,
    confidence: 0,
    aiProvider: providerName,
    aiModel: modelName,
    datasetBenchmark: '3D CAD Vector Model',
    rooms,
    openings,
    fixtures: [],
    blueprintPlan: JSON.stringify(blueprint),
    usedLiveGeminiApi: providerName.toLowerCase().includes('gemini'),
    usedLiveOpenAiApi: providerName.toLowerCase().includes('openai'),
    rawBlueprint: blueprint,
  }
}
