import { Link } from 'react-router'
import { EmptyState } from '@/components/common/States'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { usePortal } from '@/hooks/usePortal'
import type { SupplyRequest } from '@/types/api'
import { formatNumber } from '@/utils/format'
import { RequestStatusIndicator, RequiredBy, Urgency } from './indicators'

interface RequestListProps {
  requests: SupplyRequest[]
  empty: string
  showShelter?: boolean
}

/** A short list for dashboards; the request table has every column. */
export function RequestList({ requests, empty, showShelter = false }: RequestListProps) {
  const portal = usePortal()
  if (requests.length === 0) return <EmptyState title={empty} />
  return (
    <ul className="divide-y">
      {requests.map((request) => (
        <li key={request.requestId} className="flex items-center justify-between gap-4 px-4 py-2.5">
          <div className="min-w-0">
            <Link to={`${portal.requests}/${request.requestId}`} className="block truncate font-medium hover:underline">
              {formatNumber(request.requestedQuantity)} {ITEM_LABELS[request.itemType].toLowerCase()}
              {showShelter && ` for ${request.shelterName}`}
            </Link>
            <p className="text-xs text-muted-foreground">
              Needed by: <RequiredBy request={request} />
            </p>
          </div>
          <div className="grid shrink-0 justify-items-end gap-0.5">
            <Urgency urgency={request.urgency} />
            <RequestStatusIndicator status={request.status} />
          </div>
        </li>
      ))}
    </ul>
  )
}
