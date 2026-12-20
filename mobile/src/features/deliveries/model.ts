import type { Delivery, DeliveryStatus, ItemType, UrgencyLevel, Volunteer } from '@/types/api'
import { straightLineKm, type Position } from '@/utils/geo'
import { PROBLEM_LABELS } from './labels'

const OPEN: DeliveryStatus[] = ['CLAIMED', 'IN_TRANSIT', 'REQUIRES_REVIEW', 'AWAITING_VERIFICATION']

/** Still the volunteer's to deal with. A delivery that waits for verification is not finished. */
export const isOpen = (d: Delivery) => OPEN.includes(d.status)

/** Where the volunteer still has something to do, so it counts as their current delivery. */
export const isActive = (d: Delivery) => isOpen(d) && d.status !== 'AWAITING_VERIFICATION'

/** Why the volunteer cannot claim it now; empty if they can. The server checks again. */
export function claimObstacles(delivery: Delivery, volunteer: Volunteer): string[] {
  const reasons = delivery.problems.map((problem) => PROBLEM_LABELS[problem])
  if (delivery.status !== 'PENDING') reasons.push('This delivery is no longer available.')
  if (volunteer.activeDeliveryIds.length > 0) reasons.push('Finish your current delivery first.')
  if (volunteer.availability !== 'AVAILABLE') reasons.push('You are marked as unavailable. Change that on Home.')
  if (volunteer.carryingCapacity < delivery.requiredCapacity) {
    reasons.push(`It needs room for ${delivery.requiredCapacity} items, and you can carry ${volunteer.carryingCapacity}.`)
  }
  return reasons
}

export type SortOrder = 'nearest' | 'priority' | 'recent' | 'deadline'

export interface AvailableFilters {
  item: ItemType | null
  priority: UrgencyLevel | null
  /** The most items the volunteer wants to carry. */
  maxItems: number | null
  /** In a straight line from the volunteer to the collection centre. */
  maxPickupKm: number | null
  sort: SortOrder
}

export const NO_FILTERS: AvailableFilters = { item: null, priority: null, maxItems: null, maxPickupKm: null, sort: 'priority' }

const RANK: Record<UrgencyLevel, number> = { CRITICAL: 0, HIGH: 1, NORMAL: 2 }

export const pickupKm = (delivery: Delivery, position: Position | null) =>
  position ? straightLineKm(position, delivery.centre) : null

const deadline = (d: Delivery) => d.requiredBy ?? '9999'

/** Without a position, nothing is filtered or sorted by distance. */
export function selectAvailable(deliveries: Delivery[], filters: AvailableFilters, position: Position | null): Delivery[] {
  const byDeadline = (a: Delivery, b: Delivery) => deadline(a).localeCompare(deadline(b))
  const byPriority = (a: Delivery, b: Delivery) => RANK[a.priority] - RANK[b.priority] || byDeadline(a, b)
  const order: Record<SortOrder, (a: Delivery, b: Delivery) => number> = {
    nearest: (a, b) => (position ? pickupKm(a, position)! - pickupKm(b, position)! : byPriority(a, b)),
    priority: byPriority,
    recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
    deadline: byDeadline,
  }
  return deliveries
    .filter(
      (d) =>
        (!filters.item || d.itemType === filters.item) &&
        (!filters.priority || d.priority === filters.priority) &&
        (!filters.maxItems || d.requiredCapacity <= filters.maxItems) &&
        (!filters.maxPickupKm || !position || pickupKm(d, position)! <= filters.maxPickupKm),
    )
    .sort(order[filters.sort])
}

export interface TimelineStep {
  label: string
  at: string | null
  state: 'done' | 'current' | 'next'
}

/** Built only from what the server recorded. */
export function timeline(d: Delivery): TimelineStep[] {
  const collected = d.pickedUpAt !== null
  const arrived = d.arrivedAt !== null
  const verified = d.status === 'DELIVERED'
  const current = verified ? 6 : arrived ? 5 : collected ? 3 : 1
  const steps: [string, string | null][] = [
    ['Claimed', d.claimedAt],
    ['Awaiting collection', null],
    ['Pickup confirmed', d.pickedUpAt],
    ['In transit', d.pickedUpAt],
    ['Arrived', d.arrivedAt],
    ['Awaiting shelter verification', null],
    ['Verified completed', d.completedAt],
  ]
  return steps.map(([label, at], index) => ({
    label,
    at,
    state: index < current || (verified && index === current) ? 'done' : index === current ? 'current' : 'next',
  }))
}

