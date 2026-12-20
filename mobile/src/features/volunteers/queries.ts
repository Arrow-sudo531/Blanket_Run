import { useQuery, useQueryClient } from '@tanstack/react-query'
import { volunteerKey } from '@/features/deliveries/keys'
import { useAction } from '@/hooks/useAction'
import { apiClient } from '@/services/apiClient'
import type { UpdateOwnVolunteer, Volunteer, VolunteerApplicant, VolunteerApplication } from '@/types/api'

export function useVolunteer() {
  return useQuery({
    queryKey: volunteerKey,
    queryFn: async ({ signal }) => (await apiClient.get<Volunteer>('/volunteers/me', { signal })).data,
    refetchInterval: 60_000,
  })
}

export function useUpdateVolunteer() {
  const queryClient = useQueryClient()
  return useAction<UpdateOwnVolunteer, Volunteer>(
    async (body) => {
      const { data } = await apiClient.patch<Volunteer>('/volunteers/me', body)
      queryClient.setQueryData(volunteerKey, data)
      return data
    },
    () => void queryClient.invalidateQueries({ queryKey: volunteerKey }),
  )
}

export const useApply = () =>
  useAction<VolunteerApplication, VolunteerApplicant>(
    async (body) => (await apiClient.post<VolunteerApplicant>('/volunteer-application', body)).data,
  )
