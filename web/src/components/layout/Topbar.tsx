import { LogOut, Menu, PanelLeft } from 'lucide-react'
import { Fragment, useEffect, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { SearchInput } from '@/components/common/SearchInput'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/hooks/useAuth'
import { breadcrumbs } from './navigation'

export const ROLE_LABELS = {
  ADMIN: 'Administrator',
  COLLECTION_CENTRE: 'Collection centre',
  SHELTER: 'Shelter manager',
  VOLUNTEER: 'Volunteer',
}

interface TopbarProps {
  onOpenMenu: () => void
  onToggleSidebar: () => void
  sidebarCollapsed: boolean
}

export function Topbar({ onOpenMenu, onToggleSidebar, sidebarCollapsed }: TopbarProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const trail = breadcrumbs(pathname)
  const title = trail.at(-1)?.label ?? 'WarmMesh'
  // Only administrators can see stock, and these modules have a search of their own.
  const showSearch = /^\/admin\/(?!inventory|shelters|dispatch|verification)/.test(pathname)

  useEffect(() => {
    document.title = `${title} | WarmMesh`
  }, [title])

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const query = String(new FormData(event.currentTarget).get('q')).trim()
    if (query) void navigate(`/admin/inventory?q=${encodeURIComponent(query)}`)
  }

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-card px-3 sm:px-5">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="Open menu">
        <Menu />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="-ml-2 hidden text-muted-foreground lg:inline-flex"
        onClick={onToggleSidebar}
        aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!sidebarCollapsed}
      >
        <PanelLeft />
      </Button>
      <div className="min-w-0 flex-1">
        <nav aria-label="Breadcrumb" className="hidden text-xs text-muted-foreground sm:block">
          <ol className="flex gap-1.5">
            {trail.map((crumb, index) => (
              <Fragment key={crumb.label}>
                {index > 0 && <li aria-hidden>/</li>}
                <li aria-current={index === trail.length - 1 ? 'page' : undefined}>
                  {crumb.path ? (
                    <Link to={crumb.path} className="hover:text-foreground hover:underline">
                      {crumb.label}
                    </Link>
                  ) : (
                    crumb.label
                  )}
                </li>
              </Fragment>
            ))}
          </ol>
        </nav>
        <h1 className="truncate text-base leading-5 font-semibold">{title}</h1>
      </div>
      {showSearch && (
        <form role="search" onSubmit={search} className="hidden md:block">
          <SearchInput name="q" aria-label="Search stock by item or centre" placeholder="Search stock by item or centre" className="w-72" />
        </form>
      )}
      <UserMenu />
    </header>
  )
}

function UserMenu() {
  const { state, signOut } = useAuth()
  if (state.status !== 'signedIn') return null
  const { name, email, role } = state.user
  const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="h-10 gap-2 px-2" aria-label="Account menu">
          <span className="grid size-7 place-items-center rounded-full bg-slate-200 text-xs font-semibold" aria-hidden>
            {initials}
          </span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block max-w-40 truncate">{name}</span>
            <span className="block text-xs font-normal text-muted-foreground">{ROLE_LABELS[role]}</span>
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
