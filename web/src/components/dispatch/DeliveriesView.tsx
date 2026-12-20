import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DataTable, type Column } from '@/components/common/DataTable'
import { DateRange } from '@/components/common/DateRange'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { TableActions } from '@/components/common/TableActions'
import { TruncatedNotice } from '@/components/common/TruncatedNotice'
import { Urgency } from '@/components/shelters/indicators'
import { Button } from '@/components/ui/button'
import {
  attention,
  DELIVERY_STATUS_LABELS,
  isOpen,
  needsAttention,
  PROBLEM_LABELS,
  supplies,
  type DeliveryAction,
} from '@/features/dispatch/labels'
import { useDeliveries, useVolunteers } from '@/features/dispatch/queries'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { URGENCY_LABELS, urgencyRank } from '@/features/shelters/labels'
import { useFilters } from '@/hooks/useFilters'
import type { Delivery } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { endOfDay, formatDateTime, formatDay, startOfDay } from '@/utils/format'
import { DeliveryActions } from './DeliveryActions'
import { DeliveryDialogs } from './DeliveryDialogs'
import { DeliveryStatusIndicator } from './indicators'

const CSV: CsvColumn<Delivery>[] = [
  { header: 'Delivery ID', value: (row) => row.deliveryId },
  { header: 'Status', value: (row) => DELIVERY_STATUS_LABELS[row.status] },
  { header: 'Collection centre', value: (row) => row.centre.name },
  { header: 'Shelter', value: (row) => row.shelter.name },
  { header: 'Request ID', value: (row) => row.requestId },
  { header: 'Item', value: (row) => ITEM_LABELS[row.itemType] },
  { header: 'Quantity', value: (row) => row.quantity },
  { header: 'Priority', value: (row) => URGENCY_LABELS[row.priority] },
  { header: 'Deliver by', value: (row) => row.requiredBy },
  { header: 'Volunteer', value: (row) => row.volunteer?.name ?? null },
  { header: 'Problems', value: (row) => row.problems.map((problem) => PROBLEM_LABELS[problem]).join('; ') },
  { header: 'Created', value: (row) => row.createdAt },
  { header: 'Claimed', value: (row) => row.claimedAt },
  { header: 'Picked up', value: (row) => row.pickedUpAt },
  { header: 'Arrived', value: (row) => row.arrivedAt },
  { header: 'Last updated', value: (row) => row.updatedAt },
]

const STATUS_OPTIONS = { OPEN: 'All open', ATTENTION: 'Needs attention', ...DELIVERY_STATUS_LABELS }

function hasStatus(row: Delivery, filter: string) {
  if (filter === 'OPEN') return isOpen(row)
  return filter === 'ATTENTION' ? needsAttention(row) : row.status === filter
}

