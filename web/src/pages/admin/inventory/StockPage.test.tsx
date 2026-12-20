import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { inventoryApi } from '@/features/inventory/api'
import { ApiError } from '@/services/apiClient'
import { centre, renderPage, stockItem, summary, totals } from '@/test/fixtures'
import StockPage from './StockPage'

const items = [
  stockItem(),
  stockItem({ itemType: 'JACKETS', ...totals(5) }),
  stockItem({ centreId: 'CTR-2', centreName: 'South Hall', itemType: 'SWEATERS', ...totals(0) }),
]

const table = () => screen.findByRole('table', { name: 'Stock by centre' })
const bodyRows = async () => within(await table()).getAllByRole('row').slice(1)

describe('StockPage', () => {
  beforeEach(() => {
    vi.spyOn(inventoryApi, 'centres').mockResolvedValue([centre(), centre({ centreId: 'CTR-2', name: 'South Hall' })])
    vi.spyOn(inventoryApi, 'summary').mockResolvedValue(summary({ totals: totals(105), activeCentres: 2, totalCentres: 3 }))
    vi.spyOn(inventoryApi, 'stock').mockResolvedValue(items)
  })

  it('shows loading placeholders until data arrives', () => {
    vi.mocked(inventoryApi.stock).mockReturnValue(new Promise(() => {}))
    renderPage(<StockPage />)
    expect(screen.getAllByRole('status', { name: 'Loading' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('shows the summary from the API', async () => {
    renderPage(<StockPage />)
    await waitFor(() => expect(screen.getByText('Total received').nextSibling).toHaveTextContent('105'))
    expect(screen.getByText('Active centres').nextSibling).toHaveTextContent('2')
    expect(screen.getByText('Reserved', { selector: 'dt' }).nextSibling).toHaveTextContent('0')
  })

  it('explains an empty inventory', async () => {
    vi.mocked(inventoryApi.stock).mockResolvedValue([])
    renderPage(<StockPage />)
    expect(await screen.findByText('No stock yet')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  it('reports a failure and recovers on retry', async () => {
    vi.mocked(inventoryApi.stock).mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', 'The server is unwell.'))
    renderPage(<StockPage />)
    expect(await screen.findByText('The server is unwell.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await bodyRows()).toHaveLength(3)
  })

  it('searches, filters by stock level, and offers a way back when nothing matches', async () => {
    renderPage(<StockPage />)
    expect(await bodyRows()).toHaveLength(3)

    await userEvent.selectOptions(screen.getByLabelText('Availability'), 'Low stock')
    const [row, ...others] = await bodyRows()
    expect(others).toHaveLength(0)
    expect(row).toHaveTextContent('Jackets')

    await userEvent.type(screen.getByLabelText('Search by item or centre'), 'south')
    expect(await screen.findByText('No stock matches these filters')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(await bodyRows()).toHaveLength(3)
  })

  it('takes its filters from the URL', async () => {
    renderPage(<StockPage />, '/admin/inventory?centre=CTR-2')
    const rows = await bodyRows()
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('South Hall')
    expect(rows[0]).toHaveTextContent('Out of stock')
  })

  it('sorts numerically in both directions', async () => {
    renderPage(<StockPage />)
    const header = within(await table()).getByRole('button', { name: 'Available' })
    await userEvent.click(header)
    expect((await bodyRows())[0]).toHaveTextContent('Sweaters')
    await userEvent.click(header)
    expect((await bodyRows())[0]).toHaveTextContent('Blankets')
  })

  it('pages through longer lists', async () => {
    vi.mocked(inventoryApi.stock).mockResolvedValue(
      Array.from({ length: 12 }, (_, i) => stockItem({ centreId: `C${i}`, centreName: `Centre ${String(i).padStart(2, '0')}` })),
    )
    renderPage(<StockPage />)
    expect(await bodyRows()).toHaveLength(10)
    expect(screen.getByText('1–10 of 12')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(await bodyRows()).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })

  it('requires a reason to adjust stock', async () => {
    const adjust = vi.spyOn(inventoryApi, 'adjust').mockResolvedValue(stockItem(totals(95)))
    renderPage(<StockPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Adjust Blankets at North Depot' }))
    const dialog = screen.getByRole('dialog')
    await userEvent.type(within(dialog).getByLabelText('Change in quantity'), '-5')
    expect(within(dialog).getByText('Available stock becomes 95.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adjust stock' }))
    expect(await within(dialog).findByText('Reason is required.')).toBeInTheDocument()
    expect(adjust).not.toHaveBeenCalled()

    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Damaged by damp')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Adjust stock' }))
    await waitFor(() => expect(adjust).toHaveBeenCalledOnce())
    expect(adjust.mock.calls[0][0]).toEqual({ centreId: 'CTR-1', itemType: 'BLANKETS', change: -5, reason: 'Damaged by damp' })
  })
})
