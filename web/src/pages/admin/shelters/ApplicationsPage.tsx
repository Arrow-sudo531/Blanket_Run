import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ApplicationStatusIndicator } from '@/components/applications/ApplicationStatusIndicator'
import { DecisionDialog, type Decision } from '@/components/applications/DecisionDialog'
import { DataTable, type Column } from '@/components/common/DataTable'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { EmptyState } from '@/components/common/States'
import { ShelterToolbar } from '@/components/shelters/ShelterToolbar'
import { Button } from '@/components/ui/button'
import { APPLICATION_STATUS_LABELS } from '@/features/applications/labels'
import { useApplications } from '@/features/applications/queries'
import { useFilters } from '@/hooks/useFilters'
import type { ShelterApplication } from '@/types/api'
import { formatDateTime } from '@/utils/format'

const COLUMNS: Column<ShelterApplication>[] = [
  {
    id: 'name',
    header: 'Shelter',
    sort: (row) => row.shelter.name,
    className: 'min-w-44',
    cell: (row) => (
      <>
        <p className="font-medium">{row.shelter.name}</p>
        <p className="text-xs text-muted-foreground">
          {row.shelter.city}, {row.shelter.state}
        </p>
        <Link
          to={`/admin/shelters/applications/${row.applicantId}`}
          aria-label={`View photos and ID of ${row.shelter.name}`}
          className="text-xs underline underline-offset-2 hover:text-primary"
        >
          View photos and ID
        </Link>
      </>
    ),
  },
  {
    id: 'applicant',
    header: 'Applicant',
    sort: (row) => row.applicantName,
    cell: (row) => (
      <>
        {row.applicantName}
        <p className="text-xs text-muted-foreground">{row.applicantEmail}</p>
      </>
    ),
  },
  {
    id: 'submitted',
    header: 'Submitted',
    sort: (row) => row.submittedAt,
    cell: (row) => (
      <>
        <ApplicationStatusIndicator status={row.status} />
        <time dateTime={row.submittedAt} className="block text-xs whitespace-nowrap text-muted-foreground">
          {formatDateTime(row.submittedAt)}
        </time>
      </>
    ),
  },
]

export default function ApplicationsPage() {
  const applications = useApplications()
  const [open, setOpen] = useState<{ application: ShelterApplication; decision: Decision } | null>(null)
  const { filters, setFilter, clearFilters, active } = useFilters('status')
  const rows = useMemo(
    () => applications.data?.filter(({ status }) => !filters.status || status === filters.status),
    [applications.data, filters.status],
  )
  const columns = useMemo<Column<ShelterApplication>[]>(
    () => [...COLUMNS, { id: 'actions', header: 'Actions', cell: (row) => <RowActions application={row} onDecide={(decision) => setOpen({ application: row, decision })} /> }],
    [],
  )
  return (
    <>
      <ShelterToolbar />
      <Panel>
        <div className="border-b p-3">
          <FilterSelect
            label="Status"
            all="Any status"
            className="w-full sm:w-52"
            options={APPLICATION_STATUS_LABELS}
            value={filters.status}
            onChange={(value) => setFilter('status', value)}
          />
        </div>
        <DataTable
          label="Shelter applications"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.applicantId}
          error={applications.error}
          onRetry={() => void applications.refetch()}
          initialSort={{ column: 'submitted', descending: true }}
          empty={
            active ? (
              <EmptyState title="No applications with this status">
                <Button variant="outline" onClick={clearFilters}>
                  Show all
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No applications yet">Shelters that sign up appear here for you to check.</EmptyState>
            )
          }
        />
      </Panel>
      {open && (
        <DecisionDialog {...open} onClose={() => setOpen(null)} reload={() => void applications.refetch()} />
      )}
    </>
  )
}

function RowActions({ application, onDecide }: { application: ShelterApplication; onDecide: (decision: Decision) => void }) {
  if (application.status !== 'PENDING') return null
  const { name } = application.shelter
  return (
    <div className="flex gap-2">
      <Button size="sm" aria-label={`Approve ${name}`} onClick={() => onDecide('APPROVE')}>
        Approve
      </Button>
      <Button size="sm" variant="outline" aria-label={`Reject ${name}`} onClick={() => onDecide('REJECT')}>
        Reject
      </Button>
    </div>
  )
}
