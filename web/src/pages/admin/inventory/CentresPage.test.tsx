import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { inventoryApi } from '@/features/inventory/api'
import { ApiError } from '@/services/apiClient'
import { centre, renderPage, stockItem } from '@/test/fixtures'
import CentresPage from './CentresPage'

const openDetails = async () => {
  await userEvent.click(await screen.findByRole('button', { name: 'Details of North Depot' }))
  return within(await screen.findByRole('dialog', { name: 'North Depot' }))
}

describe('CentresPage', () => {
  beforeEach(() => {
    vi.spyOn(inventoryApi, 'centres').mockResolvedValue([centre()])
    vi.spyOn(inventoryApi, 'centreInventory').mockResolvedValue({ centre: centre(), items: [stockItem()] })
    renderPage(<CentresPage />, '/admin/inventory/centres')
  })

  it('registers a centre once its details are valid', async () => {
    const create = vi.spyOn(inventoryApi, 'createCentre').mockResolvedValue(centre({ centreId: 'CTR-2', name: 'New Hall' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Add centre' }))
    const dialog = within(screen.getByRole('dialog'))
    const submit = dialog.getByRole('button', { name: 'Add centre' })

    await userEvent.type(dialog.getByLabelText('Latitude'), '95')
    await userEvent.click(submit)
    expect(await dialog.findByText('Must be between -90 and 90.')).toBeInTheDocument()
    expect(dialog.getByText('Name is required.')).toBeInTheDocument()
    expect(create).not.toHaveBeenCalled()

    await userEvent.type(dialog.getByLabelText('Centre name'), 'New Hall')
    await userEvent.type(dialog.getByLabelText('Address'), '2 Test Street')
    await userEvent.clear(dialog.getByLabelText('Latitude'))
    await userEvent.type(dialog.getByLabelText('Latitude'), '28.5')
    await userEvent.type(dialog.getByLabelText('Longitude'), '-77.25')
    await userEvent.type(dialog.getByLabelText('Coordinator name'), 'Test Person')
    await userEvent.type(dialog.getByLabelText('Contact number'), '+00 0000000')
    await userEvent.click(submit)

    await waitFor(() => expect(create).toHaveBeenCalledOnce())
    expect(create.mock.calls[0][0]).toEqual({
      name: 'New Hall',
      address: '2 Test Street',
      latitude: 28.5,
      longitude: -77.25,
      coordinatorName: 'Test Person',
      contactNumber: '+00 0000000',
      pickupHours: { open: '09:00', close: '17:00' },
    })
    expect(await screen.findByText('Centre added')).toBeInTheDocument()
  })

  it('edits against the version on screen and reports a conflict', async () => {
    const update = vi
      .spyOn(inventoryApi, 'updateCentre')
      .mockRejectedValue(new ApiError(409, 'STALE_VERSION', 'Someone else changed this centre.'))
    const details = await openDetails()
    await userEvent.click(details.getByRole('button', { name: 'Edit details' }))
    const form = within(await screen.findByRole('dialog', { name: 'Edit centre' }))
    await userEvent.type(form.getByLabelText('Centre name'), ' East')
    await userEvent.click(form.getByRole('button', { name: 'Save changes' }))

    expect(await form.findByText('Someone else changed this centre.')).toBeInTheDocument()
    expect(update.mock.calls[0]).toEqual(['CTR-1', expect.objectContaining({ name: 'North Depot East', version: 1 })])
  })

  it('asks before deactivating a centre', async () => {
    const update = vi.spyOn(inventoryApi, 'updateCentre').mockResolvedValue(centre({ status: 'INACTIVE', version: 2 }))
    const details = await openDetails()
    expect(await details.findByText('Blankets')).toBeInTheDocument()
    await userEvent.click(details.getByRole('button', { name: 'Deactivate centre' }))
    expect(update).not.toHaveBeenCalled()
    await userEvent.click(details.getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith('CTR-1', { status: 'INACTIVE', version: 1 }))
  })
})
