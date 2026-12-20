import { lazy, Suspense } from 'react'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import type { ShelterMapProps } from './ShelterMap'

const ShelterMap = lazy(() => import('./ShelterMap'))

/** The map library is large, so it only loads with the pages that show a map. */
export function LazyShelterMap({ className, ...props }: ShelterMapProps & { className?: string }) {
  return (
    <div className={cn('h-72 overflow-hidden', className)}>
      <Suspense fallback={<Skeleton className="h-full rounded-none" />}>
        <ShelterMap {...props} />
      </Suspense>
    </div>
  )
}
