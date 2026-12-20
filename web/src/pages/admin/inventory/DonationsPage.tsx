import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/common/DataTable'
import { DateRange } from '@/components/common/DateRange'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { TableActions } from '@/components/common/TableActions'
import { AddDonationButton } from '@/components/inventory/DonationDialog'
import { InventoryToolbar } from '@/components/inventory/InventoryToolbar'
import { TruncatedNotice } from '@/components/common/TruncatedNotice'
import { Button } from '@/components/ui/button'
import { CONDITION_LABELS, ITEM_LABELS, ITEM_TYPES } from '@/features/inventory/labels'
import { useCentres, useDonations } from '@/features/inventory/queries'
import { useFilters } from '@/hooks/useFilters'
import type { Donation } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { formatDate, formatDateTime, formatNumber } from '@/utils/format'

const CSV: CsvColumn<Donation>[] = [
  { header: 'Donation ID', value: (row) => row.donationId },
  { header: 'Collection centre', value: (row) => row.centreName },
  { header: 'Item category', value: (row) => ITEM_LABELS[row.itemType] },
  { header: 'Quantity received', value: (row) => row.quantity },
  { header: 'Item condition', value: (row) => CONDITION_LABELS[row.condition] },
  { header: 'Donation source', value: (row) => row.donorName },
  { header: 'Notes', value: (row) => row.notes },
  { header: 'Recorded by', value: (row) => row.recordedByName },
  { header: 'Received date', value: (row) => row.receivedAt },
  { header: 'Created', value: (row) => row.createdAt },
]

const COLUMNS: Column<Donation>[] = [
  {
    id: 'id',
    header: 'Donation ID',
    sort: (row) => row.donationId,
    cell: (row) => <span className="font-mono text-xs whitespace-nowrap">{row.donationId}</span>,
  },
  { id: 'centre', header: 'Collection centre', sort: (row) => row.centreName, cell: (row) => row.centreName },
  {
    id: 'item',
    header: 'Item',
    sort: (row) => ITEM_LABELS[row.itemType],
    cell: (row) => <span className="font-medium">{ITEM_LABELS[row.itemType]}</span>,
  },
  {
    id: 'quantity',
    header: 'Quantity',
    numeric: true,
    sort: (row) => row.quantity,
    cell: (row) => <span className="font-semibold">{formatNumber(row.quantity)}</span>,
  },
  { id: 'condition', header: 'Condition', sort: (row) => CONDITION_LABELS[row.condition], cell: (row) => CONDITION_LABELS[row.condition] },
  {
    id: 'source',
    header: 'Source and notes',
    sort: (row) => row.donorName ?? '',
    className: 'max-w-56',
    cell: (row) => (
      <>
        {row.donorName ?? <span className="text-muted-foreground">Not given</span>}
        {row.notes && (
          <span className="block truncate text-xs text-muted-foreground" title={row.notes}>
            {row.notes}
          </span>
        )}
      </>
    ),
  },
  { id: 'recordedBy', header: 'Recorded by', sort: (row) => row.recordedByName, cell: (row) => row.recordedByName },
  {
    id: 'received',
    header: 'Received',
    // Creation time breaks ties between donations received on the same day.
    sort: (row) => row.receivedAt + row.createdAt,
    cell: (row) => <span className="whitespace-nowrap">{formatDate(row.receivedAt)}</span>,
  },
  {
    id: 'created',
    header: 'Created',
    sort: (row) => row.createdAt,
    cell: (row) => <span className="text-muted-foreground">{formatDateTime(row.createdAt)}</span>,
  },
]

export default function DonationsPage() {
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'centre', 'item', 'from', 'to')
  const { data: centres = [] } = useCentres()
  const donations = useDonations({
    centreId: filters.centre || undefined,
    itemType: filters.item || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
  })

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return donations.data?.items.filter(
      (row) =>
        !query ||
        [row.donationId, row.centreName, ITEM_LABELS[row.itemType], row.donorName, row.notes, row.recordedByName]
          .join('\n')
          .toLowerCase()
          .includes(query),
    )
  }, [donations.data, filters.q])

  return (
    <>
      <InventoryToolbar action={<AddDonationButton centreId={filters.centre} />} />
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search donations"
            placeholder="Search donations"
            className="w-full sm:w-52"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          <NativeSelect aria-label="Collection centre" className="w-full sm:w-48" value={filters.centre} onChange={(event) => setFilter('centre', event.target.value)}>
            <option value="">All centres</option>
            {centres.map((centre) => (
              <option key={centre.centreId} value={centre.centreId}>
                {centre.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect aria-label="Item category" className="w-full sm:w-40" value={filters.item} onChange={(event) => setFilter('item', event.target.value)}>
            <option value="">All items</option>
            {ITEM_TYPES.map((type) => (
              <option key={type} value={type}>
                {ITEM_LABELS[type]}
              </option>
            ))}
          </NativeSelect>
          <DateRange from={filters.from} to={filters.to} onFrom={(value) => setFilter('from', value)} onTo={(value) => setFilter('to', value)} />
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void donations.refetch()}
              refreshing={donations.isFetching}
              onExport={() => downloadCsv('donations', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <TruncatedNotice show={donations.data?.truncated} />
        <DataTable
          label="Donation history"
          columns={COLUMNS}
          rows={rows}
          rowKey={(row) => row.donationId}
          error={donations.error}
          onRetry={() => void donations.refetch()}
          initialSort={{ column: 'received', descending: true }}
          empty={
            active ? (
              <EmptyState title="No donations match these filters">
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No donations yet">Add a donation to start the history.</EmptyState>
            )
          }
        />
      </Panel>
    </>
  )
}
