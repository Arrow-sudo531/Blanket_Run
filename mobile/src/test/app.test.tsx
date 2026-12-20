import { onlineManager } from '@tanstack/react-query'
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as Location from 'expo-location'
import { router } from 'expo-router'
import { renderRouter } from 'expo-router/testing-library'
import { apiClient } from '@/services/apiClient'
import { clearOffline, readOffline, writeOffline } from '@/services/offlineStore'
import { queryClient } from '@/services/queryClient'
import { secureStorage } from '@/services/secureStorage'
import type { Delivery } from '@/types/api'
import { delivery, place, plan, volunteer } from './fixtures'
import { ok, page, refusal, useServer, type TestServer } from './server'

jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: () => [true, null] }))
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: async () => true, hide: () => {} }))

const claimed = (change: Partial<Delivery> = {}) =>
  delivery({
    status: 'CLAIMED',
    claimedAt: '2026-01-01T09:00:00.000Z',
    version: 2,
    centre: place({ contactName: 'Coordinator', contactNumber: '+91 00000 00009' }),
    ...change,
  })
const moving = (change: Partial<Delivery> = {}) => claimed({ status: 'IN_TRANSIT', pickedUpAt: '2026-01-01T10:00:00.000Z', version: 3, ...change })

let server: TestServer

// Compiling every screen for the first time can take a minute. Without this, the first test would pay for it and time out.
beforeAll(() => {
  jest.requireActual('./loadScreens')
}, 180_000)

/** The volunteer's records on the test server. */
function records(open: Delivery[], own: Delivery[], me = volunteer()) {
  server
    .on('GET /me', ok({ userId: 'user-1', name: 'Test Volunteer', email: 'v@warmmesh.test', role: 'VOLUNTEER', organizationId: 'org', shelterId: null }))
    .on('GET /volunteers/me', ok(me))
    .on('GET /deliveries/available', page(open))
    .on('GET /deliveries/mine', page(own))
  for (const d of [...open, ...own]) server.on(`GET /deliveries/${d.deliveryId}`, ok(d))
}

beforeEach(async () => {
  queryClient.clear()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  await clearOffline()
  await secureStorage.setItem('warmmesh.localDevToken', 'token')
  server = useServer(apiClient)
})

afterEach(async () => {
  await cleanup()
  onlineManager.setOnline(true)
  queryClient.clear()
})

const open = (initialUrl: string) => renderRouter('./app', { initialUrl })
const press = async (label: string) => fireEvent.press(await screen.findByRole('button', { name: label }))
/** Waits until the volunteer's details are known, without which there is nothing to claim with. */
async function claim(label: string) {
  await waitFor(async () => expect(await screen.findByRole('button', { name: label })).toBeEnabled())
  await press(label)
  await press('Yes, claim it')
}

