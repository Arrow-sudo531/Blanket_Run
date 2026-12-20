import type { ReactNode } from 'react'
import { NavLink } from 'react-router'
import { cn } from 'cn'

interface ModuleToolbarProps {
  label: string
  tabs: { label: string; path: string }[]
  action?: ReactNode
}

/** Tabs for the pages of one module, with the page's main action beside them. */
export function ModuleToolbar({ label, tabs, action }: ModuleToolbarProps) {
  return (
    <div className="mb-4 flex flex-wrap-reverse items-end justify-between gap-x-4 gap-y-3 border-b">
      <nav aria-label={label} className="-mb-px flex max-w-full gap-5 overflow-x-auto [scrollbar-width:none]">
        {tabs.map((tab) => (
          <NavLink
            key={tab.path}
            to={tab.path}
            end
            className={({ isActive }) =>
              cn(
                'border-b-2 pt-1 pb-2.5 font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-ring',
                isActive ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      {action && <div className="mb-2.5">{action}</div>}
    </div>
  )
}
