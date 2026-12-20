import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { dispatchApi } from '@/features/dispatch/api'
import { actionsFor } from '@/features/dispatch/labels'
import { inventoryApi } from '@/features/inventory/api'
import { shelterApi } from '@/features/shelters/api'
import DeliveryDetailsPage from '@/pages/admin/dispatch/DeliveryDetailsPage'
import NewOrderPage from '@/pages/admin/dispatch/NewOrderPage'
import OverviewPage from '@/pages/admin/dispatch/OverviewPage'
import { ApiError } from '@/services/apiClient'
import { claimed, delivery, dispatchSummary, inTransit, volunteer } from '@/test/dispatchFixtures'
import { centre, renderPage, stockItem } from '@/test/fixtures'
import { shelter, supplyRequest } from '@/test/shelterFixtures'
import type { Delivery } from '@/types/api'
import { DeliveriesView } from './DeliveriesView'
import { RegisterVolunteerButton } from './VolunteerDialogs'
import { VolunteersView } from './VolunteersView'

// Leaflet needs a real layout; what the map is given is what matters here.
vi.mock('@/components/shelters/LazyShelterMap', () => ({
  LazyShelterMap: ({ pins, connections = [] }: { pins: { name: string }[]; connections?: { note: string }[] }) => (
    <div data-testid="map">{[...pins.map(({ name }) => name), ...connections.map(({ note }) => note)].join('|')}</div>
  ),
}))

const ORDERS = '/admin/dispatch/orders'
const listed = (...items: Delivery[]) => vi.spyOn(dispatchApi, 'deliveries').mockResolvedValue({ items, truncated: false })
const rows = async (name: string) => within(await screen.findByRole('table', { name })).getAllByRole('row').slice(1)

beforeEach(() => {
  listed()
  vi.spyOn(dispatchApi, 'volunteers').mockResolvedValue([volunteer()])
  vi.spyOn(dispatchApi, 'plans').mockResolvedValue([])
  vi.spyOn(dispatchApi, 'deliveryHistory').mockResolvedValue([])
  vi.spyOn(dispatchApi, 'recentHistory').mockResolvedValue([])
  vi.spyOn(dispatchApi, 'summary').mockResolvedValue(dispatchSummary())
  vi.spyOn(inventoryApi, 'centres').mockResolvedValue([centre()])
  vi.spyOn(inventoryApi, 'stock').mockResolvedValue([stockItem()])
  vi.spyOn(shelterApi, 'shelters').mockResolvedValue([shelter()])
  vi.spyOn(shelterApi, 'requests').mockResolvedValue({ items: [supplyRequest()], truncated: false })
})

describe('Steps an administrator can take', () => {
  it('never offers to complete a delivery', () => {
    expect(actionsFor(delivery())).toEqual(['edit', 'cancel'])
    expect(actionsFor(claimed())).toContain('pickup')
    expect(actionsFor(inTransit())).toEqual(['reallocate', 'problem'])
    expect(actionsFor(inTransit({ status: 'AWAITING_VERIFICATION' }))).toEqual(['problem'])
    expect(actionsFor(inTransit({ status: 'REQUIRES_REVIEW', openDiscrepancyId: 'DSC-1' }))).toEqual(['reallocate', 'return'])
    expect(actionsFor(inTransit({ status: 'DELIVERED' }))).toEqual([])
    expect(actionsFor(delivery({ status: 'CANCELLED' }))).toEqual([])
    expect(actionsFor(inTransit({ status: 'REQUIRES_REVIEW' }))).toEqual(['reallocate', 'resume', 'return'])
    expect(actionsFor(inTransit({ status: 'REQUIRES_REVIEW', openPlanId: 'RAL-1' }))).toEqual([])
    expect(actionsFor(claimed({ status: 'REQUIRES_REVIEW' }))).toEqual(['resume', 'edit', 'cancel'])
  })
})