describe('claiming', () => {
  it('asks first, and shows the delivery as claimed only after the server confirmed it', async () => {
    records([delivery()], [])
    let answer: (value: ReturnType<typeof ok>) => void = () => {}
    server.on('POST /deliveries/DLV-1/claim', () => new Promise((resolve) => (answer = resolve)))
    await open('/delivery/DLV-1')
    await screen.findByText('This fits you')
    expect(screen.queryByText(/Call \+91/)).toBeNull()

    await press('Claim delivery')
    expect(server.to('POST /deliveries/DLV-1/claim')).toHaveLength(0)
    await press('Yes, claim it')
    await waitFor(() => expect(server.to('POST /deliveries/DLV-1/claim')).toHaveLength(1))
    expect(screen.queryByText('Waiting for pickup confirmation')).toBeNull()

    records([], [claimed()], volunteer({ activeDeliveryIds: ['DLV-1'] }))
    await act(async () => answer(ok(claimed())))
    await screen.findByText('Waiting for pickup confirmation')
    await screen.findByText('Call +91 00000 00009')
    expect(server.to('POST /deliveries/DLV-1/claim')[0].body).toEqual({ version: 1 })
  })

  it('says so when another volunteer was faster, and drops the order', async () => {
    records([delivery()], [])
    server.on('POST /deliveries/DLV-1/claim', () => {
      records([], [])
      server.on('GET /deliveries/DLV-1', refusal(404, 'NOT_FOUND'))
      return refusal(409, 'DELIVERY_UNAVAILABLE')
    })
    queryClient.setQueryData(['deliveries', 'available'], [delivery()])
    await open('/delivery/DLV-1')
    await claim('Claim delivery')
    await screen.findByText(/Another volunteer/)
    expect(queryClient.getQueryData(['deliveries', 'available'])).toEqual([])
    expect(screen.queryByText('Waiting for pickup confirmation')).toBeNull()
  })

  it('looks at the delivery after a lost answer, and repeats with the same key', async () => {
    records([delivery()], [])
    server.on('POST /deliveries/DLV-1/claim', 'lost')
    await open('/delivery/DLV-1')
    await claim('Claim delivery')
    await screen.findByText(/We could not confirm this/)

    server.on('POST /deliveries/DLV-1/claim', () => {
      records([], [claimed()], volunteer({ activeDeliveryIds: ['DLV-1'] }))
      return ok(claimed())
    })
    await claim('Try to claim again')
    await screen.findByText('Waiting for pickup confirmation')
    const [first, second] = server.to('POST /deliveries/DLV-1/claim')
    expect(first.key).toBeTruthy()
    expect(second.key).toBe(first.key)
  })

  it('stores a claim at once, even if the list cannot be loaded again', async () => {
    records([delivery()], [])
    await open('/delivery/DLV-1')
    server.on('POST /deliveries/DLV-1/claim', () => {
      server.on('GET /deliveries/mine', 'lost').on('GET /deliveries/DLV-1', ok(claimed()))
      return ok(claimed())
    })
    await claim('Claim delivery')
    await screen.findByText('Waiting for pickup confirmation')
    await waitFor(async () => expect((await readOffline())?.deliveries.map((d) => d.deliveryId)).toEqual(['DLV-1']))
  })

  it('finds out by itself if the lost answer was a yes', async () => {
    records([delivery()], [])
    server.on('POST /deliveries/DLV-1/claim', () => {
      records([], [claimed()], volunteer({ activeDeliveryIds: ['DLV-1'] }))
      return 'lost'
    })
    await open('/delivery/DLV-1')
    await claim('Claim delivery')
    await screen.findByText('Waiting for pickup confirmation')
    expect(server.to('POST /deliveries/DLV-1/claim')).toHaveLength(1)
  })

  it.each([
    ['a load that is too large', volunteer({ carryingCapacity: 20 }), /you can carry 20/],
    ['an unavailable volunteer', volunteer({ availability: 'UNAVAILABLE' }), /marked as unavailable/],
    ['a second delivery', volunteer({ activeDeliveryIds: ['DLV-9'] }), /Finish your current delivery/],
  ])('does not offer it for %s', async (_, me, reason) => {
    records([delivery()], [], me)
    await open('/delivery/DLV-1')
    await screen.findByText(reason)
    expect(screen.getByRole('button', { name: 'Claim delivery' })).toBeDisabled()
  })
})

