import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { EventList } from '@/components/audit/EventList'
import { MetricGrid } from '@/components/common/MetricGrid'
import { Panel } from '@/components/common/Panel'
import { QueryContent, RowSkeletons } from '@/components/common/States'
import { DeliveryList } from '@/components/dispatch/DeliveryList'
import { DispatchMap } from '@/components/dispatch/DispatchMap'
import { DispatchToolbar, NewOrderButton } from '@/components/dispatch/DispatchToolbar'
import { RequestList } from '@/components/shelters/RequestList'
import { DELIVERY_STATUS_LABELS, isUnderWay, needsAttention } from '@/features/dispatch/labels'
import { useDeliveries, useDispatchSummary, useRecentDispatchHistory } from '@/features/dispatch/queries'
import { useCentres } from '@/features/inventory/queries'
import { byPriority, isActive, urgencyRank } from '@/features/shelters/labels'
import { useRequests, useShelters } from '@/features/shelters/queries'
import type { Delivery, DeliveryStatus } from '@/types/api'
import { formatNumber } from '@/utils/format'

const RankedBarChart = lazy(() => import('@/components/common/RankedBarChart'))

const ROWS = 6
const ASSIGNED: DeliveryStatus[] = ['CLAIMED', 'IN_TRANSIT', 'AWAITING_VERIFICATION', 'REQUIRES_REVIEW']

const viewAll = (to: string) => (
  <Link to={to} className="text-xs underline underline-offset-2 hover:text-primary">
    View all
  </Link>
)

/** Most urgent first, then the oldest. */
const byNeed = (a: Delivery, b: Delivery) => urgencyRank(b.priority) - urgencyRank(a.priority) || a.createdAt.localeCompare(b.createdAt)

export default function OverviewPage() {
  const summary = useDispatchSummary()
  const deliveries = useDeliveries()
  const requests = useRequests()
  const shelters = useShelters()
  const centres = useCentres()
  const history = useRecentDispatchHistory(ROWS)
  const { data } = summary
  const count = (...statuses: DeliveryStatus[]) =>
    data?.byStatus.filter(({ status }) => statuses.includes(status)).reduce((sum, row) => sum + row.deliveries, 0)

  return (
    <>
      <DispatchToolbar action={<NewOrderButton />} />
      <div className="grid gap-4">
        <MetricGrid
          error={summary.error}
          onRetry={() => void summary.refetch()}
          metrics={[
            { label: 'Delivery orders', value: data?.totalOrders, note: 'All time' },
            { label: 'Awaiting a volunteer', value: count('PENDING'), note: data?.blockedOrders ? `${formatNumber(data.blockedOrders)} cannot be claimed` : undefined },
            { label: 'Claimed deliveries', value: count(...ASSIGNED), note: 'With a volunteer, unfinished' },
            { label: 'Awaiting pickup', value: count('CLAIMED') },
            { label: 'In transit', value: count('IN_TRANSIT') },
            { label: 'Awaiting verification', value: count('AWAITING_VERIFICATION') },
            { label: 'Needs review', value: count('REQUIRES_REVIEW') },
            { label: 'Cancelled', value: count('CANCELLED') },
            { label: 'Registered volunteers', value: data?.registeredVolunteers, note: data && `${formatNumber(data.approvedVolunteers)} approved` },
            { label: 'Available volunteers', value: data?.availableVolunteers, note: 'Approved and free' },
            { label: 'Items reserved', value: data?.reservedQuantity, note: 'For claimed deliveries' },
            { label: 'Items in transit', value: data?.inTransitQuantity, note: 'Until verified' },
          ]}
        />
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="Needs attention" action={viewAll('/admin/dispatch/orders?status=ATTENTION')}>
            <QueryContent query={deliveries}>
              {({ items }) => (
                <DeliveryList deliveries={items.filter(needsAttention).sort(byNeed).slice(0, ROWS)} empty="No deliveries need attention" reasons />
              )}
            </QueryContent>
          </Panel>
          <Panel title="High-priority shelter needs" action={viewAll('/admin/shelters/requests?status=ACTIVE&urgency=CRITICAL')}>
            <QueryContent query={requests}>
              {({ items }) => (
                <RequestList
                  requests={items
                    .filter((r) => isActive(r) && r.shelterStatus === 'ACTIVE' && r.openQuantity > 0 && r.urgency !== 'NORMAL')
                    .sort(byPriority)
                    .slice(0, ROWS)}
                  empty="No high or critical needs outstanding"
                  showShelter
                />
              )}
            </QueryContent>
          </Panel>
          <Panel title="Orders awaiting a volunteer" action={viewAll('/admin/dispatch/orders?status=PENDING')}>
            <QueryContent query={deliveries}>
              {({ items }) => (
                <DeliveryList deliveries={items.filter(({ status }) => status === 'PENDING').sort(byNeed).slice(0, ROWS)} empty="No orders are waiting" />
              )}
            </QueryContent>
          </Panel>
          <Panel title="Active deliveries" action={viewAll('/admin/dispatch/orders?status=OPEN')}>
            <QueryContent query={deliveries}>
              {({ items }) => <DeliveryList deliveries={items.filter(isUnderWay).sort(byNeed).slice(0, ROWS)} empty="No deliveries are under way" />}
            </QueryContent>
          </Panel>
        </div>
        <Panel title="Collection centres and shelters">
          <QueryContent query={centres}>
            {(allCentres) => (
              <QueryContent query={shelters}>
                {(allShelters) => (
                  <DispatchMap centres={allCentres} shelters={allShelters} requests={requests.data?.items ?? []} deliveries={deliveries.data?.items ?? []} />
                )}
              </QueryContent>
            )}
          </QueryContent>
        </Panel>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="Deliveries by status">
            <QueryContent query={summary}>
              {({ byStatus }) => (
                <Suspense fallback={<RowSkeletons count={5} />}>
                  <RankedBarChart
                    bars={byStatus.map(({ status, deliveries: value }) => ({ name: DELIVERY_STATUS_LABELS[status], value }))}
                    unit="deliveries"
                    empty="No delivery orders yet"
                  />
                </Suspense>
              )}
            </QueryContent>
          </Panel>
          <Panel title="Recent dispatch activity" action={viewAll('/admin/dispatch/history')}>
            <QueryContent query={history}>{(events) => <EventList events={events} />}</QueryContent>
          </Panel>
        </div>
      </div>
    </>
  )
}
