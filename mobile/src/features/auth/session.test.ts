import { apiClient } from '@/services/apiClient'
import { clearOffline, writeOffline } from '@/services/offlineStore'
import { secureStorage } from '@/services/secureStorage'
import { volunteer } from '@/test/fixtures'
import { ok, refusal, useServer } from '@/test/server'
import { loadState } from './AuthProvider'

const me = (role: string) => ok({ userId: 'user-1', name: 'Test Volunteer', email: 'v@warmmesh.test', role, organizationId: 'org', shelterId: null })

beforeEach(async () => {
  await clearOffline()
  await secureStorage.setItem('warmmesh.localDevToken', 'token')
})

it('is signed out without a token, and asks nobody', async () => {
  const server = useServer(apiClient)
  await secureStorage.removeItem('warmmesh.localDevToken')
  expect(await loadState()).toEqual({ status: 'signedOut' })
  expect(server.sent).toEqual([])
})

it('lets an approved volunteer in, with their token', async () => {
  const server = useServer(apiClient).on('GET /me', me('VOLUNTEER')).on('GET /volunteers/me', ok(volunteer()))
  expect(await loadState()).toEqual({ status: 'volunteer', userId: 'user-1', name: 'Test Volunteer', verified: true })
  expect(server.sent[0].token).toBe('Bearer token')
})

it.each(['ADMIN', 'SHELTER'])('keeps %s accounts out', async (role) => {
  useServer(apiClient).on('GET /me', me(role))
  expect((await loadState()).status).toBe('denied')
})

it('shows the application of somebody without access', async () => {
  const application = { name: 'New', email: 'new@warmmesh.test', open: true, volunteer: null }
  useServer(apiClient).on('GET /me', refusal(403, 'NOT_PROVISIONED')).on('GET /volunteer-application', ok(application))
  expect(await loadState()).toEqual({ status: 'applicant', application })
})

it('stops a volunteer whose account was deactivated', async () => {
  useServer(apiClient).on('GET /me', me('VOLUNTEER')).on('GET /volunteers/me', ok(volunteer({ approvalStatus: 'INACTIVE' })))
  expect((await loadState()).status).toBe('paused')
})

it('asks again with a renewed token after the role was granted', async () => {
  let asked = 0
  useServer(apiClient)
    .on('GET /me', () => (++asked === 1 ? refusal(403, 'FORBIDDEN') : me('VOLUNTEER')))
    .on('GET /volunteers/me', ok(volunteer()))
  expect((await loadState()).status).toBe('volunteer')
})

it('is signed out when the server refuses the session', async () => {
  useServer(apiClient).on('GET /me', refusal(401, 'UNAUTHORIZED'))
  expect(await loadState()).toEqual({ status: 'signedOut' })
})

it('only uses stored data without a connection, and says that it is not verified', async () => {
  useServer(apiClient).on('GET /me', 'lost')
  expect((await loadState()).status).toBe('error')
  await writeOffline({ userId: 'user-1', name: 'Test Volunteer', deliveries: [], syncedAt: 1 })
  expect(await loadState()).toEqual({ status: 'volunteer', userId: 'user-1', name: 'Test Volunteer', verified: false })
})
