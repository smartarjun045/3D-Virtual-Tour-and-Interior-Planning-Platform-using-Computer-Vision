import { currentToken } from './workspace'
import type { ThreeDFloorplannerBlueprint } from './geminiService'
import { API_BASE_URL, apiUrl } from './api'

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
  longestDimension?: number,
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
    scale = (longestDimension || 20) / span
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

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isPoint = (value: unknown): value is [number, number] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate))

function validate(value: unknown): ThreeDFloorplannerBlueprint {
  const isWall = (wall: unknown): wall is ThreeDFloorplannerBlueprint['walls'][number] =>
    isRecord(wall) &&
    isPoint(wall.start) &&
    isPoint(wall.end) &&
    (wall.thickness === undefined ||
      (typeof wall.thickness === 'number' &&
        Number.isFinite(wall.thickness) &&
        wall.thickness > 0))
  const isRoom = (room: unknown): room is ThreeDFloorplannerBlueprint['rooms'][number] =>
    isRecord(room) &&
    typeof room.name === 'string' &&
    Array.isArray(room.polygon) &&
    room.polygon.length >= 3 &&
    room.polygon.every(isPoint)
  const isOpening = (opening: unknown): opening is ThreeDFloorplannerBlueprint['doors'][number] =>
    isRecord(opening) &&
    isPoint(opening.position) &&
    (opening.width === undefined ||
      (typeof opening.width === 'number' &&
        Number.isFinite(opening.width) &&
        opening.width > 0))

  if (
    !isRecord(value) ||
    !Array.isArray(value.walls) ||
    value.walls.length === 0 ||
    !value.walls.every(isWall) ||
    !Array.isArray(value.rooms) ||
    value.rooms.length === 0 ||
    !value.rooms.every(isRoom) ||
    (value.doors !== undefined &&
      (!Array.isArray(value.doors) || !value.doors.every(isOpening))) ||
    (value.windows !== undefined &&
      (!Array.isArray(value.windows) || !value.windows.every(isOpening)))
  ) {
    throw new Error(
      'A complete floor plan needs walls and named room polygons with numeric coordinate pairs. Check your plan and retry.',
    )
  }
  return {
    plotDimensions:
      typeof value.plotDimensions === 'string' ? value.plotDimensions : undefined,
    totalAreaSqFt:
      typeof value.totalAreaSqFt === 'number' ? value.totalAreaSqFt : undefined,
    scale: typeof value.scale === 'number' ? value.scale : undefined,
    walls: value.walls,
    rooms: value.rooms,
    doors: value.doors ?? [],
    windows: value.windows ?? [],
    ai_provider: typeof value.ai_provider === 'string' ? value.ai_provider : undefined,
    ai_model: typeof value.ai_model === 'string' ? value.ai_model : undefined,
  }
}

/** Use a real local plan or recognition response; never invent a fallback layout. */
export async function recognizeFloorPlanWithAi(
  file: File,
  provider: 'auto' | 'gemini' | 'openai' | 'local' = 'auto',
  longestDimension?: number,
): Promise<AiRecognitionResult> {
  if (
    longestDimension !== undefined &&
    (!Number.isFinite(longestDimension) ||
      longestDimension <= 0 ||
      longestDimension > 1000)
  ) {
    throw new Error('Enter a longest plan dimension between 0 and 1000 metres.')
  }

  const local = /\.json$/i.test(file.name)
  let responseBlueprint: ThreeDFloorplannerBlueprint
  if (local) {
    responseBlueprint = validate(JSON.parse(await file.text()))
  } else {
    if (import.meta.env.MODE === 'github-pages' && !API_BASE_URL) {
      throw new Error(
        'Cloud recognition is not configured for this deployed site. Deploy the API and set the VITE_API_BASE_URL GitHub Actions variable.',
      )
    }
    const formData = new FormData()
    formData.append('file', file)
    formData.append('provider', provider)
    const response = await fetch(apiUrl('/api/floorplan/analyze'), {
      headers: { Authorization: 'Bearer ' + currentToken() },
      method: 'POST',
      body: formData,
    })
    const payload: unknown = await response.json().catch(() => null)
    if (!response.ok) {
      const detail =
        isRecord(payload) && typeof payload.detail === 'string'
          ? payload.detail
          : 'Floor-plan recognition failed. Please retry.'
      throw new Error(detail)
    }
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
    : normalizeForScene(responseBlueprint, longestDimension)
  const calibrated = local || longestDimension !== undefined
  const rooms = blueprint.rooms.map((room, index) => ({
    name: room.name || `Room ${index + 1}`,
    dimensions: local
      ? 'Metric plan'
      : calibrated
        ? 'User-calibrated scale'
        : 'Uncalibrated preview',
    areaSqFt: calibrated
      ? Math.round(
          room.areaSqFt || estimateArea(room.polygon) * 10.7639 || 0,
        )
      : 0,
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
    plotDimensions: local
      ? responseBlueprint.plotDimensions || `${width.toFixed(1)} × ${height.toFixed(1)} m`
      : longestDimension
        ? `Longest extent: ${longestDimension} m (user supplied)`
        : 'Scale unverified - preview only',
    totalAreaSqFt: calibrated
      ? responseBlueprint.totalAreaSqFt ||
        rooms.reduce((total, room) => total + room.areaSqFt, 0)
      : 0,
    aspectRatio: height ? Number((width / height).toFixed(2)) : 1,
    confidence: 0,
    aiProvider: providerName,
    aiModel: modelName,
    datasetBenchmark: 'Not yet evaluated',
    rooms,
    openings,
    fixtures: [],
    blueprintPlan: JSON.stringify(blueprint),
    usedLiveGeminiApi: providerName.toLowerCase().includes('gemini'),
    usedLiveOpenAiApi: providerName.toLowerCase().includes('openai'),
    rawBlueprint: blueprint,
  }
}
