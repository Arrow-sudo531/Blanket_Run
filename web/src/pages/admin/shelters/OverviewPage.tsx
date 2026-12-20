import { lazy, Suspense } from 'react'
import { Link, useNavigate } from 'react-router'
import { PendingApplications } from '@/components/applications/PendingApplications'
import { MetricGrid } from '@/components/common/MetricGrid'
import { Panel } from '@/components/common/Panel'
import { EmptyState, QueryContent, RowSkeletons } from '@/components/common/States'
import { BlanketCoverage, OccupancyBar } from '@/components/shelters/indicators'
import { LazyShelterMap } from '@/components/shelters/LazyShelterMap'
import { RequestList } from '@/components/shelters/RequestList'
import { ShelterToolbar } from '@/components/shelters/ShelterToolbar'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { byPriority, isActive, occupancyRate } from '@/features/shelters/labels'
import { useRequests, useShelters, useShelterSummary } from '@/features/shelters/queries'
import type { Shelter, SupplyRequest } from '@/types/api'
import { formatNumber, formatPercent } from '@/utils/format'

const RankedBarChart = lazy(() => import('@/components/common/RankedBarChart'))

const ROWS = 6
/** Requests of inactive shelters are left out here, as they are in every total. */
const counts = (request: SupplyRequest) => isActive(request) && request.shelterStatus === 'ACTIVE'

const viewAll = (to: string) => (
  <Link to={to} className="text-xs underline underline-offset-2 hover:text-primary">
    View all
  </Link>
)

export default function OverviewPage() {
  const summary = useShelterSummary()
  const requests = useRequests()
  const shelters = useShelters()
  const { data } = summary
  return (
    <>
      <ShelterToolbar />
      <div className="grid gap-4">
        <PendingApplications />
        <MetricGrid
          error={summary.error}
          onRetry={() => void summary.refetch()}
          metrics={[
            { label: 'Registered shelters', value: data?.totalShelters },
            { label: 'Active shelters', value: data?.activeShelters },
            {
              label: 'Reported occupants',
              value: data?.reportedOccupants,
              note: data && data.capacity > 0 ? `${formatPercent(data.reportedOccupants / data.capacity)} of ${formatNumber(data.capacity)} places` : undefined,
            },
            { label: 'Active requests', value: data?.activeRequests },
            { label: 'Critical requests', value: data?.criticalRequests },
            { label: 'Outstanding demand', value: data?.outstandingQuantity, note: 'Items, all categories' },
          ]}
        />
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="High-priority requests" action={viewAll('/admin/shelters/requests?status=ACTIVE&urgency=CRITICAL')}>
            <QueryContent query={requests}>
              {({ items }) => (
                <RequestList
                  requests={items.filter((r) => counts(r) && r.urgency !== 'NORMAL').sort(byPriority).slice(0, ROWS)}
                  empty="No high or critical requests"
                  showShelter
                />
              )}
            </QueryContent>
          </Panel>
          <Panel title="Recent requests" action={viewAll('/admin/shelters/requests')}>
            <QueryContent query={requests}>
              {({ items }) => (
                <RequestList
                  requests={items.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, ROWS)}
                  empty="No supply requests yet"
                  showShelter
                />
              )}
            </QueryContent>
          </Panel>
          <Panel title="Occupancy and blankets on site" action={viewAll('/admin/shelters/directory')}>
            <QueryContent query={shelters}>{(items) => <OccupancyList shelters={items} />}</QueryContent>
          </Panel>
          <Panel title="Outstanding demand by item">
            <QueryContent query={summary}>
              {({ byCategory }) => (
                <Suspense fallback={<RowSkeletons count={5} />}>
                  <RankedBarChart
                    bars={byCategory.map(({ itemType, outstandingQuantity, activeRequests }) => ({
                      name: ITEM_LABELS[itemType],
                      value: outstandingQuantity,
                      note: `${formatNumber(activeRequests)} active requests`,
                    }))}
                    unit="outstanding"
                    empty="No outstanding demand"
                  />
                </Suspense>
              )}
            </QueryContent>
          </Panel>
        </div>
        <Panel title="Shelter map">
          <QueryContent query={shelters}>
            {(items) =>
              items.length === 0 ? <EmptyState title="No shelters to show" /> : <OverviewMap shelters={items} requests={requests.data?.items ?? []} />
            }
          </QueryContent>
        </Panel>
      </div>
    </>
  )
}

function OccupancyList({ shelters }: { shelters: Shelter[] }) {
  const fullest = shelters
    .filter(({ status }) => status === 'ACTIVE')
    .sort((a, b) => occupancyRate(b) - occupancyRate(a))
    .slice(0, ROWS)
  if (fullest.length === 0) return <EmptyState title="No active shelters">Approve a shelter's application to see its occupancy here.</EmptyState>
  return (
    <ul className="divide-y">
      {fullest.map((shelter) => (
        <li key={shelter.shelterId} className="grid gap-1.5 px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <Link to={`/admin/shelters/${shelter.shelterId}`} className="font-medium hover:underline">
              {shelter.name}
            </Link>
            <BlanketCoverage shelter={shelter} />
          </div>
          <OccupancyBar shelter={shelter} />
        </li>
      ))}
    </ul>
  )
}

function OverviewMap({ shelters, requests }: { shelters: Shelter[]; requests: SupplyRequest[] }) {
  const navigate = useNavigate()
  const critical = new Set(requests.filter((r) => counts(r) && r.urgency === 'CRITICAL').map((r) => r.shelterId))
  return (
    <>
      <LazyShelterMap
        className="h-96"
        label="Map of shelters"
        onSelect={(id) => void navigate(`/admin/shelters/${id}`)}
        pins={shelters.map((s) => ({
          id: s.shelterId,
          name: s.name,
          latitude: s.latitude,
          longitude: s.longitude,
          kind: s.status === 'INACTIVE' ? 'inactive' : critical.has(s.shelterId) ? 'critical' : 'normal',
          note: `${formatNumber(s.currentOccupancy)} of ${formatNumber(s.capacity)} places, ${formatNumber(s.demand.outstandingQuantity)} items outstanding`,
        }))}
      />
      <p className="border-t px-4 py-2 text-xs text-muted-foreground">
        Red pins with an exclamation mark have a critical request. Grey pins are inactive shelters. Choose a pin to open the shelter.
      </p>
    </>
  )
}
