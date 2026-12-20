import { Plus } from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { isActive, REQUEST_STATUS_LABELS, URGENCY_LABELS, urgencyRank } from '@/features/shelters/labels'
import { useRequests, useShelters } from '@/features/shelters/queries'
import { useFilters } from '@/hooks/useFilters'
import { usePortal } from '@/hooks/usePortal'
import type { SupplyRequest } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { endOfDay, formatDateTime, formatDay, formatNumber, startOfDay } from '@/utils/format'
import { RequestStatusIndicator, RequiredBy, Urgency } from './indicators'
import { canCancel, canEdit, RequestDialogs, type RequestDialog } from './RequestDialogs'

const CSV: CsvColumn<SupplyRequest>[] = [
  { header: 'Request ID', value: (row) => row.requestId },
  { header: 'Shelter', value: (row) => row.shelterName },
  { header: 'Shelter ID', value: (row) => row.shelterId },
  { header: 'Item', value: (row) => ITEM_LABELS[row.itemType] },
  { header: 'Requested', value: (row) => row.requestedQuantity },
  { header: 'Outstanding', value: (row) => row.openQuantity },
  { header: 'Committed', value: (row) => row.committedQuantity },
  { header: 'Fulfilled', value: (row) => row.fulfilledQuantity },
  { header: 'Urgency', value: (row) => URGENCY_LABELS[row.urgency] },
  { header: 'Required by', value: (row) => row.requiredBy },
  { header: 'Status', value: (row) => REQUEST_STATUS_LABELS[row.status] },
  { header: 'Reason', value: (row) => row.reason },
  { header: 'Notes', value: (row) => row.notes },
  { header: 'Created', value: (row) => row.createdAt },
  { header: 'Last updated', value: (row) => row.updatedAt },
]

const STATUS_OPTIONS = { ACTIVE: 'All active', ...REQUEST_STATUS_LABELS }

const quantity = (id: string, header: string, value: (row: SupplyRequest) => number): Column<SupplyRequest> => ({
  id,
  header,
  numeric: true,
  sort: value,
  cell: (row) => formatNumber(value(row)),
})

