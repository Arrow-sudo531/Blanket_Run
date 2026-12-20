import { LogOut } from 'lucide-react'
import type { ReactElement } from 'react'
import { NavLink } from 'react-router'
import { cn } from 'cn'
import { BrandMark } from '@/components/common/BrandMark'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuth } from '@/hooks/useAuth'
import type { NavItem, NavSection } from './navigation'

interface LinkProps {
  collapsed?: boolean
  onNavigate?: () => void
}

export function SidebarNav({ navigation, collapsed = false, onNavigate }: LinkProps & { navigation: NavSection[] }) {
  return (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className={cn('flex h-14 shrink-0 items-center gap-2.5 border-b border-slate-800', collapsed ? 'justify-center' : 'px-4')}>
        <BrandMark className="w-6 text-amber-500" />
        {!collapsed && <span className="text-base font-semibold text-white">WarmMesh</span>}
      </div>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-2 py-3">
        {navigation.map(({ heading, items, signOut }) => (
          <div key={heading} className="mb-4">
            <p className={cn('mb-1 px-2.5 text-xs text-slate-400', collapsed && 'sr-only')}>{heading}</p>
            <ul className="grid gap-0.5">
              {items.map((item) => (
                <li key={item.path}>
                  <SidebarLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
              {signOut && (
                <li>
                  <SignOutButton collapsed={collapsed} />
                </li>
              )}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}

const ENTRY = 'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-amber-500'
const INACTIVE = 'hover:bg-slate-800 hover:text-white'

function SidebarLink({ item, collapsed = false, onNavigate }: { item: NavItem } & LinkProps) {
  return withTooltip(
    item.label,
    collapsed,
    <NavLink
      to={item.path}
      onClick={onNavigate}
      aria-label={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          ENTRY,
          collapsed && 'justify-center',
          isActive ? 'bg-slate-700 text-white [&_svg]:text-amber-400' : INACTIVE,
        )
      }
    >
      <item.icon className="size-4 shrink-0" aria-hidden />
      {!collapsed && item.label}
    </NavLink>,
  )
}

function SignOutButton({ collapsed }: { collapsed: boolean }) {
  const { signOut } = useAuth()
  return withTooltip(
    'Log out',
    collapsed,
    <button
      type="button"
      onClick={() => void signOut()}
      aria-label={collapsed ? 'Log out' : undefined}
      className={cn(ENTRY, INACTIVE, collapsed && 'justify-center')}
    >
      <LogOut className="size-4 shrink-0" aria-hidden />
      {!collapsed && 'Log out'}
    </button>,
  )
}

/** A collapsed entry shows only its icon, so its name moves to a tooltip. */
function withTooltip(label: string, collapsed: boolean, entry: ReactElement) {
  return collapsed ? (
    <Tooltip>
      <TooltipTrigger asChild>{entry}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  ) : (
    entry
  )
}
