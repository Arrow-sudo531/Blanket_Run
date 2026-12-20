import { useState } from 'react'
import { Link } from 'react-router'
import { EventList } from '@/components/audit/EventList'
import { MetricGrid } from '@/components/common/MetricGrid'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { RequestStatusIndicator } from '@/components/shelters/indicators'
import { NewRequestButton } from '@/components/shelters/RequestsView'
import { Occupancy } from '@/components/shelters/ShelterDetails'
import { ShelterDialogs, type ShelterDialog } from '@/components/shelters/ShelterDialogs'
import { SuppliesTable } from '@/components/shelters/SuppliesTable'
import { Button } from '@/components/ui/button'
import { ReceiptList } from '@/components/verification/ReceiptList'
import { onSite } from '@/features/shelters/labels'
import { useRecentShelterHistory, useRequestSummary, useShelter } from '@/features/shelters/queries'
import { useReceipts } from '@/features/verification/queries'
import { useOwnShelterId } from '@/hooks/usePortal'
import { formatDay, formatNumber } from '@/utils/format'

const RECENT_EVENTS = 6

export default function DashboardPage() {
  const shelterId = useOwnShelterId()
  const shelter = useShelter(shelterId)
  const summary = useRequestSummary()
  const history = useRecentShelterHistory(shelterId, RECENT_EVENTS)
  const receipts = useReceipts()
  const [dialog, setDialog] = useState<ShelterDialog | null>(null)
  const record = shelter.data
  const blankets = record && onSite(record, 'BLANKETS')
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{record?.name}</p>
          {record?.status === 'INACTIVE' && (
            <p className="text-muted-foreground">This shelter is inactive, so it cannot make new requests. Contact an administrator.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDialog('occupancy')} disabled={!record}>
            Update occupancy
          </Button>
          <Button variant="outline" onClick={() => setDialog('supplies')} disabled={!record}>
            Update supplies
          </Button>
          <Button variant="outline" asChild>
            <Link to="/shelter/verify">Verify a delivery</Link>
          </Button>
          {record?.status === 'ACTIVE' && <NewRequestButton />}
        </div>
      </div>
      <MetricGrid
        error={shelter.error ?? summary.error}
        onRetry={() => {
          void shelter.refetch()
          void summary.refetch()
        }}
        metrics={[
          { label: 'Current occupants', value: record?.currentOccupancy, note: record && `Reported ${formatDay(record.occupancyUpdatedAt)}` },
          { label: 'Capacity', value: record?.capacity },
          {
            label: 'Blankets on site',
            value: blankets?.usableQuantity,
            note: blankets && (blankets.reportedAt ? `Updated ${formatDay(blankets.reportedAt)}` : 'Not reported yet'),
          },
          { label: 'Outstanding demand', value: summary.data?.outstandingQuantity, note: 'Items, all categories' },
          { label: 'Active requests', value: summary.data?.activeRequests },
          { label: 'Critical requests', value: summary.data?.activeByUrgency.find(({ urgency }) => urgency === 'CRITICAL')?.requests },
        ]}
      />
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Panel title="Occupancy">
          <QueryContent query={shelter}>{(data) => <Occupancy shelter={data} />}</QueryContent>
        </Panel>
        <Panel
          title="Requests by status"
          action={
            <Link to="/shelter/requests" className="text-xs underline underline-offset-2 hover:text-primary">
              View requests
            </Link>
          }
        >
          <QueryContent query={summary}>
            {({ byStatus }) => (
              <ul className="divide-y">
                {byStatus.map(({ status, requests }) => (
                  <li key={status} className="flex items-center justify-between px-4 py-2">
                    <RequestStatusIndicator status={status} />
                    <span className="font-semibold tabular-nums">{formatNumber(requests)}</span>
                  </li>
                ))}
              </ul>
            )}
          </QueryContent>
        </Panel>
        <Panel title="On-site supplies">
          <QueryContent query={shelter}>{(data) => <SuppliesTable stock={data.stock} />}</QueryContent>
        </Panel>
        <Panel
          title="Verified deliveries"
          action={
            <Link to="/shelter/delivery-receipts" className="text-xs underline underline-offset-2 hover:text-primary">
              View all
            </Link>
          }
        >
          <QueryContent query={receipts}>
            {({ items }) => (
              <>
                {items.length > 0 && (
                  <p className="border-b px-4 py-2.5">
                    <strong className="tabular-nums">{formatNumber(items.reduce((sum, { receivedQuantity }) => sum + receivedQuantity, 0))}</strong> items
                    received in {formatNumber(items.length)} verified {items.length === 1 ? 'delivery' : 'deliveries'}
                  </p>
                )}
                <ReceiptList receipts={items} limit={4} />
              </>
            )}
          </QueryContent>
        </Panel>
        <Panel
          title="Recent activity"
          action={
            <Link to="/shelter/history" className="text-xs underline underline-offset-2 hover:text-primary">
              View all
            </Link>
          }
        >
          <QueryContent query={history}>{(events) => <EventList events={events} />}</QueryContent>
        </Panel>
      </div>
      <ShelterDialogs shelter={record} dialog={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}
