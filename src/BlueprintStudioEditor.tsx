import { privateLayout, remember } from './workspace'
import { useState } from 'react'
import BlueprintEditor from './BlueprintEditor'
import type { Design, Property } from './types'

export default function BlueprintStudioEditor({
  property,
  designs,
  onSave,
  onRequest,
  initialAdvisorOpen = false,
}: {
  property: Property
  designs: Design[]
  onSave: (design: Design) => void
  onRequest?: () => void
  initialAdvisorOpen?: boolean
}) {
  const [name, setName] = useState(designs[0]?.name || 'My new design')
  const [revision, setRevision] = useState(0)
  const key = property.id
  const snapshots = designs.filter((d) => d.planData?.startsWith('{"items":'))
  function restore(id: string) {
    const snapshot = snapshots.find((d) => d.id === id)
    if (!snapshot?.planData) return
    remember(key, JSON.parse(snapshot.planData))
    setRevision((v) => v + 1)
    setName(snapshot.name)
  }
  const save = () => {
    const planData = JSON.stringify(privateLayout(key))
    const snapshot = planData ? JSON.parse(planData) : null
    onSave({
      planData,
      id: `design-${Date.now()}`,
      propertyId: property.id,
      name: name.trim() || 'Untitled design',
      wallColor:
        snapshot?.palette?.wall0?.color || designs[0]?.wallColor || '#f5eee4',
      floorColor:
        snapshot?.palette?.floor0?.color || designs[0]?.floorColor || '#b9855d',
      furniture:
        snapshot?.items?.map((f: { name: string }) => f.name) ||
        designs[0]?.furniture ||
        [],
      createdAt: new Date().toISOString().slice(0, 10),
    })
  }

  return (
    <section className="editor-page blueprint-only-editor">
      <div className="editor-top">
        <div>
          <p className="eyebrow">
            INTERIOR STUDIO · {property.title.toUpperCase()}
          </p>
          <h2>My private design</h2>
          <small>
            {property.reviewId
              ? 'Awaiting admin review. Later edits remain private.'
              : property.decision === 'reject'
                ? 'Publication declined. Your draft is still private.'
                : 'Changes are saved only to your account.'}
          </small>
        </div>
        <div>
          {onRequest && !property.reviewId && (
            <button className="outline-button" onClick={onRequest}>
              Request admin approval
            </button>
          )}
          {!!snapshots.length && (
            <select
              aria-label="Restore a saved design"
              value=""
              onChange={(e) => restore(e.target.value)}
            >
              <option value="">Restore design</option>
              {snapshots.map((d, i) => (
                <option key={d.id} value={d.id}>
                  {i + 1} · {d.name}
                </option>
              ))}
            </select>
          )}
          <input
            className="design-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            aria-label="Design name"
          />
          <button className="button" onClick={save}>
            Save design <span>→</span>
          </button>
        </div>
      </div>
      <div className="blueprint-only-canvas">
        <BlueprintEditor
          key={property.id + ':' + revision}
          propertyId={property.id}
          initialLayout={property.approvedLayout}
          room="entire"
          plan={property.blueprintPlan}
          rawBlueprint={property.rawBlueprint}
          initialAdvisorOpen={initialAdvisorOpen}
        />
      </div>
    </section>
  )
}