describe('on the way', () => {
  it('cannot confirm the pickup itself, and moves on once the centre has', async () => {
    records([], [claimed()])
    await open('/delivery/pickup/DLV-1')
    await screen.findByText('Waiting for pickup confirmation')
    expect(screen.queryByText('I have arrived')).toBeNull()
    records([], [moving()])
    await act(() => queryClient.invalidateQueries())
    await screen.findByRole('button', { name: 'I have arrived' })
    expect(screen.queryByText('Cancel this delivery')).toBeNull()
  })

  it('waits for verification after the arrival, and offers no way to complete it', async () => {
    const arrived = moving({ status: 'AWAITING_VERIFICATION', arrivedAt: '2026-01-01T11:00:00.000Z', version: 4 })
    records([], [moving()])
    server.on('POST /deliveries/DLV-1/arrived', () => {
      records([], [arrived])
      return ok(arrived)
    })
    await open('/delivery/active/DLV-1')
    await press('I have arrived')
    await press('Yes, I have arrived')
    await screen.findByText(/It counts as completed once the shelter has verified it/)
    expect(screen.queryByRole('button', { name: /complete|delivered|verify/i })).toBeNull()
    expect(server.to('POST /deliveries/DLV-1/qr-token')).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Show Delivery QR' })).toBeEnabled()
  })

  it('does not show an arrival that the server did not confirm', async () => {
    records([], [moving()])
    server.on('POST /deliveries/DLV-1/arrived', 'lost')
    await open('/delivery/active/DLV-1')
    await press('I have arrived')
    await press('Yes, I have arrived')
    await screen.findByText('Not confirmed')
    expect(screen.getByRole('button', { name: 'I have arrived' })).toBeOnTheScreen()
  })

  it('needs a reason to cancel', async () => {
    records([], [claimed()])
    server.on('POST /deliveries/DLV-1/cancel', () => {
      const cancelled = claimed({ status: 'CANCELLED', closedAt: '2026-01-01T10:00:00.000Z', version: 3 })
      records([], [cancelled])
      return ok(cancelled)
    })
    await open('/delivery/cancel/DLV-1')
    await press('Cancel this delivery')
    await screen.findByText('The reason must have at least 5 characters.')
    await fireEvent.changeText(screen.getByLabelText('Why can you not do it?'), 'My car broke down')
    await press('Cancel this delivery')
    await waitFor(() => expect(server.to('POST /deliveries/DLV-1/cancel')).toHaveLength(1))
    expect(server.to('POST /deliveries/DLV-1/cancel')[0].body).toEqual({ reason: 'My car broke down', version: 2 })
  })

  it('sends a position only if the volunteer adds it', async () => {
    records([], [moving()])
    const bodies: unknown[] = []
    server.on('POST /deliveries/DLV-1/report-disruption', ({ body }) => {
      bodies.push(body)
      return refusal(409, 'STALE_VERSION', 'Somebody changed this delivery.')
    })
    await open('/delivery/disruption/DLV-1')
    await fireEvent.press(await screen.findByRole('radio', { name: 'Unexpected delay' }))
    await fireEvent.changeText(screen.getByLabelText('Describe it'), 'Road is blocked')
    await fireEvent.changeText(screen.getByLabelText(/Expected delay/), '45')
    await press('Send report')
    await screen.findByText('Somebody changed this delivery.')
    expect(bodies).toEqual([{ type: 'DELAY', reason: 'Road is blocked', estimatedDelayMinutes: 45, version: 3 }])

    await press('Add my position')
    await screen.findByText(/Your position is not available/)
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true } as Location.LocationPermissionResponse)
    await press('Add my position')
    await screen.findByText('Your current position will be sent with this report.')
    await press('Send report')
    await waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[1]).toMatchObject({ latitude: 28.6, longitude: 77.2 })
  })
})

describe('the delivery code', () => {
  const arrived = () => moving({ status: 'AWAITING_VERIFICATION', arrivedAt: '2026-01-01T11:00:00.000Z', version: 4 })
  const delivered = () =>
    arrived_({ status: 'DELIVERED', completedAt: '2026-01-01T11:30:00.000Z', receivedQuantity: 40, verifiedByName: 'Test Manager', version: 5 })
  const arrived_ = (change: Partial<Delivery>) => ({ ...arrived(), ...change })
  /** Answers with a different code each time, like the server does. */
  function codes(validForSeconds = 600) {
    server.on('POST /deliveries/DLV-1/qr-token', () =>
      // The date is nonsense on purpose: the countdown must not use it.
      ok({ deliveryId: 'DLV-1', verificationCode: `CODE-${asked()}`, expiresAt: '1999-01-01T00:00:00.000Z', validForSeconds }),
    )
  }
  const asked = () => server.to('POST /deliveries/DLV-1/qr-token').length

  it('comes from the server, once per request and not per refresh', async () => {
    records([], [arrived()])
    codes()
    await open('/delivery/verification/DLV-1')
    await press('Show Delivery QR')
    await screen.findByLabelText('Delivery QR code')
    expect(screen.getByText(/^Valid for (10:00|9:5\d)$/)).toBeOnTheScreen()
    await press('Refresh Status')
    await act(() => queryClient.invalidateQueries())
    expect(asked()).toBe(1)

    await press('Show the code as text')
    screen.getByText('CODE-1')
    await press('Generate New Code')
    await screen.findByText('CODE-2')
    expect(screen.queryByText('CODE-1')).toBeNull()
    expect(asked()).toBe(2)
  })

  it('disappears when its time is up, and is not replaced by itself', async () => {
    records([], [arrived()])
    codes(1)
    await open('/delivery/qr/DLV-1')
    await screen.findByText(/This code has expired/, {}, { timeout: 5_000 })
    expect(screen.queryByLabelText('Delivery QR code')).toBeNull()
    expect(asked()).toBe(1)
  })

  it('shows success only once the server says that the shelter confirmed', async () => {
    records([], [arrived()])
    codes()
    server.on('GET /deliveries/DLV-1/receipt', ok({
      receiptId: 'RCP-1', deliveryId: 'DLV-1', parentDeliveryId: null, requestId: 'REQ-1', centreId: 'CTR-1', centreName: 'Test Centre', shelterId: 'SHL-1',
      shelterName: 'Test Shelter', volunteerId: 'VOL-1', volunteerName: 'Test Volunteer', itemType: 'BLANKETS', expectedQuantity: 40, receivedQuantity: 40,
      pickedUpAt: '2026-01-01T10:00:00.000Z', arrivedAt: '2026-01-01T11:00:00.000Z', verifiedAt: '2026-01-01T11:30:00.000Z', verifiedByName: 'Test Manager',
      verificationMethod: 'QR', status: 'DELIVERED',
    }))
    await open('/delivery/verification/DLV-1')
    await press('Show Delivery QR')
    await screen.findByLabelText('Delivery QR code')
    expect(screen.queryByText('Delivery Verified Successfully')).toBeNull()

    records([], [delivered()])
    await press('Refresh Status')
    await screen.findByText('Delivery Verified Successfully')
    expect(screen).toHavePathname('/delivery/DLV-1')
    await press('View Receipt')
    await screen.findByText('RCP-1')
    await act(() => router.back())
    await press('Return to Home')
    await screen.findByLabelText('Verified supplies: 40')
  })

  it('shows neither a code nor success without an answer', async () => {
    records([], [arrived()])
    server.on('POST /deliveries/DLV-1/qr-token', 'lost')
    await open('/delivery/qr/DLV-1')
    await screen.findByText(/The server did not answer/)
    expect(screen.queryByLabelText('Delivery QR code')).toBeNull()
    expect(screen.queryByText('Delivery Verified Successfully')).toBeNull()
  })

  it('tells the volunteer when the shelter counted something else', async () => {
    const issue = { kind: 'RECEIPT_DISCREPANCY' as const, details: '1 counted at the shelter instead of 2.', quantity: 1, raisedByName: 'The shelter', raisedAt: '2026-01-01T12:00:00.000Z', disruption: null }
    // The server keeps the report's ID from volunteers.
    records([], [arrived_({ status: 'REQUIRES_REVIEW', issue, openDiscrepancyId: null })])
    await open('/delivery/active/DLV-1')
    await screen.findByText('The shelter counted a different quantity')
    expect(screen.queryByRole('button', { name: 'Show Delivery QR' })).toBeNull()
  })
})

