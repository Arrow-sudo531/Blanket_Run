import { Link } from 'react-router'
import { EmptyState } from '@/components/common/States'
import { Urgency } from '@/components/shelters/indicators'
import { attention, supplies } from '@/features/dispatch/labels'
import type { Delivery } from '@/types/api'
import { DeliveryStatusIndicator } from './indicators'

/** A short list for dashboards; the order table has every column. */
export function DeliveryList({ deliveries, empty, reasons }: { deliveries: Delivery[]; empty: string; reasons?: boolean }) {
  if (deliveries.length === 0) return <EmptyState title={empty} />
  return (
    <ul className="divide-y">
      {deliveries.map((delivery) => (
        <li key={delivery.deliveryId} className="flex items-center justify-between gap-4 px-4 py-2.5">
          <div className="min-w-0">
            <Link to={`/admin/dispatch/orders/${delivery.deliveryId}`} className="block truncate font-medium hover:underline">
              {supplies(delivery)} to {delivery.shelter.name}
            </Link>
            {reasons ? (
              <p className="text-xs break-words">{attention(delivery)}</p>
            ) : (
              <p className="truncate text-xs text-muted-foreground">
                From {delivery.centre.name}
                {delivery.volunteer && `, with ${delivery.volunteer.name}`}
              </p>
            )}
          </div>
          <div className="grid shrink-0 justify-items-end gap-0.5">
            <Urgency urgency={delivery.priority} />
            <DeliveryStatusIndicator status={delivery.status} />
          </div>
        </li>
      ))}
    </ul>
  )
}
