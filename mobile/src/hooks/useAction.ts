import * as Crypto from 'expo-crypto'
import { useCallback, useRef, useState } from 'react'
import { ApiError, toApiError } from '@/services/apiClient'

/**
 * Sends one step to the server, never twice at once. After an uncertain result, sending the same step again
 * uses the same idempotency key, so that the server does it at most once.
 *
 * @returns `run` gives the server's answer, or undefined if the step is not confirmed
 */
export function useAction<B extends object, R>(
  send: (body: B, key: string) => Promise<R>,
  onFailed?: (error: ApiError) => void,
) {
  const attempt = useRef<{ signature: string; key: string } | null>(null)
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const latest = useRef({ send, onFailed })
  latest.current = { send, onFailed }

  const run = useCallback(async (body: B): Promise<R | undefined> => {
    if (inFlight.current) return undefined
    inFlight.current = true
    setBusy(true)
    setError(null)
    const signature = JSON.stringify(body)
    if (attempt.current?.signature !== signature) attempt.current = { signature, key: Crypto.randomUUID() }
    try {
      const result = await latest.current.send(body, attempt.current.key)
      attempt.current = null
      return result
    } catch (cause) {
      const failure = toApiError(cause)
      if (!failure.uncertain) attempt.current = null
      setError(failure)
      latest.current.onFailed?.(failure)
      return undefined
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }, [])

  return { run, busy, error, clearError: useCallback(() => setError(null), []) }
}

/** The heading for it. After a lost answer, the server may have recorded the step. */
export const failureTitle = (error: ApiError, refused: string) => (error.uncertain ? 'Not confirmed' : refused)

/** What to say about a step that was not confirmed. */
export const failureMessage = (error: ApiError) =>
  error.uncertain
    ? 'We could not confirm this with the server, so nothing is shown as done. Check your connection and try again: it will only be recorded once.'
    : error.message