it('leaves no second copy of a screen behind when the delivery moves on', async () => {
  const arrived = moving({ status: 'AWAITING_VERIFICATION', arrivedAt: '2026-01-01T11:00:00.000Z', version: 4 })
  records([], [claimed()])
  server.on('POST /deliveries/DLV-1/report-disruption', () => {
    const paused = claimed({ status: 'REQUIRES_REVIEW', version: 3 })
    records([], [paused])
    return ok(paused)
  })
  await open('/history')
  await press('40 blankets from Test Centre to Test Shelter. Awaiting collection')
  await press('Report a problem')
  await fireEvent.press(await screen.findByRole('radio', { name: 'Vehicle breakdown' }))
  await fireEvent.changeText(screen.getByLabelText('Describe it'), 'Flat tyre')
  await press('Send report')
  await waitFor(() => expect(screen).toHavePathname('/delivery/active/DLV-1'))
  records([], [arrived])
  await act(() => queryClient.invalidateQueries())
  await waitFor(() => expect(screen).toHavePathname('/delivery/verification/DLV-1'))
  await act(() => router.back())
  expect(screen).toHavePathname('/history')
})

describe('a new destination', () => {
  const review = moving({ status: 'REQUIRES_REVIEW', openPlanId: 'PLN-1', version: 4 })

  it('shows both plans, and is accepted only by the volunteer', async () => {
    records([], [review])
    server.on('GET /reallocation-plans/PLN-1', ok(plan())).on('POST /reallocation-plans/PLN-1/accept', () => {
      const applied = ok(plan({ status: 'APPLIED', version: 2 }))
      server.on('GET /reallocation-plans/PLN-1', applied)
      return applied
    })
    await open('/reallocation/PLN-1')
    await screen.findByText('Your delivery assignment has changed.')
    screen.getByText('Now goes to 2 shelters')
    screen.getByText('Shelter B Road')
    expect(server.sent.filter((request) => request.method === 'POST')).toEqual([])
    await press('Accept the new plan')
    await press('Yes, accept it')
    await screen.findByText('You accepted this plan')
  })

  it('shows the withdrawal when the plan on the screen is out of date', async () => {
    records([], [review])
    server.on('GET /reallocation-plans/PLN-1', ok(plan())).on('POST /reallocation-plans/PLN-1/accept', () => {
      server.on('GET /reallocation-plans/PLN-1', ok(plan({ status: 'WITHDRAWN', version: 2 })))
      return refusal(409, 'PLAN_CLOSED')
    })
    await open('/reallocation/PLN-1')
    await press('Accept the new plan')
    await press('Yes, accept it')
    await screen.findByText('This plan was withdrawn')
    expect(screen.queryByRole('button', { name: 'Accept the new plan' })).toBeNull()
  })

  it('can be declined with a reason', async () => {
    records([], [review])
    server.on('GET /reallocation-plans/PLN-1', ok(plan())).on('POST /reallocation-plans/PLN-1/decline', () => {
      const declined = ok(plan({ status: 'DECLINED', version: 2 }))
      server.on('GET /reallocation-plans/PLN-1', declined)
      return declined
    })
    await open('/reallocation/PLN-1')
    await press('I cannot do this')
    await fireEvent.changeText(await screen.findByLabelText('Why can you not do it?'), 'Too far for me')
    await press('Decline the plan')
    await screen.findByText('You declined this plan')
    expect(server.to('POST /reallocation-plans/PLN-1/decline')[0].body).toEqual({ reason: 'Too far for me', version: 1 })
  })
})

