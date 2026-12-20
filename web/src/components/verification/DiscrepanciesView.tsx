import { useMemo, useState } from 'react'
import { DataTable, type Column } from '@/components/common/DataTable'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { StatusIndicator } from '@/components/common/StatusIndicator'
import { TableActions } from '@/components/common/TableActions'
import { Button } from '@/components/ui/button'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { CUSTODY_LABELS, DISCREPANCY_STATUS_LABELS, REASON_LABELS, RESOLUTION_LABELS } from '@/features/verification/labels'
import { useDiscrepancies } from '@/features/verification/queries'
import { useFilters } from '@/hooks/useFilters'
import type { Discrepancy } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { formatDateTime, formatNumber, formatSigned } from '@/utils/format'
import { DiscrepancyDialog } from './DiscrepancyDialog'

const CSV: CsvColumn<Discrepancy>[] = [
  { header: 'Discrepancy ID', value: (row) => row.discrepancyId },
  { header: 'Delivery ID', value: (row) => row.deliveryId },
  { header: 'Shelter', value: (row) => row.shelterName },
  { header: 'Volunteer', value: (row) => row.volunteerName },
  { header: 'Item', value: (row) => ITEM_LABELS[row.itemType] },
  { header: 'Expected', value: (row) => row.expectedQuantity },
  { header: 'Counted', value: (row) => row.reportedQuantity },
  { header: 'Reason', value: (row) => REASON_LABELS[row.reason] },
  { header: 'Supplies at', value: (row) => CUSTODY_LABELS[row.custody] },
  { header: 'Status', value: (row) => DISCREPANCY_STATUS_LABELS[row.status] },
  { header: 'Reported', value: (row) => row.createdAt },
  { header: 'Decision', value: (row) => row.resolution && RESOLUTION_LABELS[row.resolution] },
  { header: 'Resolved', value: (row) => row.resolvedAt },
]

export function DiscrepanciesView() {
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'status')
  const discrepancies = useDiscrepancies()
  const [open, setOpen] = useState<string | null>(null)
  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return discrepancies.data?.filter(
      (row) =>
        (!query || [row.discrepancyId, row.deliveryId, row.shelterName, row.volunteerName].join('\n').toLowerCase().includes(query)) &&
        (!filters.status || row.status === filters.status),
    )
  }, [discrepancies.data, filters])

  const columns: Column<Discrepancy>[] = [
    {
      id: 'reported',
      header: 'Reported',
      sort: (row) => row.createdAt,
      cell: (row) => (
        <>
          <span className="whitespace-nowrap">{formatDateTime(row.createdAt)}</span>
          <span className="block text-xs text-muted-foreground">by {row.reportedByName}</span>
        </>
      ),
    },
    {
      id: 'shelter',
      header: 'Shelter',
      sort: (row) => row.shelterName,
      cell: (row) => (
        <>
          {row.shelterName}
          <span className="block font-mono text-xs whitespace-nowrap text-muted-foreground">{row.deliveryId}</span>
        </>
      ),
    },
    {
      id: 'count',
      header: 'Count',
      sort: (row) => Math.abs(row.difference),
      cell: (row) => (
        <>
          <span className="font-medium whitespace-nowrap tabular-nums">
            {formatNumber(row.reportedQuantity)} of {formatNumber(row.expectedQuantity)}
          </span>
          <span className="block text-xs text-muted-foreground">
            {formatSigned(row.difference)} {ITEM_LABELS[row.itemType].toLowerCase()}
          </span>
        </>
      ),
    },
    {
      id: 'reason',
      header: 'Reason',
      sort: (row) => REASON_LABELS[row.reason],
      cell: (row) => (
        <>
          {REASON_LABELS[row.reason]}
          <span className="block text-xs text-muted-foreground">{CUSTODY_LABELS[row.custody]}</span>
        </>
      ),
    },
    {
      id: 'status',
      header: 'Status',
      sort: (row) => row.status,
      cell: (row) => (
        <>
          <StatusIndicator tone={row.status === 'OPEN' ? 'critical' : 'good'} label={DISCREPANCY_STATUS_LABELS[row.status]} />
          {row.resolution && <span className="block text-xs">{RESOLUTION_LABELS[row.resolution]}</span>}
        </>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: (row) => (
        <Button
          size="xs"
          variant={row.status === 'OPEN' ? 'default' : 'outline'}
          onClick={() => setOpen(row.discrepancyId)}
          aria-label={`${row.status === 'OPEN' ? 'Review' : 'View'} the discrepancy at ${row.shelterName}`}
        >
          {row.status === 'OPEN' ? 'Review' : 'View'}
        </Button>
      ),
    },
  ]

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search discrepancies"
            placeholder="Search ID, shelter or volunteer"
            className="w-full sm:w-72"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          <FilterSelect label="Status" all="Any status" options={DISCREPANCY_STATUS_LABELS} value={filters.status} onChange={(value) => setFilter('status', value)} />
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void discrepancies.refetch()}
              refreshing={discrepancies.isFetching}
              onExport={() => downloadCsv('discrepancies', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <DataTable
          label="Discrepancies"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.discrepancyId}
          rowClassName={(row) => row.status === 'OPEN' && 'bg-red-50/60 hover:bg-red-50'}
          error={discrepancies.error}
          onRetry={() => void discrepancies.refetch()}
          initialSort={{ column: 'reported', descending: true }}
          empty={<EmptyState title={active ? 'No discrepancies match these filters' : 'No discrepancies reported'} />}
        />
      </Panel>
      <DiscrepancyDialog key={open} discrepancy={discrepancies.data?.find((d) => d.discrepancyId === open)} onClose={() => setOpen(null)} />
    </>
  )
}
