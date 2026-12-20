import { cn } from 'cn'
import { ErrorState } from '@/components/common/States'
import { Skeleton } from '@/components/ui/skeleton'
import { formatNumber } from '@/utils/format'

export interface Metric {
  label: string
  /** Undefined while loading. */
  value: number | undefined
  note?: string
}

/** Headline figures. Shows an error only when there is nothing older to show. */
export function MetricGrid({ metrics, error, onRetry, className }: { metrics: Metric[]; error: Error | null; onRetry: () => void; className?: string }) {
  if (error && metrics.some(({ value }) => value === undefined)) {
    return (
      <div className="rounded-lg border bg-card">
        <ErrorState error={error} onRetry={onRetry} />
      </div>
    )
  }
  return (
    <dl className={cn('grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-3 xl:grid-cols-6', className)}>
      {metrics.map(({ label, value, note }) => (
        <div key={label} className="bg-card px-4 py-3">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums">
            {value === undefined ? <Skeleton className="h-8 w-20" /> : formatNumber(value)}
          </dd>
          {note && <dd className="mt-0.5 text-xs text-muted-foreground">{note}</dd>}
        </div>
      ))}
    </dl>
  )
}
