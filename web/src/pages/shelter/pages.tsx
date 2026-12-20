import { useState } from 'react'
import { useParams } from 'react-router'
import { AuditHistory } from '@/components/audit/AuditHistory'
import { AccountPanel } from '@/components/common/AccountPanel'
import { Panel } from '@/components/common/Panel'
import { EmptyState, QueryContent } from '@/components/common/States'
import { EditShelter } from '@/components/shelters/EditShelter'
import { RequestForm } from '@/components/shelters/RequestForm'
import { NewRequestButton, RequestsView } from '@/components/shelters/RequestsView'
import { ShelterDetails } from '@/components/shelters/ShelterDetails'
import { ShelterDialogs } from '@/components/shelters/ShelterDialogs'
import { SuppliesTable } from '@/components/shelters/SuppliesTable'
import { Button } from '@/components/ui/button'
import { ReceiptPage as Receipt } from '@/components/verification/DeliveryReceipt'
import { ReceiptsView } from '@/components/verification/ReceiptsView'
import { SHELTER_ACTIONS } from '@/features/audit/labels'
import type { HistoryFilters } from '@/features/shelters/api'
import { useShelter, useShelterHistory } from '@/features/shelters/queries'
import { useAuth } from '@/hooks/useAuth'
import { useOwnShelterId } from '@/hooks/usePortal'

/* Pages about the manager's own shelter. The API limits them to it as well. */

export const ProfilePage = () => <ShelterDetails shelterId={useOwnShelterId()} />

export const EditProfilePage = () => <EditShelter shelterId={useOwnShelterId()} />

export function StockPage() {
  const shelter = useShelter(useOwnShelterId())
  const [editing, setEditing] = useState(false)
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-muted-foreground">
          What your shelter has ready to use now. Keep it up to date, so that requests can be judged against it.
        </p>
        <Button onClick={() => setEditing(true)} disabled={!shelter.data}>
          Update supplies
        </Button>
      </div>
      <Panel>
        <QueryContent query={shelter}>{({ stock }) => <SuppliesTable stock={stock} />}</QueryContent>
      </Panel>
      <ShelterDialogs shelter={shelter.data} dialog={editing ? 'supplies' : null} onClose={() => setEditing(false)} />
    </>
  )
}

export function RequestsPage() {
  const shelter = useShelter(useOwnShelterId())
  return (
    <>
      <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">
          {shelter.data?.status === 'INACTIVE' ? 'Your shelter is inactive, so it cannot make new requests.' : 'What your shelter still needs.'}
        </p>
        {shelter.data?.status === 'ACTIVE' && <NewRequestButton />}
      </div>
      <RequestsView />
    </>
  )
}

export function NewRequestPage() {
  const shelter = useShelter(useOwnShelterId())
  if (shelter.data?.status === 'ACTIVE') return <RequestForm shelters={[shelter.data]} />
  return (
    <Panel>
      <QueryContent query={shelter}>
        {() => <EmptyState title="Your shelter is inactive">An administrator has to activate it before it can request supplies.</EmptyState>}
      </QueryContent>
    </Panel>
  )
}

const useOwnShelterEvents = (filters: HistoryFilters) => useShelterHistory(useOwnShelterId(), filters)

export function HistoryPage() {
  return (
    <AuditHistory
      label="Request history"
      actions={SHELTER_ACTIONS}
      useEvents={useOwnShelterEvents}
      csvName="request-history"
      empty="Your requests, their changes and shelter updates are recorded here."
    />
  )
}

export const ReceiptsPage = () => <ReceiptsView />

export const ReceiptPage = () => <Receipt deliveryId={useParams().deliveryId ?? ''} />

export function AccountPage() {
  const { state } = useAuth()
  return state.status === 'signedIn' ? (
    <div className="max-w-3xl">
      <AccountPanel user={state.user} />
    </div>
  ) : null
}
