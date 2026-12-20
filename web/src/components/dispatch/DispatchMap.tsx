import { useNavigate } from 'react-router'
import { EmptyState } from '@/components/common/States'
import { LazyShelterMap } from '@/components/shelters/LazyShelterMap'
import { isUnderWay, supplies } from '@/features/dispatch/labels'
import { isActive } from '@/features/shelters/labels'
import type { Centre, Delivery, Shelter, SupplyRequest } from '@/types/api'
import { formatNumber } from '@/utils/format'

interface DispatchMapProps {
  centres: Centre[]
  shelters: Shelter[]
  requests: SupplyRequest[]
  deliveries: Delivery[]
}

/** Stored places only. Nobody's position is tracked, so none is shown. */
export function DispatchMap({ centres, shelters, requests, deliveries }: DispatchMapProps) {
  const navigate = useNavigate()
  const activeCentres = centres.filter(({ status }) => status === 'ACTIVE')
  const activeShelters = shelters.filter(({ status }) => status === 'ACTIVE')
  if (activeCentres.length + activeShelters.length === 0) return <EmptyState title="No active centres or shelters to show" />
  const critical = new Set(requests.filter((r) => isActive(r) && r.openQuantity > 0 && r.urgency === 'CRITICAL').map((r) => r.shelterId))
  return (
    <>
      <LazyShelterMap
        className="h-96"
        label="Map of collection centres and shelters"
        onSelect={(id) =>
          void navigate(activeCentres.some(({ centreId }) => centreId === id) ? '/admin/inventory/centres' : `/admin/shelters/${id}`)
        }
        pins={[
          ...activeCentres.map((c) => ({
            id: c.centreId,
            name: c.name,
            latitude: c.latitude,
            longitude: c.longitude,
            kind: 'centre' as const,
            note: `${formatNumber(c.inventory.available)} items available`,
          })),
          ...activeShelters.map((s) => ({
            id: s.shelterId,
            name: s.name,
            latitude: s.latitude,
            longitude: s.longitude,
            kind: critical.has(s.shelterId) ? ('critical' as const) : ('normal' as const),
            note: `${formatNumber(s.demand.outstandingQuantity)} items outstanding`,
          })),
        ]}
        connections={deliveries.filter(isUnderWay).map((d) => ({
          id: d.deliveryId,
          from: [d.centre.latitude, d.centre.longitude],
          to: [d.shelter.latitude, d.shelter.longitude],
          note: `${supplies(d)}. Not a route.`,
        }))}
      />
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Green pins with a square are collection centres. Orange pins are shelters, red with an exclamation mark when a critical need is outstanding. Dashed lines
        join the two ends of a claimed delivery: they are not routes, and they do not show where a volunteer is.
      </p>
    </>
  )
}