export type HistoryFilter = 'all' | 'active' | 'awaiting' | 'verified' | 'cancelled'

const IN_HISTORY: Record<HistoryFilter, (d: Delivery) => boolean> = {
  all: () => true,
  active: isActive,
  awaiting: (d) => d.status === 'AWAITING_VERIFICATION',
  verified: (d) => d.status === 'DELIVERED',
  cancelled: (d) => d.status === 'CANCELLED',
}

export const selectHistory = (deliveries: Delivery[], filter: HistoryFilter) => deliveries.filter(IN_HISTORY[filter])

/** Only deliveries that a shelter verified count as completed. */
export function ownTotals(deliveries: Delivery[]) {
  const verified = deliveries.filter((d) => d.status === 'DELIVERED')
  return {
    active: deliveries.filter(isActive).length,
    verified: verified.length,
    verifiedItems: verified.reduce((sum, d) => sum + (d.receivedQuantity ?? d.quantity), 0),
  }
}

export interface Activity {
  id: string
  deliveryId: string
  label: string
  at: string
}

/** The latest things that happened to the volunteer's own deliveries. */
export function recentActivity(deliveries: Delivery[], limit: number): Activity[] {
  return deliveries
    .flatMap((d) => {
      const events: [string, string | null][] = [
        ['Claimed', d.claimedAt],
        ['Pickup confirmed', d.pickedUpAt],
        ['Arrived at the shelter', d.arrivedAt],
        ['Verified completed', d.completedAt],
        [d.status === 'SUPERSEDED' ? 'Replaced by a new plan' : 'Cancelled', d.status === 'DELIVERED' ? null : d.closedAt],
      ]
      return events
        .filter((event): event is [string, string] => event[1] !== null)
        .map(([label, at]) => ({ id: `${d.deliveryId}-${label}`, deliveryId: d.deliveryId, label, at }))
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
}

export interface Alert {
  id: string
  title: string
  body: string
  tone: 'critical' | 'primary'
  /** Opens the new plan instead of the delivery. */
  planId: string | null
  deliveryId: string
}

/** What needs the volunteer's attention, from the current state of their deliveries. */
export function alertsFor(deliveries: Delivery[], now: Date): Alert[] {
  return deliveries.filter(isOpen).flatMap((d): Alert[] => {
    const alert = { id: d.deliveryId, deliveryId: d.deliveryId, planId: null }
    if (d.openPlanId) {
      return [{ ...alert, planId: d.openPlanId, tone: 'critical', title: 'Your delivery assignment has changed', body: 'Review the new destinations.' }]
    }
    if (d.status === 'REQUIRES_REVIEW') {
      return [{ ...alert, tone: 'primary', title: 'Delivery paused for review', body: d.issue?.details ?? 'A coordinator is looking into it.' }]
    }
    if (isActive(d) && d.requiredBy && new Date(d.requiredBy) < now) {
      return [{ ...alert, tone: 'critical', title: 'Delivery is overdue', body: `${d.shelter.name} needed it by now. Report a problem if you are held up.` }]
    }
    return []
  })
}

/** The screen for the stage that a delivery is in. */
export function screenFor(d: Pick<Delivery, 'deliveryId' | 'status'>) {
  const params = { deliveryId: d.deliveryId }
  switch (d.status) {
    case 'CLAIMED':
      return { pathname: '/delivery/pickup/[deliveryId]', params } as const
    case 'IN_TRANSIT':
    case 'REQUIRES_REVIEW':
      return { pathname: '/delivery/active/[deliveryId]', params } as const
    case 'AWAITING_VERIFICATION':
      return { pathname: '/delivery/verification/[deliveryId]', params } as const
    default:
      return { pathname: '/delivery/[deliveryId]', params } as const
  }
}
