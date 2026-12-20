import { cn } from 'cn'
import { STOCK_LEVEL_LABELS, stockLevel } from '@/features/inventory/labels'
import type { CentreStatus } from '@/types/api'

export type Tone = 'good' | 'warning' | 'critical' | 'neutral'

const DOT: Record<Tone, string> = {
  good: 'bg-emerald-600',
  warning: 'bg-amber-500',
  critical: 'bg-red-600',
  neutral: 'bg-slate-400',
}

/** A coloured dot that always comes with its meaning in words. */
export function StatusIndicator({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
      <span className={cn('size-2 rounded-full', DOT[tone])} aria-hidden />
      {label}
    </span>
  )
}

const LEVEL_TONE = { IN_STOCK: 'good', LOW: 'warning', OUT: 'critical' } as const

export function StockStatus({ available }: { available: number }) {
  const level = stockLevel(available)
  return <StatusIndicator tone={LEVEL_TONE[level]} label={STOCK_LEVEL_LABELS[level]} />
}

export function ActiveIndicator({ status }: { status: CentreStatus }) {
  return status === 'ACTIVE' ? (
    <StatusIndicator tone="good" label="Active" />
  ) : (
    <StatusIndicator tone="neutral" label="Inactive" />
  )
}
