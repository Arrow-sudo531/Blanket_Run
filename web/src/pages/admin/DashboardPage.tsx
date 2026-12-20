import { Link } from 'react-router'
import { EventList } from '@/components/audit/EventList'
import { Panel } from '@/components/common/Panel'
import { EmptyState, ErrorState, QueryContent, RowSkeletons } from '@/components/common/States'
import { AddDonationButton } from '@/components/inventory/DonationDialog'
import { MetricStrip } from '@/components/inventory/MetricStrip'
import { StockByCategory, StockByCentre } from '@/components/inventory/StockCharts'
import { StockVersusDemand } from '@/components/shelters/StockVersusDemand'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useCentres, useRecentAuditEvents, useRecentDonations } from '@/features/inventory/queries'
import { formatDate, formatNumber } from '@/utils/format'

const RECENT = 6

export default function DashboardPage() {
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground">Stock across all collection centres, and what shelters still need.</p>
        <AddDonationButton />
      </div>
      <MetricStrip />
      <StockVersusDemand />
      <div className="grid gap-4 xl:grid-cols-2">
        <StockByCategory />
        <StockByCentre />
        <RecentDonations />
        <RecentActivity />
      </div>
    </div>
  )
}

const viewAll = (to: string) => (
  <Link to={to} className="text-xs underline underline-offset-2 hover:text-primary">
    View all
  </Link>
)

function RecentDonations() {
  const { data, error, refetch } = useRecentDonations(RECENT)
  return (
    <Panel title="Latest donations" action={viewAll('/admin/inventory/donations')}>
      {error && !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data ? (
        <RowSkeletons count={RECENT} />
      ) : data.length === 0 ? (
        <EmptyState title="No donations yet">Add a donation to see it here.</EmptyState>
      ) : (
        <ul className="divide-y">
          {data.map((donation) => (
            <li key={donation.donationId} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-medium">{ITEM_LABELS[donation.itemType]}</p>
                <p className="truncate text-xs text-muted-foreground">{donation.centreName}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums">{formatNumber(donation.quantity)}</p>
                <p className="text-xs text-muted-foreground">{formatDate(donation.receivedAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}

function RecentActivity() {
  const { data: centres } = useCentres()
  return (
    <Panel title="Latest stock activity" action={viewAll('/admin/inventory/history')}>
      <QueryContent query={useRecentAuditEvents(RECENT)} skeletons={RECENT}>
        {(events) => <EventList events={events} centreName={(id) => centres?.find((centre) => centre.centreId === id)?.name ?? id} />}
      </QueryContent>
    </Panel>
  )
}
