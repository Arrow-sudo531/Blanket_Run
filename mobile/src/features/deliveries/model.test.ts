import { delivery, place, volunteer } from '@/test/fixtures'
import { alertsFor, claimObstacles, isActive, isOpen, NO_FILTERS, ownTotals, recentActivity, screenFor, selectAvailable, selectHistory, timeline } from './model'

const now = new Date('2026-01-02T00:00:00.000Z')

describe('claimObstacles', () => {
  it('is empty when the volunteer fits the order', () => {
    expect(claimObstacles(delivery(), volunteer())).toEqual([])
  })

  it('names every reason', () => {
    const reasons = claimObstacles(
      delivery({ problems: ['INSUFFICIENT_STOCK'], requiredCapacity: 60 }),
      volunteer({ availability: 'UNAVAILABLE', activeDeliveryIds: ['DLV-2'] }),
    )
    expect(reasons).toEqual([
      'The centre no longer has enough stock.',
      'Finish your current delivery first.',
      'You are marked as unavailable. Change that on Home.',
      'It needs room for 60 items, and you can carry 50.',
    ])
  })
})

describe('selectAvailable', () => {
  const near = delivery({ deliveryId: 'near', priority: 'NORMAL', createdAt: '2026-01-01T00:00:00.000Z' })
  const far = delivery({ deliveryId: 'far', priority: 'CRITICAL', centre: place({ latitude: 29.6 }), quantity: 5, requiredCapacity: 5, itemType: 'JACKETS', createdAt: '2026-01-03T00:00:00.000Z' })
  const due = delivery({ deliveryId: 'due', priority: 'NORMAL', centre: place({ latitude: 28.8 }), requiredBy: '2026-01-05T00:00:00.000Z', createdAt: '2026-01-02T00:00:00.000Z' })
  const here = { latitude: 28.6, longitude: 77.2 }
  const ids = (change: object, position: typeof here | null = here) =>
    selectAvailable([near, far, due], { ...NO_FILTERS, ...change }, position).map((d) => d.deliveryId)

  it('sorts', () => {
    expect(ids({})).toEqual(['far', 'due', 'near'])
    expect(ids({ sort: 'nearest' })).toEqual(['near', 'due', 'far'])
    expect(ids({ sort: 'recent' })).toEqual(['far', 'due', 'near'])
    expect(ids({ sort: 'deadline' })[0]).toBe('due')
  })

  it('filters', () => {
    expect(ids({ item: 'JACKETS' })).toEqual(['far'])
    expect(ids({ priority: 'NORMAL' })).toEqual(['due', 'near'])
    expect(ids({ maxItems: 10 })).toEqual(['far'])
    expect(ids({ maxPickupKm: 30 })).toEqual(['due', 'near'])
  })

  it('still works without a position', () => {
    expect(ids({ sort: 'nearest', maxPickupKm: 5 }, null)).toEqual(['far', 'due', 'near'])
  })
})

describe('deliveries that wait for verification', () => {
  const waiting = delivery({ status: 'AWAITING_VERIFICATION', claimedAt: '2026-01-01T09:00:00.000Z', pickedUpAt: '2026-01-01T10:00:00.000Z', arrivedAt: '2026-01-01T11:00:00.000Z' })

  it('are never shown as completed', () => {
    expect(ownTotals([waiting])).toEqual({ active: 0, verified: 0, verifiedItems: 0 })
    expect(selectHistory([waiting], 'verified')).toEqual([])
    expect(selectHistory([waiting], 'awaiting')).toEqual([waiting])
    expect(isOpen(waiting)).toBe(true)
    expect(isActive(waiting)).toBe(false)
    const steps = timeline(waiting)
    expect(steps.find((step) => step.state === 'current')?.label).toBe('Awaiting shelter verification')
    expect(steps.at(-1)).toEqual({ label: 'Verified completed', at: null, state: 'next' })
  })
})

describe('timeline', () => {
  const current = (change: object) => timeline(delivery(change)).find((step) => step.state === 'current')?.label

  it('follows what the server recorded', () => {
    const claimedAt = '2026-01-01T09:00:00.000Z'
    const pickedUpAt = '2026-01-01T10:00:00.000Z'
    expect(current({ status: 'CLAIMED', claimedAt })).toBe('Awaiting collection')
    expect(current({ status: 'IN_TRANSIT', claimedAt, pickedUpAt })).toBe('In transit')
    expect(current({ status: 'REQUIRES_REVIEW', claimedAt })).toBe('Awaiting collection')
    expect(timeline(delivery({ status: 'DELIVERED', claimedAt, pickedUpAt, arrivedAt: pickedUpAt, completedAt: pickedUpAt })).every((step) => step.state === 'done')).toBe(true)
  })
})

describe('alertsFor', () => {
  it('puts a new plan first, and ignores deliveries that are over', () => {
    const alerts = alertsFor(
      [
        delivery({ deliveryId: 'plan', status: 'REQUIRES_REVIEW', openPlanId: 'PLN-1' }),
        delivery({ deliveryId: 'review', status: 'REQUIRES_REVIEW' }),
        delivery({ deliveryId: 'late', status: 'IN_TRANSIT', requiredBy: '2026-01-01T00:00:00.000Z' }),
        delivery({ deliveryId: 'arrived', status: 'AWAITING_VERIFICATION', requiredBy: '2026-01-01T00:00:00.000Z' }),
        delivery({ deliveryId: 'over', status: 'CANCELLED', requiredBy: '2026-01-01T00:00:00.000Z' }),
      ],
      now,
    )
    expect(alerts.map(({ id, planId }) => [id, planId])).toEqual([
      ['plan', 'PLN-1'],
      ['review', null],
      ['late', null],
    ])
  })
})

it('lists recent activity, newest first', () => {
  const activity = recentActivity(
    [
      delivery({ deliveryId: 'a', status: 'CANCELLED', claimedAt: '2026-01-01T01:00:00.000Z', closedAt: '2026-01-01T04:00:00.000Z' }),
      delivery({ deliveryId: 'b', status: 'IN_TRANSIT', claimedAt: '2026-01-01T02:00:00.000Z', pickedUpAt: '2026-01-01T03:00:00.000Z' }),
    ],
    3,
  )
  expect(activity.map(({ deliveryId, label }) => `${deliveryId} ${label}`)).toEqual(['a Cancelled', 'b Pickup confirmed', 'b Claimed'])
})

it('opens the screen of the stage', () => {
  expect(screenFor(delivery({ status: 'CLAIMED' })).pathname).toBe('/delivery/pickup/[deliveryId]')
  expect(screenFor(delivery({ status: 'REQUIRES_REVIEW' })).pathname).toBe('/delivery/active/[deliveryId]')
  expect(screenFor(delivery({ status: 'AWAITING_VERIFICATION' })).pathname).toBe('/delivery/verification/[deliveryId]')
  expect(screenFor(delivery({ status: 'DELIVERED' })).pathname).toBe('/delivery/[deliveryId]')
})
