import { MoreHorizontal } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DataTable, type Column } from '@/components/common/DataTable'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { ActiveIndicator } from '@/components/common/StatusIndicator'
import { TableActions } from '@/components/common/TableActions'
import { ShelterDialogs, type ShelterDialog } from '@/components/shelters/ShelterDialogs'
import { ShelterToolbar } from '@/components/shelters/ShelterToolbar'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { OCCUPANCY_LEVEL_LABELS, occupancyLevel, occupancyRate, SHELTER_STATUS_LABELS, SHELTER_TYPE_LABELS } from '@/features/shelters/labels'
import { useShelters } from '@/features/shelters/queries'
import { useFilters } from '@/hooks/useFilters'
import type { Shelter } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { formatDateTime, formatDay, formatNumber, formatPercent } from '@/utils/format'

const CSV: CsvColumn<Shelter>[] = [
  { header: 'Shelter', value: (row) => row.name },
  { header: 'Shelter ID', value: (row) => row.shelterId },
  { header: 'Type', value: (row) => SHELTER_TYPE_LABELS[row.shelterType] },
  { header: 'Address', value: (row) => row.address },
  { header: 'City', value: (row) => row.city },
  { header: 'State', value: (row) => row.state },
  { header: 'PIN code', value: (row) => row.postalCode },
  { header: 'Capacity', value: (row) => row.capacity },
  { header: 'Occupants', value: (row) => row.currentOccupancy },
  { header: 'Occupancy %', value: (row) => Math.round(occupancyRate(row) * 100) },
  { header: 'Active requests', value: (row) => row.demand.activeRequests },
  { header: 'Outstanding demand', value: (row) => row.demand.outstandingQuantity },
  { header: 'Status', value: (row) => SHELTER_STATUS_LABELS[row.status] },
  { header: 'Last updated', value: (row) => row.updatedAt },
]

const COLUMNS: Column<Shelter>[] = [
  {
    id: 'name',
    header: 'Shelter',
    sort: (row) => row.name,
    className: 'min-w-44',
    cell: (row) => (
      <>
        <Link to={`/admin/shelters/${row.shelterId}`} className="font-medium hover:underline">
          {row.name}
        </Link>
        <p className="font-mono text-xs text-muted-foreground">{row.shelterId}</p>
      </>
    ),
  },
  { id: 'location', header: 'Location', sort: (row) => row.city, className: 'min-w-44', cell: (row) => `${row.city}, ${row.state}` },
  { id: 'type', header: 'Type', sort: (row) => SHELTER_TYPE_LABELS[row.shelterType], cell: (row) => SHELTER_TYPE_LABELS[row.shelterType] },
  { id: 'capacity', header: 'Capacity', numeric: true, sort: (row) => row.capacity, cell: (row) => formatNumber(row.capacity) },
  { id: 'occupants', header: 'Occupants', numeric: true, sort: (row) => row.currentOccupancy, cell: (row) => formatNumber(row.currentOccupancy) },
  {
    id: 'occupancy',
    header: 'Occupancy',
    numeric: true,
    sort: occupancyRate,
    cell: (row) => (
      <span className={occupancyLevel(row) === 'OVER' ? 'font-semibold whitespace-nowrap text-red-700' : undefined}>
        {formatPercent(occupancyRate(row))}
        {occupancyLevel(row) === 'OVER' && ' (over)'}
      </span>
    ),
  },
  { id: 'requests', header: 'Active requests', numeric: true, sort: (row) => row.demand.activeRequests, cell: (row) => formatNumber(row.demand.activeRequests) },
  {
    id: 'demand',
    header: 'Outstanding',
    numeric: true,
    sort: (row) => row.demand.outstandingQuantity,
    cell: (row) => <span className="font-semibold">{formatNumber(row.demand.outstandingQuantity)}</span>,
  },
  { id: 'status', header: 'Status', sort: (row) => row.status, cell: (row) => <ActiveIndicator status={row.status} /> },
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
]

export default function DirectoryPage() {
  const shelters = useShelters()
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'type', 'status', 'level')
  const [open, setOpen] = useState<{ id: string; dialog: ShelterDialog } | null>(null)

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return shelters.data?.filter(
      (row) =>
        (!query || `${row.name} ${row.shelterId} ${row.address} ${row.city} ${row.state}`.toLowerCase().includes(query)) &&
        (!filters.type || row.shelterType === filters.type) &&
        (!filters.status || row.status === filters.status) &&
        (!filters.level || occupancyLevel(row) === filters.level),
    )
  }, [shelters.data, filters])

  const columns = useMemo<Column<Shelter>[]>(
    () => [...COLUMNS, { id: 'actions', header: 'Actions', cell: (row) => <RowActions shelter={row} onOpen={(dialog) => setOpen({ id: row.shelterId, dialog })} /> }],
    [],
  )

  return (
    <>
      <ShelterToolbar />
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search shelters"
            placeholder="Search name, ID or location"
            className="w-full sm:w-60"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          <FilterSelect label="Shelter type" all="All types" options={SHELTER_TYPE_LABELS} value={filters.type} onChange={(value) => setFilter('type', value)} />
          <FilterSelect label="Status" all="Any status" className="w-full sm:w-36" options={SHELTER_STATUS_LABELS} value={filters.status} onChange={(value) => setFilter('status', value)} />
          <FilterSelect label="Occupancy" all="Any occupancy" options={OCCUPANCY_LEVEL_LABELS} value={filters.level} onChange={(value) => setFilter('level', value)} />
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void shelters.refetch()}
              refreshing={shelters.isFetching}
              onExport={() => downloadCsv('shelters', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <DataTable
          label="Shelters"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.shelterId}
          error={shelters.error}
          onRetry={() => void shelters.refetch()}
          initialSort={{ column: 'name', descending: false }}
          empty={
            active ? (
              <EmptyState title="No shelters match these filters">
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No shelters yet">Shelters appear here once you approve their application.</EmptyState>
            )
          }
        />
      </Panel>
      <ShelterDialogs
        shelter={shelters.data?.find((shelter) => shelter.shelterId === open?.id)}
        dialog={open?.dialog ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  )
}

function RowActions({ shelter, onOpen }: { shelter: Shelter; onOpen: (dialog: ShelterDialog) => void }) {
  const page = `/admin/shelters/${shelter.shelterId}`
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon-sm" aria-label={`Actions for ${shelter.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <Link to={page}>View details</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={`${page}/edit`}>Edit details</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onOpen('occupancy')}>Update occupancy</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onOpen('supplies')}>Update supplies</DropdownMenuItem>
        <DropdownMenuSeparator />
        {shelter.status === 'ACTIVE' && (
          <DropdownMenuItem asChild>
            <Link to={`/admin/shelters/requests/new?shelter=${shelter.shelterId}`}>Create request</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link to={`/admin/shelters/requests?shelter=${shelter.shelterId}`}>View requests</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onOpen('status')}>{shelter.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
