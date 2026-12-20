import type { PlannedModule } from '@/features/module'

/** Pages of the shelter portal that later phases will fill. */
export const weatherAlerts: PlannedModule = {
  title: 'Weather Alerts',
  phase: 6,
  summary: 'Cold-weather warnings for your shelter will appear here.',
  buildsOn: "They will use your shelter's stored location.",
}

export const incomingDeliveries: PlannedModule = {
  title: 'Incoming Deliveries',
  phase: 6,
  summary: 'Supplies on their way to your shelter will be listed here.',
  buildsOn: 'Deliveries will be matched to the supply requests you have already made.',
}
