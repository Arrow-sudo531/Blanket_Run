import { AlertTriangle } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-md text-muted-foreground">{children}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <AlertTriangle className="size-5 text-destructive" aria-hidden />
      <p>{error.message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

export function RowSkeletons({ count }: { count: number }) {
  return (
    <div role="status" aria-label="Loading" className="grid gap-4 p-4">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className="h-5" />
      ))}
    </div>
  )
}

interface QueryContentProps<T> {
  query: { data: T | undefined; error: Error | null; refetch: () => unknown }
  skeletons?: number
  children: (data: T) => ReactNode
}

/** Loading and error states for one query. Old data stays up when only a background refresh failed. */
export function QueryContent<T>({ query, skeletons = 5, children }: QueryContentProps<T>) {
  if (query.data !== undefined) return children(query.data)
  return query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : <RowSkeletons count={skeletons} />
}
