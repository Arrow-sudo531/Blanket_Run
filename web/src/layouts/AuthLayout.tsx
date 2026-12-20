import type { ReactNode } from 'react'
import { BrandMark } from '@/components/common/BrandMark'

/** The frame of the pages for signing in and signing up. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[2fr_3fr]">
      <div className="flex flex-col justify-between bg-slate-900 p-6 text-slate-300 lg:p-10">
        <div className="flex items-center gap-2.5 text-white">
          <BrandMark className="w-7 text-amber-500" />
          <span className="text-lg font-semibold">WarmMesh</span>
        </div>
        <p className="mt-6 hidden max-w-sm text-xl leading-snug lg:block">
          Winter relief stock, from collection centre to shelter, in one shared record.
        </p>
      </div>
      <main className="flex justify-center p-6 pt-12 lg:items-center lg:pt-6">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  )
}
