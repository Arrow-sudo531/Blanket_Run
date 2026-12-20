import type { UseQueryResult } from '@tanstack/react-query'
import { useMemo } from 'react'
import { DataTable, type Column } from '@/components/common/DataTable'
import { DateRange } from '@/components/common/DateRange'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { TableActions } from '@/components/common/TableActions'
import { TruncatedNotice } from '@/components/common/TruncatedNotice'
import { Button } from '@/components/ui/button'
import { ACTION_LABELS, describeEvent } from '@/features/audit/labels'
import { useFilters } from '@/hooks/useFilters'
import type { Dataset } from '@/services/apiClient'
import type { AuditAction, AuditEvent } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { endOfDay, formatDateTime, startOfDay } from '@/utils/format'

type Row = AuditEvent & { description: string }

const CSV: CsvColumn<Row>[] = [
  { header: 'Time', value: (row) => row.timestamp },
  { header: 'Action', value: (row) => ACTION_LABELS[row.action] },
  { header: 'Description', value: (row) => row.description },
  { header: 'Record type', value: (row) => row.entityType },
  { header: 'Record ID', value: (row) => row.entityId },
  { header: 'Performed by', value: (row) => row.performedByName },
  { header: 'Event ID', value: (row) => row.eventId },
]

const COLUMNS: Column<Row>[] = [
  {
    id: 'time',
    header: 'Time',
    sort: (row) => row.timestamp,
    cell: (row) => <span className="whitespace-nowrap text-muted-foreground">{formatDateTime(row.timestamp)}</span>,
  },
  {
    id: 'action',
    header: 'Action',
    sort: (row) => ACTION_LABELS[row.action],
    cell: (row) => <span className="font-medium whitespace-nowrap">{ACTION_LABELS[row.action]}</span>,
  },
  { id: 'description', header: 'Description', className: 'min-w-72 break-words', cell: (row) => row.description },
  {
    id: 'record',
    header: 'Record ID',
    sort: (row) => row.entityId,
    cell: (row) => <span className="font-mono text-xs whitespace-nowrap">{row.entityId}</span>,
  },
  { id: 'by', header: 'Performed by', sort: (row) => row.performedByName, cell: (row) => row.performedByName },
]

interface EventFilters {
  action?: AuditAction
  from?: string
  to?: string
}

interface AuditHistoryProps {
  label: string
  /** The actions that can occur here, for the filter. */
  actions: AuditAction[]
  /** A hook that loads the events; the server applies the filters. */
  useEvents: (filters: EventFilters) => UseQueryResult<Dataset<AuditEvent>>
  centreName?: (id: string) => string
  /** The name of the exported file. */
  csvName: string
  empty: string
}

/** A searchable table of audit events. It only ever displays them: nothing can change an event. */
export function AuditHistory({ label, actions, useEvents, centreName, csvName, empty }: AuditHistoryProps) {
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'action', 'from', 'to')
  const events = useEvents({
    action: actions.find((action) => action === filters.action),
    from: filters.from ? startOfDay(filters.from) : undefined,
    to: filters.to ? endOfDay(filters.to) : undefined,
  })

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return events.data?.items
      .map((event) => ({ ...event, description: describeEvent(event, centreName) }))
      .filter(
        (row) =>
          !query || [ACTION_LABELS[row.action], row.description, row.entityId, row.performedByName].join('\n').toLowerCase().includes(query),
      )
  }, [events.data, centreName, filters.q])

  return (
    <Panel>
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <SearchInput
          aria-label={`Search ${label.toLowerCase()}`}
          placeholder={`Search ${label.toLowerCase()}`}
          className="w-full sm:w-56"
          value={filters.q}
          onChange={(event) => setFilter('q', event.target.value)}
        />
        <FilterSelect
          label="Action"
          all="All actions"
          className="w-full sm:w-48"
          options={Object.fromEntries(actions.map((action) => [action, ACTION_LABELS[action]]))}
          value={filters.action}
          onChange={(value) => setFilter('action', value)}
        />
        <DateRange from={filters.from} to={filters.to} onFrom={(value) => setFilter('from', value)} onTo={(value) => setFilter('to', value)} />
        {active && (
          <Button variant="ghost" onClick={clearFilters}>
            Clear
          </Button>
        )}
        <div className="sm:ml-auto">
          <TableActions
            onRefresh={() => void events.refetch()}
            refreshing={events.isFetching}
            onExport={() => downloadCsv(csvName, rows ?? [], CSV)}
            canExport={Boolean(rows?.length)}
          />
        </div>
      </div>
      <TruncatedNotice show={events.data?.truncated} />
      <DataTable
        label={label}
        columns={COLUMNS}
        rows={rows}
        rowKey={(row) => row.eventId}
        error={events.error}
        onRetry={() => void events.refetch()}
        initialSort={{ column: 'time', descending: true }}
        empty={
          active ? (
            <EmptyState title="No events match these filters">
              <Button variant="outline" onClick={clearFilters}>
                Clear filters
              </Button>
            </EmptyState>
          ) : (
            <EmptyState title="No activity yet">{empty}</EmptyState>
          )
        }
      />
    </Panel>
  )
}
