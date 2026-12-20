import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shelterApi } from '@/features/shelters/api'
import { renderPage } from '@/test/fixtures'
import { shelter } from '@/test/shelterFixtures'
import { ShelterForm } from './ShelterForm'

vi.mock('./ShelterMap', () => ({ default: () => null }))

const type = async (label: string | RegExp, value: string) => {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  await userEvent.type(field, value)
}

describe('ShelterForm', () => {
  const onSaved = vi.fn()
  beforeEach(() => {
    onSaved.mockReset()
    vi.spyOn(shelterApi, 'update').mockResolvedValue(shelter())
  })

  it('lets managers change contact details only', async () => {
    renderPage(<ShelterForm shelter={shelter()} contactOnly onSaved={onSaved} onCancel={() => {}} />)
    expect(screen.queryByLabelText('Shelter name')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Maximum capacity')).not.toBeInTheDocument()
    await type('Manager name', 'New Manager')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    expect(Object.keys(vi.mocked(shelterApi.update).mock.calls[0][1]).sort()).toEqual([
      'contactNumber',
      'deliveryHours',
      'description',
      'managerEmail',
      'managerName',
      'version',
    ])
  })
})
