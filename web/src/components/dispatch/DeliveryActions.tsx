import { Button } from '@/components/ui/button'
import { ACTION_NAMES, actionsFor, supplies, type DeliveryAction } from '@/features/dispatch/labels'
import type { Delivery } from '@/types/api'

interface DeliveryActionsProps {
  delivery: Delivery
  onOpen: (action: DeliveryAction) => void
  /** For table rows: small, and without the steps that are rarely needed. */
  compact?: boolean
}

/** The steps that are possible now. One that the delivery is waiting for stands out. */
export function DeliveryActions({ delivery, onOpen, compact }: DeliveryActionsProps) {
  const actions = actionsFor(delivery).filter((action) => !compact || action !== 'problem')
  return actions.map((action, index) => (
    <Button
      key={action}
      size={compact ? 'xs' : 'default'}
      variant={action === 'pickup' || (delivery.status === 'REQUIRES_REVIEW' && index === 0) ? 'default' : 'outline'}
      onClick={() => onOpen(action)}
      aria-label={`${ACTION_NAMES[action]}: ${supplies(delivery)} to ${delivery.shelter.name}`}
    >
      {ACTION_NAMES[action]}
    </Button>
  ))
}
