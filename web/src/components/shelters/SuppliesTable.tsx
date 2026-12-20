import { StatusIndicator } from '@/components/common/StatusIndicator'
import { ITEM_LABELS } from '@/features/inventory/labels'
import type { Shelter } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'

export function SuppliesTable({ stock }: { stock: Shelter['stock'] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full" aria-label="On-site supplies">
        <thead>
          <tr className="border-b bg-slate-50 text-left text-xs text-muted-foreground">
            <th scope="col" className="h-9 px-4 font-medium">Item</th>
            <th scope="col" className="px-3 text-right font-medium">Usable</th>
            <th scope="col" className="px-4 font-medium">Last updated</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {stock.map((item) => (
            <tr key={item.itemType}>
              <td className="px-4 py-2.5 font-medium">{ITEM_LABELS[item.itemType]}</td>
              <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{item.reportedAt ? formatNumber(item.usableQuantity) : '-'}</td>
              <td className="px-4 py-2.5 text-xs text-muted-foreground">
                {item.reportedAt ? (
                  `${formatDateTime(item.reportedAt)} by ${item.reportedByName}`
                ) : (
                  <StatusIndicator tone="neutral" label="Not reported yet" />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
