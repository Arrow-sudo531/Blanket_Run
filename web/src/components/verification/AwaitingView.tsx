import { useMemo } from 'react'
import { Link } from 'react-router'
import { DataTable, type Column } from '@/components/common/DataTable'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { supplies } from '@/features/dispatch/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useAwaitingVerification } from '@/features/verification/queries'
import { useFilters } from '@/hooks/useFilters'
import type { Delivery } from '@/types/api'
import { formatDateTime } from '@/utils/format'

const COLUMNS: Column<Delivery>[] = [
  {
    id: 'arrived',
    header: 'Arrived',
    sort: (row) => row.arrivedAt ?? '',
    cell: (row) => <span className="whitespace-nowrap">{row.arrivedAt && formatDateTime(row.arrivedAt)}</span>,
  },
  {
    id: 'delivery',
    header: 'Delivery',
    cell: (row) => (
      <Link to={`/admin/dispatch/orders/${row.deliveryId}`} className="font-mono text-xs whitespace-nowrap underline underline-offset-2 hover:text-primary">
        {row.deliveryId}
      </Link>
    ),
  },
  { id: 'shelter', header: 'Shelter', sort: (row) => row.shelter.name, cell: (row) => row.shelter.name },
  { id: 'centre', header: 'From', sort: (row) => row.centre.name, cell: (row) => row.centre.name },
  { id: 'volunteer', header: 'Volunteer', sort: (row) => row.volunteer?.name ?? '', cell: (row) => row.volunteer?.name },
  { id: 'supplies', header: 'Supplies', sort: (row) => row.quantity, cell: (row) => <span className="font-medium">{supplies(row)}</span> },
]

/** Deliveries whose shelter has not confirmed them yet. Longest waiting first. */
export function AwaitingView() {
  const { filters, setFilter, active } = useFilters('q', 'item')
  const awaiting = useAwaitingVerification()
  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return awaiting.data?.filter(
      (row) =>
        (!query || [row.deliveryId, row.shelter.name, row.centre.name, row.volunteer?.name].join('\n').toLowerCase().includes(query)) &&
        (!filters.item || row.itemType === filters.item),
    )
  }, [awaiting.data, filters])
  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <SearchInput
          aria-label="Search waiting deliveries"
          placeholder="Search ID, place or volunteer"
          className="w-full sm:w-72"
          value={filters.q}
          onChange={(event) => setFilter('q', event.target.value)}
        />
        <FilterSelect label="Item category" all="All items" options={ITEM_LABELS} value={filters.item} onChange={(value) => setFilter('item', value)} />
      </div>
      <DataTable
        label="Deliveries awaiting verification"
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.deliveryId}
        error={awaiting.error}
        onRetry={() => void awaiting.refetch()}
        initialSort={{ column: 'arrived', descending: false }}
        empty={<EmptyState title={active ? 'No waiting deliveries match these filters' : 'No deliveries are waiting'} />}
      />
    </Panel>
  )
}
