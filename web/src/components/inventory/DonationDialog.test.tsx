import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { inventoryApi } from '@/features/inventory/api'
import { ApiError } from '@/services/apiClient'
import { centre, donation, renderPage } from '@/test/fixtures'
import type { Donation } from '@/types/api'
import { AddDonationButton } from './DonationDialog'

const openDialog = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Add donation' }))
  const dialog = within(screen.getByRole('dialog'))
  await dialog.findByLabelText('Collection centre')
  return dialog
}
type DialogQueries = Awaited<ReturnType<typeof openDialog>>

const fill = async (dialog: DialogQueries, quantity = '40') => {
  await userEvent.selectOptions(dialog.getByLabelText('Collection centre'), 'North Depot')
  await userEvent.selectOptions(dialog.getByLabelText('Item category'), 'Blankets')
  await userEvent.type(dialog.getByLabelText('Quantity'), quantity)
  await userEvent.selectOptions(dialog.getByLabelText('Item condition'), 'Good')
}
const submitButton = (dialog: DialogQueries) => dialog.getByRole('button', { name: 'Add donation' })

describe('Add donation', () => {
  beforeEach(() => {
    vi.spyOn(inventoryApi, 'centres').mockResolvedValue([
      centre(),
      centre({ centreId: 'CTR-2', name: 'Closed Hall', status: 'INACTIVE' }),
    ])
    vi.spyOn(inventoryApi, 'registerDonation').mockResolvedValue(donation())
    renderPage(<AddDonationButton />)
  })

  it('offers only active centres', async () => {
    const dialog = await openDialog()
    expect(dialog.getByRole('option', { name: 'North Depot' })).toBeInTheDocument()
    expect(dialog.queryByRole('option', { name: 'Closed Hall' })).not.toBeInTheDocument()
  })

  it('checks mandatory fields before contacting the server', async () => {
    const dialog = await openDialog()
    await userEvent.click(submitButton(dialog))
    expect(await dialog.findByText('Choose a collection centre.')).toBeInTheDocument()
    expect(dialog.getByText('Choose an item category.')).toBeInTheDocument()
    expect(dialog.getByText('Quantity is required.')).toBeInTheDocument()
    expect(dialog.getByText('Choose the item condition.')).toBeInTheDocument()
    expect(inventoryApi.registerDonation).not.toHaveBeenCalled()
  })

  it.each(['0', '-5', '1.5', '12abc', '100001'])('rejects a quantity of %s', async (quantity) => {
    const dialog = await openDialog()
    await fill(dialog, quantity)
    await userEvent.click(submitButton(dialog))
    await waitFor(() => expect(dialog.getByLabelText('Quantity')).toHaveAttribute('aria-invalid', 'true'))
    expect(inventoryApi.registerDonation).not.toHaveBeenCalled()
  })

  it('confirms only after the server has accepted the donation', async () => {
    let accept: (value: Donation) => void = () => {}
    vi.mocked(inventoryApi.registerDonation).mockReturnValue(new Promise((resolve) => (accept = resolve)))
    const dialog = await openDialog()
    await fill(dialog)
    await userEvent.click(submitButton(dialog))

    expect(await dialog.findByRole('button', { name: 'Adding' })).toBeDisabled()
    expect(screen.queryByText('40 blankets added')).not.toBeInTheDocument()
    accept(donation())
    expect(await screen.findByText('40 blankets added')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(vi.mocked(inventoryApi.registerDonation).mock.calls[0][0]).toMatchObject({
      centreId: 'CTR-1',
      itemType: 'BLANKETS',
      quantity: 40,
      condition: 'GOOD',
      donorName: null,
    })
  })

  it('sends one request when submitted twice at once', async () => {
    vi.mocked(inventoryApi.registerDonation).mockReturnValue(new Promise(() => {}))
    const dialog = await openDialog()
    await fill(dialog)
    const form = submitButton(dialog).closest('form')!
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(inventoryApi.registerDonation).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(inventoryApi.registerDonation).toHaveBeenCalledOnce()
  })

  it('retries with the same idempotency key after a lost response', async () => {
    vi.mocked(inventoryApi.registerDonation).mockRejectedValueOnce(new ApiError(0, 'NETWORK', 'No connection.'))
    const dialog = await openDialog()
    await fill(dialog)
    await userEvent.click(submitButton(dialog))
    expect(await dialog.findByText(/only be recorded once/)).toBeInTheDocument()
    await userEvent.click(submitButton(dialog))
    expect(await screen.findByText('40 blankets added')).toBeInTheDocument()

    const [first, second] = vi.mocked(inventoryApi.registerDonation).mock.calls
    expect(second[1]).toBe(first[1])
  })

  it('shows what the server objected to', async () => {
    vi.mocked(inventoryApi.registerDonation)
      .mockRejectedValueOnce(new ApiError(400, 'VALIDATION_FAILED', 'Some fields need attention.', { quantity: 'Too many for this centre.' }))
      .mockRejectedValueOnce(new ApiError(409, 'CENTRE_INACTIVE', 'This collection centre is inactive.'))
    const dialog = await openDialog()
    await fill(dialog)
    await userEvent.click(submitButton(dialog))
    expect(await dialog.findByText('Too many for this centre.')).toBeInTheDocument()
    await userEvent.click(submitButton(dialog))
    expect(await dialog.findByRole('alert')).toHaveTextContent('This collection centre is inactive.')
    expect(screen.queryByText('40 blankets added')).not.toBeInTheDocument()
  })
})
