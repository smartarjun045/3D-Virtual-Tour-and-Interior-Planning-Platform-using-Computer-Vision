import { useState } from 'react'
import BlueprintEditor from './BlueprintEditor'
import type { Design, Property } from './types'

export default function BlueprintStudioEditor({
  property,
  designs,
  onSave,
  initialAdvisorOpen = false,
}: {
  property: Property
  designs: Design[]
  onSave: (design: Design) => void
  initialAdvisorOpen?: boolean
}) {
  const [name, setName] = useState(designs[0]?.name || 'My new design')
  const [revision, setRevision] = useState(0)
  const key = 'home3d:v1:' + property.id
  const snapshots = designs.filter((d) => d.planData?.startsWith('{"items":'))
  function restore(id: string) {
    const snapshot = snapshots.find((d) => d.id === id)
    if (!snapshot?.planData) return
    localStorage.setItem(key, snapshot.planData)
    setRevision((v) => v + 1)
    setName(snapshot.name)
  }
  const save = () => {
    const planData = localStorage.getItem(key) || undefined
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
            3D INTERIOR ADVISOR & STUDIO · {property.title.toUpperCase()}
          </p>
          <h2>Make the layout yours.</h2>
        </div>
        <div>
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
          room="entire"
          plan={property.blueprintPlan}
          rawBlueprint={property.rawBlueprint}
          initialAdvisorOpen={initialAdvisorOpen}
          onSave={save}
        />
      </div>
    </section>
  )
}
