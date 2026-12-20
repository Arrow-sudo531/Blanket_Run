import type { DeliveryProblem, DeliveryStatus, DisruptionType, ItemType, UrgencyLevel, VehicleType } from '@/types/api'
import type { Tone } from '@/theme'

export const ITEM_LABELS: Record<ItemType, string> = {
  BLANKETS: 'Blankets',
  JACKETS: 'Jackets',
  SWEATERS: 'Sweaters',
  THERMAL_WEAR: 'Thermal wear',
  OTHER: 'Other winter supplies',
}

export const PRIORITY_LABELS: Record<UrgencyLevel, string> = { NORMAL: 'Normal', HIGH: 'High', CRITICAL: 'Critical' }
export const PRIORITY_TONES: Record<UrgencyLevel, Tone> = { NORMAL: 'neutral', HIGH: 'primary', CRITICAL: 'critical' }

export const STATUS_LABELS: Record<DeliveryStatus, string> = {
  PENDING: 'Available',
  CLAIMED: 'Awaiting collection',
  IN_TRANSIT: 'In transit',
  AWAITING_VERIFICATION: 'Awaiting verification',
  REQUIRES_REVIEW: 'Under review',
  DELIVERED: 'Verified completed',
  CANCELLED: 'Cancelled',
  SUPERSEDED: 'Replaced',
}
export const STATUS_TONES: Record<DeliveryStatus, Tone> = {
  PENDING: 'neutral',
  CLAIMED: 'primary',
  IN_TRANSIT: 'info',
  AWAITING_VERIFICATION: 'primary',
  REQUIRES_REVIEW: 'critical',
  DELIVERED: 'good',
  CANCELLED: 'neutral',
  SUPERSEDED: 'neutral',
}

export const PROBLEM_LABELS: Record<DeliveryProblem, string> = {
  CENTRE_INACTIVE: 'The collection centre is closed at the moment.',
  SHELTER_INACTIVE: 'The shelter is not receiving supplies at the moment.',
  REQUEST_CLOSED: 'The shelter no longer needs these supplies.',
  EXCEEDS_DEMAND: 'The shelter now needs fewer supplies than this.',
  INSUFFICIENT_STOCK: 'The centre no longer has enough stock.',
}

export const DISRUPTION_LABELS: Record<DisruptionType, string> = {
  VEHICLE_BREAKDOWN: 'Vehicle breakdown',
  DELAY: 'Unexpected delay',
  CENTRE_UNAVAILABLE: 'Collection centre unavailable',
  SHELTER_UNAVAILABLE: 'Shelter unavailable',
  QUANTITY_DISCREPANCY: 'Quantity does not match',
  VOLUNTEER_EMERGENCY: 'Personal emergency',
  OTHER: 'Something else',
}

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  BICYCLE: 'Bicycle',
  TWO_WHEELER: 'Two-wheeler',
  CAR: 'Car',
  VAN: 'Van',
  OTHER: 'Other',
}

export const options = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))
