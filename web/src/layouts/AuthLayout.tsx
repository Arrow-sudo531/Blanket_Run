import type { ReactNode } from 'react'
import { BrandMark } from '@/components/common/BrandMark'
import { BLANKET, STRIP } from '@/components/knit/chart'
import { Knit } from '@/components/knit/Knit'

/** The frame of the pages for signing in and signing up. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[3fr_2fr] lg:grid-rows-1">
      <div className="flex flex-col bg-slate-900 text-slate-300 lg:sticky lg:top-0 lg:h-dvh">
        <div className="p-6 lg:p-10 xl:px-14">
          <div className="flex items-center gap-2.5 text-white">
            <BrandMark className="w-8 text-amber-500" />
            <span className="text-lg font-semibold">WarmMesh</span>
          </div>
          <p className="mt-6 max-w-xl text-2xl leading-tight font-bold tracking-tight text-balance text-white lg:mt-10 lg:text-4xl xl:text-5xl xl:leading-[1.08]">
            Every blanket, followed to the shelter door.
          </p>
          <p className="mt-4 hidden max-w-md text-base leading-relaxed lg:block">
            Collection centres, volunteers and shelters share one record of the winter supplies on their way.
          </p>
        </div>
        <Knit design={STRIP} scale={0.5} quoteClassName="left-6" className="h-[233px] lg:hidden" />
        <Knit design={BLANKET} scale={0.75} quoteClassName="left-[45px] xl:left-[54px]" className="hidden min-h-0 flex-1 lg:block" />
      </div>
      <main className="flex justify-center p-6 pt-10 lg:items-center lg:pt-6">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  )
}
