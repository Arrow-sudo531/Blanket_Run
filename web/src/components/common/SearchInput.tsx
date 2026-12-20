import { Search } from 'lucide-react'
import type { ComponentProps } from 'react'
import { cn } from 'cn'
import { Input } from '@/components/ui/input'

export function SearchInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
      <Input type="search" className="bg-card pl-8" {...props} />
    </div>
  )
}
