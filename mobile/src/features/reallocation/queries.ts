import { useQuery, useQueryClient } from '@tanstack/react-query'
import { planKey } from '@/features/deliveries/keys'
import { refreshDeliveries } from '@/features/deliveries/queries'
import { useAction } from '@/hooks/useAction'
import { apiClient, sendStep } from '@/services/apiClient'
import type { ReallocationPlan, ReasonedStep, VersionedStep } from '@/types/api'

export function usePlan(planId: string) {
  return useQuery({
    queryKey: planKey(planId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<ReallocationPlan>(`/reallocation-plans/${planId}`, { signal })).data,
    refetchInterval: 15_000,
  })
}

function usePlanStep<B extends object>(planId: string, step: 'accept' | 'decline') {
  const queryClient = useQueryClient()
  // A refusal means that the plan on the screen is out of date.
  const refresh = () => void refreshDeliveries(queryClient)
  return useAction<B, ReallocationPlan>(async (body, key) => {
    const plan = await sendStep<ReallocationPlan>(`/reallocation-plans/${planId}/${step}`, body, key)
    queryClient.setQueryData(planKey(planId), plan)
    refresh()
    return plan
  }, refresh)
}

export const useAcceptPlan = (planId: string) => usePlanStep<VersionedStep>(planId, 'accept')
export const useDeclinePlan = (planId: string) => usePlanStep<ReasonedStep>(planId, 'decline')
