import {
  BarChart3,
  Building2,
  CloudSnow,
  HandHeart,
  History,
  LayoutDashboard,
  Package,
  QrCode,
  ReceiptText,
  Scale,
  Settings,
  Truck,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { matchPath } from 'react-router'

export interface NavItem {
  label: string
  path: string
  icon: LucideIcon
}

export interface NavSection {
  heading: string
  items: NavItem[]
  /** Ends the section with a sign-out button. */
  signOut?: boolean
}

export const ADMIN_NAVIGATION: NavSection[] = [
  { heading: 'Overview', items: [{ label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard }] },
  {
    heading: 'Operations',
    items: [
      { label: 'Donation Inventory', path: '/admin/inventory', icon: Package },
      { label: 'Shelter Requests', path: '/admin/shelters', icon: HandHeart },
      { label: 'Weather Monitoring', path: '/admin/weather', icon: CloudSnow },
      { label: 'Intelligent Allocation', path: '/admin/allocation', icon: Scale },
      { label: 'Dispatch Management', path: '/admin/dispatch', icon: Truck },
      { label: 'QR Verification', path: '/admin/verification', icon: QrCode },
    ],
  },
  { heading: 'Reporting', items: [{ label: 'Impact Analytics', path: '/admin/analytics', icon: BarChart3 }] },
  { heading: 'System', items: [{ label: 'Settings', path: '/admin/settings', icon: Settings }] },
]

export const SHELTER_NAVIGATION: NavSection[] = [
  { heading: 'Overview', items: [{ label: 'Dashboard', path: '/shelter/dashboard', icon: LayoutDashboard }] },
  {
    heading: 'Operations',
    items: [
      { label: 'My Shelter', path: '/shelter/profile', icon: Building2 },
      { label: 'On-Site Supplies', path: '/shelter/stock', icon: Package },
      { label: 'Supply Requests', path: '/shelter/requests', icon: HandHeart },
      { label: 'QR Verification', path: '/shelter/verify', icon: QrCode },
      { label: 'Delivery Receipts', path: '/shelter/delivery-receipts', icon: ReceiptText },
      { label: 'Request History', path: '/shelter/history', icon: History },
    ],
  },
  {
    heading: 'Future features',
    items: [
      { label: 'Weather Alerts', path: '/shelter/weather', icon: CloudSnow },
      { label: 'Incoming Deliveries', path: '/shelter/incoming-deliveries', icon: Truck },
    ],
  },
  { heading: 'System', items: [{ label: 'Profile', path: '/shelter/account', icon: UserRound }], signOut: true },
]

export const INVENTORY_TABS = [
  { label: 'Stock', path: '/admin/inventory' },
  { label: 'Donations', path: '/admin/inventory/donations' },
  { label: 'Collection centres', path: '/admin/inventory/centres' },
  { label: 'Audit history', path: '/admin/inventory/history' },
]

export const SHELTER_TABS = [
  { label: 'Overview', path: '/admin/shelters' },
  { label: 'Shelter directory', path: '/admin/shelters/directory' },
  { label: 'Applications', path: '/admin/shelters/applications' },
  { label: 'Supply requests', path: '/admin/shelters/requests' },
  { label: 'Demand overview', path: '/admin/shelters/demand' },
  { label: 'Request history', path: '/admin/shelters/history' },
]

export const DISPATCH_TABS = [
  { label: 'Command centre', path: '/admin/dispatch' },
  { label: 'Delivery orders', path: '/admin/dispatch/orders' },
  { label: 'Volunteers', path: '/admin/dispatch/volunteers' },
  { label: 'Reallocation', path: '/admin/dispatch/reallocation' },
  { label: 'Dispatch history', path: '/admin/dispatch/history' },
]

export const VERIFICATION_TABS = [
  { label: 'Overview', path: '/admin/verification' },
  { label: 'Awaiting verification', path: '/admin/verification/deliveries' },
  { label: 'Receipts', path: '/admin/verification/receipts' },
  { label: 'Discrepancies', path: '/admin/verification/discrepancies' },
  { label: 'Verification history', path: '/admin/verification/history' },
]

/** Pages below a navigation item. The first match counts, so fixed paths come before parameters. */
const SUBPAGES: { label: string; path: string; parent?: { label: string; path: string } }[] = [
  ...INVENTORY_TABS.slice(1),
  ...SHELTER_TABS.slice(1),
  ...DISPATCH_TABS.slice(1),
  ...VERIFICATION_TABS.slice(1),
  { label: 'Receipt', path: '/admin/verification/receipts/:deliveryId', parent: VERIFICATION_TABS[2] },
  { label: 'Confirm receipt', path: '/shelter/verify/confirmation' },
  { label: 'Receipt', path: '/shelter/delivery-receipts/:deliveryId' },
  { label: 'New delivery order', path: '/admin/dispatch/create', parent: DISPATCH_TABS[1] },
  { label: 'Delivery details', path: '/admin/dispatch/orders/:deliveryId', parent: DISPATCH_TABS[1] },
  { label: 'Application details', path: '/admin/shelters/applications/:applicantId', parent: SHELTER_TABS[2] },
  { label: 'New request', path: '/admin/shelters/requests/new', parent: SHELTER_TABS[3] },
  { label: 'Request details', path: '/admin/shelters/requests/:requestId', parent: SHELTER_TABS[3] },
  { label: 'Edit shelter', path: '/admin/shelters/:shelterId/edit', parent: SHELTER_TABS[1] },
  { label: 'Shelter details', path: '/admin/shelters/:shelterId', parent: SHELTER_TABS[1] },
  { label: 'Edit details', path: '/shelter/profile/edit' },
  { label: 'New request', path: '/shelter/requests/new' },
  { label: 'Request details', path: '/shelter/requests/:requestId' },
]

/** The page title, preceded by the sections it belongs to. */
export function breadcrumbs(pathname: string): { label: string; path?: string }[] {
  for (const { heading, items } of [...ADMIN_NAVIGATION, ...SHELTER_NAVIGATION]) {
    const item = items.find(({ path }) => pathname === path || pathname.startsWith(`${path}/`))
    if (!item) continue
    const page = SUBPAGES.find(({ path }) => matchPath(path, pathname))
    return page
      ? [{ label: heading }, { label: item.label, path: item.path }, ...(page.parent ? [page.parent] : []), { label: page.label }]
      : [{ label: heading }, { label: item.label }]
  }
  return []
}
