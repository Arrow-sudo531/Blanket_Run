import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shelterApi } from '@/features/shelters/api'
import { ApiError } from '@/services/apiClient'
import { renderPage } from '@/test/fixtures'
import { requestChanged, shelter, supplyRequest } from '@/test/shelterFixtures'
import RequestDetails from './RequestDetails'
import { RequestForm } from './RequestForm'
import { RequestsView } from './RequestsView'

const LIST = '/admin/shelters/requests'
const bodyRows = async () => within(await screen.findByRole('table', { name: 'Supply requests' })).getAllByRole('row').slice(1)

beforeEach(() => {
  vi.spyOn(shelterApi, 'shelters').mockResolvedValue([shelter()])
  vi.spyOn(shelterApi, 'requests').mockResolvedValue({
    truncated: false,
    items: [
      supplyRequest(),
      supplyRequest({ requestId: 'REQ-2', shelterId: 'SHL-2', shelterName: 'Old School', itemType: 'JACKETS', urgency: 'NORMAL' }),
      supplyRequest({ requestId: 'REQ-3', status: 'CANCELLED', urgency: 'HIGH' }),
    ],
  })
})

describe('Request table', () => {
  it('filters, and counts a cancelled request as no longer outstanding', async () => {
    renderPage(<RequestsView />, LIST)
    expect(await bodyRows()).toHaveLength(3)
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Cancelled')
    const [cancelled, ...others] = await bodyRows()
    expect(others).toHaveLength(0)
    expect(within(cancelled).getAllByRole('cell').map((cell) => cell.textContent).slice(3, 5)).toEqual(['70', '0'])
    expect(within(cancelled).queryByRole('button')).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'All active')
    await userEvent.selectOptions(screen.getByLabelText('Urgency'), 'Critical')
    expect(await bodyRows()).toHaveLength(1)
  })

  it('leaves the shelter column and filter out of the shelter portal', async () => {
    renderPage(<RequestsView />, '/shelter/requests')
    await bodyRows()
    expect(screen.queryByRole('columnheader', { name: 'Shelter' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Shelter')).not.toBeInTheDocument()
    expect(shelterApi.shelters).not.toHaveBeenCalled()
  })

  it('changes the quantity and loads the records again', async () => {
    const update = vi.spyOn(shelterApi, 'updateRequest').mockResolvedValue(supplyRequest({ requestedQuantity: 40, openQuantity: 40 }))
    renderPage(<RequestsView />, LIST)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Blankets for River Hall' }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.clear(dialog.getByLabelText('Quantity'))
    await userEvent.type(dialog.getByLabelText('Quantity'), '40')
    await userEvent.click(dialog.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('40 blankets outstanding')).toBeInTheDocument()
    expect(update.mock.calls[0]).toEqual(['REQ-1', expect.objectContaining({ requestedQuantity: 40, requiredBy: undefined, version: 1 })])
    await waitFor(() => expect(shelterApi.requests).toHaveBeenCalledTimes(2))
  })

  it('explains a conflict and continues from the latest version', async () => {
    const update = vi
      .spyOn(shelterApi, 'updateRequest')
      .mockRejectedValueOnce(new ApiError(409, 'STALE_VERSION', 'Someone else changed this record.'))
      .mockResolvedValue(supplyRequest())
    vi.spyOn(shelterApi, 'request').mockResolvedValue(supplyRequest({ requestedQuantity: 55, version: 2 }))
    renderPage(<RequestsView />, LIST)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Blankets for River Hall' }))
    const dialog = within(screen.getByRole('dialog'))
    await userEvent.click(dialog.getByRole('button', { name: 'Save changes' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('Someone else changed this record.')

    await userEvent.click(dialog.getByRole('button', { name: 'Load the latest details' }))
    await waitFor(() => expect(dialog.getByLabelText('Quantity')).toHaveValue('55'))
    await userEvent.click(dialog.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(update).toHaveBeenCalledTimes(2))
    expect(update.mock.calls[1][1].version).toBe(2)
  })

  it('offers to cancel, but not to edit, a request of an inactive shelter', async () => {
    vi.mocked(shelterApi.requests).mockResolvedValue({ truncated: false, items: [supplyRequest({ shelterStatus: 'INACTIVE' })] })
    renderPage(<RequestsView />, LIST)
    expect(await screen.findByRole('button', { name: 'Cancel Blankets for River Hall' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Blankets for River Hall' })).not.toBeInTheDocument()
  })

  it('cancels only after confirmation', async () => {
    const cancel = vi.spyOn(shelterApi, 'cancelRequest').mockResolvedValue(supplyRequest({ status: 'CANCELLED' }))
    renderPage(<RequestsView />, LIST)
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel Blankets for River Hall' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(cancel).not.toHaveBeenCalled()
    await userEvent.type(dialog.getByLabelText(/Reason for cancelling/), 'Supplied elsewhere')
    await userEvent.click(dialog.getByRole('button', { name: 'Cancel request' }))
    expect(await screen.findByText('Request cancelled')).toBeInTheDocument()
    expect(cancel).toHaveBeenCalledWith('REQ-1', { reason: 'Supplied elsewhere', version: 1 }, expect.any(String))
  })
})

describe('New request', () => {
  const show = () => renderPage(<RequestForm shelters={[shelter(), shelter({ shelterId: 'SHL-2', name: 'Old School' })]} shelterId="SHL-2" />, `${LIST}/new`)

  it('sends several items as one submission', async () => {
    const create = vi.spyOn(shelterApi, 'createRequests').mockResolvedValue({ requestBatchId: 'BAT-1', items: [supplyRequest(), supplyRequest({ requestId: 'REQ-2' })] })
    show()
    expect(screen.getByLabelText('Shelter')).toHaveValue('SHL-2')
    await userEvent.selectOptions(screen.getByLabelText('Item category'), 'Blankets')
    await userEvent.type(screen.getByLabelText('Quantity'), '70')
    await userEvent.click(screen.getByRole('button', { name: 'Add another item' }))
    await userEvent.selectOptions(screen.getAllByLabelText('Item category')[1], 'Jackets')
    await userEvent.type(screen.getAllByLabelText('Quantity')[1], '5')
    await userEvent.type(screen.getByLabelText('Reason'), 'Cold nights ahead')
    await userEvent.click(screen.getByRole('button', { name: 'Create request' }))
    expect(await screen.findByText('2 supply requests created')).toBeInTheDocument()
    expect(create.mock.calls[0][0]).toEqual({
      shelterId: 'SHL-2',
      items: [
        { itemType: 'BLANKETS', requestedQuantity: 70 },
        { itemType: 'JACKETS', requestedQuantity: 5 },
      ],
      urgency: 'NORMAL',
      requiredBy: null,
      reason: 'Cold nights ahead',
      notes: '',
    })
  })

  it('refuses missing, invalid and repeated items', async () => {
    const create = vi.spyOn(shelterApi, 'createRequests')
    show()
    await userEvent.selectOptions(screen.getByLabelText('Item category'), 'Blankets')
    await userEvent.type(screen.getByLabelText('Quantity'), '0')
    await userEvent.click(screen.getByRole('button', { name: 'Add another item' }))
    await userEvent.selectOptions(screen.getAllByLabelText('Item category')[1], 'Blankets')
    await userEvent.type(screen.getAllByLabelText('Quantity')[1], '5')
    await userEvent.click(screen.getByRole('button', { name: 'Create request' }))
    expect(await screen.findByText('Enter a whole number, 1 or more.')).toBeInTheDocument()
    expect(screen.getByText('Reason is required.')).toBeInTheDocument()
    await userEvent.clear(screen.getAllByLabelText('Quantity')[0])
    await userEvent.type(screen.getAllByLabelText('Quantity')[0], '3')
    expect(await screen.findByText('This item is already in the request.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()
  })
})

describe('Request details', () => {
  it('shows real progress and the history of changes', async () => {
    vi.spyOn(shelterApi, 'request').mockResolvedValue(supplyRequest({ requestedQuantity: 40, openQuantity: 40 }))
    vi.spyOn(shelterApi, 'requestHistory').mockResolvedValue([requestChanged()])
    renderPage(
      <Routes>
        <Route path={`${LIST}/:requestId`} element={<RequestDetails />} />
      </Routes>,
      `${LIST}/REQ-1`,
    )
    expect(await screen.findByText('Blankets for River Hall: quantity 70 → 40')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Fulfilled' })).toHaveAttribute('aria-valuenow', '0')
    expect(screen.getByText(/Nothing is on its way yet/)).toBeInTheDocument()
  })
})
