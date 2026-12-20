import { useQuery } from '@tanstack/react-query'
import { RECORDS, useRecordMutation } from '@/features/records'
import type { DecideApplication } from '@/types/api'
import { applicationApi } from './api'

/** Checks again by itself while the page is open, so that an approval shows up without a reload. */
export const useOwnApplication = () =>
  useQuery({
    queryKey: [RECORDS, 'ownApplication'],
    queryFn: ({ signal }) => applicationApi.mine(signal),
    refetchInterval: ({ state }) => (state.data?.application?.status === 'PENDING' ? 30_000 : false),
  })

export const useSubmitApplication = () => useRecordMutation(applicationApi.submit)

export const useApplications = () =>
  useQuery({ queryKey: [RECORDS, 'applications'], queryFn: ({ signal }) => applicationApi.list(signal) })

export const useApplication = (id: string) =>
  useQuery({ queryKey: [RECORDS, 'application', id], queryFn: ({ signal }) => applicationApi.application(id, signal) })

export const useDecideApplication = () =>
  useRecordMutation(({ id, body }: { id: string; body: DecideApplication }) => applicationApi.decide(id, body))