describe('without a connection', () => {
  it('shows the stored delivery with its time, and allows no changes', async () => {
    await writeOffline({ userId: 'user-1', name: 'Test Volunteer', deliveries: [moving()], syncedAt: Date.parse('2026-01-01T10:30:00.000Z') })
    for (const route of ['GET /me', 'GET /volunteers/me', 'GET /deliveries/available', 'GET /deliveries/mine', 'GET /deliveries/DLV-1']) server.on(route, 'lost')
    onlineManager.setOnline(false)
    await open('/delivery/active/DLV-1')
    await screen.findByText(/No connection/)
    await screen.findByText(/Not up to date/)
    expect(screen.getByRole('button', { name: 'I have arrived' })).toBeDisabled()
  })

  it('stores open deliveries only, and forgets them at sign-out', async () => {
    records([], [moving(), claimed({ deliveryId: 'DLV-0', status: 'CANCELLED' })])
    await open('/profile')
    await screen.findByText('Test Volunteer')
    await waitFor(async () => expect((await readOffline())?.deliveries.map((d) => d.deliveryId)).toEqual(['DLV-1']))
    await press('Sign out')
    await fireEvent.press((await screen.findAllByRole('button', { name: 'Sign out' })).at(-1)!)
    await screen.findByText('Volunteer sign in')
    expect(await readOffline()).toBeNull()
    expect(await secureStorage.getItem('warmmesh.localDevToken')).toBeNull()
  })
})

describe('home', () => {
  it('counts only verified deliveries as completed', async () => {
    records([delivery()], [moving({ deliveryId: 'DLV-2', status: 'AWAITING_VERIFICATION' }), moving({ deliveryId: 'DLV-3', status: 'DELIVERED', quantity: 12 })])
    await open('/')
    await screen.findByLabelText('Available orders: 1')
    screen.getByLabelText('Verified completed: 1')
    screen.getByLabelText('Verified supplies: 12')
    screen.getByLabelText('Active deliveries: 0')
  })

  it('moves the availability switch only after the server saved it', async () => {
    records([], [])
    server.on('PATCH /volunteers/me', refusal(409, 'STALE_VERSION', 'Your details changed.'))
    await open('/')
    const toggle = await screen.findByLabelText('Available for deliveries')
    await waitFor(() => expect(toggle).toBeEnabled())
    await fireEvent(toggle, 'valueChange', false)
    await screen.findByText('Your details changed.')
    expect(screen.getByLabelText('Available for deliveries').props.value).toBe(true)
  })
})

it('sends somebody who is not signed in to the sign-in screen, from any link', async () => {
  await secureStorage.removeItem('warmmesh.localDevToken')
  await open('/delivery/DLV-1')
  await screen.findByText('Volunteer sign in')
  expect(server.sent).toEqual([])
})

it('keeps an applicant out of the deliveries', async () => {
  server
    .on('GET /me', refusal(403, 'NOT_PROVISIONED'))
    .on('GET /volunteer-application', ok({ name: 'New', email: 'new@warmmesh.test', open: true, volunteer: volunteer({ approvalStatus: 'PENDING' }) }))
  await open('/deliveries')
  await screen.findByText('A coordinator is checking your application')
})
