import type { PlannedModule } from '@/features/module'

export const allocationModule: PlannedModule = {
  title: 'Intelligent Allocation',
  phase: 7,
  summary: 'Proposed, fairness-aware matches between available stock and confirmed shelter demand will be reviewed here.',
  buildsOn: 'Reads available quantities by centre and item from inventory.',
}
