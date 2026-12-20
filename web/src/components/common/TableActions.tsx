import { Download, RefreshCw } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'

interface TableActionsProps {
  onRefresh: () => void
  refreshing: boolean
  onExport: () => void
  /** Exporting nothing would only produce a header row. */
  canExport: boolean
}

export function TableActions({ onRefresh, refreshing, onExport, canExport }: TableActionsProps) {
  return (
    <div className="flex gap-2">
      <Button variant="outline" onClick={onRefresh} disabled={refreshing}>
        <RefreshCw className={cn(refreshing && 'animate-spin')} />
        Refresh
      </Button>
      <Button variant="outline" onClick={onExport} disabled={!canExport}>
        <Download />
        Export CSV
      </Button>
    </div>
  )
}
