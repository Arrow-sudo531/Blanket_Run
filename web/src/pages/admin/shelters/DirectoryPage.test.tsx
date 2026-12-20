import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shelterApi } from '@/features/shelters/api'
import { ApiError } from '@/services/apiClient'
import { renderPage } from '@/test/fixtures'
import { shelter } from '@/test/shelterFixtures'
import DirectoryPage from './DirectoryPage'

const show = (path = '/admin/shelters/directory') => renderPage(<DirectoryPage />, path)
const bodyRows = async () => within(await screen.findByRole('table', { name: 'Shelters' })).getAllByRole('row').slice(1)
const openAction = async (name: string) => {
  await userEvent.click(await screen.findByRole('button', { name: 'Actions for River Hall' }))
  await userEvent.click(await screen.findByRole('menuitem', { name }))
  return within(await screen.findByRole('dialog'))
}

describe('Shelter directory', () => {
  beforeEach(() => {
    vi.spyOn(shelterApi, 'shelters').mockResolvedValue([
      shelter(),
      shelter({ shelterId: 'SHL-2', name: 'Old School', city: 'Far Town', shelterType: 'GOVERNMENT', currentOccupancy: 130 }),
      shelter({ shelterId: 'SHL-3', name: 'Closed Centre', status: 'INACTIVE', currentOccupancy: 0 }),
    ])
  })

  it('searches and filters', async () => {
    show()
    expect(await bodyRows()).toHaveLength(3)
    await userEvent.type(screen.getByLabelText('Search shelters'), 'far town')
    expect(await bodyRows()).toHaveLength(1)
    await userEvent.clear(screen.getByLabelText('Search shelters'))

    await userEvent.selectOptions(screen.getByLabelText('Occupancy'), 'Over capacity')
    const [row, ...others] = await bodyRows()
    expect(others).toHaveLength(0)
    expect(row).toHaveTextContent('130%')

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'Inactive')
    expect(await screen.findByText('No shelters match these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await bodyRows()).toHaveLength(3)
  })

  it('shows loading, empty and error states', async () => {
    vi.mocked(shelterApi.shelters)
      .mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'The server is unwell.'))
      .mockResolvedValue([])
    show()
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument()
    expect(await screen.findByText('The server is unwell.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('No shelters yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  it('warns about, but accepts, more occupants than places', async () => {
    const report = vi.spyOn(shelterApi, 'reportOccupancy').mockResolvedValue(shelter({ currentOccupancy: 120 }))
    show()
    const dialog = await openAction('Update occupancy')
    await userEvent.clear(dialog.getByLabelText('Current occupants'))
    await userEvent.type(dialog.getByLabelText('Current occupants'), '120')
    expect(dialog.getByText(/more than the shelter's capacity/)).toBeInTheDocument()
    await userEvent.click(dialog.getByRole('button', { name: 'Save occupancy' }))
    expect(await screen.findByText('Occupancy updated')).toBeInTheDocument()
    expect(report).toHaveBeenCalledWith('SHL-1', { currentOccupancy: 120, expectedOccupancy: null, version: 3 })
    // The list is loaded again, so every figure follows.
    await waitFor(() => expect(shelterApi.shelters).toHaveBeenCalledTimes(2))
  })

  it('reports only the supplies that were filled in', async () => {
    const report = vi.spyOn(shelterApi, 'reportStock').mockResolvedValue({ shelterId: 'SHL-1', items: [] })
    show()
    const dialog = await openAction('Update supplies')
    await userEvent.type(dialog.getByLabelText('Jackets'), '4')
    await userEvent.click(dialog.getByRole('button', { name: 'Save supplies' }))
    await waitFor(() => expect(report).toHaveBeenCalledOnce())
    expect(report.mock.calls[0][1]).toEqual({
      items: [
        { itemType: 'BLANKETS', usableQuantity: 15, version: 1 },
        { itemType: 'JACKETS', usableQuantity: 4, version: 0 },
      ],
    })
  })

  it('asks before it deactivates a shelter', async () => {
    const update = vi.spyOn(shelterApi, 'update').mockResolvedValue(shelter({ status: 'INACTIVE' }))
    show()
    const dialog = await openAction('Deactivate')
    expect(dialog.getByText(/records are kept/)).toBeInTheDocument()
    expect(update).not.toHaveBeenCalled()
    await userEvent.click(dialog.getByRole('button', { name: 'Deactivate' }))
    await waitFor(() => expect(update).toHaveBeenCalledWith('SHL-1', { status: 'INACTIVE', version: 3 }))
  })
})
