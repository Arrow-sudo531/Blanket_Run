import { MetricGrid } from '@/components/common/MetricGrid'
import { useSummary } from '@/features/inventory/queries'
import { formatNumber } from '@/utils/format'

/** The six headline figures, straight from the summary endpoint. */
export function MetricStrip() {
  const { data, error, refetch } = useSummary()
  const totals = data?.totals
  return (
    <MetricGrid
      error={error}
      onRetry={() => void refetch()}
      metrics={[
        { label: 'Total received', value: totals?.totalReceived },
        { label: 'Available', value: totals?.available },
        { label: 'Reserved', value: totals?.reserved, note: 'For claimed deliveries' },
        { label: 'In transit', value: totals?.inTransit, note: 'Collected, not verified yet' },
        { label: 'Delivered', value: totals?.delivered, note: 'Confirmed by shelters' },
        { label: 'Active centres', value: data?.activeCentres, note: data && `of ${formatNumber(data.totalCentres)} registered` },
      ]}
    />
  )
}
