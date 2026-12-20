import { cn } from 'cn'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { EventList } from '@/components/audit/EventList'
import { Detail, DetailList } from '@/components/common/Detail'
import { Panel } from '@/components/common/Panel'
import { EmptyState, QueryContent } from '@/components/common/States'
import { DeliveryActions } from '@/components/dispatch/DeliveryActions'
import { DeliveryDialogs } from '@/components/dispatch/DeliveryDialogs'
import { DeliveryStatusIndicator } from '@/components/dispatch/indicators'
import { PlanList } from '@/components/dispatch/PlanList'
import { Urgency } from '@/components/shelters/indicators'
import { LazyShelterMap } from '@/components/shelters/LazyShelterMap'
import { attention, needsAttention, supplies, VEHICLE_LABELS, type DeliveryAction } from '@/features/dispatch/labels'
import { useDelivery, useDeliveryHistory, useReallocationPlans } from '@/features/dispatch/queries'
import type { Delivery, DeliveryPlace } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'

export default function DeliveryDetailsPage() {
  const { deliveryId = '' } = useParams()
  return <DeliveryDetails key={deliveryId} deliveryId={deliveryId} />
}

function DeliveryDetails({ deliveryId }: { deliveryId: string }) {
  const delivery = useDelivery(deliveryId)
  const history = useDeliveryHistory(deliveryId)
  const plans = useReallocationPlans(deliveryId)
  const [action, setAction] = useState<DeliveryAction | null>(null)
  if (!delivery.data) {
    return (
      <Panel>
        <QueryContent query={delivery}>{() => null}</QueryContent>
      </Panel>
    )
  }
  const d = delivery.data
  return (
    <div className="grid gap-4">
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-3 p-4">
          <div>
            <h2 className="text-lg font-semibold">
              {supplies(d)} to {d.shelter.name}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <DeliveryStatusIndicator status={d.status} />
              <Urgency urgency={d.priority} />
              <span className="font-mono text-xs text-muted-foreground">{d.deliveryId}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <DeliveryActions delivery={d} onOpen={setAction} />
          </div>
        </div>
        {needsAttention(d) && (
          <p role="status" className="border-t border-red-200 bg-red-50 px-4 py-2 text-red-800">
            {attention(d)}
            {d.issue && ` Reported ${formatDateTime(d.issue.raisedAt)} by ${d.issue.raisedByName}.`}
            {d.issue?.disruption?.estimatedDelayMinutes && ` Expected delay: ${formatNumber(d.issue.disruption.estimatedDelayMinutes)} minutes.`}
            {d.issue?.disruption?.latitude != null && (
              <>
                {' '}
                <a
                  href={`https://www.openstreetmap.org/?mlat=${d.issue.disruption.latitude}&mlon=${d.issue.disruption.longitude}#map=16/${d.issue.disruption.latitude}/${d.issue.disruption.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  className="underline underline-offset-2"
                >
                  Where they reported it
                </a>
              </>
            )}
            {d.openPlanId && ' A new plan is waiting for the volunteer.'}
          </p>
        )}
        {d.status === 'PENDING' && (
          <p className="border-t px-4 py-2 text-muted-foreground">Nothing is reserved yet. Stock and demand are checked again when a volunteer claims this order.</p>
        )}
        {d.status === 'AWAITING_VERIFICATION' && (
          <p className="border-t px-4 py-2 text-muted-foreground">
            The supplies count as in transit until the shelter scans the volunteer's QR code and confirms what it counted. Only the shelter can do that.
          </p>
        )}
        {d.status === 'DELIVERED' && d.completedAt && (
          <p className="border-t px-4 py-2 text-muted-foreground">
            The shelter verified this delivery on {formatDateTime(d.completedAt)}.{' '}
            <Link to={`/admin/verification/receipts/${d.deliveryId}`} className="text-foreground underline underline-offset-2 hover:text-primary">
              View the receipt
            </Link>
          </p>
        )}
        {d.openDiscrepancyId && (
          <p className="border-t px-4 py-2 text-muted-foreground">
            The supplies stay in transit until you decide.{' '}
            <Link
              to={`/admin/verification/discrepancies?q=${d.openDiscrepancyId}`}
              className="text-foreground underline underline-offset-2 hover:text-primary"
            >
              Review the shelter's report
            </Link>
          </p>
        )}
      </Panel>

      <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
        <div className="grid gap-4">
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <PlacePanel title="Pickup" place={d.centre} instructions={d.pickupInstructions} hours="Pickup hours" link="/admin/inventory/centres" />
            <PlacePanel title="Destination" place={d.shelter} instructions={d.deliveryInstructions} hours="Delivery hours" link={`/admin/shelters/${d.shelter.id}`} />
          </div>
          <Panel title="Map">
            <LazyShelterMap
              label="Map of pickup and destination"
              pins={[
                { ...d.centre, kind: 'centre', note: 'Pickup' },
                { ...d.shelter, note: 'Destination' },
              ]}
              connections={[
                {
                  id: d.deliveryId,
                  from: [d.centre.latitude, d.centre.longitude],
                  to: [d.shelter.latitude, d.shelter.longitude],
                  note: 'Straight line, not a route',
                },
              ]}
            />
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              About {formatNumber(d.straightLineKm)} km in a straight line. The way by road is longer. The volunteer's position is not tracked.
            </p>
          </Panel>
          <Panel title="Order details">
            <DetailList className="p-4">
              <Detail term="Supply request">
                <Link to={`/admin/shelters/requests/${d.requestId}`} className="font-mono text-xs underline underline-offset-2 hover:text-primary">
                  {d.requestId}
                </Link>
              </Detail>
              <Detail term="Deliver by">{d.requiredBy ? formatDateTime(d.requiredBy) : 'Not set'}</Detail>
              <Detail term="Capacity needed">{formatNumber(d.requiredCapacity)} items</Detail>
              <Detail term="Internal notes">{d.notes ?? 'None'}</Detail>
              <Detail term="Published">
                {formatDateTime(d.createdAt)} by {d.createdByName}
              </Detail>
              <Detail term="Last updated">{formatDateTime(d.updatedAt)}</Detail>
              {d.parentDeliveryId && (
                <Detail term="Replaces">
                  <Link to={`/admin/dispatch/orders/${d.parentDeliveryId}`} className="font-mono text-xs underline underline-offset-2 hover:text-primary">
                    {d.parentDeliveryId}
                  </Link>
                </Detail>
              )}
              {d.closeReason && <Detail term="Reason closed">{d.closeReason}</Detail>}
            </DetailList>
          </Panel>
        </div>
        <div className="grid gap-4">
          <Panel title="Volunteer">
            {d.volunteer ? (
              <DetailList className="p-4">
                <Detail term="Name">{d.volunteer.name}</Detail>
                <Detail term="Contact">{d.volunteer.contactNumber}</Detail>
                <Detail term="Vehicle">{VEHICLE_LABELS[d.volunteer.vehicleType]}</Detail>
                <Detail term="Capacity">{formatNumber(d.volunteer.carryingCapacity)} items</Detail>
                <Detail term="Assigned">{d.claimedAt ? formatDateTime(d.claimedAt) : 'Not recorded'}</Detail>
              </DetailList>
            ) : (
              <EmptyState title="No volunteer yet" />
            )}
          </Panel>
          <Panel title="Progress">
            <Timeline delivery={d} />
          </Panel>
          {Boolean(plans.data?.length) && (
            <Panel title="Reallocation plans">
              <PlanList plans={plans.data ?? []} empty="No plans" />
            </Panel>
          )}
          <Panel title="History">
            <QueryContent query={history}>{(events) => <EventList events={events} detailed />}</QueryContent>
          </Panel>
        </div>
      </div>
      <DeliveryDialogs key={action} delivery={d} action={action} onClose={() => setAction(null)} />
    </div>
  )
}

interface PlacePanelProps {
  title: string
  place: DeliveryPlace
  instructions: string | null
  hours: string
  link: string
}

function PlacePanel({ title, place, instructions, hours, link }: PlacePanelProps) {
  return (
    <Panel title={title}>
      <DetailList className="p-4">
        <Detail term="Name">
          <Link to={link} className="underline underline-offset-2 hover:text-primary">
            {place.name}
          </Link>
          {!place.active && <span className="text-muted-foreground"> (inactive)</span>}
        </Detail>
        <Detail term="Address">{place.address}</Detail>
        <Detail term="Contact">
          {place.contactName}
          <span className="block">{place.contactNumber}</span>
        </Detail>
        <Detail term={hours}>
          {place.hours.open} to {place.hours.close}
        </Detail>
        <Detail term="Instructions">{instructions ?? 'None'}</Detail>
      </DetailList>
    </Panel>
  )
}

/** Built from the times that were recorded. Steps without a time have not happened. */
function Timeline({ delivery: d }: { delivery: Delivery }) {
  const closed = d.status === 'CANCELLED' ? 'Cancelled' : d.status === 'SUPERSEDED' ? 'Replaced by a new plan' : null
  const steps = [
    { label: 'Order published', at: d.createdAt },
    { label: 'Claimed by a volunteer', at: d.claimedAt },
    { label: 'Pickup confirmed, in transit', at: d.pickedUpAt, note: d.pickedUpByName && `by ${d.pickedUpByName}` },
    { label: 'Arrival reported, awaiting verification', at: d.arrivedAt },
    { label: 'Handover verified', at: d.completedAt, note: d.verifiedByName && `by ${d.verifiedByName}` },
  ]
  const shown = closed ? [...steps.filter(({ at }) => at), { label: closed, at: d.closedAt }] : steps
  return (
    <ol className="grid gap-3 p-4">
      {shown.map(({ label, at, note }) => (
        <li key={label} className="flex items-start gap-3">
          <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full border-2', at ? 'border-primary bg-primary' : 'border-slate-300')} aria-hidden />
          <div>
            <p className={cn(at ? 'font-medium' : 'text-muted-foreground')}>{label}</p>
            <p className="text-xs text-muted-foreground">{at ? [formatDateTime(at), note].filter(Boolean).join(' ') : 'Not yet'}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
