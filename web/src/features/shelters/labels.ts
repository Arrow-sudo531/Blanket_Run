import type { RequestStatus, Shelter, ShelterType, SupplyRequest, UrgencyLevel } from '@/types/api'

export const SHELTER_TYPE_LABELS: Record<ShelterType, string> = {
  GOVERNMENT: 'Government',
  NGO: 'NGO',
  COMMUNITY: 'Community',
  TEMPORARY_RELIEF: 'Temporary relief',
  OTHER: 'Other',
}
export const SHELTER_TYPES = Object.keys(SHELTER_TYPE_LABELS) as ShelterType[]

export const SHELTER_STATUS_LABELS = { ACTIVE: 'Active', INACTIVE: 'Inactive' }

export const URGENCY_LABELS: Record<UrgencyLevel, string> = { NORMAL: 'Normal', HIGH: 'High', CRITICAL: 'Critical' }
export const URGENCIES = Object.keys(URGENCY_LABELS) as UrgencyLevel[]
/** For sorting: higher is more urgent. */
export const urgencyRank = (urgency: UrgencyLevel) => URGENCIES.indexOf(urgency)

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  OPEN: 'Open',
  PARTIALLY_COMMITTED: 'Partially committed',
  FULLY_COMMITTED: 'Fully committed',
  PARTIALLY_FULFILLED: 'Partially fulfilled',
  FULFILLED: 'Fulfilled',
  CANCELLED: 'Cancelled',
}

export const isActive = ({ status }: SupplyRequest) => status !== 'CANCELLED' && status !== 'FULFILLED'

export const OCCUPANCY_LEVEL_LABELS = { SPACE: 'Below 80%', NEARLY_FULL: '80% to 100%', OVER: 'Over capacity' }
export type OccupancyLevel = keyof typeof OCCUPANCY_LEVEL_LABELS

type Occupancy = Pick<Shelter, 'currentOccupancy' | 'capacity'>

export const occupancyRate = ({ currentOccupancy, capacity }: Occupancy) => currentOccupancy / capacity

export function occupancyLevel(shelter: Occupancy): OccupancyLevel {
  const rate = occupancyRate(shelter)
  if (rate > 1) return 'OVER'
  return rate >= 0.8 ? 'NEARLY_FULL' : 'SPACE'
}

export const onSite = (shelter: Shelter, itemType: string) => shelter.stock.find((item) => item.itemType === itemType)

/** Most urgent first, then the earliest deadline. */
export const byPriority = (a: SupplyRequest, b: SupplyRequest) =>
  urgencyRank(b.urgency) - urgencyRank(a.urgency) || (a.requiredBy ?? '9').localeCompare(b.requiredBy ?? '9')
