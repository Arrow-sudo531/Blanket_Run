import { ITEM_LABELS } from '@/features/inventory/labels'
import type {
  Delivery,
  DeliveryIssueKind,
  DeliveryProblem,
  DeliveryStatus,
  DisruptionType,
  ReallocationStatus,
  VehicleType,
  VolunteerApproval,
  VolunteerAvailability,
} from '@/types/api'
import { formatNumber } from '@/utils/format'

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  PENDING: 'Awaiting volunteer',
  CLAIMED: 'Awaiting pickup',
  IN_TRANSIT: 'In transit',
  AWAITING_VERIFICATION: 'Awaiting verification',
  REQUIRES_REVIEW: 'Needs review',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  SUPERSEDED: 'Replaced',
}

export const PROBLEM_LABELS: Record<DeliveryProblem, string> = {
  CENTRE_INACTIVE: 'The collection centre is inactive',
  SHELTER_INACTIVE: 'The shelter is inactive',
  REQUEST_CLOSED: 'The supply request is closed',
  EXCEEDS_DEMAND: 'The shelter no longer needs this many',
  INSUFFICIENT_STOCK: 'The centre does not have this many available',
}

export const ISSUE_LABELS: Record<DeliveryIssueKind, string> = {
  PICKUP_DISCREPANCY: 'Different count at pickup',
  DISRUPTION: 'Problem on the way',
  DEMAND_CHANGE: 'The shelter needs fewer',
  REALLOCATION: 'New destination proposed',
  RECEIPT_DISCREPANCY: 'Different count at the shelter',
}

export const DISRUPTION_LABELS: Record<DisruptionType, string> = {
  VEHICLE_BREAKDOWN: 'Vehicle breakdown',
  DELAY: 'Unexpected delay',
  CENTRE_UNAVAILABLE: 'Collection centre unavailable',
  SHELTER_UNAVAILABLE: 'Shelter unavailable',
  QUANTITY_DISCREPANCY: 'Quantity does not match',
  VOLUNTEER_EMERGENCY: 'Volunteer emergency',
  OTHER: 'Problem on the way',
}

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  BICYCLE: 'Bicycle',
  TWO_WHEELER: 'Two-wheeler',
  CAR: 'Car',
  VAN: 'Van',
  OTHER: 'Other',
}
export const VEHICLES = Object.keys(VEHICLE_LABELS) as VehicleType[]

export const AVAILABILITY_LABELS: Record<VolunteerAvailability, string> = { AVAILABLE: 'Available', UNAVAILABLE: 'Not available' }
export const AVAILABILITIES = Object.keys(AVAILABILITY_LABELS) as VolunteerAvailability[]

export const APPROVAL_LABELS: Record<VolunteerApproval, string> = { PENDING: 'Waiting for approval', APPROVED: 'Approved', INACTIVE: 'Inactive' }

export const PLAN_STATUS_LABELS: Record<ReallocationStatus, string> = {
  PROPOSED: 'Waiting for the volunteer',
  APPLIED: 'Accepted',
  DECLINED: 'Declined by the volunteer',
  WITHDRAWN: 'Withdrawn',
}

const CLOSED: DeliveryStatus[] = ['DELIVERED', 'CANCELLED', 'SUPERSEDED']
export const isOpen = ({ status }: Delivery) => !CLOSED.includes(status)
/** Claimed and not finished, so that a volunteer is responsible for it. */
export const isUnderWay = (delivery: Delivery) => isOpen(delivery) && delivery.status !== 'PENDING'
export const isOverdue = (delivery: Delivery) =>
  isOpen(delivery) && delivery.status !== 'AWAITING_VERIFICATION' && delivery.requiredBy !== null && new Date(delivery.requiredBy) < new Date()
export const needsAttention = (delivery: Delivery) =>
  delivery.status === 'REQUIRES_REVIEW' || delivery.problems.length > 0 || isOverdue(delivery)

/** Why an administrator should look at the delivery, or null. */
export function attention(delivery: Delivery): string | null {
  if (delivery.issue) {
    const { kind, disruption, details } = delivery.issue
    return `${disruption ? DISRUPTION_LABELS[disruption.type] : ISSUE_LABELS[kind]}: ${details}`
  }
  if (delivery.problems.length > 0) return `Cannot be claimed: ${PROBLEM_LABELS[delivery.problems[0]].toLowerCase()}.`
  return isOverdue(delivery) ? 'The deadline has passed.' : null
}

export const supplies = ({ quantity, itemType }: Pick<Delivery, 'quantity' | 'itemType'>) =>
  `${formatNumber(quantity)} ${ITEM_LABELS[itemType].toLowerCase()}`

export type DeliveryAction = 'pickup' | 'reallocate' | 'resume' | 'return' | 'edit' | 'problem' | 'cancel'

export const ACTION_NAMES: Record<DeliveryAction, string> = {
  pickup: 'Confirm pickup',
  reallocate: 'Reallocate',
  resume: 'Resume',
  return: 'Confirm return',
  edit: 'Edit',
  problem: 'Report a problem',
  cancel: 'Cancel',
}

/** What can be done next, most likely first. The server checks every step again. */
export function actionsFor(delivery: Delivery): DeliveryAction[] {
  switch (delivery.status) {
    case 'PENDING':
      return ['edit', 'cancel']
    case 'CLAIMED':
      return ['pickup', 'edit', 'problem', 'cancel']
    case 'IN_TRANSIT':
      return ['reallocate', 'problem']
    case 'AWAITING_VERIFICATION':
      return ['problem']
    case 'REQUIRES_REVIEW':
      if (!delivery.pickedUpAt) return ['resume', 'edit', 'cancel']
      if (delivery.openPlanId) return []
      // A shelter's report is resolved under QR Verification, where the count can be judged.
      return delivery.openDiscrepancyId ? ['reallocate', 'return'] : ['reallocate', 'resume', 'return']
    default:
      return []
  }
}
