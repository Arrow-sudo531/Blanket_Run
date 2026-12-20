import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { EventList } from '@/components/audit/EventList'
import { Detail, DetailList } from '@/components/common/Detail'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { DeliveryList } from '@/components/dispatch/DeliveryList'
import { Button } from '@/components/ui/button'
import { useDeliveries } from '@/features/dispatch/queries'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { isActive } from '@/features/shelters/labels'
import { useRequest, useRequestHistory } from '@/features/shelters/queries'
import { usePortal } from '@/hooks/usePortal'
import type { SupplyRequest } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'
import { RequestStatusIndicator, Urgency } from './indicators'
import { canCancel, canEdit, canReportLower, RequestDialogs, type RequestDialog } from './RequestDialogs'

/** One request, for the address `…/requests/:requestId` of either portal. */
export default function RequestDetails() {
  const { requestId = '' } = useParams()
  const request = useRequest(requestId)
  const history = useRequestHistory(requestId)
  const { admin } = usePortal()
  const [dialog, setDialog] = useState<RequestDialog | null>(null)
  if (!request.data) {
    return (
      <Panel>
        <QueryContent query={request}>{() => null}</QueryContent>
      </Panel>
    )
  }
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
      <div className="grid gap-4">
        <RequestPanel request={request.data} onOpen={setDialog} />
        {admin && <RequestDeliveries request={request.data} />}
      </div>
      <Panel title="History">
        <QueryContent query={history}>{(events) => <EventList events={events} detailed />}</QueryContent>
      </Panel>
      <RequestDialogs request={request.data} dialog={dialog} onClose={() => setDialog(null)} />
    </div>
  )
}

/** Shelter managers cannot see deliveries yet, because they show volunteers' details. */
function RequestDeliveries({ request }: { request: SupplyRequest }) {
  const deliveries = useDeliveries({ requestId: request.requestId })
  const canOrder = isActive(request) && request.shelterStatus === 'ACTIVE' && request.openQuantity > 0
  return (
    <Panel
      title="Deliveries"
      action={
        canOrder && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/admin/dispatch/create?request=${request.requestId}`}>Create delivery order</Link>
          </Button>
        )
      }
    >
      <QueryContent query={deliveries} skeletons={2}>
        {({ items }) => <DeliveryList deliveries={items} empty="No deliveries for this request yet" />}
      </QueryContent>
    </Panel>
  )
}

function RequestPanel({ request, onOpen }: { request: SupplyRequest; onOpen: (dialog: RequestDialog) => void }) {
  const portal = usePortal()
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b p-4">
        <div>
          <h2 className="text-lg font-semibold">
            {formatNumber(request.requestedQuantity)} {ITEM_LABELS[request.itemType].toLowerCase()}
          </h2>
          <div className="mt-1 flex items-center gap-4">
            <RequestStatusIndicator status={request.status} />
            <Urgency urgency={request.urgency} />
          </div>
        </div>
        <div className="flex gap-2">
          {canEdit(request) && (
            <Button variant="outline" onClick={() => onOpen('edit')}>
              Edit request
            </Button>
          )}
          {canReportLower(request) && (
            <Button variant="outline" onClick={() => onOpen('lower')}>
              Report lower need
            </Button>
          )}
          {canCancel(request) && (
            <Button variant="outline" onClick={() => onOpen('cancel')}>
              Cancel request
            </Button>
          )}
        </div>
      </div>
      <Progress request={request} />
      <DetailList className="p-4">
        <Detail term="Shelter">
          <Link to={portal.shelter(request.shelterId)} className="underline underline-offset-2 hover:text-primary">
            {request.shelterName}
          </Link>
          {request.shelterStatus === 'INACTIVE' && <span className="text-muted-foreground"> (inactive)</span>}
        </Detail>
        <Detail term="Required by">{request.requiredBy ? formatDateTime(request.requiredBy) : 'Not set'}</Detail>
        <Detail term="Reason">{request.reason}</Detail>
        <Detail term="Notes">{request.notes ?? 'None'}</Detail>
        <Detail term="Created">
          {formatDateTime(request.createdAt)} by {request.createdByName}
        </Detail>
        <Detail term="Last updated">
          {formatDateTime(request.updatedAt)} by {request.updatedByName}
        </Detail>
        <Detail term="Request ID">
          <span className="font-mono text-xs">{request.requestId}</span>
        </Detail>
        <Detail term="Submission ID">
          <span className="font-mono text-xs">{request.requestBatchId}</span>
        </Detail>
      </DetailList>
    </Panel>
  )
}

/** Only quantities that were really committed or fulfilled. */
function Progress({ request }: { request: SupplyRequest }) {
  const { requestedQuantity, committedQuantity, fulfilledQuantity } = request
  const share = (part: number) => `${(part / requestedQuantity) * 100}%`
  const figures = [
    { label: 'Requested', value: requestedQuantity },
    { label: isActive(request) ? 'Outstanding' : 'Outstanding when closed', value: request.openQuantity },
    { label: 'Committed', value: committedQuantity },
    { label: 'Fulfilled', value: fulfilledQuantity },
  ]
  return (
    <div className="border-b p-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {figures.map(({ label, value }) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
      <div
        role="meter"
        aria-label="Fulfilled"
        aria-valuemin={0}
        aria-valuemax={requestedQuantity}
        aria-valuenow={fulfilledQuantity}
        className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className="bg-emerald-600" style={{ width: share(fulfilledQuantity) }} />
        <div className="bg-amber-500" style={{ width: share(committedQuantity) }} />
      </div>
      {committedQuantity + fulfilledQuantity === 0 && (
        <p className="mt-2 text-xs text-muted-foreground">Nothing is on its way yet. Supplies are committed when a volunteer claims a delivery.</p>
      )}
    </div>
  )
}
