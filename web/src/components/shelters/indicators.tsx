import { AlertTriangle } from 'lucide-react'
import { cn } from 'cn'
import { StatusIndicator, type Tone } from '@/components/common/StatusIndicator'
import { isActive, occupancyLevel, occupancyRate, onSite, REQUEST_STATUS_LABELS, URGENCY_LABELS, type OccupancyLevel } from '@/features/shelters/labels'
import type { RequestStatus, Shelter, SupplyRequest, UrgencyLevel } from '@/types/api'
import { formatDateTime, formatDay, formatNumber, formatPercent } from '@/utils/format'

const STATUS_TONE: Record<RequestStatus, Tone> = {
  OPEN: 'warning',
  PARTIALLY_COMMITTED: 'warning',
  FULLY_COMMITTED: 'good',
  PARTIALLY_FULFILLED: 'warning',
  FULFILLED: 'good',
  CANCELLED: 'neutral',
}

export const RequestStatusIndicator = ({ status }: { status: RequestStatus }) => (
  <StatusIndicator tone={STATUS_TONE[status]} label={REQUEST_STATUS_LABELS[status]} />
)

export function Urgency({ urgency }: { urgency: UrgencyLevel }) {
  if (urgency !== 'CRITICAL') {
    return <span className={cn('text-xs', urgency === 'HIGH' ? 'font-medium' : 'text-muted-foreground')}>{URGENCY_LABELS[urgency]}</span>
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
      <AlertTriangle className="size-3.5" aria-hidden />
      {URGENCY_LABELS[urgency]}
    </span>
  )
}

export function RequiredBy({ request }: { request: SupplyRequest }) {
  if (!request.requiredBy) return <span className="text-muted-foreground">Not set</span>
  const overdue = isActive(request) && new Date(request.requiredBy) < new Date()
  return (
    <time dateTime={request.requiredBy} title={formatDateTime(request.requiredBy)} className="whitespace-nowrap">
      {formatDay(request.requiredBy)}
      {overdue && <span className="font-medium text-red-700"> (overdue)</span>}
    </time>
  )
}

const LEVEL_FILL: Record<OccupancyLevel, string> = { SPACE: 'bg-slate-500', NEARLY_FULL: 'bg-amber-500', OVER: 'bg-red-600' }

/** Occupants against capacity. The bar stops at 100%; the figures beside it do not. */
export function OccupancyBar({ shelter, label }: { shelter: Shelter; label?: string }) {
  const rate = occupancyRate(shelter)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-xs tabular-nums">
        <span>
          {formatNumber(shelter.currentOccupancy)} of {formatNumber(shelter.capacity)}
        </span>
        <span className={cn(rate > 1 ? 'font-semibold text-red-700' : 'text-muted-foreground')}>
          {formatPercent(rate)}
          {rate > 1 && ', over capacity'}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label ?? `Occupancy of ${shelter.name}`}
        aria-valuemin={0}
        aria-valuemax={shelter.capacity}
        aria-valuenow={Math.min(shelter.currentOccupancy, shelter.capacity)}
        aria-valuetext={`${shelter.currentOccupancy} of ${shelter.capacity}`}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-200"
      >
        <div className={cn('h-full rounded-full', LEVEL_FILL[occupancyLevel(shelter)])} style={{ width: `${Math.min(rate, 1) * 100}%` }} />
      </div>
    </div>
  )
}

/** Blankets already on site against the people there now. */
export function BlanketCoverage({ shelter }: { shelter: Shelter }) {
  const blankets = onSite(shelter, 'BLANKETS')
  if (!blankets?.reportedAt) return <StatusIndicator tone="neutral" label="Blankets not reported" />
  if (shelter.currentOccupancy === 0) return <StatusIndicator tone="neutral" label={`${formatNumber(blankets.usableQuantity)} blankets, no occupants`} />
  const ratio = blankets.usableQuantity / shelter.currentOccupancy
  return (
    <StatusIndicator
      tone={ratio >= 1 ? 'good' : ratio >= 0.5 ? 'warning' : 'critical'}
      label={`${formatNumber(blankets.usableQuantity)} blankets for ${formatNumber(shelter.currentOccupancy)} people`}
    />
  )
}
