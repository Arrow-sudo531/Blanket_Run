import type { Delivery, DeliveryPlace, ReallocationPlan, Volunteer } from '@/types/api'

export function place(change: Partial<DeliveryPlace> = {}): DeliveryPlace {
  return {
    id: 'CTR-1',
    name: 'Test Centre',
    address: '1 Test Road',
    latitude: 28.6,
    longitude: 77.2,
    active: true,
    hours: { open: '09:00', close: '17:00' },
    contactName: null,
    contactNumber: null,
    ...change,
  }
}

export function delivery(change: Partial<Delivery> = {}): Delivery {
  return {
    deliveryId: 'DLV-1',
    status: 'PENDING',
    itemType: 'BLANKETS',
    quantity: 40,
    requiredCapacity: 40,
    priority: 'HIGH',
    requiredBy: null,
    pickupInstructions: null,
    deliveryInstructions: null,
    notes: null,
    requestId: 'REQ-1',
    centre: place(),
    shelter: place({ id: 'SHL-1', name: 'Test Shelter', address: '2 Test Road', latitude: 28.7 }),
    straightLineKm: 11.1,
    volunteer: null,
    problems: [],
    issue: null,
    openPlanId: null,
    parentDeliveryId: null,
    createdByName: null,
    createdAt: '2026-01-01T08:00:00.000Z',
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
    updatedAt: '2026-01-01T08:00:00.000Z',
    version: 1,
    ...change,
  }
}

export function volunteer(change: Partial<Volunteer> = {}): Volunteer {
  return {
    volunteerId: 'VOL-1',
    userId: 'user-1',
    name: 'Test Volunteer',
    email: 'volunteer@warmmesh.test',
    contactNumber: '+91 00000 00001',
    vehicleType: 'CAR',
    carryingCapacity: 50,
    serviceArea: 'North',
    availability: 'AVAILABLE',
    approvalStatus: 'APPROVED',
    activeDeliveryIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    version: 1,
    ...change,
  }
}

const stop = (shelterName: string, requestId: string, quantity: number) => ({
  shelterId: shelterName,
  shelterName,
  address: `${shelterName} Road`,
  latitude: 28.7,
  longitude: 77.2,
  requestId,
  quantity,
  deliveryId: null,
})

export function plan(change: Partial<ReallocationPlan> = {}): ReallocationPlan {
  return {
    planId: 'PLN-1',
    deliveryId: 'DLV-1',
    originalDeliveryVersion: 4,
    original: stop('Shelter A', 'REQ-1', 40),
    destinations: [stop('Shelter A', 'REQ-1', 25), stop('Shelter B', 'REQ-2', 15)],
    itemType: 'BLANKETS',
    quantity: 40,
    reason: 'Shelter A needs fewer blankets',
    status: 'PROPOSED',
    proposedByName: 'Admin',
    createdAt: '2026-01-01T10:00:00.000Z',
    acceptedAt: null,
    appliedAt: null,
    closedAt: null,
    declineReason: null,
    version: 1,
    ...change,
  }
}
