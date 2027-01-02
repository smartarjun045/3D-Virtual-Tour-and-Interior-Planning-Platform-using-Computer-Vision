import { useState, useRef } from 'react'
import BlueprintEditor from './BlueprintEditor'
import { formatMoney } from './data'
import type { Property, Layout } from './types'
import './admin.css'

function changes(prev?: Layout | null, next?: Layout | null) {
  if (!next?.items)
    return 'Default layout · Check the 3D preview before publishing.'
  if (!prev?.items)
    return (
      next.items.length +
      ' furniture items · ' +
      Object.keys(next.palette).length +
      ' custom finishes'
    )
  const before = new Map(prev.items.map((i) => [i.id, i]))
  const added = next.items.filter((i) => !before.has(i.id)).length
  const edited = next.items.filter(
    (i) =>
      before.has(i.id) &&
      JSON.stringify(before.get(i.id)) !== JSON.stringify(i),
  ).length
  const removed = prev.items.length - next.items.length + added
  const keys = new Set([
    ...Object.keys(prev.palette),
    ...Object.keys(next.palette),
  ])
  const finishes = [...keys].filter(
    (k) => JSON.stringify(prev.palette[k]) !== JSON.stringify(next.palette[k]),
  ).length
  return added + removed + edited + finishes === 0
    ? 'No furniture or finish changes detected.'
    : `${added} added · ${removed} removed · ${edited} rearranged or edited · ${finishes} finish changes`
}
export default function AdminReview({
  property: p,
  back,
  decide,
}: {
  property: Property
  back: () => void
  decide: (a: 'approve' | 'reject') => void
}) {
  const [live, setLive] = useState(false)
  const [action, setAction] = useState<'approve' | 'reject'>('approve')
  const confirm = useRef<HTMLDialogElement>(null)
  const ask = (a: typeof action) => {
    setAction(a)
    confirm.current?.showModal()
  }
  return (
    <section className="admin-desk adminops-review">
      <button className="adminops-back" onClick={back}>
        ← Back to review queue
      </button>
      <h2>{p.title}</h2>
      <p>
        {p.builder} · {p.city} · {p.area.toLocaleString('en-IN')} sq ft ·{' '}
        {formatMoney(p.price)}
      </p>
      <p className="adminops-summary">
        {changes(p.approvedLayout, p.pendingLayout)}
      </p>
      <div className="adminops-actions">
        <button aria-pressed={!live} onClick={() => setLive(false)}>
          Submitted version
        </button>
        {p.approvedLayout && (
          <button aria-pressed={live} onClick={() => setLive(true)}>
            Current live version
          </button>
        )}
        <span />
        <button disabled={live} onClick={() => ask('reject')}>
          Reject
        </button>
        <button
          disabled={live}
          className="adminops-primary"
          onClick={() => ask('approve')}
        >
          Approve and publish
        </button>
      </div>
      <div style={{ height: '68dvh', position: 'relative' }}>
        <BlueprintEditor
          key={String(live)}
          room="walk"
          reviewOnly
          initialLayout={live ? p.approvedLayout : p.pendingLayout}
          plan={p.blueprintPlan}
          rawBlueprint={p.rawBlueprint}
        />
      </div>
      <dialog aria-labelledby="decision-title" ref={confirm}>
        <h2 id="decision-title">
          {action === 'approve' ? 'Publish' : 'Reject'} {p.title}?
        </h2>
        <p>
          {action === 'approve'
            ? 'All signed-in users will see this submitted version. Later private edits stay private.'
            : p.approvedLayout
              ? 'The existing live version will stay published.'
              : 'The home will remain private. The owner can submit again.'}
        </p>
        <div className="adminops-actions">
          <button onClick={() => confirm.current?.close()}>Cancel</button>
          <button
            className="adminops-primary"
            onClick={() => {
              confirm.current?.close()
              decide(action)
            }}
          >
            {action === 'approve' ? 'Confirm publication' : 'Confirm rejection'}
          </button>
        </div>
      </dialog>
    </section>
  )
}
