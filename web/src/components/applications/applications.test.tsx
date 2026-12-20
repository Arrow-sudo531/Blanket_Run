import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applicationApi } from '@/features/applications/api'
import type { ShelterMapProps } from '@/components/shelters/ShelterMap'
import { AuthProvider } from '@/hooks/useAuth'
import ApplicationDetailsPage from '@/pages/admin/shelters/ApplicationDetailsPage'
import ApplicationsPage from '@/pages/admin/shelters/ApplicationsPage'
import ApplicationPage from '@/pages/auth/ApplicationPage'
import { ApiError, apiClient } from '@/services/apiClient'
import { application } from '@/test/applicationFixtures'
import { renderPage } from '@/test/fixtures'
import type { ShelterApplication } from '@/types/api'

vi.mock('@/components/shelters/LazyShelterMap', () => ({
  LazyShelterMap: ({ onPick }: ShelterMapProps) => (
    <button type="button" onClick={() => onPick?.(28.61394321, 77.20902111)}>
      Pick on map
    </button>
  ),
}))

const type = async (label: string | RegExp, value: string) => {
  const field = screen.getByLabelText(label)
  await userEvent.clear(field)
  await userEvent.type(field, value)
}

const photo = new File(['x'], 'hall.png', { type: 'image/png' })
const id = new File(['x'], 'id.pdf', { type: 'application/pdf' })

