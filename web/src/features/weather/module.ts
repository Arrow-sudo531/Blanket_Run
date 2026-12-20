import type { PlannedModule } from '@/features/module'

export const weatherModule: PlannedModule = {
  title: 'Weather Monitoring',
  phase: 6,
  summary: 'Forecasts, cold-risk indicators and shortage alerts for each area will appear here.',
  buildsOn: 'Uses the coordinates already stored for each collection centre.',
}
