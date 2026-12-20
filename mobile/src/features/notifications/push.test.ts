import { directionsUrl, straightLineKm } from '@/utils/geo'
import { targetOf } from './push'

it('opens only screens that exist, with plain IDs', () => {
  expect(targetOf({ type: 'DELIVERY', deliveryId: 'DLV-1' })).toEqual({ pathname: '/delivery/[deliveryId]', params: { deliveryId: 'DLV-1' } })
  expect(targetOf({ type: 'REALLOCATION', planId: 'PLN-1' })?.pathname).toBe('/reallocation/[planId]')
  for (const data of [null, 'x', {}, { type: 'ACCOUNT' }, { type: 'DELIVERY' }, { type: 'DELIVERY', deliveryId: '../profile' }, { type: 'REALLOCATION', planId: 7 }]) {
    expect(targetOf(data)).toBeNull()
  }
})

it('opens Google Maps at the destination', () => {
  expect(directionsUrl({ latitude: 28.6, longitude: 77.2 })).toBe('https://www.google.com/maps/dir/?api=1&destination=28.6,77.2&travelmode=driving')
})

it('measures straight lines', () => {
  expect(straightLineKm({ latitude: 28, longitude: 77 }, { latitude: 29, longitude: 77 })).toBeCloseTo(111.2, 1)
})
