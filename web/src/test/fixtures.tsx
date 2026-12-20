import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { Toaster } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { Centre, Donation, InventoryItem, InventorySummary, StockTotals } from '@/types/api'

export const totals = (available: number): StockTotals => ({
  totalReceived: available,
  available,
  reserved: 0,
  inTransit: 0,
  delivered: 0,
  netAdjustments: 0,
})

export const centre = (over: Partial<Centre> = {}): Centre => ({
  centreId: 'CTR-1',
  name: 'North Depot',
  address: '1 Test Street',
  latitude: 1,
  longitude: 2,
  coordinatorName: 'Test Coordinator',
  contactNumber: '+00 0000000',
  pickupHours: { open: '09:00', close: '17:00' },
  status: 'ACTIVE',
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  inventory: totals(0),
  ...over,
})

export const stockItem = (over: Partial<InventoryItem> = {}): InventoryItem => ({
  centreId: 'CTR-1',
  centreName: 'North Depot',
  centreStatus: 'ACTIVE',
  itemType: 'BLANKETS',
  ...totals(100),
  version: 1,
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

export const donation = (over: Partial<Donation> = {}): Donation => ({
  donationId: 'DON-1',
  centreId: 'CTR-1',
  centreName: 'North Depot',
  itemType: 'BLANKETS',
  quantity: 40,
  condition: 'GOOD',
  donorName: null,
  notes: null,
  photoKeys: [],
  receivedAt: '2026-01-01',
  recordedBy: 'u',
  recordedByName: 'Test Admin',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

export const summary = (over: Partial<InventorySummary> = {}): InventorySummary => ({
  totals: totals(0),
  activeCentres: 0,
  totalCentres: 0,
  byCategory: [],
  byCentre: [],
  generatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

export function renderPage(page: ReactNode, path = '/admin/inventory') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>,
  )
}
