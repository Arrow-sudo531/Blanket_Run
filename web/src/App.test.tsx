import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { ApiError, apiClient } from '@/services/apiClient'
import { shelter } from '@/test/shelterFixtures'
import type { Role } from '@/types/api'

const SUMMARY = { activeRequests: 1, outstandingQuantity: 70, byStatus: [], activeByUrgency: [{ urgency: 'CRITICAL', requests: 1 }], byCategory: [], generatedAt: '' }
let requested: string[]

/** Signs in and answers like the API would, including its refusals. */
function signedInAs(role: Role, shelterId: string | null = null) {
  sessionStorage.setItem('warmmesh.localDevToken', 'token')
  requested = []
  vi.spyOn(apiClient, 'get').mockImplementation((path: string) => {
    requested.push(path)
    if (path === '/me') return Promise.resolve({ data: { userId: 'u', name: 'Test User', email: 't@t.test', role, organizationId: 'o', shelterId } })
    if (path === `/shelters/${shelterId}`) return Promise.resolve({ data: shelter() })
    if (path === '/verification/receipts') return Promise.resolve({ data: { items: [], nextCursor: null } })
    if (path === '/requests/summary') return Promise.resolve({ data: SUMMARY })
    if (path === `/shelters/${shelterId}/history`) return Promise.resolve({ data: { items: [], nextCursor: null } })
    return Promise.reject(new ApiError(403, 'FORBIDDEN', 'You do not have permission to do this.'))
  })
}
const open = (path: string) => {
  window.history.pushState({}, '', path)
  render(<App />)
}

describe('Portals', () => {
  beforeEach(() => localStorage.clear())

  it('takes a shelter manager to their own dashboard', async () => {
    signedInAs('SHELTER', 'SHL-1')
    open('/login')
    expect(await screen.findByText('River Hall')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/shelter/dashboard')
    expect(screen.getByText('Blankets on site').nextSibling).toHaveTextContent('15')
    expect(await screen.findByRole('link', { name: 'On-Site Supplies' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Donation Inventory' })).not.toBeInTheDocument()
  })

  it.each(['/admin/shelters', '/admin/inventory', '/admin/shelters/SHL-2'])('keeps a shelter manager out of %s', async (path) => {
    signedInAs('SHELTER', 'SHL-1')
    open(path)
    expect(await screen.findByText('River Hall')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/shelter/dashboard')
    expect(requested.every((url) => ['/me', '/requests/summary', '/verification/receipts'].includes(url) || url.startsWith('/shelters/SHL-1'))).toBe(true)
  })

  it('keeps an administrator out of the shelter portal', async () => {
    signedInAs('ADMIN')
    open('/shelter/requests')
    expect(await screen.findByRole('link', { name: 'Donation Inventory' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin/dashboard')
  })

  it('explains when no shelter is linked', async () => {
    signedInAs('SHELTER')
    open('/shelter/requests')
    expect(await screen.findByText('No shelter is linked to your account')).toBeInTheDocument()
  })

  it.each(['/admin/weather', '/admin/allocation'])('has no page at %s', async (path) => {
    signedInAs('ADMIN')
    open(path)
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
  })

  it('marks later features as planned and logs out', async () => {
    signedInAs('SHELTER', 'SHL-1')
    open('/shelter/incoming-deliveries')
    expect(await screen.findByText('Incoming Deliveries is planned for phase 6')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Log out' }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })
})