describe('Creating an order', () => {
  const start = async () => {
    renderPage(<NewOrderPage />, '/admin/dispatch/create?request=REQ-1')
    return screen.findByLabelText('Quantity of blankets')
  }

  it('reviews the order, says that nothing is reserved, and publishes it', async () => {
    const create = vi.spyOn(dispatchApi, 'create').mockResolvedValue(delivery())
    await userEvent.type(await start(), '40')
    expect(screen.getByLabelText('Priority')).toHaveValue('CRITICAL')
    await userEvent.click(screen.getByRole('button', { name: 'Review order' }))
    expect(await screen.findByText(/reserves nothing/)).toBeInTheDocument()
    expect(screen.getByText('40 blankets')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Publish order' }))
    expect(await screen.findByText('Delivery order published')).toBeInTheDocument()
    expect(create.mock.calls[0][0]).toMatchObject({ centreId: 'CTR-1', requestId: 'REQ-1', quantity: 40, priority: 'CRITICAL', requiredCapacity: undefined })
  })

  it('refuses more than is outstanding, and more than is in stock', async () => {
    const quantity = await start()
    await userEvent.type(quantity, '71')
    await userEvent.click(screen.getByRole('button', { name: 'Review order' }))
    expect(await screen.findByText('Only 70 are outstanding.')).toBeInTheDocument()
  })

  it('refuses more than the centre has', async () => {
    vi.mocked(inventoryApi.stock).mockResolvedValue([stockItem({ available: 30 })])
    await userEvent.type(await start(), '40')
    await userEvent.click(screen.getByRole('button', { name: 'Review order' }))
    expect(await screen.findByText('The centre has only 30 available.')).toBeInTheDocument()
  })

  it('shows a refusal by the server in the review', async () => {
    vi.spyOn(dispatchApi, 'create').mockRejectedValue(new ApiError(409, 'INSUFFICIENT_STOCK', 'Only 10 are available now.'))
    await userEvent.type(await start(), '40')
    await userEvent.click(screen.getByRole('button', { name: 'Review order' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Publish order' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 10 are available now.')
  })

  it('says what is missing when nothing can be ordered', async () => {
    vi.mocked(shelterApi.requests).mockResolvedValue({ items: [supplyRequest({ openQuantity: 0 })], truncated: false })
    renderPage(<NewOrderPage />)
    expect(await screen.findByText('No outstanding supply requests')).toBeInTheDocument()
  })
})

describe('Order table', () => {
  it('searches, filters and marks orders that need attention', async () => {
    listed(
      delivery(),
      claimed({ deliveryId: 'DEL-2', priority: 'NORMAL' }),
      delivery({ deliveryId: 'DEL-3', problems: ['INSUFFICIENT_STOCK'] }),
      delivery({ deliveryId: 'DEL-4', status: 'CANCELLED' }),
    )
    renderPage(<DeliveriesView />, ORDERS)
    expect(await rows('Delivery orders')).toHaveLength(4)
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Needs attention')
    const [blocked, ...others] = await rows('Delivery orders')
    expect(others).toHaveLength(0)
    expect(blocked).toHaveTextContent('Cannot be claimed: the centre does not have this many available.')
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Any status')
    await userEvent.selectOptions(screen.getByLabelText('Volunteer'), 'Test Volunteer')
    expect(await rows('Delivery orders')).toHaveLength(1)
  })

  it('confirms a pickup with the counted quantity', async () => {
    listed(claimed())
    const step = vi.spyOn(dispatchApi, 'step').mockResolvedValue(inTransit())
    renderPage(<DeliveriesView />, ORDERS)
    await userEvent.click(await screen.findByRole('button', { name: /^Confirm pickup/ }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.type(dialog.getByLabelText('Quantity counted'), '40')
    await userEvent.click(dialog.getByRole('button', { name: 'Confirm pickup' }))
    expect(await screen.findByText('40 blankets in transit')).toBeInTheDocument()
    expect(step.mock.calls[0].slice(0, 3)).toEqual(['DEL-1', 'confirm-pickup', { quantityCollected: 40, version: 2 }])
  })

  it('warns when the count does not match', async () => {
    listed(claimed())
    vi.spyOn(dispatchApi, 'step').mockResolvedValue(claimed({ status: 'REQUIRES_REVIEW' }))
    renderPage(<DeliveriesView />, ORDERS)
    await userEvent.click(await screen.findByRole('button', { name: /^Confirm pickup/ }))
    await userEvent.type(screen.getByLabelText('Quantity counted'), '35')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirm pickup' }))
    expect(await screen.findByText('The count does not match the order')).toBeInTheDocument()
  })

  it('needs a reason to cancel', async () => {
    listed(claimed())
    const step = vi.spyOn(dispatchApi, 'step').mockResolvedValue(delivery({ status: 'CANCELLED' }))
    renderPage(<DeliveriesView />, ORDERS)
    await userEvent.click(await screen.findByRole('button', { name: /^Cancel: / }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel delivery' }))
    expect(await dialog.findByText('Reason is required.')).toBeInTheDocument()
    expect(step).not.toHaveBeenCalled()
  })
})

describe('Delivery details', () => {
  const open = (record: Delivery) => {
    vi.spyOn(dispatchApi, 'delivery').mockResolvedValue(record)
    renderPage(
      <Routes>
        <Route path={`${ORDERS}/:deliveryId`} element={<DeliveryDetailsPage />} />
      </Routes>,
      `${ORDERS}/DEL-1`,
    )
  }

  it('labels the distance as a straight line and has no way to complete the delivery', async () => {
    open(inTransit({ status: 'AWAITING_VERIFICATION', arrivedAt: '2026-01-04T00:00:00.000Z' }))
    expect(await screen.findByText(/About 11 km in a straight line/)).toBeInTheDocument()
    expect(screen.getByTestId('map')).toHaveTextContent('Straight line, not a route')
    expect(screen.getByText('Handover verified').nextSibling).toHaveTextContent('Not yet')
    expect(screen.queryByRole('button', { name: /deliver|complete|verify/i })).not.toBeInTheDocument()
  })

  it('proposes a split only when the quantities add up', async () => {
    vi.mocked(shelterApi.requests).mockResolvedValue({
      items: [supplyRequest({ openQuantity: 30 }), supplyRequest({ requestId: 'REQ-2', shelterId: 'SHL-2', shelterName: 'Old School', openQuantity: 50 })],
      truncated: false,
    })
    const propose = vi.spyOn(dispatchApi, 'propose').mockResolvedValue({} as never)
    open(inTransit())
    await userEvent.click(await screen.findByRole('button', { name: /^Reallocate/ }))
    const dialog = within(screen.getByRole('dialog'))
    await dialog.findByRole('option', { name: /Old School/ })
    await userEvent.click(dialog.getByRole('button', { name: 'Split between destinations' }))
    const [first, second] = dialog.getAllByLabelText('Destination')
    const [firstQuantity, secondQuantity] = dialog.getAllByLabelText('Quantity')
    await userEvent.selectOptions(first, 'REQ-1')
    await userEvent.selectOptions(second, 'REQ-2')
    await userEvent.clear(firstQuantity)
    await userEvent.type(firstQuantity, '10')
    await userEvent.type(secondQuantity, '20')
    await userEvent.type(dialog.getByLabelText('Reason'), 'River Hall needs fewer')
    await userEvent.click(dialog.getByRole('button', { name: 'Propose plan' }))
    expect(await dialog.findByText('The quantities add up to 30, but 40 are in transit.')).toBeInTheDocument()
    expect(propose).not.toHaveBeenCalled()

    await userEvent.clear(secondQuantity)
    await userEvent.type(secondQuantity, '30')
    await userEvent.click(dialog.getByRole('button', { name: 'Propose plan' }))
    await waitFor(() => expect(propose).toHaveBeenCalledOnce())
    expect(propose.mock.calls[0][0]).toEqual({
      deliveryId: 'DEL-1',
      version: 3,
      reason: 'River Hall needs fewer',
      destinations: [
        { requestId: 'REQ-1', quantity: 10 },
        { requestId: 'REQ-2', quantity: 30 },
      ],
    })
  })
})

describe('Command centre', () => {
  it('shows the recorded figures and joins only claimed deliveries on the map', async () => {
    vi.mocked(dispatchApi.summary).mockResolvedValue(
      dispatchSummary({ totalOrders: 3, byStatus: [{ status: 'PENDING', deliveries: 2 }, { status: 'CLAIMED', deliveries: 1 }], blockedOrders: 1 }),
    )
    listed(delivery(), claimed({ deliveryId: 'DEL-2', quantity: 25 }))
    renderPage(<OverviewPage />, '/admin/dispatch')
    expect(await screen.findByText('1 cannot be claimed')).toBeInTheDocument()
    const map = await screen.findByTestId('map')
    await waitFor(() => expect(map).toHaveTextContent('North Depot|River Hall|25 blankets. Not a route.'))
    expect(map).not.toHaveTextContent('40 blankets')
    expect(map).not.toHaveTextContent('Test Volunteer')
  })
})

describe('Volunteers', () => {
  it('approves one that is waiting', async () => {
    vi.mocked(dispatchApi.volunteers).mockResolvedValue([volunteer({ approvalStatus: 'PENDING' })])
    const update = vi.spyOn(dispatchApi, 'updateVolunteer').mockResolvedValue(volunteer())
    renderPage(<VolunteersView />, '/admin/dispatch/volunteers')
    await userEvent.click(await screen.findByRole('button', { name: 'Approve Test Volunteer' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Approve' }))
    expect(await screen.findByText('Volunteer approved')).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith('VOL-1', { approvalStatus: 'APPROVED', version: 1 })
  })

  it('does not offer to deactivate one with a delivery', async () => {
    vi.mocked(dispatchApi.volunteers).mockResolvedValue([volunteer({ activeDeliveryIds: ['DEL-1'] })])
    renderPage(<VolunteersView />, '/admin/dispatch/volunteers')
    expect(await screen.findByRole('button', { name: 'Edit Test Volunteer' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deactivate Test Volunteer' })).not.toBeInTheDocument()
  })

  it('registers an existing account', async () => {
    const register = vi.spyOn(dispatchApi, 'registerVolunteer').mockResolvedValue(volunteer())
    renderPage(<RegisterVolunteerButton />)
    await userEvent.click(screen.getByRole('button', { name: 'Register volunteer' }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.type(dialog.getByLabelText('Email of the sign-in account'), 'volunteer@warmmesh.test')
    await userEvent.type(dialog.getByLabelText('Contact number'), '+00 1111111')
    await userEvent.selectOptions(dialog.getByLabelText('Vehicle'), 'Car')
    await userEvent.type(dialog.getByLabelText('Carrying capacity'), '80')
    await userEvent.click(dialog.getByRole('button', { name: 'Register volunteer' }))
    expect(await screen.findByText('Volunteer registered')).toBeInTheDocument()
    expect(register.mock.calls[0][0]).toMatchObject({ email: 'volunteer@warmmesh.test', vehicleType: 'CAR', carryingCapacity: 80, approvalStatus: 'APPROVED' })
  })
})
