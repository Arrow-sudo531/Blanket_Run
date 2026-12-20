import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EventList } from '@/components/audit/EventList'
import { Detail, DetailList } from '@/components/common/Detail'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { ActiveIndicator } from '@/components/common/StatusIndicator'
import { Button } from '@/components/ui/button'
import { byPriority, isActive, SHELTER_TYPE_LABELS } from '@/features/shelters/labels'
import { useRecentShelterHistory, useRequests, useShelter } from '@/features/shelters/queries'
import { usePortal } from '@/hooks/usePortal'
import type { Shelter } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'
import { BlanketCoverage, OccupancyBar } from './indicators'
import { LazyShelterMap } from './LazyShelterMap'
import { PortalAccess } from './PortalAccess'
import { RequestList } from './RequestList'
import { NewRequestButton } from './RequestsView'
import { ShelterDialogs, type ShelterDialog } from './ShelterDialogs'
import { SuppliesTable } from './SuppliesTable'

const RECENT_EVENTS = 8

/** Everything about one shelter, for administrators and for its own manager. */
export function ShelterDetails({ shelterId }: { shelterId: string }) {
  const shelter = useShelter(shelterId)
  const active = useRequests({ shelterId })
  const history = useRecentShelterHistory(shelterId, RECENT_EVENTS)
  const [dialog, setDialog] = useState<ShelterDialog | null>(null)
  const portal = usePortal()
  if (!shelter.data) {
    return (
      <Panel>
        <QueryContent query={shelter}>{() => null}</QueryContent>
      </Panel>
    )
  }
  const record = shelter.data
  const open = (next: ShelterDialog) => (
    <Button variant="outline" size="sm" onClick={() => setDialog(next)}>
      Update
    </Button>
  )
  const requests = portal.admin ? `${portal.requests}?shelter=${shelterId}` : portal.requests
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold break-words">{record.name}</h2>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1">
            <ActiveIndicator status={record.status} />
            <span className="font-mono text-xs text-muted-foreground">{record.shelterId}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to={`${portal.shelter(shelterId)}/edit`}>
              <Pencil />
              Edit details
            </Link>
          </Button>
          {portal.admin && (
            <Button variant="outline" onClick={() => setDialog('status')}>
              {record.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
            </Button>
          )}
          {record.status === 'ACTIVE' && <NewRequestButton shelterId={portal.admin ? shelterId : undefined} />}
        </div>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="grid gap-4">
          <Profile shelter={record} />
          {portal.admin && <PortalAccess shelter={record} />}
          <Panel title="Occupancy" action={open('occupancy')}>
            <Occupancy shelter={record} />
          </Panel>
        </div>
        <div className="grid gap-4">
          <Panel title="On-site supplies" action={open('supplies')}>
            <SuppliesTable stock={record.stock} />
          </Panel>
          <Panel
            title="Active requests"
            action={
              <Link to={requests} className="text-xs underline underline-offset-2 hover:text-primary">
                View all requests
              </Link>
            }
          >
            <QueryContent query={active} skeletons={3}>
              {({ items }) => <RequestList requests={items.filter(isActive).sort(byPriority)} empty="No active requests" />}
            </QueryContent>
          </Panel>
          <Panel title="Recent history">
            <QueryContent query={history}>{(events) => <EventList events={events} detailed />}</QueryContent>
          </Panel>
        </div>
      </div>
      <ShelterDialogs shelter={record} dialog={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}

function Profile({ shelter }: { shelter: Shelter }) {
  return (
    <Panel title="Profile">
      <LazyShelterMap
        className="h-56 border-b"
        label={`Location of ${shelter.name}`}
        pins={[{ id: shelter.shelterId, name: shelter.name, latitude: shelter.latitude, longitude: shelter.longitude }]}
      />
      <DetailList className="p-4">
        <Detail term="Type">{SHELTER_TYPE_LABELS[shelter.shelterType]}</Detail>
        <Detail term="Managed by">{shelter.organizationName ?? 'Not given'}</Detail>
        <Detail term="Description">{shelter.description ?? 'None'}</Detail>
        <Detail term="Address">
          {shelter.address}, {shelter.city}, {shelter.state} {shelter.postalCode}
        </Detail>
        <Detail term="Coordinates">
          <span className="tabular-nums">
            {shelter.latitude}, {shelter.longitude}
          </span>
        </Detail>
        <Detail term="Manager">{shelter.managerName}</Detail>
        <Detail term="Contact">{shelter.contactNumber}</Detail>
        <Detail term="Email">{shelter.managerEmail}</Detail>
        <Detail term="Delivery hours">
          {shelter.deliveryHours.open} to {shelter.deliveryHours.close}
        </Detail>
        <Detail term="Registered">{formatDateTime(shelter.createdAt)}</Detail>
      </DetailList>
    </Panel>
  )
}

export function Occupancy({ shelter }: { shelter: Shelter }) {
  return (
    <div className="grid gap-4 p-4">
      <OccupancyBar shelter={shelter} />
      <DetailList>
        <Detail term="Expected">{shelter.expectedOccupancy === null ? 'No estimate' : `${formatNumber(shelter.expectedOccupancy)} people`}</Detail>
        <Detail term="Coverage">
          <BlanketCoverage shelter={shelter} />
        </Detail>
        <Detail term="Last reported">{formatDateTime(shelter.occupancyUpdatedAt)}</Detail>
      </DetailList>
    </div>
  )
}
