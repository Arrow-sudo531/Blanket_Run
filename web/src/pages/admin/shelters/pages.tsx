import { Link, useParams, useSearchParams } from 'react-router'
import { AuditHistory } from '@/components/audit/AuditHistory'
import { Panel } from '@/components/common/Panel'
import { EmptyState, QueryContent } from '@/components/common/States'
import { EditShelter } from '@/components/shelters/EditShelter'
import { RequestForm } from '@/components/shelters/RequestForm'
import { NewRequestButton, RequestsView } from '@/components/shelters/RequestsView'
import { ShelterDetails } from '@/components/shelters/ShelterDetails'
import { ShelterToolbar } from '@/components/shelters/ShelterToolbar'
import { Button } from '@/components/ui/button'
import { SHELTER_ACTIONS } from '@/features/audit/labels'
import type { HistoryFilters } from '@/features/shelters/api'
import { useShelterHistory, useShelters } from '@/features/shelters/queries'

/* The administrator's addresses for views that the shelter portal shares. */

export function ShelterDetailsPage() {
  const { shelterId = '' } = useParams()
  return <ShelterDetails key={shelterId} shelterId={shelterId} />
}

export function EditShelterPage() {
  const { shelterId = '' } = useParams()
  return <EditShelter key={shelterId} shelterId={shelterId} />
}

export function RequestsPage() {
  return (
    <>
      <ShelterToolbar action={<NewRequestButton />} />
      <RequestsView />
    </>
  )
}

export function NewRequestPage() {
  const [params] = useSearchParams()
  const shelters = useShelters()
  const active = shelters.data?.filter(({ status }) => status === 'ACTIVE').sort((a, b) => a.name.localeCompare(b.name))
  if (active?.length) return <RequestForm shelters={active} shelterId={params.get('shelter') ?? undefined} />
  return (
    <Panel>
      <QueryContent query={shelters}>
        {() => (
          <EmptyState title="No active shelters">
            <p>A request has to be for an active shelter.</p>
            <Button asChild variant="outline" className="mt-3">
              <Link to="/admin/shelters/directory">Go to the shelter directory</Link>
            </Button>
          </EmptyState>
        )}
      </QueryContent>
    </Panel>
  )
}

const useAllShelterEvents = (filters: HistoryFilters) => useShelterHistory(undefined, filters)

export function HistoryPage() {
  return (
    <>
      <ShelterToolbar />
      <AuditHistory
        label="Request history"
        actions={SHELTER_ACTIONS}
        useEvents={useAllShelterEvents}
        csvName="shelter-history"
        empty="Requests, their changes and shelter updates are recorded here."
      />
    </>
  )
}
