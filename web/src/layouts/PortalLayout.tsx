import { Suspense, useState } from 'react'
import { Outlet } from 'react-router'
import { cn } from 'cn'
import { RowSkeletons } from '@/components/common/States'
import type { NavSection } from '@/components/layout/navigation'
import { SidebarNav } from '@/components/layout/SidebarNav'
import { Topbar } from '@/components/layout/Topbar'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'

const COLLAPSED_KEY = 'warmmesh.sidebarCollapsed'

/** Sidebar, top bar and page area, shared by every portal. */
export function PortalLayout({ navigation }: { navigation: NavSection[] }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === 'true')
  const [menuOpen, setMenuOpen] = useState(false)

  const toggle = () => {
    localStorage.setItem(COLLAPSED_KEY, String(!collapsed))
    setCollapsed(!collapsed)
  }

  return (
    <div className="flex min-h-dvh">
      <aside className={cn('sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-150 lg:block', collapsed ? 'w-16' : 'w-60')}>
        <SidebarNav navigation={navigation} collapsed={collapsed} />
      </aside>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" showCloseButton={false} className="w-64 gap-0 border-0 p-0">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <SidebarNav navigation={navigation} onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setMenuOpen(true)} onToggleSidebar={toggle} sidebarCollapsed={collapsed} />
        <main className="mx-auto w-full max-w-[1500px] flex-1 p-4 sm:p-5">
          <Suspense fallback={<RowSkeletons count={6} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