describe('Applying for a shelter account', () => {
  beforeEach(() => {
    sessionStorage.setItem('warmmesh.localDevToken', 'token')
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(403, 'NOT_PROVISIONED', 'No access yet.'))
    URL.createObjectURL = () => 'blob:test'
  })
  const show = (current: ShelterApplication | null, open = true) => {
    vi.spyOn(applicationApi, 'mine').mockResolvedValue({ name: 'New Manager', email: 'new@warmmesh.test', open, application: current })
    return renderPage(
      <AuthProvider>
        <ApplicationPage />
      </AuthProvider>,
    )
  }

  it('needs a photo and an identity document', async () => {
    const submit = vi.spyOn(applicationApi, 'submit')
    show(null)
    expect(await screen.findByLabelText('Manager name')).toHaveValue('New Manager')
    expect(screen.queryByLabelText('Operational status')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Submit for approval' }))
    expect(await screen.findByText('Add at least one photo of the shelter.')).toBeInTheDocument()
    expect(screen.getByText('Add an identity document.')).toBeInTheDocument()
    expect(submit).not.toHaveBeenCalled()
  })

  it('refuses files that are not images as photos', async () => {
    const upload = vi.spyOn(applicationApi, 'upload')
    show(null)
    await userEvent.upload(await screen.findByLabelText('Photos of the shelter', { selector: 'input' }), id, { applyAccept: false })
    expect(await screen.findByText(/id.pdf: choose a JPEG, PNG or WebP image/)).toBeInTheDocument()
    expect(upload).not.toHaveBeenCalled()
  })

  it('checks every mandatory field and the coordinate ranges before sending', async () => {
    const submit = vi.spyOn(applicationApi, 'submit')
    show(null)
    await screen.findByLabelText('Latitude')
    await type('Latitude', '95')
    await type('Longitude', '-181')
    await userEvent.click(screen.getByRole('button', { name: 'Submit for approval' }))
    for (const message of [
      'Name is required.',
      'Choose a shelter type.',
      'Address is required.',
      'PIN code is required.',
      'Must be between -90 and 90.',
      'Must be between -180 and 180.',
      'Capacity is required.',
      'Current occupants is required.',
    ]) {
      expect(await screen.findByText(message)).toBeInTheDocument()
    }
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends a place from the map, the supplies and the documents', async () => {
    vi.spyOn(applicationApi, 'upload').mockResolvedValueOnce('DOC-1').mockResolvedValueOnce('DOC-2')
    const submit = vi.spyOn(applicationApi, 'submit').mockResolvedValue(application())
    show(null)
    await userEvent.upload(await screen.findByLabelText('Photos of the shelter', { selector: 'input' }), photo)
    await userEvent.upload(screen.getByLabelText('Identity document', { selector: 'input' }), id)
    await type('Shelter name', 'River Hall')
    await userEvent.selectOptions(screen.getByLabelText('Shelter type'), 'NGO')
    await type('Address', '1 Test Street')
    await type('City', 'Test City')
    await type('State', 'Test State')
    await type('PIN code', '110001')
    await userEvent.click(await screen.findByRole('button', { name: 'Pick on map' }))
    expect(screen.getByLabelText('Latitude')).toHaveValue('28.613943')
    await type('Manager name', 'Test Manager')
    await type('Contact number', '+91 00000 00000')
    await type('Email', 'manager@warmmesh.test')
    await type('Maximum capacity', '100')
    await type('Current occupants', '110')
    expect(screen.getByText(/more than the shelter's capacity/)).toBeInTheDocument()
    await type(/^Blankets/, '15')
    await userEvent.click(screen.getByRole('button', { name: 'Submit for approval' }))

    await waitFor(() => expect(submit).toHaveBeenCalledOnce())
    expect(submit.mock.calls[0][0].shelter).toMatchObject({
      name: 'River Hall',
      latitude: 28.613943,
      longitude: 77.209021,
      capacity: 100,
      currentOccupancy: 110,
      expectedOccupancy: null,
      stock: [{ itemType: 'BLANKETS', usableQuantity: 15 }],
    })
  })

  it('shows the reason for a rejection and submits a corrected version', async () => {
    vi.spyOn(applicationApi, 'upload').mockResolvedValue('DOC-9')
    const submit = vi.spyOn(applicationApi, 'submit').mockResolvedValue(application({ version: 3 }))
    show(application({ status: 'REJECTED', reason: 'The photo is blurred', version: 2 }))
    expect(await screen.findByText('The photo is blurred')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove Photos of the shelter 1' }))
    await userEvent.upload(screen.getByLabelText('Photos of the shelter', { selector: 'input' }), photo)
    await screen.findByRole('button', { name: 'Remove Photos of the shelter 1' })
    await userEvent.click(screen.getByRole('button', { name: 'Submit again' }))
    await waitFor(() => expect(submit).toHaveBeenCalled())
    const [body] = submit.mock.calls[0]
    expect(body.version).toBe(2)
    expect(body.shelter).not.toHaveProperty('status')
    expect(body.documents).toEqual([
      { documentId: 'DOC-2', kind: 'ID_PROOF' },
      { documentId: 'DOC-9', kind: 'SHELTER_PHOTO' },
    ])
  })

  it('only waits once the application is submitted', async () => {
    show(application())
    expect(await screen.findByText('Waiting for approval')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Submit/ })).not.toBeInTheDocument()
  })

  it('offers no form while sign-up is closed', async () => {
    show(null, false)
    expect(await screen.findByText('Your account has no access to WarmMesh')).toBeInTheDocument()
  })
})

describe('Reviewing an application', () => {
  const show = (current: ShelterApplication) => {
    vi.spyOn(applicationApi, 'application').mockResolvedValue(current)
    return renderPage(
      <Routes>
        <Route path="/admin/shelters/applications/:applicantId" element={<ApplicationDetailsPage />} />
      </Routes>,
      '/admin/shelters/applications/u1',
    )
  }

  it('approves the version that was reviewed', async () => {
    const decide = vi.spyOn(applicationApi, 'decide').mockResolvedValue(application({ status: 'APPROVED' }))
    show(application({ version: 5 }))
    expect(await screen.findByRole('link', { name: 'Open Identity document 1' })).toHaveAttribute('href', 'http://files.test/2')
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Approve and activate' }))
    expect(await screen.findByText('Shelter account activated')).toBeInTheDocument()
    expect(decide).toHaveBeenCalledWith('u1', { decision: 'APPROVE', version: 5 })
  })

  it('needs a reason to reject', async () => {
    const decide = vi.spyOn(applicationApi, 'decide').mockResolvedValue(application({ status: 'REJECTED' }))
    show(application())
    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Reject application' }))
    expect(await screen.findByText('Reason is required.')).toBeInTheDocument()
    expect(decide).not.toHaveBeenCalled()
    await userEvent.type(screen.getByLabelText('Reason'), 'The ID is unreadable')
    await userEvent.click(screen.getByRole('button', { name: 'Reject application' }))
    await waitFor(() => expect(decide).toHaveBeenCalledWith('u1', { decision: 'REJECT', reason: 'The ID is unreadable', version: 1 }))
  })

  it('offers no decision once it is made', async () => {
    show(application({ status: 'APPROVED', shelterId: 'SHL-1', decidedAt: '2026-01-02T00:00:00.000Z', decidedByName: 'Admin' }))
    expect(await screen.findByRole('link', { name: 'Open shelter' })).toHaveAttribute('href', '/admin/shelters/SHL-1')
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })
})

describe('The list of applications', () => {
  beforeEach(() => {
    vi.spyOn(applicationApi, 'list').mockResolvedValue([
      application({ version: 5 }),
      application({ applicantId: 'u2', status: 'APPROVED', shelter: { ...application().shelter, name: 'Old Hall' } }),
    ])
  })

  it('approves a waiting shelter after confirmation', async () => {
    const decide = vi.spyOn(applicationApi, 'decide').mockResolvedValue(application({ status: 'APPROVED' }))
    renderPage(<ApplicationsPage />)
    await userEvent.click(await screen.findByRole('button', { name: 'Approve River Hall' }))
    expect(decide).not.toHaveBeenCalled()
    await userEvent.click(await screen.findByRole('button', { name: 'Approve and activate' }))
    expect(await screen.findByText('Shelter account activated')).toBeInTheDocument()
    expect(decide).toHaveBeenCalledWith('u1', { decision: 'APPROVE', version: 5 })
    expect(screen.queryByRole('button', { name: 'Approve Old Hall' })).not.toBeInTheDocument()
  })

  it('rejects with a reason, and links to the documents', async () => {
    const decide = vi.spyOn(applicationApi, 'decide').mockResolvedValue(application({ status: 'REJECTED' }))
    renderPage(<ApplicationsPage />)
    expect(await screen.findByRole('link', { name: 'View photos and ID of River Hall' })).toHaveAttribute('href', '/admin/shelters/applications/u1')
    await userEvent.click(screen.getByRole('button', { name: 'Reject River Hall' }))
    await userEvent.type(await screen.findByLabelText('Reason'), 'The ID is unreadable')
    await userEvent.click(screen.getByRole('button', { name: 'Reject application' }))
    await waitFor(() => expect(decide).toHaveBeenCalledWith('u1', { decision: 'REJECT', reason: 'The ID is unreadable', version: 5 }))
  })
})
