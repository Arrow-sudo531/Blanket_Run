import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DataTable, type Column } from '@/components/common/DataTable'
import { FilterSelect } from '@/components/common/FilterSelect'
import { Panel } from '@/components/common/Panel'
import { SearchInput } from '@/components/common/SearchInput'
import { EmptyState } from '@/components/common/States'
import { TableActions } from '@/components/common/TableActions'
import { Button } from '@/components/ui/button'
import { APPROVAL_LABELS, AVAILABILITY_LABELS, VEHICLE_LABELS } from '@/features/dispatch/labels'
import { useVolunteers } from '@/features/dispatch/queries'
import { useFilters } from '@/hooks/useFilters'
import type { Volunteer } from '@/types/api'
import { downloadCsv, type CsvColumn } from '@/utils/csv'
import { formatDay, formatNumber } from '@/utils/format'
import { ApprovalIndicator, AvailabilityIndicator } from './indicators'
import { VolunteerDialogs, type VolunteerDialog } from './VolunteerDialogs'

const CSV: CsvColumn<Volunteer>[] = [
  { header: 'Volunteer ID', value: (row) => row.volunteerId },
  { header: 'User ID', value: (row) => row.userId },
  { header: 'Name', value: (row) => row.name },
  { header: 'Email', value: (row) => row.email },
  { header: 'Contact number', value: (row) => row.contactNumber },
  { header: 'Vehicle', value: (row) => VEHICLE_LABELS[row.vehicleType] },
  { header: 'Carrying capacity', value: (row) => row.carryingCapacity },
  { header: 'Service area', value: (row) => row.serviceArea },
  { header: 'Approval', value: (row) => APPROVAL_LABELS[row.approvalStatus] },
  { header: 'Availability', value: (row) => AVAILABILITY_LABELS[row.availability] },
  { header: 'Current deliveries', value: (row) => row.activeDeliveryIds.join('; ') },
  { header: 'Registered', value: (row) => row.createdAt },
]

export function VolunteersView() {
  const { filters, setFilter, clearFilters, active } = useFilters('q', 'approval', 'vehicle')
  const volunteers = useVolunteers()
  const [open, setOpen] = useState<{ id: string; dialog: VolunteerDialog } | null>(null)

  const rows = useMemo(() => {
    const query = filters.q.trim().toLowerCase()
    return volunteers.data?.filter(
      (row) =>
        (!query || [row.name, row.email, row.serviceArea, row.volunteerId].join('\n').toLowerCase().includes(query)) &&
        (!filters.approval || row.approvalStatus === filters.approval) &&
        (!filters.vehicle || row.vehicleType === filters.vehicle),
    )
  }, [volunteers.data, filters])

  const columns = useMemo<Column<Volunteer>[]>(
    () => [
      {
        id: 'name',
        header: 'Volunteer',
        sort: (row) => row.name,
        also: [{ id: 'created', header: 'Registered', sort: (row) => row.createdAt }],
        cell: (row) => (
          <>
            <span className="font-medium">{row.name}</span>
            <span className="block text-xs text-muted-foreground">{row.email}</span>
            <span className="block text-xs text-muted-foreground">{row.contactNumber}</span>
            <span className="block text-xs text-muted-foreground">Registered {formatDay(row.createdAt)}</span>
          </>
        ),
      },
      {
        id: 'capacity',
        header: 'Capacity',
        sort: (row) => row.carryingCapacity,
        also: [{ id: 'area', header: 'Area', sort: (row) => row.serviceArea ?? '' }],
        cell: (row) => (
          <>
            {VEHICLE_LABELS[row.vehicleType]}, up to {formatNumber(row.carryingCapacity)} items
            <span className="block text-xs text-muted-foreground">{row.serviceArea ?? 'No service area set'}</span>
          </>
        ),
      },
      {
        id: 'approval',
        header: 'Approval',
        sort: (row) => APPROVAL_LABELS[row.approvalStatus],
        also: [{ id: 'assignment', header: 'Availability', sort: (row) => row.activeDeliveryIds.length }],
        cell: (row) => (
          <span className="grid justify-items-start">
            <ApprovalIndicator status={row.approvalStatus} />
            <AvailabilityIndicator volunteer={row} />
            {row.activeDeliveryIds.map((id) => (
              <Link key={id} to={`/admin/dispatch/orders/${id}`} className="font-mono text-xs whitespace-nowrap underline underline-offset-2 hover:text-primary">
                {id}
              </Link>
            ))}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: (row) => {
          const button = (dialog: VolunteerDialog, label: string) => (
            <Button
              size="xs"
              variant={dialog === 'approve' ? 'default' : 'outline'}
              onClick={() => setOpen({ id: row.volunteerId, dialog })}
              aria-label={`${label} ${row.name}`}
            >
              {label}
            </Button>
          )
          return (
            <span className="flex min-w-32 flex-wrap gap-1">
              {row.approvalStatus !== 'APPROVED' && button('approve', 'Approve')}
              {button('edit', 'Edit')}
              {row.approvalStatus !== 'INACTIVE' && row.activeDeliveryIds.length === 0 && button('deactivate', 'Deactivate')}
              <Button asChild variant="ghost" size="xs">
                <Link to={`/admin/dispatch/orders?volunteer=${row.volunteerId}`} aria-label={`Deliveries of ${row.name}`}>
                  Deliveries
                </Link>
              </Button>
            </span>
          )
        },
      },
    ],
    [],
  )

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <SearchInput
            aria-label="Search volunteers"
            placeholder="Search name, email or area"
            className="w-full sm:w-60"
            value={filters.q}
            onChange={(event) => setFilter('q', event.target.value)}
          />
          <FilterSelect label="Approval" all="Any approval" options={APPROVAL_LABELS} value={filters.approval} onChange={(value) => setFilter('approval', value)} />
          <FilterSelect label="Vehicle" all="Any vehicle" options={VEHICLE_LABELS} value={filters.vehicle} onChange={(value) => setFilter('vehicle', value)} />
          {active && (
            <Button variant="ghost" onClick={clearFilters}>
              Clear
            </Button>
          )}
          <div className="sm:ml-auto">
            <TableActions
              onRefresh={() => void volunteers.refetch()}
              refreshing={volunteers.isFetching}
              onExport={() => downloadCsv('volunteers', rows ?? [], CSV)}
              canExport={Boolean(rows?.length)}
            />
          </div>
        </div>
        <DataTable
          label="Volunteers"
          columns={columns}
          rows={rows}
          rowKey={(row) => row.volunteerId}
          error={volunteers.error}
          onRetry={() => void volunteers.refetch()}
          initialSort={{ column: 'name', descending: false }}
          empty={
            active ? (
              <EmptyState title="No volunteers match these filters">
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              </EmptyState>
            ) : (
              <EmptyState title="No volunteers yet">Register a volunteer who already has a sign-in account.</EmptyState>
            )
          }
        />
      </Panel>
      <VolunteerDialogs
        key={open && `${open.id}-${open.dialog}`}
        volunteer={volunteers.data?.find((volunteer) => volunteer.volunteerId === open?.id)}
        dialog={open?.dialog ?? null}
        onClose={() => setOpen(null)}
      />
    </>
  )
}
