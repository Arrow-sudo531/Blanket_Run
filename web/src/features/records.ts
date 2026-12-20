import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'

/** Everything below this key is refreshed together whenever any record changes. */
export const RECORDS = 'records'

const INDEX_CATCH_UP_MS = 1_500

/**
 * Refreshes every list and total. Records are read consistently, but the order of most lists comes
 * from DynamoDB indexes that lag slightly behind a write, so a second refresh picks up a row the
 * first one was too early for.
 */
function refreshRecords(client: QueryClient) {
  const refresh = () => void client.invalidateQueries({ queryKey: [RECORDS] })
  refresh()
  setTimeout(refresh, INDEX_CATCH_UP_MS)
}

/** Also refreshes after a failure: a lost response or a stale version means the screen is out of date. */
export function useRecordMutation<Variables, Result>(mutationFn: (variables: Variables) => Promise<Result>) {
  const client = useQueryClient()
  return useMutation({ mutationFn, onSettled: () => refreshRecords(client) })
}

export interface Keyed<T> {
  body: T
  /** Stays the same across retries of one submission, so that it is only applied once. */
  key: string
}

export const idempotent = (key: string) => ({ headers: { 'Idempotency-Key': key } })