/** The request table. Administrators see every shelter; managers see their own. */
export function RequestsView() {
  const portal = usePortal()
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'shelter', 'item', 'urgency', 'status', 'from', 'to')
  const requests = useRequests({
    from: filters.from ? startOfDay(filters.from) : undefined,
    to: filters.to ? endOfDay(filters.to) : undefined,
  })
  const { data: shelters = [] } = useShelters(portal.admin)
  const [open, setOpen] = useState<{ id: string; dialog: RequestDialog } | null>(null)

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return requests.data?.items.filter(
      (row) =>
        (!query || `${row.requestId} ${row.shelterName}`.toLowerCase().includes(query)) &&
        (!filters.shelter || row.shelterId === filters.shelter) &&
        (!filters.item || row.itemType === filters.item) &&
        (!filters.urgency || row.urgency === filters.urgency) &&
        (!filters.status || (filters.status === 'ACTIVE' ? isActive(row) : row.status === filters.status)),
    )
  }, [requests.data, filters])

  const columns = useMemo<Column<SupplyRequest>[]>(
    () => [
      {
        id: 'id',
        header: 'Request ID',
        sort: (row) => row.requestId,
        cell: (row) => (
          <Link to={`${portal.requests}/${row.requestId}`} className="font-mono text-xs whitespace-nowrap underline underline-offset-2 hover:text-primary">
            {row.requestId}
          </Link>
        ),
      },
      ...(portal.admin
        ? [
            {
              id: 'shelter',
              header: 'Shelter',
              sort: (row: SupplyRequest) => row.shelterName,
              className: 'min-w-36',
              cell: (row: SupplyRequest) => (
                <>
                  {row.shelterName}
                  {row.shelterStatus === 'INACTIVE' && <span className="text-muted-foreground"> (inactive)</span>}
                </>
              ),
            },
          ]
        : []),
      {
        id: 'item',
        header: 'Item',
        sort: (row) => ITEM_LABELS[row.itemType],
        cell: (row) => <span className="font-medium whitespace-nowrap">{ITEM_LABELS[row.itemType]}</span>,
      },
      quantity('requested', 'Requested', (row) => row.requestedQuantity),
      {
        id: 'outstanding',
        header: 'Outstanding',
        numeric: true,
        // A cancelled request keeps its quantity on record, but nobody is waiting for it any more.
        sort: (row) => (isActive(row) ? row.openQuantity : 0),
        cell: (row) => <span className="font-semibold">{formatNumber(isActive(row) ? row.openQuantity : 0)}</span>,
      },
      quantity('committed', 'Committed', (row) => row.committedQuantity),
      quantity('fulfilled', 'Fulfilled', (row) => row.fulfilledQuantity),
      { id: 'urgency', header: 'Urgency', sort: (row) => urgencyRank(row.urgency), cell: (row) => <Urgency urgency={row.urgency} /> },
      { id: 'requiredBy', header: 'Required by', sort: (row) => row.requiredBy ?? '9', cell: (row) => <RequiredBy request={row} /> },
      { id: 'status', header: 'Status', sort: (row) => REQUEST_STATUS_LABELS[row.status], cell: (row) => <RequestStatusIndicator status={row.status} /> },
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
        cell: (row) => {
          const name = `${ITEM_LABELS[row.itemType]} for ${row.shelterName}`
          return (
            <span className="flex gap-1">
              <Button asChild variant="outline" size="xs">
                <Link to={`${portal.requests}/${row.requestId}`} aria-label={`View ${name}`}>
                  View
                </Link>
              </Button>
              {canEdit(row) && (
                <Button variant="outline" size="xs" onClick={() => setOpen({ id: row.requestId, dialog: 'edit' })} aria-label={`Edit ${name}`}>
                  Edit
                </Button>
              )}
              {canCancel(row) && (
                <Button variant="ghost" size="xs" onClick={() => setOpen({ id: row.requestId, dialog: 'cancel' })} aria-label={`Cancel ${name}`}>
                  Cancel
                </Button>
              )}
            </span>
          )
        },
      },
    ],
    [portal.admin, portal.requests],
  )

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search requests"
            placeholder={portal.admin ? 'Search request ID or shelter' : 'Search request ID'}
            className="w-full sm:w-60"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          {portal.admin && (
            <FilterSelect
              label="Shelter"
              all="All shelters"
              options={Object.fromEntries(shelters.map(({ shelterId, name }) => [shelterId, name]))}
              value={filters.shelter}
              onChange={(value) => setFilter('shelter', value)}
            />
          )}
          <FilterSelect label="Item category" all="All items" options={ITEM_LABELS} value={filters.item} onChange={(value) => setFilter('item', value)} />
          <FilterSelect
            label="Urgency"
            all="Any urgency"
            className="w-full sm:w-36"
            options={URGENCY_LABELS}
            value={filters.urgency}
            onChange={(value) => setFilter('urgency', value)}
          />
          <FilterSelect label="Status" all="Any status" options={STATUS_OPTIONS} value={filters.status} onChange={(value) => setFilter('status', value)} />
          <DateRange from={filters.from} to={filters.to} onFrom={(value) => setFilter('from', value)} onTo={(value) => setFilter('to', value)} />
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void requests.refetch()}
              refreshing={requests.isFetching}
              onExport={() => downloadCsv('requests', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <TruncatedNotice show={requests.data?.truncated} />
        <DataTable
          label="Supply requests"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.requestId}
          rowClassName={(row) => row.urgency === 'CRITICAL' && isActive(row) && 'bg-red-50/60 hover:bg-red-50'}
          error={requests.error}
          onRetry={() => void requests.refetch()}
          initialSort={{ column: 'updated', descending: true }}
          empty={
            active ? (
              <EmptyState title="No requests match these filters">
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No supply requests yet">Create a request to record what a shelter needs.</EmptyState>
            )
          }
        />
      </Panel>
      <RequestDialogs
        request={requests.data?.items.find((request) => request.requestId === open?.id)}
        dialog={open?.dialog ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  )
}

export function NewRequestButton({ shelterId }: { shelterId?: string }) {
  const portal = usePortal()
  return (
    <Button asChild>
      <Link to={`${portal.requests}/new${shelterId ? `?shelter=${shelterId}` : ''}`}>
        <Plus />
        New request
      </Link>
    </Button>
  )
}
