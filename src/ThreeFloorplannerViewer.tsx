import { hasAccent } from './studioModels'
import { defaultArt } from './gallery'
import { type DragEvent, useEffect, useRef, useState } from 'react'
import { studio, type Palette } from './interior'
import { CATALOG_ITEMS, type CatalogItemDef } from './catalogue'
import {
  initial,
  options,
  type Finish,
  type FurnitureItemData,
} from './furnish'
import './interior.css'
export type { FurnitureItemData } from './furnish'
import type { ThreeDFloorplannerBlueprint } from './geminiService'
interface Props {
  focus?: { id: string; index: number }
  blueprint?: ThreeDFloorplannerBlueprint | null
  plotDimensions?: string
  totalAreaSqFt?: number
  furnitureList?: FurnitureItemData[]
  onOpenFullCadStudio?: () => void
  onAddFurniture?: (item: FurnitureItemData) => void
  onDropFurniture?: (
    product: CatalogItemDef,
    roomIndex: number,
    finish: Finish,
    position: [number, number, number],
  ) => void
  onRemoveFurniture?: (id: string) => void
  onMoveFurniture?: (
    id: string,
    newPos: [number, number, number],
    newRot?: number,
  ) => void
  palette?: Palette
  onPalette?: (value: Palette, commit?: boolean) => void
  onPaletteCommit?: () => void
  readOnly?:boolean
  walk?: boolean
}

const empty: FurnitureItemData[] = []
function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function colorOnlyPaletteChanges(
  previous: Palette,
  next: Palette,
): string[] | null {
  const changed: string[] = []
  for (const id of new Set([...Object.keys(previous), ...Object.keys(next)])) {
    const before = previous[id]
    const after = next[id]
    if (before && !after) return null
    if (before?.style !== after?.style || before?.size !== after?.size)
      return null
    if (!before && after && (after.style || after.size)) return null
    const colorChanged = before?.color !== after?.color
    const accentChanged = before?.accent !== after?.accent
    if ((colorChanged && !after?.color) || (accentChanged && !after?.accent))
      return null
    if (colorChanged || accentChanged) changed.push(id)
  }
  return changed
}

