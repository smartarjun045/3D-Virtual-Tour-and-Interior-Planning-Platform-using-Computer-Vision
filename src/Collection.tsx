import { hasAccent, studioModels } from './studioModels'
import { modelCard, department } from './catalogue'
import { lazy, Suspense, useState } from 'react'
import type { CatalogItemDef } from './BlueprintEditor'
import type { FurnitureItemData, Finish } from './furnish'
import { initial, options } from './furnish'
import type { ThreeDFloorplannerBlueprint as Plan } from './geminiService'

const ProductView = lazy(() => import('./ProductView'))

export const schemes = {
  Scandinavian: ['#f5eee2', '#849790', '#c69863', '#ece4d3'],
  Japandi: ['#eee2d3', '#666d56', '#9a6240', '#ddc49d'],
  Modern: ['#dfdfdb', '#374c56', '#a26243', '#ded5c7'],
  Luxury: ['#ebe0cb', '#244b40', '#bb9450', '#d2b58b'],
}
export type Scheme = keyof typeof schemes
export function finishFor(theme: Scheme, category: string): Finish {
  const [, base, trim, soft] = schemes[theme]
  if (['bed', 'sofa', 'chair', 'counter'].includes(category))
    return { color: base, accent: soft }
  if (['wardrobe', 'desk', 'tv'].includes(category)) return { color: trim }
  if (category === 'rug') return { color: soft, accent: base }
  return {}
}
export function Collection({
  list,
  mode,
  rooms,
  items,
  theme,
  apply,
  close,
  place,
  initialProduct,
}: {
  list: CatalogItemDef[]
  mode: 'catalogue' | 'advisor'
  rooms: Plan['rooms']
  items: FurnitureItemData[]
  theme: Scheme
  apply: (style: Scheme) => void
  close: () => void
  place: (product: CatalogItemDef, roomIndex: number, finish: Finish) => void
  initialProduct?: number
}) {
  const [filter, setFilter] = useState('')
  const [type, setType] = useState('')
  const [studioOnly, setStudioOnly] = useState(false)
  const categories = [...new Set(list.map(department))].sort()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(initialProduct ?? -1)
  const [style, setStyle] = useState(theme)
  const [budget, setBudget] = useState(0)
  const [dest, setDest] = useState(() => itemRoom(list[index]))
  const [finish, edit] = useState<Finish>({})
  const advisor = mode === 'advisor'
  const item = list[index]
  const roomNames = ['living', 'master', 'guest', 'bathroom', 'kitchen']
  const labels = ['Living', 'Bedroom', 'Guest', 'Bath', 'Kitchen']
  function itemRoom(product?: CatalogItemDef) {
    if (!product) return 0
    const matcher = {
      master: /bed|master|primary/,
      guest: /guest/,
      living: /hall|living|lounge/,
      bathroom: /bath|powder/,
      kitchen: /kitchen|dining/,
    }[product.targetRoom]
    return Math.max(
      0,
      rooms.findIndex((r) =>
        matcher.test((r.name + ' ' + r.type).toLowerCase()),
      ),
    )
  }
  function open(i: number) {
    const product = list[i]
    setDest(itemRoom(product))
    edit(advisor ? finishFor(style, product.category) : {})
    setIndex(i)
  }
  const ranked = list
    .map((f, i) => {
      const match = f.style === style
      const available = items.some((x) => x.category === f.category)
      return {
        f,
        i,
        score: (match ? 3 : 0) + (available ? 0 : 2),
        reason: match
          ? 'Matches ' + style
          : available
            ? 'Alternative finish'
            : 'New to your layout',
      }
    })
    .filter(
      ({ f }) =>
        (!filter || filter === f.targetRoom) &&
        (!type || type === department(f)) &&
        (!studioOnly || studioModels.has(f.name)) &&
        (!budget || (f.price || 0) <= budget) &&
        [f.name, f.description, f.category, f.tag, department(f), f.style]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
  if (advisor) ranked.sort((a, b) => b.score - a.score)
  const candidate = item && {
    ...item,
    id: 'preview',
    roomType: item.targetRoom,
  }
  return (
    <aside
      className="collection"
      aria-label={advisor ? 'Recommendations' : 'Furniture catalogue'}
    >
      <div className="coll-title">
        <b>
          {item ? (
            <button onClick={() => setIndex(-1)}>← Back to selection</button>
          ) : advisor ? (
            'Style advisor'
          ) : (
            'Furniture catalogue'
          )}
        </b>
        <button aria-label="Close collection" onClick={close}>
          ×
        </button>
      </div>
      {item && candidate ? (
        <div className="piece">
          <Suspense
            fallback={
              <div className="product-view-loading" role="status">
                Preparing preview…
              </div>
            }
          >
            <ProductView item={item} finish={finish} />
          </Suspense>
          <h3>{item.name}</h3>
          <p>{item.description}</p>
          <strong>
            ₹{item.price?.toLocaleString('en-IN')} <small>estimated</small>
          </strong>
          <label>
            Place in
            <select value={dest} onChange={(e) => setDest(+e.target.value)}>
              {rooms.map((r, i) => (
                <option key={i} value={i}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Design
            <select
              value={finish.style || initial(candidate)}
              onChange={(e) => edit({ ...finish, style: e.target.value })}
            >
              {options(candidate).map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <label>
            Finish
            <input
              type="color"
              value={finish.color || '#697c70'}
              onChange={(e) => edit({ ...finish, color: e.target.value })}
            />
          </label>
          {hasAccent(item.name, finish.style) && (
            <label>
              Accent
              <input
                type="color"
                value={finish.accent || '#f2ddba'}
                onChange={(e) => edit({ ...finish, accent: e.target.value })}
              />
            </label>
          )}
          <label>
            Scale · {Math.round((finish.size || 1) * 100)}%
            <input
              type="range"
              min=".5"
              max="1.6"
              step=".05"
              value={finish.size || 1}
              onChange={(e) => edit({ ...finish, size: +e.target.value })}
            />
          </label>
          <button
            className="place"
            disabled={!rooms.length}
            onClick={() => place(item, dest, finish)}
          >
            Add to room +
          </button>
        </div>
      ) : (
        <>
          {advisor && (
            <div className="scheme">
              <p>
                Choose a palette. Suggestions favour matching styles and pieces
                missing from your layout.
              </p>
              <div>
                {(Object.keys(schemes) as Scheme[]).map((s) => (
                  <button
                    key={s}
                    aria-pressed={s === style}
                    onClick={() => setStyle(s)}
                  >
                    <span>
                      {schemes[s].map((c) => (
                        <i key={c} style={{ background: c }} />
                      ))}
                    </span>
                    {s}
                  </button>
                ))}
              </div>
              <button className="place" onClick={() => apply(style)}>
                Apply {style} finishes
              </button>
            </div>
          )}
          <input
            aria-label="Search furniture"
            type="search"
            placeholder="Search furniture and finishes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="coll-filters">
            <select
              aria-label="Category"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All rooms</option>
              {roomNames.map((r, i) => (
                <option key={r} value={r}>
                  {labels[i]}
                </option>
              ))}
            </select>
            <select
              aria-label="Budget per item"
              value={budget}
              onChange={(e) => setBudget(+e.target.value)}
            >
              <option value={0}>Any price</option>
              {[10000, 25000, 50000, 75000].map((v) => (
                <option key={v} value={v}>
                  Up to ₹{v / 1000}k
                </option>
              ))}
            </select>
          </div>
          <div className="coll-filters">
            <select
              aria-label="Product type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c} ({list.filter((p) => department(p) === c).length})
                </option>
              ))}
            </select>
            <button
              className="studio-toggle"
              aria-pressed={studioOnly}
              onClick={() => setStudioOnly(!studioOnly)}
            >
              Studio 3D
            </button>
          </div>
          <div className="coll-count">
            <small aria-live="polite">
              {ranked.length} pieces · Estimated prices
            </small>
            {(filter || type || query || budget > 0 || studioOnly) && (
              <button
                onClick={() => {
                  setType('')
                  setQuery('')
                  setFilter('')
                  setBudget(0)
                  setStudioOnly(false)
                }}
              >
                Reset
              </button>
            )}
          </div>
          <small className="drag-hint">
            Drag a piece onto the 3D home to place it
          </small>
          <div className="coll-grid">
            {ranked.map(({ f, i, reason }) => (
              <button
                key={i}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'copy'
                  event.dataTransfer.setData(
                    'application/x-smartestate-product',
                    f.name,
                  )
                  event.dataTransfer.setData(
                    'application/x-smartestate-finish',
                    JSON.stringify(advisor ? finishFor(style, f.category) : {}),
                  )
                  event.dataTransfer.setData('text/plain', f.name)
                }}
                onClick={() => open(i)}
              >
                <div style={modelCard(i)}>
                  {studioModels.has(f.name) && (
                    <span className="studio-label">Studio 3D</span>
                  )}
                </div>
                <strong>{f.name}</strong>
                <span>₹{f.price?.toLocaleString('en-IN')}</span>
                {advisor && <small>{reason}</small>}
              </button>
            ))}
          </div>
          {!ranked.length && <p>No matches. Try a different room or price.</p>}
        </>
      )}
    </aside>
  )
}
