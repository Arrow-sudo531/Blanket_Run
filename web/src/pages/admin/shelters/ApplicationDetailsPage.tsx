import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { SubmittedDocuments, SubmittedShelter } from '@/components/applications/ApplicationDetails'
import { ApplicationStatusIndicator } from '@/components/applications/ApplicationStatusIndicator'
import { DecisionDialog, type Decision } from '@/components/applications/DecisionDialog'
import { Detail, DetailList } from '@/components/common/Detail'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { LazyShelterMap } from '@/components/shelters/LazyShelterMap'
import { Button } from '@/components/ui/button'
import { useApplication } from '@/features/applications/queries'
import type { ShelterApplication } from '@/types/api'
import { formatDateTime } from '@/utils/format'

export default function ApplicationDetailsPage() {
  const { applicantId = '' } = useParams()
  const application = useApplication(applicantId)
  return application.data ? (
    <Review application={application.data} reload={() => void application.refetch()} />
  ) : (
    <Panel>
      <QueryContent query={application}>{() => null}</QueryContent>
    </Panel>
  )
}

function Review({ application, reload }: { application: ShelterApplication; reload: () => void }) {
  const [decision, setDecision] = useState<Decision | null>(null)
  const { shelter } = application
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold break-words">{shelter.name}</h2>
          <ApplicationStatusIndicator status={application.status} />
        </div>
        <div className="flex gap-2">
          {application.status === 'PENDING' && (
            <>
              <Button variant="outline" onClick={() => setDecision('REJECT')}>
                Reject
              </Button>
              <Button onClick={() => setDecision('APPROVE')}>Approve</Button>
            </>
          )}
          {application.shelterId && (
            <Button asChild variant="outline">
              <Link to={`/admin/shelters/${application.shelterId}`}>Open shelter</Link>
            </Button>
          )}
        </div>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div className="grid gap-4">
          <SubmittedDocuments application={application} />
          <Panel title="Application">
            <DetailList className="p-4">
              <Detail term="Applicant">{application.applicantName}</Detail>
              <Detail term="Sign-in email">{application.applicantEmail}</Detail>
              <Detail term="Submitted">{formatDateTime(application.submittedAt)}</Detail>
              {application.decidedAt && (
                <Detail term="Decided">
                  {formatDateTime(application.decidedAt)} by {application.decidedByName}
                </Detail>
              )}
              {application.reason && <Detail term="Reason">{application.reason}</Detail>}
            </DetailList>
          </Panel>
        </div>
        <div className="grid gap-4">
          <SubmittedShelter application={application} />
          <Panel title="Location">
            <LazyShelterMap
              className="h-56"
              label={`Location of ${shelter.name}`}
              pins={[{ id: application.applicantId, name: shelter.name, latitude: shelter.latitude, longitude: shelter.longitude }]}
            />
          </Panel>
        </div>
      </div>
      <DecisionDialog application={application} decision={decision} onClose={() => setDecision(null)} reload={reload} />
    </div>
  )
}
