import type { ReactNode } from 'react'
import { cn } from 'cn'

interface PanelProps {
  title?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}

export function Panel({ title, action, className, children }: PanelProps) {
  return (
    <section className={cn('min-w-0 rounded-lg border bg-card', className)} aria-label={title}>
      {title && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b px-4">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
