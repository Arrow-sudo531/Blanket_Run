import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DataTable, type Column } from '@/components/common/DataTable'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { StockStatus } from '@/components/common/StatusIndicator'
import { TableActions } from '@/components/common/TableActions'
import { AdjustStockDialog } from '@/components/inventory/AdjustStockDialog'
import { AddDonationButton } from '@/components/inventory/DonationDialog'
import { InventoryToolbar } from '@/components/inventory/InventoryToolbar'
import { MetricStrip } from '@/components/inventory/MetricStrip'
import { StockByCategory, StockByCentre } from '@/components/inventory/StockCharts'
import { Button } from '@/components/ui/button'
import { ITEM_LABELS, ITEM_TYPES, STOCK_LEVEL_LABELS, stockLevel } from '@/features/inventory/labels'
import { useCentres, useStock, useSummary } from '@/features/inventory/queries'
import { useFilters } from '@/hooks/useFilters'
import type { InventoryItem } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { formatDateTime, formatDay, formatNumber } from '@/utils/format'

const CSV: CsvColumn<InventoryItem>[] = [
  { header: 'Item type', value: (row) => ITEM_LABELS[row.itemType] },
  { header: 'Collection centre', value: (row) => row.centreName },
  { header: 'Centre ID', value: (row) => row.centreId },
  { header: 'Total received', value: (row) => row.totalReceived },
  { header: 'Net adjustments', value: (row) => row.netAdjustments },
  { header: 'Available', value: (row) => row.available },
  { header: 'Reserved', value: (row) => row.reserved },
  { header: 'In transit', value: (row) => row.inTransit },
  { header: 'Delivered', value: (row) => row.delivered },
  { header: 'Last updated', value: (row) => row.updatedAt },
]

export default function StockPage() {
  const stock = useStock()
  const summary = useSummary()
  const { data: centres = [] } = useCentres()
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'centre', 'item', 'level')
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null)

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return stock.data?.filter(
      (row) =>
        (!query || `${ITEM_LABELS[row.itemType]} ${row.centreName}`.toLowerCase().includes(query)) &&
        (!filters.centre || row.centreId === filters.centre) &&
        (!filters.item || row.itemType === filters.item) &&
        (!filters.level || stockLevel(row.available) === filters.level),
    )
  }, [stock.data, filters])

  const columns = useMemo<Column<InventoryItem>[]>(
    () => [
      {
        id: 'item',
        header: 'Item type',
        sort: (row) => ITEM_LABELS[row.itemType],
        cell: (row) => <span className="font-medium whitespace-nowrap">{ITEM_LABELS[row.itemType]}</span>,
      },
      {
        id: 'centre',
        header: 'Collection centre',
        sort: (row) => row.centreName,
        cell: (row) => (
          <>
            {row.centreName}
            {row.centreStatus === 'INACTIVE' && <span className="text-muted-foreground"> (inactive)</span>}
          </>
        ),
      },
      { id: 'received', header: 'Received', numeric: true, sort: (row) => row.totalReceived, cell: (row) => formatNumber(row.totalReceived) },
      {
        id: 'available',
        header: 'Available',
        numeric: true,
        sort: (row) => row.available,
        cell: (row) => (
          <span className="inline-flex items-center gap-3">
            <StockStatus available={row.available} />
            <span className="min-w-10 font-semibold">{formatNumber(row.available)}</span>
          </span>
        ),
      },
      { id: 'reserved', header: 'Reserved', numeric: true, sort: (row) => row.reserved, cell: (row) => formatNumber(row.reserved) },
      { id: 'inTransit', header: 'In transit', numeric: true, sort: (row) => row.inTransit, cell: (row) => formatNumber(row.inTransit) },
      { id: 'delivered', header: 'Delivered', numeric: true, sort: (row) => row.delivered, cell: (row) => formatNumber(row.delivered) },
      {
        id: 'updated',
        header: 'Last updated',
        sort: (row) => row.updatedAt,
        cell: (row) => (
          <time dateTime={row.updatedAt} title={formatDateTime(row.updatedAt)} className="whitespace-nowrap text-muted-foreground">
            {formatDay(row.updatedAt)}
          </time>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (row) => (
          <span className="flex gap-1">
            <Button variant="outline" size="xs" onClick={() => setAdjusting(row)} aria-label={`Adjust ${ITEM_LABELS[row.itemType]} at ${row.centreName}`}>
              Adjust
            </Button>
            <Button asChild variant="ghost" size="xs">
              <Link to={`/admin/inventory/donations?centre=${row.centreId}&item=${row.itemType}`} aria-label={`Donations of ${ITEM_LABELS[row.itemType]} at ${row.centreName}`}>
                Donations
              </Link>
            </Button>
          </span>
        ),
      },
    ],
    [],
  )

  const refresh = () => {
    void stock.refetch()
    void summary.refetch()
  }

  return (
    <>
      <InventoryToolbar action={<AddDonationButton centreId={filters.centre} />} />
      <div className="grid gap-4">
        <MetricStrip />
        <Panel>
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <SearchInput
              aria-label="Search by item or centre"
              placeholder="Search item or centre"
              className="w-full sm:w-56"
              value={filters.q}
              onChange={(event) => setFilter('q', event.target.value)}
            />
            <NativeSelect aria-label="Collection centre" className="w-full sm:w-52" value={filters.centre} onChange={(event) => setFilter('centre', event.target.value)}>
              <option value="">All centres</option>
              {centres.map((centre) => (
                <option key={centre.centreId} value={centre.centreId}>
                  {centre.name}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect aria-label="Item category" className="w-full sm:w-44" value={filters.item} onChange={(event) => setFilter('item', event.target.value)}>
              <option value="">All items</option>
              {ITEM_TYPES.map((type) => (
                <option key={type} value={type}>
                  {ITEM_LABELS[type]}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect aria-label="Availability" className="w-full sm:w-40" value={filters.level} onChange={(event) => setFilter('level', event.target.value)}>
              <option value="">Any availability</option>
              {Object.entries(STOCK_LEVEL_LABELS).map(([level, label]) => (
                <option key={level} value={level}>
                  {label}
                </option>
              ))}
            </NativeSelect>
            {active && (
              <Button variant="ghost" onClick={clearFilters}>
                Clear
              </Button>
            )}
            <div className="sm:ml-auto">
              <TableActions onRefresh={refresh} refreshing={stock.isFetching} onExport={() => downloadCsv('stock', rows ?? [], CSV)} canExport={Boolean(rows?.length)} />
            </div>
          </div>
          <DataTable
            label="Stock by centre"
            columns={columns}
            rows={rows}
            rowKey={(row) => `${row.centreId}:${row.itemType}`}
            error={stock.error}
            onRetry={refresh}
            initialSort={{ column: 'centre', descending: false }}
            empty={
              active ? (
                <EmptyState title="No stock matches these filters">
                  <Button variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </EmptyState>
              ) : (
                <EmptyState title="No stock yet">Stock appears here when you add the first donation.</EmptyState>
              )
            }
          />
        </Panel>
        <div className="grid gap-4 xl:grid-cols-2">
          <StockByCategory />
          <StockByCentre />
        </div>
      </div>
      <AdjustStockDialog item={adjusting} onClose={() => setAdjusting(null)} />
    </>
  )
}
