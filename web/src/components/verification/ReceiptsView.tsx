import { useMemo } from 'react'
import { Link } from 'react-router'
import { DataTable, type Column } from '@/components/common/DataTable'
import { DateRange } from '@/components/common/DateRange'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { TableActions } from '@/components/common/TableActions'
import { TruncatedNotice } from '@/components/common/TruncatedNotice'
import { DeliveryStatusIndicator } from '@/components/dispatch/indicators'
import { Button } from '@/components/ui/button'
import { supplies } from '@/features/dispatch/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useReceipts } from '@/features/verification/queries'
import { useFilters } from '@/hooks/useFilters'
import { usePortal } from '@/hooks/usePortal'
import type { DeliveryReceipt } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { endOfDay, formatDateTime, startOfDay } from '@/utils/format'

const CSV: CsvColumn<DeliveryReceipt>[] = [
  { header: 'Receipt ID', value: (row) => row.receiptId },
  { header: 'Delivery ID', value: (row) => row.deliveryId },
  { header: 'Collection centre', value: (row) => row.centreName },
  { header: 'Shelter', value: (row) => row.shelterName },
  { header: 'Volunteer', value: (row) => row.volunteerName },
  { header: 'Item', value: (row) => ITEM_LABELS[row.itemType] },
  { header: 'Verified quantity', value: (row) => row.receivedQuantity },
  { header: 'Picked up', value: (row) => row.pickedUpAt },
  { header: 'Arrived', value: (row) => row.arrivedAt },
  { header: 'Verified', value: (row) => row.verifiedAt },
  { header: 'Verified by', value: (row) => row.verifiedByName },
]

/** Verified deliveries: all of them for administrators, the shelter's own for its manager. */
export function ReceiptsView() {
  const { admin, receipts: path } = usePortal()
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'item', 'from', 'to')
  const receipts = useReceipts({
    from: filters.from ? startOfDay(filters.from) : undefined,
    to: filters.to ? endOfDay(filters.to) : undefined,
  })

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return receipts.data?.items.filter(
      (row) =>
        (!query ||
          [row.receiptId, row.deliveryId, row.centreName, row.shelterName, row.volunteerName].join('\n').toLowerCase().includes(query)) &&
        (!filters.item || row.itemType === filters.item),
    )
  }, [receipts.data, filters])

  const columns = useMemo<Column<DeliveryReceipt>[]>(
    () => [
      {
        id: 'verified',
        header: 'Verified',
        sort: (row) => row.verifiedAt,
        also: [{ id: 'by', header: 'By', sort: (row) => row.verifiedByName }],
        cell: (row) => (
          <>
            <span className="whitespace-nowrap">{formatDateTime(row.verifiedAt)}</span>
            <span className="block text-xs text-muted-foreground">by {row.verifiedByName}</span>
          </>
        ),
      },
      {
        id: 'receipt',
        header: 'Receipt',
        cell: (row) => (
          <span className="font-mono text-xs whitespace-nowrap">
            <Link to={`${path}/${row.deliveryId}`} className="underline underline-offset-2 hover:text-primary">
              {row.receiptId}
            </Link>
            <span className="block text-muted-foreground">
              {admin ? (
                <Link to={`/admin/dispatch/orders/${row.deliveryId}`} className="underline underline-offset-2 hover:text-primary">
                  {row.deliveryId}
                </Link>
              ) : (
                row.deliveryId
              )}
            </span>
          </span>
        ),
      },
      {
        id: 'centre',
        header: 'From',
        sort: (row) => row.centreName,
        also: admin ? [{ id: 'shelter', header: 'To', sort: (row) => row.shelterName }] : undefined,
        className: 'min-w-32',
        cell: (row) => (
          <>
            {row.centreName}
            {admin && (
              <span className="block">
                <span className="text-muted-foreground">to </span>
                {row.shelterName}
              </span>
            )}
          </>
        ),
      },
      { id: 'volunteer', header: 'Volunteer', sort: (row) => row.volunteerName, cell: (row) => row.volunteerName },
      {
        id: 'supplies',
        header: 'Supplies',
        sort: (row) => row.receivedQuantity,
        cell: (row) => (
          <span className="font-medium tabular-nums">{supplies({ quantity: row.receivedQuantity, itemType: row.itemType })}</span>
        ),
      },
      { id: 'status', header: 'Status', cell: (row) => <DeliveryStatusIndicator status={row.status} /> },
    ],
    [admin, path],
  )

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <SearchInput
          aria-label="Search receipts"
          placeholder="Search ID, place or volunteer"
          className="w-full sm:w-72"
          value={filters.q}
          onChange={(event) => setFilter('q', event.target.value)}
        />
        <FilterSelect label="Item category" all="All items" options={ITEM_LABELS} value={filters.item} onChange={(value) => setFilter('item', value)} />
        <DateRange from={filters.from} to={filters.to} onFrom={(value) => setFilter('from', value)} onTo={(value) => setFilter('to', value)} />
        {active && (
          <Button variant="ghost" onClick={clearFilters}>
            Clear
          </Button>
        )}
        <div className="sm:ml-auto">
          <TableActions
            onRefresh={() => void receipts.refetch()}
            refreshing={receipts.isFetching}
            onExport={() => downloadCsv('delivery-receipts', rows ?? [], CSV)}
            canExport={Boolean(rows?.length)}
          />
        </div>
      </div>
      <TruncatedNotice show={receipts.data?.truncated} />
      <DataTable
        label="Verified deliveries"
        columns={columns}
        rows={rows}
        rowKey={(row) => row.deliveryId}
        error={receipts.error}
        onRetry={() => void receipts.refetch()}
        initialSort={{ column: 'verified', descending: true }}
        empty={
          active ? (
            <EmptyState title="No receipts match these filters">
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            </EmptyState>
          ) : (
            <EmptyState title="No verified deliveries yet">A receipt appears here when a shelter confirms a delivery by its QR code.</EmptyState>
          )
        }
      />
    </Panel>
  )
}
