import { screen } from '@testing-library/react'
import { Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/hooks/useAuth'
import { ApiError, apiClient } from '@/services/apiClient'
import { renderPage } from '@/test/fixtures'
import { RequireRole } from './RequireRole'

const show = () =>
  renderPage(
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route path="/apply" element={<p>Application page</p>} />
        <Route element={<RequireRole role="ADMIN" />}>
          <Route path="/admin/inventory" element={<p>Admin content</p>} />
        </Route>
      </Routes>
    </AuthProvider>,
  )
const signedInAs = (role: string) => {
  sessionStorage.setItem('warmmesh.localDevToken', 'token')
  return vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { userId: 'u', name: 'Test', email: 't@t.test', role, organizationId: 'o' } })
}

describe('RequireRole', () => {
  it('sends signed-out visitors to the login page', async () => {
    show()
    expect(await screen.findByText('Login page')).toBeInTheDocument()
  })

  it('lets administrators in', async () => {
    signedInAs('ADMIN')
    show()
    expect(await screen.findByText('Admin content')).toBeInTheDocument()
  })

  it('keeps other roles out', async () => {
    signedInAs('VOLUNTEER')
    show()
    expect(await screen.findByText('No access')).toBeInTheDocument()
    expect(screen.queryByText('Admin content')).not.toBeInTheDocument()
  })

  it('sends accounts without access to their application', async () => {
    signedInAs('ADMIN').mockRejectedValue(new ApiError(403, 'NOT_PROVISIONED', 'Your account has not been set up.'))
    show()
    expect(await screen.findByText('Application page')).toBeInTheDocument()
  })
})
