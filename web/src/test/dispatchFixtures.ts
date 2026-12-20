import type { Delivery, DispatchSummary, Volunteer } from '@/types/api'

const place = { latitude: 28.6, longitude: 77.2, active: true, hours: { open: '09:00', close: '17:00' }, contactName: 'Test Contact', contactNumber: '+00 0000000' }

export const assigned: Delivery['volunteer'] = {
  volunteerId: 'VOL-1',
  name: 'Test Volunteer',
  vehicleType: 'CAR',
  carryingCapacity: 80,
  contactNumber: '+00 1111111',
}

export const delivery = (over: Partial<Delivery> = {}): Delivery => ({
  deliveryId: 'DEL-1',
  status: 'PENDING',
  itemType: 'BLANKETS',
  quantity: 40,
  requiredCapacity: 40,
  priority: 'CRITICAL',
  requiredBy: null,
  pickupInstructions: null,
  deliveryInstructions: null,
  notes: null,
  requestId: 'REQ-1',
  centre: { ...place, id: 'CTR-1', name: 'North Depot', address: '1 Test Street' },
  shelter: { ...place, id: 'SHL-1', name: 'River Hall', address: '2 Test Street', latitude: 28.7 },
  straightLineKm: 11,
  volunteer: null,
  problems: [],
  issue: null,
  openPlanId: null,
  parentDeliveryId: null,
  createdByName: 'Test Admin',
  createdAt: '2026-01-01T00:00:00.000Z',
  claimedAt: null,
  pickedUpAt: null,
  pickedUpByName: null,
  arrivedAt: null,
  completedAt: null,
  closedAt: null,
  closeReason: null,
  receivedQuantity: null,
  verifiedByName: null,
  openDiscrepancyId: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
  version: 1,
  ...over,
})

export const claimed = (over: Partial<Delivery> = {}) =>
  delivery({ status: 'CLAIMED', volunteer: assigned, claimedAt: '2026-01-02T00:00:00.000Z', version: 2, ...over })

export const inTransit = (over: Partial<Delivery> = {}) =>
  claimed({ status: 'IN_TRANSIT', pickedUpAt: '2026-01-03T00:00:00.000Z', pickedUpByName: 'Test Admin', version: 3, ...over })

export const volunteer = (over: Partial<Volunteer> = {}): Volunteer => ({
  volunteerId: 'VOL-1',
  userId: 'u-1',
  name: 'Test Volunteer',
  email: 'volunteer@warmmesh.test',
  contactNumber: '+00 1111111',
  vehicleType: 'CAR',
  carryingCapacity: 80,
  serviceArea: null,
  availability: 'AVAILABLE',
  approvalStatus: 'APPROVED',
  activeDeliveryIds: [],
  version: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

export const dispatchSummary = (over: Partial<DispatchSummary> = {}): DispatchSummary => ({
  totalOrders: 0,
  byStatus: [],
  blockedOrders: 0,
  reservedQuantity: 0,
  inTransitQuantity: 0,
  registeredVolunteers: 0,
  approvedVolunteers: 0,
  availableVolunteers: 0,
  generatedAt: '2026-01-01T00:00:00.000Z',
  ...over,
})

