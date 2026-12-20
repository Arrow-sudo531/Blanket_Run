import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { StatusIndicator } from '@/components/common/StatusIndicator'
import { ShelterToolbar } from '@/components/shelters/ShelterToolbar'
import { StockVersusDemand } from '@/components/shelters/StockVersusDemand'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useDemand } from '@/features/shelters/queries'
import type { DemandOverview } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'

type Item = DemandOverview['items'][number]

export default function DemandPage() {
  return (
    <>
      <ShelterToolbar />
      <div className="grid gap-4">
        <StockVersusDemand linked={false} />
        <Panel title="Comparison">
          <QueryContent query={useDemand()}>{(data) => <Comparison {...data} />}</QueryContent>
        </Panel>
      </div>
    </>
  )
}

const FIGURES: { header: string; value: (item: Item) => number }[] = [
  { header: 'Available at active centres', value: (item) => item.availableStock },
  { header: 'Outstanding demand', value: (item) => item.outstandingDemand },
  { header: 'Supply gap', value: (item) => item.supplyGap },
  { header: 'Surplus', value: (item) => item.surplus },
  { header: 'Active requests', value: (item) => item.activeRequests },
  { header: 'Already at shelters', value: (item) => item.onSiteAtShelters },
]

function balance(item: Item) {
  if (item.supplyGap > 0) return <StatusIndicator tone="critical" label={`Short by ${formatNumber(item.supplyGap)}`} />
  if (item.surplus > 0) return <StatusIndicator tone="good" label={`${formatNumber(item.surplus)} to spare`} />
  return <StatusIndicator tone="neutral" label={item.outstandingDemand > 0 ? 'Exactly covered' : 'No stock or demand'} />
}

function Comparison({ items, generatedAt }: DemandOverview) {
  const total = (value: (item: Item) => number) => formatNumber(items.reduce((sum, item) => sum + value(item), 0))
  const idleStock = items.reduce((sum, item) => sum + item.stockAtInactiveCentres, 0)
  const idleDemand = items.reduce((sum, item) => sum + item.demandAtInactiveShelters, 0)
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full" aria-label="Stock and demand">
          <thead>
            <tr className="border-b bg-slate-50 text-left text-xs text-muted-foreground">
              <th scope="col" className="h-10 px-4 font-medium">Item</th>
              {FIGURES.map(({ header }) => (
                <th key={header} scope="col" className="px-3 text-right font-medium whitespace-nowrap">{header}</th>
              ))}
              <th scope="col" className="px-4 font-medium">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.map((item) => (
              <tr key={item.itemType}>
                <th scope="row" className="px-4 py-2.5 text-left font-medium whitespace-nowrap">{ITEM_LABELS[item.itemType]}</th>
                {FIGURES.map(({ header, value }) => (
                  <td key={header} className="px-3 py-2.5 text-right tabular-nums">{formatNumber(value(item))}</td>
                ))}
                <td className="px-4 py-2.5">{balance(item)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-1 border-t px-4 py-3 text-xs text-muted-foreground">
        <p>
          Outstanding demand is the open quantity of active requests from active shelters. Supplies already at shelters are listed separately and are never
          part of available stock. Nothing here reserves or allocates stock.
        </p>
        {idleStock > 0 && <p>Not counted: {total((item) => item.stockAtInactiveCentres)} items at inactive collection centres.</p>}
        {idleDemand > 0 && <p>Not counted: {total((item) => item.demandAtInactiveShelters)} items requested by inactive shelters.</p>}
        <p>Calculated {formatDateTime(generatedAt)}.</p>
      </div>
    </>
  )
}
