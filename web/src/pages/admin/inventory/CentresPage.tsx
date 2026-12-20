import { Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/common/DataTable'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { ActiveIndicator } from '@/components/common/StatusIndicator'
import { TableActions } from '@/components/common/TableActions'
import { CentreDetails } from '@/components/inventory/CentreDetails'
import { CentreFormDialog } from '@/components/inventory/CentreFormDialog'
import { InventoryToolbar } from '@/components/inventory/InventoryToolbar'
import { Button } from '@/components/ui/button'
import { useCentres } from '@/features/inventory/queries'
import { useFilters } from '@/hooks/useFilters'
import type { Centre } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { formatNumber } from '@/utils/format'

const CSV: CsvColumn<Centre>[] = [
  { header: 'Centre ID', value: (row) => row.centreId },
  { header: 'Name', value: (row) => row.name },
  { header: 'Address', value: (row) => row.address },
  { header: 'Latitude', value: (row) => row.latitude },
  { header: 'Longitude', value: (row) => row.longitude },
  { header: 'Coordinator', value: (row) => row.coordinatorName },
  { header: 'Contact number', value: (row) => row.contactNumber },
  { header: 'Pickup opens', value: (row) => row.pickupHours.open },
  { header: 'Pickup closes', value: (row) => row.pickupHours.close },
  { header: 'Status', value: (row) => row.status },
  { header: 'Available', value: (row) => row.inventory.available },
  { header: 'Total received', value: (row) => row.inventory.totalReceived },
  { header: 'Created', value: (row) => row.createdAt },
]

export default function CentresPage() {
  const centres = useCentres()
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'status')
  const [selectedId, setSelectedId] = useState<string>()
  const [form, setForm] = useState<'closed' | 'new' | 'edit'>('closed')
  // Looked up by ID so that the panel shows the saved version after an edit.
  const selected = centres.data?.find((centre) => centre.centreId === selectedId)

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return centres.data?.filter(
      (row) =>
        (!query || [row.name, row.address, row.coordinatorName, row.centreId].join('\n').toLowerCase().includes(query)) &&
        (!filters.status || row.status === filters.status),
    )
  }, [centres.data, filters])

  const columns = useMemo<Column<Centre>[]>(
    () => [
      {
        id: 'name',
        header: 'Centre',
        sort: (row) => row.name,
        cell: (row) => (
          <button
            type="button"
            className="rounded-sm text-left font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => setSelectedId(row.centreId)}
          >
            {row.name}
          </button>
        ),
      },
      { id: 'address', header: 'Address', className: 'max-w-72', cell: (row) => <span className="line-clamp-2 text-muted-foreground">{row.address}</span> },
      { id: 'coordinator', header: 'Coordinator', sort: (row) => row.coordinatorName, cell: (row) => row.coordinatorName },
      {
        id: 'hours',
        header: 'Pickup hours',
        cell: (row) => (
          <span className="whitespace-nowrap tabular-nums">
            {row.pickupHours.open} to {row.pickupHours.close}
          </span>
        ),
      },
      { id: 'status', header: 'Status', sort: (row) => row.status, cell: (row) => <ActiveIndicator status={row.status} /> },
      {
        id: 'available',
        header: 'Available stock',
        numeric: true,
        sort: (row) => row.inventory.available,
        cell: (row) => <span className="font-semibold">{formatNumber(row.inventory.available)}</span>,
      },
      { id: 'received', header: 'Received', numeric: true, sort: (row) => row.inventory.totalReceived, cell: (row) => formatNumber(row.inventory.totalReceived) },
      {
        id: 'actions',
        header: 'Actions',
        cell: (row) => (
          <Button variant="outline" size="xs" onClick={() => setSelectedId(row.centreId)} aria-label={`Details of ${row.name}`}>
            Details
          </Button>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <InventoryToolbar
        action={
          <Button onClick={() => setForm('new')}>
            <Plus />
            Add centre
          </Button>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search centres"
            placeholder="Search centres"
            className="w-full sm:w-72"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          <NativeSelect aria-label="Status" className="w-full sm:w-40" value={filters.status} onChange={(event) => setFilter('status', event.target.value)}>
            <option value="">Any status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </NativeSelect>
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void centres.refetch()}
              refreshing={centres.isFetching}
              onExport={() => downloadCsv('centres', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <DataTable
          label="Collection centres"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.centreId}
          error={centres.error}
          onRetry={() => void centres.refetch()}
          initialSort={{ column: 'name', descending: false }}
          empty={
            active ? (
              <EmptyState title="No centres match these filters">
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No collection centres yet">Add a centre before you record the first donation.</EmptyState>
            )
          }
        />
      </Panel>
      <CentreDetails centre={selected} onClose={() => setSelectedId(undefined)} onEdit={() => setForm('edit')} />
      <CentreFormDialog open={form !== 'closed'} centre={form === 'edit' ? selected : undefined} onClose={() => setForm('closed')} />
    </>
  )
}
