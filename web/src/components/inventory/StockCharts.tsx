import { lazy, Suspense } from 'react'
import { Panel } from '@/components/common/Panel'
import { QueryContent, RowSkeletons } from '@/components/common/States'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useSummary } from '@/features/inventory/queries'
import type { StockTotals } from '@/types/api'
import { formatNumber } from '@/utils/format'

const RankedBarChart = lazy(() => import('@/components/common/RankedBarChart'))

const bar = (name: string, totals: StockTotals) => ({
  name,
  value: totals.available,
  note: `${formatNumber(totals.totalReceived)} received in total`,
})

function ChartPanel({ title, by }: { title: string; by: 'category' | 'centre' }) {
  return (
    <Panel title={title}>
      <QueryContent query={useSummary()} skeletons={4}>
        {(data) => (
          <Suspense fallback={<RowSkeletons count={4} />}>
            <RankedBarChart
              bars={
                by === 'category'
                  ? data.byCategory.map(({ itemType, totals }) => bar(ITEM_LABELS[itemType], totals))
                  : data.byCentre.map(({ centreName, totals }) => bar(centreName, totals))
              }
              unit="available"
              empty="No stock available"
              overflow="The stock table lists them all."
            />
          </Suspense>
        )}
      </QueryContent>
    </Panel>
  )
}

export const StockByCategory = () => <ChartPanel title="Available stock by item" by="category" />
export const StockByCentre = () => <ChartPanel title="Available stock by centre" by="centre" />
