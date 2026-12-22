import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/App'
import { ApiError, apiClient } from '@/services/apiClient'
import type { Role } from '@/types/api'

let requested: string[]

function signedInAs(role: Role | null) {
  if (role) sessionStorage.setItem('warmmesh.localDevToken', 'token')
  vi.spyOn(apiClient, 'get').mockImplementation((path: string) => {
    requested.push(path)
    if (path === '/me' && role) return Promise.resolve({ data: { userId: 'u', name: 'Test User', email: 't@t.test', role, organizationId: 'org-warmmesh-demo', shelterId: null } })
    return Promise.reject(new ApiError(403, 'FORBIDDEN', 'You do not have permission to do this.'))
  })
}
const open = (path: string) => {
  window.history.pushState({}, '', path)
  render(<App />)
}
const homepage = () => screen.findByRole('heading', { level: 1, name: "Bringing warmth where it's needed most." })

describe('Homepage', () => {
  beforeEach(() => {
    sessionStorage.clear()
    requested = []
  })

  it('is public, and asks the API for nothing', async () => {
    signedInAs(null)
    open('/')
    expect(await homepage()).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
    expect(screen.getByRole('heading', { name: 'Warmth is a necessity, not a privilege.' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'How it works' })).getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByRole('img')).toHaveAccessibleName()
    expect(requested).toEqual([])
  })

  it('links to its own sections', async () => {
    signedInAs(null)
    open('/')
    await homepage()
    for (const link of screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('#'))) {
      expect(document.getElementById(link.getAttribute('href')!.slice(1))).toBeInTheDocument()
    }
  })

  it('leads to the sign-in page from every sign-in button', async () => {
    signedInAs(null)
    open('/')
    await homepage()
    const links = screen.getAllByRole('link', { name: 'Sign in' })
    expect(links).toHaveLength(3)
    links.forEach((link) => expect(link).toHaveAttribute('href', '/login'))
    await userEvent.click(links[0])
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })

  it.each<[Role, string]>([
    ['ADMIN', '/admin/dashboard'],
    ['SHELTER', '/shelter/dashboard'],
  ])('stays open to a signed-in %s, whose sign-in button leads to their portal', async (role, dashboard) => {
    signedInAs(role)
    open('/')
    await homepage()
    expect(window.location.pathname).toBe('/')
    await userEvent.click(screen.getAllByRole('link', { name: 'Sign in' })[0])
    await waitFor(() => expect(window.location.pathname).toBe(dashboard))
    expect(screen.queryByRole('heading', { level: 1, name: "Bringing warmth where it's needed most." })).not.toBeInTheDocument()
  })

  it.each(['/portal', '/admin/dashboard', '/shelter/requests'])('does not open %s without signing in', async (path) => {
    signedInAs(null)
    open(path)
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
  })

  describe('with a demonstration', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_DEMO_ORGANIZATION_ID', 'org-warmmesh-demo')
      vi.stubEnv('VITE_DEMO_ADMIN_EMAIL', 'demo.admin@example.com')
      vi.stubEnv('VITE_DEMO_ADMIN_PASSWORD', 'Demo-Admin-1Wm')
      vi.stubEnv('VITE_DEMO_SHELTER_EMAIL', 'demo.shelter@example.com')
      vi.stubEnv('VITE_DEMO_SHELTER_PASSWORD', 'Demo-Shelter-1Wm')
      vi.stubEnv('VITE_DEMO_VOLUNTEER_EMAIL', 'demo.volunteer@example.com')
      vi.stubEnv('VITE_DEMO_VOLUNTEER_PASSWORD', 'Demo-Volunteer-1Wm')
    })
    afterEach(() => vi.unstubAllEnvs())

    it('shows the demo accounts, and fills in the sign-in form without putting them in the address', async () => {
      signedInAs(null)
      open('/')
      await homepage()
      const demo = screen.getByRole('region', { name: 'Try the demo' })
      expect(within(demo).getByText('demo.shelter@example.com')).toBeInTheDocument()
      expect(within(demo).getByText('Demo-Volunteer-1Wm')).toBeInTheDocument()
      expect(screen.getAllByRole('link', { name: 'Try the demo' })[0]).toHaveAttribute('href', '#demo')
      await userEvent.click(within(demo).getByRole('link', { name: 'Open the shelter manager demo' }))
      expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
      expect(window.location.pathname + window.location.search + window.location.hash).toBe('/login')
      expect(screen.getByLabelText('Email')).toHaveValue('demo.shelter@example.com')
      expect(screen.getByLabelText('Password')).toHaveValue('Demo-Shelter-1Wm')
      expect(requested).toEqual([])
    })

    it('marks the portal of the demonstration organization', async () => {
      signedInAs('ADMIN')
      open('/admin/dashboard')
      expect(await screen.findByRole('note')).toHaveTextContent('Demo organization')
    })
  })

  it('has no demo section and no demo mark without a demonstration', async () => {
    signedInAs('ADMIN')
    open('/admin/dashboard')
    await waitFor(() => expect(window.location.pathname).toBe('/admin/dashboard'))
    await screen.findAllByRole('link', { name: /Dashboard/ })
    expect(screen.queryByText(/Demo organization/)).not.toBeInTheDocument()
  })
})
