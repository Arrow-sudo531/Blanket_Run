import { EmptyState } from '@/components/common/States'
import { ACTION_LABELS, describeEvent } from '@/features/audit/labels'
import type { AuditEvent } from '@/types/api'
import { formatDateTime } from '@/utils/format'

interface EventListProps {
  events: AuditEvent[]
  centreName?: (id: string) => string
  /** Shows whole descriptions and who acted, instead of one line per event. */
  detailed?: boolean
}

export function EventList({ events, centreName, detailed }: EventListProps) {
  if (events.length === 0) return <EmptyState title="No activity yet" />
  return (
    <ul className="divide-y">
      {events.map((event) => {
        const description = describeEvent(event, centreName)
        return (
          <li key={event.eventId} className="px-4 py-2.5">
            <div className="flex items-baseline justify-between gap-4">
              <p className="font-medium">{ACTION_LABELS[event.action]}</p>
              <time dateTime={event.timestamp} className="shrink-0 text-xs text-muted-foreground">
                {formatDateTime(event.timestamp)}
              </time>
            </div>
            {detailed ? (
              <>
                <p className="mt-0.5 break-words">{description}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">by {event.performedByName}</p>
              </>
            ) : (
              <p className="truncate text-xs text-muted-foreground" title={description}>
                {description}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}
