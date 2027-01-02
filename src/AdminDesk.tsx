import AdminPassword from './AdminPassword'
import { useState, useEffect } from 'react'
import { request } from './workspace'
import type { Property } from './types'
import './admin.css'

type Filters = {
  query: string
  city: string
  scope: string
  sort: string
  offset: number
}
type Entry = {
  id: number
  propertyId: string
  reviewId: string
  actor: string
  action: 'request' | 'approve' | 'reject'
  at: number
}
const labels = {
  request: 'Submitted',
  approve: 'Published',
  reject: 'Declined',
}
const defaults = {
  query: '',
  city: '',
  scope: 'All',
  sort: 'Priority',
  offset: 0,
}
const size = 8
const time = (s: number) =>
  new Date(s * 1000).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
const money = (v: number) =>
  v >= 1e7
    ? '₹' + Number((v / 1e7).toFixed(2)) + ' Cr'
    : v >= 1e5
      ? '₹' + Number((v / 1e5).toFixed(2)) + ' L'
      : '₹' + v.toLocaleString('en-IN')
const state = (p: Property) =>
  p.reviewId
    ? 'Pending'
    : p.status === 'published'
      ? 'Published'
      : p.decision === 'reject'
        ? 'Declined'
        : 'Private'
const priority = (p: Property) => (p.reviewId ? (p.submittedAt ?? 0) : Infinity)
const compare = (a: Property, b: Property) =>
  priority(a) - priority(b) ||
  b.createdAt.localeCompare(a.createdAt) ||
  a.title.localeCompare(b.title)
