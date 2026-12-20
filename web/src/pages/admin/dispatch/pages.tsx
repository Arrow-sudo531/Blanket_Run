import { AuditHistory } from '@/components/audit/AuditHistory'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { DeliveriesView } from '@/components/dispatch/DeliveriesView'
import { DeliveryList } from '@/components/dispatch/DeliveryList'
import { DispatchToolbar, NewOrderButton } from '@/components/dispatch/DispatchToolbar'
import { PlanList } from '@/components/dispatch/PlanList'
import { RegisterVolunteerButton } from '@/components/dispatch/VolunteerDialogs'
import { VolunteersView } from '@/components/dispatch/VolunteersView'
import { DISPATCH_ACTIONS } from '@/features/audit/labels'
import { useDeliveries, useDispatchHistory, useReallocationPlans } from '@/features/dispatch/queries'

export function OrdersPage() {
  return (
    <>
      <DispatchToolbar action={<NewOrderButton />} />
      <DeliveriesView />
    </>
  )
}

export function VolunteersPage() {
  return (
    <>
      <DispatchToolbar action={<RegisterVolunteerButton />} />
      <VolunteersView />
    </>
  )
}

export function ReallocationPage() {
  const deliveries = useDeliveries()
  const plans = useReallocationPlans()
  return (
    <>
      <DispatchToolbar />
      <div className="grid gap-4">
        <p className="max-w-3xl text-muted-foreground">
          Supplies that are already in transit keep their destination until you propose another and the volunteer accepts. They do that in the volunteer app.
        </p>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="Waiting for your decision">
            <QueryContent query={deliveries}>
              {({ items }) => (
                <DeliveryList
                  deliveries={items.filter((d) => d.status === 'REQUIRES_REVIEW' && !d.openPlanId)}
                  empty="No deliveries are under review"
                  reasons
                />
              )}
            </QueryContent>
          </Panel>
          <Panel title="Reallocation plans">
            <QueryContent query={plans}>{(items) => <PlanList plans={items} empty="No plans yet" />}</QueryContent>
          </Panel>
        </div>
      </div>
    </>
  )
}

export function HistoryPage() {
  return (
    <>
      <DispatchToolbar />
      <AuditHistory
        label="Dispatch history"
        actions={DISPATCH_ACTIONS}
        useEvents={useDispatchHistory}
        csvName="dispatch-history"
        empty="Every step of a delivery and every change to a volunteer is recorded here."
      />
    </>
  )
}
