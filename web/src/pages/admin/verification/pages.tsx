import { Link, useParams } from 'react-router'
import { AuditHistory } from '@/components/audit/AuditHistory'
import { EventList } from '@/components/audit/EventList'
import { MetricGrid } from '@/components/common/MetricGrid'
import { ModuleToolbar } from '@/components/common/ModuleToolbar'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { DeliveryList } from '@/components/dispatch/DeliveryList'
import { VERIFICATION_TABS } from '@/components/layout/navigation'
import { ReceiptPage as Receipt } from '@/components/verification/DeliveryReceipt'
import { DiscrepanciesView } from '@/components/verification/DiscrepanciesView'
import { ReceiptList } from '@/components/verification/ReceiptList'
import { ReceiptsView } from '@/components/verification/ReceiptsView'
import { AwaitingView } from '@/components/verification/AwaitingView'
import { VERIFICATION_ACTIONS } from '@/features/audit/labels'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useAwaitingVerification, useReceipts, useVerificationHistory, useVerificationSummary } from '@/features/verification/queries'

const ROWS = 6
const Toolbar = () => <ModuleToolbar label="Verification" tabs={VERIFICATION_TABS} />
const viewAll = (to: string) => (
  <Link to={to} className="text-xs underline underline-offset-2 hover:text-primary">
    View all
  </Link>
)

/** Administrators watch and resolve. Only the receiving shelter can verify, so nothing here completes a delivery. */
export function OverviewPage() {
  const summary = useVerificationSummary()
  const awaiting = useAwaitingVerification()
  const receipts = useReceipts()
  const history = useVerificationHistory({})
  const { data } = summary
  return (
    <>
      <Toolbar />
      <div className="grid gap-4">
        <MetricGrid
          error={summary.error}
          onRetry={() => void summary.refetch()}
          className="sm:grid-cols-4 xl:grid-cols-4"
          metrics={[
            { label: 'Awaiting verification', value: data?.awaitingVerification, note: 'Arrived at the shelter' },
            { label: 'Verified deliveries', value: data?.verifiedDeliveries, note: 'All time' },
            { label: 'Reported discrepancies', value: data?.reportedDiscrepancies, note: 'All time' },
            { label: 'Waiting for your decision', value: data?.openDiscrepancies, note: 'Open discrepancies' },
          ]}
        />
        {!summary.error && (
          <section className="grid gap-2">
            <h2 className="font-semibold">Verified supplies</h2>
            <MetricGrid
              error={null}
              onRetry={() => void summary.refetch()}
              className="sm:grid-cols-5 xl:grid-cols-5"
              metrics={Object.entries(ITEM_LABELS).map(([type, label]) => ({
                label,
                value: data && (data.verifiedItems.find(({ itemType }) => itemType === type)?.quantity ?? 0),
              }))}
            />
          </section>
        )}
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <Panel title="Awaiting verification" action={viewAll('/admin/verification/deliveries')}>
            <QueryContent query={awaiting}>
              {(items) => <DeliveryList deliveries={items.slice(0, ROWS)} empty="No deliveries are waiting" />}
            </QueryContent>
          </Panel>
          <Panel title="Recently verified" action={viewAll('/admin/verification/receipts')}>
            <QueryContent query={receipts}>{({ items }) => <ReceiptList receipts={items} limit={ROWS} />}</QueryContent>
          </Panel>
        </div>
        <Panel title="Recent verification activity" action={viewAll('/admin/verification/history')}>
          <QueryContent query={history}>{({ items }) => <EventList events={items.slice(0, ROWS)} />}</QueryContent>
        </Panel>
      </div>
    </>
  )
}

export function AwaitingPage() {
  return (
    <>
      <Toolbar />
      <AwaitingView />
    </>
  )
}

export function ReceiptsPage() {
  return (
    <>
      <Toolbar />
      <ReceiptsView />
    </>
  )
}

export const ReceiptPage = () => <Receipt deliveryId={useParams().deliveryId ?? ''} />

export function DiscrepanciesPage() {
  return (
    <>
      <Toolbar />
      <DiscrepanciesView />
    </>
  )
}

export function HistoryPage() {
  return (
    <>
      <Toolbar />
      <AuditHistory
        label="Verification history"
        actions={VERIFICATION_ACTIONS}
        useEvents={useVerificationHistory}
        csvName="verification-history"
        empty="Arrivals, verified handovers and discrepancies are recorded here."
      />
    </>
  )
}