function PlanIcon({ p }: { p: Property }) {
  const rooms = p.rawBlueprint?.rooms ?? []
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const room of rooms)
    for (const [a, b] of room.polygon) {
      x = Math.min(x, a)
      y = Math.min(y, b)
      right = Math.max(right, a)
      bottom = Math.max(bottom, b)
    }
  const w = right - x,
    h = bottom - y
  return (
    <span className="adminops-icon" aria-hidden="true">
      {w > 0 && h > 0 ? (
        <svg viewBox={[x, y, w, h].join(' ')}>
          {rooms.map((r, i) => (
            <polygon
              key={i}
              points={r.polygon.join(' ')}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      ) : (
        <svg viewBox="0 0 32 32">
          <path d="M2 29V10L16 3l14 7v19H2Zm0-19h28M10 10v19m12-19v19M10 19h12M6 15v3m20-3v3m-20 5v2m20-2v2" />
        </svg>
      )}
    </span>
  )
}
export default function AdminDesk({
  properties,
  onOpen,
  refresh,
  filters: f,
  onFilters,
  synced,
}: {
  properties: Property[]
  onOpen: (p: Property, page?: 'property' | 'review' | 'publicView') => void
  refresh: () => void
  filters: Filters
  onFilters: (next: Filters) => void
  synced: number
}) {
  const [events, setEvents] = useState<Entry[]>([])
  const [error, setError] = useState(false)
  const [changed, setChanged] = useState(false)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    let active = true,
      loading = false
    let first: number | undefined
    setChanged(false)
    async function poll() {
      if (loading || document.hidden) return
      loading = true
      try {
        const data = await request<Entry[]>('/admin/activity')
        if (!active) return
        const latest = data[0]?.id ?? 0
        const seen = new Set<string>()
        const stale = data.some((e) => {
          if (seen.has(e.propertyId)) return false
          seen.add(e.propertyId)
          const p = properties.find((item) => item.id === e.propertyId)
          return (
            !p ||
            (e.action === 'request'
              ? p.reviewId !== e.reviewId
              : p.decision !== e.action)
          )
        })
        if (stale || (first !== undefined && latest !== first)) setChanged(true)
        first = latest
        setEvents(data)
        setError(false)
      } catch {
        if (active) setError(true)
      } finally {
        loading = false
      }
    }
    void poll()
    const timer = setInterval(poll, 60000)
    document.addEventListener('visibilitychange', poll)
    return () => {
      active = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', poll)
    }
  }, [synced, properties])
  function update(patch: Partial<Filters>) {
    onFilters({ ...f, offset: 0, ...patch })
  }
  const pending = properties.filter((p) => p.reviewId).sort(compare)
  const first = pending[0]
  const cities = [
    ...new Set(properties.map((p) => p.city).filter(Boolean)),
  ].sort()
  const scopes = ['All', 'Pending', 'Published', 'Private', 'Declined']
  const matches = (p: Property, scope: string) =>
    scope === 'All' ||
    (scope === 'Published'
      ? p.status === 'published'
      : scope === 'Declined'
        ? p.decision === 'reject'
        : state(p) === scope)
  const query = f.query.trim().toLowerCase()
  const rows = properties.filter(
    (p) =>
      matches(p, f.scope) &&
      (!f.city || f.city === p.city) &&
      [p.title, p.builder, p.city, p.locality, p.type, p.id]
        .join(' ')
        .toLowerCase()
        .includes(query),
  )
  rows.sort(
    f.sort === 'Name'
      ? (a, b) => a.title.localeCompare(b.title)
      : f.sort === 'Price'
        ? (a, b) => b.price - a.price
        : f.sort === 'Newest'
          ? (a, b) => b.createdAt.localeCompare(a.createdAt)
          : compare,
  )
  const start = Math.min(
    f.offset,
    Math.max(0, Math.floor((rows.length - 1) / size) * size),
  )
  const byId = new Map(properties.map((p) => [p.id, p]))
  return (
    <section className="admin-desk">
      <AdminPassword />
      <div className="adminops-banner">
        <div>
          <span className="adminops-kicker">Review queue</span>
          <h2>
            {first
              ? pending.length +
                ' ' +
                (pending.length === 1 ? 'home needs' : 'homes need') +
                ' review'
              : 'All reviews complete'}
          </h2>
          {first ? (
            <>
              <p>
                Up next · {first.title} · {first.city}{' '}
                {first.submittedAt && ' · ' + time(first.submittedAt)}
              </p>
              <button onClick={() => onOpen(first, 'review')}>
                Review next <span>→</span>
              </button>
            </>
          ) : (
            <p>New submissions will appear here.</p>
          )}
        </div>
      </div>
      <div className="adminops-stats">
        {scopes.map((s) => (
          <button
            key={s}
            aria-pressed={s === f.scope}
            onClick={() => update({ scope: s })}
          >
            <span>{s === 'All' ? 'All homes' : s}</span>
            <b>{properties.filter((p) => matches(p, s)).length}</b>
          </button>
        ))}
      </div>
      <div className="adminops-grid">
        <div className="adminops-list">
          <div className="adminops-heading">
            <h2>Properties</h2>
            <button onClick={refresh}>↻ Refresh</button>
          </div>
          {changed && (
            <button className="adminops-alert" onClick={refresh}>
              Review activity changed. Refresh listings →
            </button>
          )}
          <div className="adminops-search">
            <input
              type="search"
              placeholder="Find a home, owner or area"
              aria-label="Search properties"
              value={f.query}
              onChange={(e) => update({ query: e.target.value })}
            />
            <select
              aria-label="Filter by city"
              value={f.city}
              onChange={(e) => update({ city: e.target.value })}
            >
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Sort properties"
              value={f.sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              <option>Priority</option>
              <option>Newest</option>
              <option value="Name">Name A–Z</option>
              <option value="Price">Price ↓</option>
            </select>
          </div>
          <div className="adminops-sub">
            <span>
              {rows.length
                ? start + 1 + '–' + Math.min(rows.length, start + size) + ' of '
                : ''}
              {rows.length} results
            </span>
            {Object.keys(defaults).some(
              (k) => f[k as keyof Filters] !== defaults[k as keyof Filters],
            ) && (
              <button onClick={() => onFilters(defaults)}>Clear filters</button>
            )}
          </div>
          {!rows.length && (
            <p className="adminops-empty">No properties match this view.</p>
          )}
          {rows.slice(start, start + size).map((p) => (
            <article key={p.id}>
              <button className="adminops-home" onClick={() => onOpen(p)}>
                <PlanIcon p={p} />
                <span>
                  <strong>{p.title}</strong>
                  <small>
                    {p.locality} · {p.city}
                  </small>
                  <small>{p.builder}</small>
                </span>
              </button>
              <div className="adminops-price">
                {money(p.price)}
                <small>{p.area.toLocaleString('en-IN')} sq ft</small>
              </div>
              <div>
                <span className={'adminops-tag ' + state(p)}>
                  {p.reviewId && p.approvedLayout ? 'Revision' : state(p)}
                </span>
                {p.reviewId && p.submittedAt ? (
                  <small>{time(p.submittedAt)}</small>
                ) : p.decision === 'reject' && p.approvedLayout ? (
                  <small>Revision declined</small>
                ) : null}
              </div>
              {p.reviewId ? (
                <button
                  className="adminops-primary"
                  onClick={() => onOpen(p, 'review')}
                >
                  Review submission
                </button>
              ) : (
                <button
                  className="adminops-open"
                  onClick={() =>
                    onOpen(p, p.approvedLayout ? 'publicView' : 'property')
                  }
                >
                  {p.approvedLayout ? 'View live' : 'Open property'} ↗
                </button>
              )}
            </article>
          ))}
          {rows.length > size && (
            <div className="adminops-sub">
              <button
                disabled={!start}
                onClick={() => update({ offset: start - size })}
              >
                ← Previous
              </button>
              <button
                disabled={start + size >= rows.length}
                onClick={() => update({ offset: start + size })}
              >
                Next →
              </button>
            </div>
          )}
        </div>
        <aside className="adminops-side">
          <div className="adminops-heading">
            <h2>Review history</h2>
          </div>
          {error ? (
            <p role="alert">History unavailable. Refresh to retry.</p>
          ) : !events.length ? (
            <p>New submissions and decisions will appear here.</p>
          ) : null}
          {events.slice(0, expanded ? 50 : 5).map((e) => {
            const p = byId.get(e.propertyId)
            return (
              <button
                key={e.id}
                disabled={!p}
                onClick={() => p && onOpen(p)}
                className={'adminops-event ' + e.action}
              >
                <b>{labels[e.action]}</b>
                <strong>{p?.title ?? 'Refresh to load property'}</strong>
                <small>
                  {e.actor} · {time(e.at)}
                </small>
              </button>
            )
          })}
          {events.length > 5 && (
            <button
              className="adminops-more"
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? 'Show less' : 'Show latest ' + events.length}
            </button>
          )}
          <div className="adminops-note">
            <b>How priority works</b>
            <p>
              Older requests come first. Requests without a recorded date appear
              first. A live home can also have a pending or declined revision.
            </p>
            <small>Listings synced {time(synced / 1000)}</small>
          </div>
        </aside>
      </div>
    </section>
  )
}
