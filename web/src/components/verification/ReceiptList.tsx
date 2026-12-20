import { Link } from 'react-router'
import { EmptyState } from '@/components/common/States'
import { supplies } from '@/features/dispatch/labels'
import { usePortal } from '@/hooks/usePortal'
import type { DeliveryReceipt } from '@/types/api'
import { formatDateTime } from '@/utils/format'

/** The latest receipts, for dashboards. */
export function ReceiptList({ receipts, limit = 6 }: { receipts: DeliveryReceipt[]; limit?: number }) {
  const { admin, receipts: path } = usePortal()
  if (receipts.length === 0) return <EmptyState title="No verified deliveries yet" />
  return (
    <ul className="divide-y">
      {receipts.slice(0, limit).map((r) => (
        <li key={r.deliveryId} className="px-4 py-2.5">
          <div className="flex items-baseline justify-between gap-4">
            <Link to={`${path}/${r.deliveryId}`} className="truncate font-medium hover:underline">
              {supplies({ quantity: r.receivedQuantity, itemType: r.itemType })}
              {admin && ` to ${r.shelterName}`}
            </Link>
            <time dateTime={r.verifiedAt} className="shrink-0 text-xs text-muted-foreground">
              {formatDateTime(r.verifiedAt)}
            </time>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            From {r.centreName}, with {r.volunteerName}
          </p>
        </li>
      ))}
    </ul>
  )
}
