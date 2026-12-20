import { ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router'
import { useApplications } from '@/features/applications/queries'

/** Draws an administrator's attention to shelters that wait for approval; shows nothing when none do. */
export function PendingApplications() {
  const waiting = useApplications().data?.filter(({ status }) => status === 'PENDING').length ?? 0
  if (waiting === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
      <ClipboardCheck className="size-4" aria-hidden />
      <span>{waiting === 1 ? '1 shelter is waiting for approval.' : `${waiting} shelters are waiting for approval.`}</span>
      <Link to="/admin/shelters/applications?status=PENDING" className="font-medium underline underline-offset-2">
        Review
      </Link>
    </div>
  )
}
