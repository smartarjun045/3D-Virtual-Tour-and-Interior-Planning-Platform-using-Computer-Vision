import BlueprintEditor from './BlueprintEditor'
import type { Property } from './types'

export default function RoomTour({
  property,
  onEditor,
}: {
  property: Property
  onEditor: () => void
}) {
  return (
    <section style={{ padding: '14px 3vw' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 12,
        }}
      >
        <strong>{property.title}</strong>
        <button className="button" onClick={onEditor}>
          Open studio
        </button>
      </div>
      <div
        style={{
          height: '76dvh',
          minHeight: 490,
          position: 'relative',
          borderRadius: 16,
          overflow: 'hidden',
        }}
      >
        <BlueprintEditor
          key={property.id}
          propertyId={property.id}
          initialLayout={property.approvedLayout}
          room="walk"
          plan={property.blueprintPlan}
          rawBlueprint={property.rawBlueprint}
        />
      </div>
    </section>
  )
}
