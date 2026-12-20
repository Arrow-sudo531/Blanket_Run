import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { Panel } from '@/components/common/Panel'
import { QueryContent, RowSkeletons } from '@/components/common/States'
import { useDemand } from '@/features/shelters/queries'

const DemandChart = lazy(() => import('./DemandChart'))

export function StockVersusDemand({ linked = true }: { linked?: boolean }) {
  return (
    <Panel
      title="Stock and demand by item"
      action={
        linked && (
          <Link to="/admin/shelters/demand" className="text-xs underline underline-offset-2 hover:text-primary">
            Demand overview
          </Link>
        )
      }
    >
      <QueryContent query={useDemand()}>
        {({ items }) => (
          <Suspense fallback={<RowSkeletons count={5} />}>
            <DemandChart items={items} />
          </Suspense>
        )}
      </QueryContent>
    </Panel>
  )
}