/** Related facts share a column, so that the actions stay in view in a narrow window. */
export function DeliveriesView() {
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'status', 'priority', 'item', 'volunteer', 'from', 'to')
  const deliveries = useDeliveries({
    from: filters.from ? startOfDay(filters.from) : undefined,
    to: filters.to ? endOfDay(filters.to) : undefined,
  })
  const { data: volunteers = [] } = useVolunteers()
  const [open, setOpen] = useState<{ id: string; action: DeliveryAction } | null>(null)

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return deliveries.data?.items.filter(
      (row) =>
        (!query || `${row.deliveryId}\n${row.centre.name}\n${row.shelter.name}`.toLowerCase().includes(query)) &&
        (!filters.status || hasStatus(row, filters.status)) &&
        (!filters.priority || row.priority === filters.priority) &&
        (!filters.item || row.itemType === filters.item) &&
        (!filters.volunteer || row.volunteer?.volunteerId === filters.volunteer),
    )
  }, [deliveries.data, filters])

  const columns = useMemo<Column<Delivery>[]>(
    () => [
      {
        id: 'created',
        header: 'Created',
        sort: (row) => row.createdAt,
        also: [{ id: 'updated', header: 'Updated', sort: (row) => row.updatedAt }],
        cell: (row) => (
          <>
            <Link to={`/admin/dispatch/orders/${row.deliveryId}`} className="font-mono text-xs whitespace-nowrap underline underline-offset-2 hover:text-primary">
              {row.deliveryId}
            </Link>
            <Day label="Created" at={row.createdAt} />
            <Day label="Updated" at={row.updatedAt} />
          </>
        ),
      },
      {
        id: 'centre',
        header: 'From',
        sort: (row) => row.centre.name,
        also: [{ id: 'shelter', header: 'To', sort: (row) => row.shelter.name }],
        className: 'min-w-32',
        cell: (row) => (
          <>
            {row.centre.name}
            <span className="block">
              <span className="text-muted-foreground">to </span>
              {row.shelter.name}
            </span>
          </>
        ),
      },
      {
        id: 'supplies',
        header: 'Supplies',
        sort: (row) => row.quantity,
        also: [{ id: 'priority', header: 'Priority', sort: (row) => urgencyRank(row.priority) }],
        cell: (row) => (
          <>
            <span className="block font-medium tabular-nums">{supplies(row)}</span>
            <Urgency urgency={row.priority} />
          </>
        ),
      },
      {
        id: 'status',
        header: 'Status',
        sort: (row) => DELIVERY_STATUS_LABELS[row.status],
        also: [{ id: 'volunteer', header: 'Volunteer', sort: (row) => row.volunteer?.name ?? '' }],
        cell: (row) => (
          <>
            <DeliveryStatusIndicator status={row.status} />
            <span className="block text-xs">{row.volunteer ? `With ${row.volunteer.name}` : <span className="text-muted-foreground">No volunteer yet</span>}</span>
            {needsAttention(row) && <span className="block text-xs text-red-700">{attention(row)}</span>}
          </>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (row) => (
          <span className="flex min-w-28 flex-wrap gap-1">
            <DeliveryActions delivery={row} compact onOpen={(action) => setOpen({ id: row.deliveryId, action })} />
            <Button asChild variant="ghost" size="xs">
              <Link to={`/admin/dispatch/orders/${row.deliveryId}`} aria-label={`View ${supplies(row)} to ${row.shelter.name}`}>
                View
              </Link>
            </Button>
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search deliveries"
            placeholder="Search delivery ID, centre or shelter"
            className="w-full sm:w-72"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          <FilterSelect label="Status" all="Any status" options={STATUS_OPTIONS} value={filters.status} onChange={(value) => setFilter('status', value)} />
          <FilterSelect
            label="Priority"
            all="Any priority"
            className="w-full sm:w-36"
            options={URGENCY_LABELS}
            value={filters.priority}
            onChange={(value) => setFilter('priority', value)}
          />
          <FilterSelect label="Item category" all="All items" options={ITEM_LABELS} value={filters.item} onChange={(value) => setFilter('item', value)} />
          <FilterSelect
            label="Volunteer"
            all="All volunteers"
            options={Object.fromEntries(volunteers.map(({ volunteerId, name }) => [volunteerId, name]))}
            value={filters.volunteer}
            onChange={(value) => setFilter('volunteer', value)}
          />
          <DateRange from={filters.from} to={filters.to} onFrom={(value) => setFilter('from', value)} onTo={(value) => setFilter('to', value)} />
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void deliveries.refetch()}
              refreshing={deliveries.isFetching}
              onExport={() => downloadCsv('deliveries', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <TruncatedNotice show={deliveries.data?.truncated} />
        <DataTable
          label="Delivery orders"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.deliveryId}
          rowClassName={(row) => needsAttention(row) && 'bg-red-50/60 hover:bg-red-50'}
          error={deliveries.error}
          onRetry={() => void deliveries.refetch()}
          initialSort={{ column: 'created', descending: true }}
          empty={
            active ? (
              <EmptyState title="No deliveries match these filters">
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No delivery orders yet">Publish an order to offer a delivery to volunteers.</EmptyState>
            )
          }
        />
      </Panel>
      <DeliveryDialogs
        key={open && `${open.id}-${open.action}`}
        delivery={deliveries.data?.items.find((delivery) => delivery.deliveryId === open?.id)}
        action={open?.action ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  )
}

const Day = ({ label, at }: { label: string; at: string }) => (
  <time dateTime={at} title={formatDateTime(at)} className="block text-xs whitespace-nowrap text-muted-foreground">
    {label} {formatDay(at)}
  </time>
)
