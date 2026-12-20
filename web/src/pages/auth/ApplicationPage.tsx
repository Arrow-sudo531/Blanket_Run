import { Navigate } from 'react-router'
import { useEffect } from 'react'
import { ApplicationForm } from '@/components/applications/ApplicationForm'
import { SubmittedDocuments, SubmittedShelter } from '@/components/applications/ApplicationDetails'
import { BrandMark } from '@/components/common/BrandMark'
import { Panel } from '@/components/common/Panel'
import { EmptyState, QueryContent } from '@/components/common/States'
import { Versioned } from '@/components/common/Versioned'
import { Button } from '@/components/ui/button'
import { useOwnApplication } from '@/features/applications/queries'
import { applicationApi } from '@/features/applications/api'
import { useAuth } from '@/hooks/useAuth'
import { RequireRole } from '@/layouts/RequireRole'
import type { Applicant, ShelterApplication } from '@/types/api'
import { formatDateTime } from '@/utils/format'

/** The only page for an account without access: it applies for a shelter account and shows the decision. */
export default function ApplicationPage() {
  const { state } = useAuth()
  useEffect(() => {
    document.title = 'Shelter application | WarmMesh'
  }, [])
  if (state.status === 'signedIn') return <Navigate to="/portal" replace />
  // Shows the loading and error states, and sends signed-out visitors to the sign-in page.
  return state.status === 'applicant' ? <OwnApplication /> : <RequireRole />
}

function OwnApplication() {
  const { signOut } = useAuth()
  const applicant = useOwnApplication()
  return (
    <div className="min-h-dvh">
      <header className="flex h-14 items-center justify-between gap-3 bg-slate-900 px-4 text-white sm:px-6">
        <div className="flex items-center gap-2.5">
          <BrandMark className="w-6 text-amber-500" />
          <span className="font-semibold">WarmMesh</span>
        </div>
        <div className="flex min-w-0 items-center gap-3 text-slate-300">
          <span className="hidden truncate sm:block">{applicant.data?.email}</span>
          <Button variant="outline" size="sm" className="text-foreground" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl p-4 sm:p-6">
        <h1 className="mb-4 text-xl font-semibold">Your shelter account</h1>
        {applicant.data ? (
          <Application applicant={applicant.data} />
        ) : (
          <Panel>
            <QueryContent query={applicant}>{() => null}</QueryContent>
          </Panel>
        )}
      </main>
    </div>
  )
}

function Application({ applicant }: { applicant: Applicant }) {
  const { application } = applicant
  if (application?.status === 'APPROVED') return <Approved />
  if (application?.status === 'PENDING') return <Pending application={application} />
  if (!applicant.open) {
    return (
      <Panel>
        <EmptyState title="Your account has no access to WarmMesh">New shelters cannot sign up at the moment. Contact an administrator.</EmptyState>
      </Panel>
    )
  }
  return (
    <div className="grid gap-4">
      {application ? (
        <div role="status" className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-900">
          <p className="font-semibold">Your application was not approved</p>
          <p className="mt-1 break-words">{application.reason}</p>
          <p className="mt-1">Correct the details below and submit it again.</p>
        </div>
      ) : (
        <p className="text-muted-foreground">
          Tell us about your shelter and add the documents. An administrator checks everything before your account becomes active.
        </p>
      )}
      <Versioned record={applicant} load={() => applicationApi.mine()}>
        {(record, reload) => <ApplicationForm applicant={record} reload={reload} />}
      </Versioned>
    </div>
  )
}

function Pending({ application }: { application: ShelterApplication }) {
  return (
    <div className="grid gap-4">
      <div role="status" className="rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
        <p className="font-semibold">Waiting for approval</p>
        <p className="mt-1">
          Submitted {formatDateTime(application.submittedAt)}. Your account becomes active once an administrator approves it. This page updates by itself.
        </p>
      </div>
      <SubmittedShelter application={application} />
      <SubmittedDocuments application={application} />
    </div>
  )
}

function Approved() {
  const { retry } = useAuth()
  return (
    <Panel>
      <EmptyState title="Your shelter account is active">
        <Button onClick={() => void retry()}>Open your dashboard</Button>
      </EmptyState>
    </Panel>
  )
}
