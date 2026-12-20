import { Input } from '@/components/ui/input'
import { todayIso } from '@/utils/format'

interface DateRangeProps {
  from: string
  to: string
  onFrom: (value: string) => void
  onTo: (value: string) => void
}

/** Each bound limits the other, so the pickers cannot offer a range that ends before it starts. */
export function DateRange({ from, to, onFrom, onTo }: DateRangeProps) {
  return (
    <div className="flex items-center gap-2 text-muted-foreground">
      <Input type="date" aria-label="From date" className="w-36 bg-card" value={from} max={to || todayIso()} onChange={(event) => onFrom(event.target.value)} />
      to
      <Input type="date" aria-label="To date" className="w-36 bg-card" value={to} min={from} max={todayIso()} onChange={(event) => onTo(event.target.value)} />
    </div>
  )
}
