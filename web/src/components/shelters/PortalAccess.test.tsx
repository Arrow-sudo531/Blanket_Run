import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { shelterApi } from '@/features/shelters/api'
import { ApiError } from '@/services/apiClient'
import { renderPage } from '@/test/fixtures'
import { shelter } from '@/test/shelterFixtures'
import type { ShelterManager } from '@/types/api'
import { PortalAccess } from './PortalAccess'

const account = (over: Partial<ShelterManager>): ShelterManager => ({
  userId: 'u1',
  name: 'Manager One',
  email: 'one@warmmesh.test',
  shelterId: null,
  ...over,
})
const show = () => renderPage(<PortalAccess shelter={shelter()} />, '/admin/shelters/SHL-1')

describe('Portal access', () => {
  beforeEach(() => {
    vi.spyOn(shelterApi, 'managers').mockResolvedValue([
      account({}),
      account({ userId: 'u2', name: 'Manager Two', email: 'manager@warmmesh.test' }),
      account({ userId: 'u3', name: 'Manager Elsewhere', shelterId: 'SHL-2' }),
    ])
  })

  it('suggests the contact person and links the chosen account', async () => {
    const link = vi.spyOn(shelterApi, 'linkManager').mockResolvedValue(account({ shelterId: 'SHL-1' }))
    show()
    expect(await screen.findByText(/Nobody can sign in for this shelter yet/)).toBeInTheDocument()
    expect(screen.getByLabelText('Manager account')).toHaveValue('u2')
    expect(screen.queryByText(/Manager Elsewhere/)).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Manager account'), 'u1')
    await userEvent.click(screen.getByRole('button', { name: 'Link account' }))
    expect(await screen.findByText('Account linked')).toBeInTheDocument()
    expect(link).toHaveBeenCalledWith('u1', 'SHL-1')
    await waitFor(() => expect(shelterApi.managers).toHaveBeenCalledTimes(2))
  })

  it('removes access, and shows why it failed', async () => {
    vi.mocked(shelterApi.managers).mockResolvedValue([account({ shelterId: 'SHL-1' })])
    const link = vi.spyOn(shelterApi, 'linkManager').mockRejectedValue(new ApiError(409, 'STALE_VERSION', 'Someone else changed this.'))
    show()
    await userEvent.click(await screen.findByRole('button', { name: 'Remove access of Manager One' }))
    expect(link).toHaveBeenCalledWith('u1', '')
    expect(await screen.findByRole('alert')).toHaveTextContent('Someone else changed this.')
    expect(screen.getByText(/no unlinked manager accounts/)).toBeInTheDocument()
  })
})