export default function ThreeFloorplannerViewer({
  focus,
  blueprint: bp,
  furnitureList = empty,
  onOpenFullCadStudio,
  onDropFurniture,
  onMoveFurniture,
  onRemoveFurniture,
  palette,
  onPalette,
  onPaletteCommit,
  walk,readOnly=false,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<ReturnType<typeof studio> | null>(null)
  const rendered = useRef<{
    blueprint: typeof bp
    furnitureList: FurnitureItemData[]
    palette: Palette
  } | null>(null)
  const [preview, setPreview] = useState<Palette>({})
  const finishes = palette || preview
  const [id, select] = useState('')
  const [error, setError] = useState(false)
  const [room, setRoom] = useState(walk && bp?.rooms.length ? 0 : -1)
  const [immersive, setImmersive] = useState(false)
  const [detail, setDetail] = useState(false)
  const [percent, setPercent] = useState<number | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [dropMessage, setDropMessage] = useState('')
  const dropMessageTimer = useRef<number | null>(null)
  useEffect(
    () => () => {
      if (dropMessageTimer.current !== null)
        window.clearTimeout(dropMessageTimer.current)
    },
    [],
  )
  function showDropMessage(message: string) {
    setDropMessage(message)
    if (dropMessageTimer.current !== null)
      window.clearTimeout(dropMessageTimer.current)
    dropMessageTimer.current = window.setTimeout(() => {
      setDropMessage('')
      dropMessageTimer.current = null
    }, 2600)
  }
  function exportName(extension: string) {
    return (
      'Home-' +
      (bp?.rooms[room]?.name || 'Overview').replace(/[^a-z0-9]+/gi, '-') +
      '-' +
      (evening ? 'Dusk' : 'Day') +
      '.' +
      extension
    )
  }
  function exportVideoName(extension: string) {
    return 'Home-Full-Walkthrough-' + (evening ? 'Dusk' : 'Day') + '.' + extension
  }
  async function exportImage() {
    if (!engine.current || capturing) return
    setCapturing(true)
    setExportOpen(false)
    try {
      download(await engine.current.image(), exportName('jpg'))
    } catch (e) {
      window.alert(
        e instanceof Error ? e.message : 'Unable to export the image.',
      )
    } finally {
      setCapturing(false)
    }
  }
  async function exportVideo() {
    if (!engine.current || capturing) return
    setCapturing(true)
    setExportOpen(false)
    try {
      setPercent(0)
      const blob = await engine.current.video(setPercent)
      download(
        blob,
        exportVideoName(blob.type.includes('mp4') ? 'mp4' : 'webm'),
      )
    } catch (e) {
      window.alert(
        e instanceof Error ? e.message : 'Unable to export the video.',
      )
    } finally {
      setPercent(null)
      setCapturing(false)
    }
  }
  const [evening, setEvening] = useState(false)
  useEffect(() => {
    if (!bp || !canvas.current) return
    try {
      const instance = studio(canvas.current, bp, readOnly ? () => {} : select)
      engine.current = instance
      setDetail(instance.quality(detail))
      return () => {
        instance.dispose()
        engine.current = null
      }
    } catch (e) {
      console.error(e)
      setError(true)
    }
  }, [bp,readOnly])
  useEffect(() => {
    const previous = rendered.current
    if (
      previous &&
      previous.blueprint === bp &&
      previous.furnitureList === furnitureList &&
      previous.palette !== finishes
    ) {
      const changed = colorOnlyPaletteChanges(previous.palette, finishes)
      if (changed) {
        for (const key of changed)
          engine.current?.previewFinish(key, finishes[key] || {})
      } else engine.current?.rebuild(furnitureList, finishes)
    } else if (
      !previous ||
      previous.blueprint !== bp ||
      previous.furnitureList !== furnitureList
    ) {
      engine.current?.rebuild(furnitureList, finishes)
    }
    rendered.current = { blueprint: bp, furnitureList, palette: finishes }
  }, [bp, furnitureList, finishes])
  useEffect(() => engine.current?.view(room), [bp, room])
  useEffect(() => engine.current?.light(evening), [bp, evening])
  useEffect(() => {
    if (!focus) return
    setImmersive(false)
    select(focus.id)
    setRoom(focus.index)
  }, [focus])
  if (!bp) return <p>Import a floor plan to start the walkthrough.</p>
  if (error)
    return <p>3D requires WebGL 2. Enable hardware acceleration and reload.</p>
  const item = furnitureList.find((f) => f.id === id)
  const targets = [
    ...furnitureList.map((f) => ({
      id: f.id,
      name: f.name,
      styles: options(f),
    })),
    ...bp.rooms.flatMap((r, i) => [
      {
        id: 'floor' + i,
        name: r.name + ' · Floor',
        styles: ['Oak', 'Stone', 'Plain'],
      },
      {
        id: 'art' + i,
        name: r.name + ' · Wall art',
        styles: [
          defaultArt(r),
          ...['Landscape', 'Abstract', 'None'].filter(
            (style) => style !== defaultArt(r),
          ),
        ],
      },
      {
        id: 'light' + i,
        name: r.name + ' · Light',
        styles: ['Flush', 'Pendant', 'None'],
      },
      { id: 'ceiling' + i, name: r.name + ' · Ceiling', styles: [] },
    ]),
    ...bp.walls.map((_, i) => ({
      id: 'wall' + i,
      name: 'Wall ' + (i + 1),
      styles: ['Plaster', 'Timber'],
    })),
    ...(bp.doors || []).map((_, i) => ({
      id: 'door' + i,
      name: 'Door ' + (i + 1),
      styles: ['Open', 'Closed', 'Passage'],
    })),
    ...(bp.windows || []).flatMap((_, i) => [
      {
        id: 'window' + i,
        name: 'Window ' + (i + 1),
        styles: ['Casement', 'Picture', 'Grid'],
      },
      {
        id: 'curtain' + i,
        name: 'Curtains ' + (i + 1),
        styles: ['Parted', 'Drawn', 'None'],
      },
    ]),
  ]
  const target = targets.find((t) => t.id === id)
  const finish = finishes[id] || {}
  function publishPalette(next: Palette, commit = false) {
    if (onPalette) onPalette(next, commit)
    else setPreview(next)
    if (commit) onPaletteCommit?.()
  }
  function change(patch: Finish, commit = false) {
    const nextFinish = { ...finish, ...patch }
    const next = { ...finishes, [id]: nextFinish }
    if (
      Object.keys(patch).every((key) => key === 'color' || key === 'accent')
    ) {
      engine.current?.previewFinish(id, nextFinish)
      rendered.current = { blueprint: bp, furnitureList, palette: next }
    }
    publishPalette(next, commit)
  }
  function move(dx: number, dz: number, angle = 0) {
    if (!item?.position) return
    const [x, y, z] = item.position
    onMoveFurniture?.(id, [x + dx, y, z + dz], (item.rotation || 0) + angle)
  }
  function finishFromDrop(raw: string): Finish | null {
    if (!raw) return {}
    let value: unknown
    try {
      value = JSON.parse(raw)
    } catch {
      return null
    }
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return null
    const data = value as Record<string, unknown>
    for (const [key, entry] of Object.entries(data)) {
      if (
        (key === 'color' || key === 'accent' || key === 'style') &&
        typeof entry === 'string'
      )
        continue
      if (key === 'size' && typeof entry === 'number' && Number.isFinite(entry))
        continue
      return null
    }
    return {
      color: typeof data.color === 'string' ? data.color : undefined,
      accent: typeof data.accent === 'string' ? data.accent : undefined,
      style: typeof data.style === 'string' ? data.style : undefined,
      size: typeof data.size === 'number' ? data.size : undefined,
    }
  }
  function dropProduct(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragActive(false)
    const name =
      event.dataTransfer.getData('application/x-smartestate-product') ||
      event.dataTransfer.getData('text/plain')
    const product = CATALOG_ITEMS.find((entry) => entry.name === name)
    if (!product) {
      showDropMessage('Choose a furniture card from the catalogue.')
      return
    }
    const finish = finishFromDrop(
      event.dataTransfer.getData('application/x-smartestate-finish'),
    )
    if (!finish) {
      showDropMessage('Could not read the dragged furniture finish.')
      return
    }
    const rect = canvas.current?.getBoundingClientRect()
    if (!rect || !onDropFurniture) {
      showDropMessage('Furniture placement is unavailable here.')
      return
    }
    const drop = engine.current?.dropPosition(
      event.clientX,
      event.clientY,
      rect,
    )
    if (!drop) {
      showDropMessage('Drop the furniture on clear floor inside a room.')
      return
    }
    onDropFurniture(product, drop.roomIndex, finish, drop.position)
    showDropMessage(
      product.name +
        ' added to ' +
        (bp?.rooms[drop.roomIndex]?.name || 'the home'),
    )
  }
  return (
    <div
      className={[
        'home3d',
        immersive ? 'immersive' : '',
        dragActive ? 'drop-active' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onDragOver={(event) => {
        if (
          !event.dataTransfer.types.includes(
            'application/x-smartestate-product',
          )
        )
          return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDragActive(true)
        if (dropMessage) {
          setDropMessage('')
          if (dropMessageTimer.current !== null)
            window.clearTimeout(dropMessageTimer.current)
          dropMessageTimer.current = null
        }
      }}
      onDragLeave={(event) => {
        const related = event.relatedTarget
        if (related instanceof Node && event.currentTarget.contains(related))
          return
        setDragActive(false)
      }}
      onDrop={readOnly?undefined:dropProduct}
    >
      {immersive && (
        <button
          className="show-home-controls"
          onClick={() => setImmersive(false)}
        >
          Show controls
        </button>
      )}
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="3D home. Drag to look up, down, and around. Select a room to walk."
      />
      <span className="layout-loading" role="status">Preparing your 3D home…</span>
      <div className="home3d-bar">
          <select
            aria-label="Viewpoint"
            value={room}
            onChange={(e) => {
              select('')
              setRoom(+e.target.value)
            }}
          >
            <option value={-1}>Entire home</option>
            {bp.rooms.map((r, i) => (
              <option key={i} value={i}>
                Walk · {r.name}
              </option>
            ))}
          </select>
          {!readOnly && <select
            aria-label="Customize"
            value={target ? id : ''}
            onChange={(e) => {
              const selected = e.target.value
              const object = furnitureList.find((f) => f.id === selected)
              const index = bp.rooms.findIndex(
                (r) => r.name === object?.roomType,
              )
              if (room >= 0 && index >= 0 && room !== index) setRoom(index)
              select(selected)
            }}
          >
            <option value="">Customize</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>}
          <button onClick={() => setEvening(!evening)}>
            {evening ? 'Daylight' : 'Dusk'}
          </button>
          <button onClick={() => engine.current?.view(room)}>Recenter</button>
          <button
            aria-pressed={detail}
            title="Ambient occlusion when stationary"
            onClick={() => setDetail(engine.current?.quality(!detail) ?? false)}
          >
            {detail ? 'High detail' : 'Standard'}
          </button>
          <button
            onClick={() => {
              select('')
              setImmersive(true)
            }}
          >
            Hide controls
          </button>
          <button
            onClick={(e) => {
              if (document.fullscreenElement) void document.exitFullscreen()
              else
                void e.currentTarget.closest('.home3d')?.requestFullscreen?.()
            }}
          >
            ⛶ Full
          </button>
          <div className="export-control">
            <button
              className="export-home"
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              disabled={capturing}
              onClick={() => setExportOpen(!exportOpen)}
            >
              {percent !== null
                ? 'Exporting ' + percent + '%'
                : capturing ? 'Exporting…' : 'Export'}
            </button>
            {exportOpen && (
              <div className="export-menu" role="menu" aria-label="Export home">
                <button role="menuitem" onClick={exportImage}>
                  Download image
                  <small>JPG · 1920 × 1080</small>
                </button>
                <button role="menuitem" onClick={exportVideo}>
                  Download video
                  <small>1080p · 30 fps · 8–10 seconds per room</small>
                </button>
              </div>
            )}
          </div>
          {onOpenFullCadStudio && (
            <button onClick={onOpenFullCadStudio}>Open studio</button>
          )}
      </div>
      {target && (
        <div className="home3d-panel">
          <div>
            <strong>{target.name}</strong>
            <button aria-label="Close inspector" onClick={() => select('')}>
              ×
            </button>
          </div>
          {!!target.styles.length && (
            <label>
              Type
              <select
                aria-label="Type"
                value={
                  finish.style || (item ? initial(item) : target.styles[0])
                }
                onChange={(e) => change({ style: e.target.value }, true)}
              >
                {target.styles.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Colour
            <input
              type="color"
              value={finish.color || '#d2b99f'}
              onInput={(e) => change({ color: e.currentTarget.value })}
              onBlur={onPaletteCommit}
            />
          </label>
          <div>
            {[
              '#f7efe3',
              '#c19668',
              '#a75940',
              '#505f52',
              '#344c65',
              '#322725',
            ].map((color) => (
              <button
                key={color}
                aria-label={color}
                style={{
                  background: color,
                  width: 26,
                  height: 26,
                  border: '1px solid #ffffff50',
                }}
                onClick={() => change({ color }, true)}
              />
            ))}
          </div>
          {item && (
            <>
              {hasAccent(item.name, finish.style) && (
                <label>
                  Accent
                  <input
                    type="color"
                    value={finish.accent || '#fff5e4'}
                    onInput={(e) => change({ accent: e.currentTarget.value })}
                    onBlur={onPaletteCommit}
                  />
                </label>
              )}
              <label>
                Size
                <input
                  aria-label="Size"
                  type="range"
                  min=".5"
                  max="1.6"
                  step=".05"
                  value={finish.size || 1}
                  onChange={(e) => change({ size: +e.target.value })}
                  onPointerUp={onPaletteCommit}
                  onBlur={onPaletteCommit}
                />
              </label>
              <div>
                {[
                  [0, -1],
                  [0, 1],
                  [-1, 0],
                  [1, 0],
                ].map(([x, z], i) => (
                  <button key={i} onClick={() => move(x * 0.2, z * 0.2)}>
                    {['↑', '↓', '←', '→'][i]}
                  </button>
                ))}
                <button onClick={() => move(0, 0, Math.PI / 8)}>Rotate</button>
              </div>
            </>
          )}
          <div>
            <button
              onClick={() => {
                const next = { ...finishes }
                delete next[id]
                publishPalette(next, true)
              }}
            >
              Reset finish
            </button>
            {item && onRemoveFurniture && (
              <button
                onClick={() => {
                  onRemoveFurniture(id)
                  select('')
                }}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}
      {room >= 0 && (
        <div className="home3d-pad">
          {['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((k, i) => (
            <button
              key={k}
              aria-label={k}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                engine.current?.key(k, true)
              }}
              onPointerCancel={() => engine.current?.key(k, false)}
              onLostPointerCapture={() => engine.current?.key(k, false)}
              onPointerUp={() => engine.current?.key(k, false)}
            >
              {['↑', '←', '↓', '→'][i]}
            </button>
          ))}
        </div>
      )}
      {dropMessage && (
        <span className="home3d-drop-status" role="status">
          {dropMessage}
        </span>
      )}
      {!target && (
        <span className="home3d-tip">
          {room < 0
            ? 'Drag to orbit · Scroll or pinch to zoom · Select a room to walk'
            : 'WASD to walk · Drag to look up, down, and around · Tap to edit'}
        </span>
      )}
    </div>
  )
}
