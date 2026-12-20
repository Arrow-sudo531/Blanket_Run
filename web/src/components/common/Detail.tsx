import type { ReactNode } from 'react'
import { cn } from 'cn'

export function DetailList({ className, children }: { className?: string; children: ReactNode }) {
  return <dl className={cn('grid grid-cols-[8.5rem_1fr] gap-x-3 gap-y-2.5', className)}>{children}</dl>
}

export function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  )
}
