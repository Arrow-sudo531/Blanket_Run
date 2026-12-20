import { useRef, useState } from 'react'
import { get, type FieldValues, type Path, type UseFormReturn } from 'react-hook-form'
import { ApiError } from '@/services/apiClient'

/**
 * Runs a form's request with an idempotency key that stays the same until the request succeeds, and
 * puts the backend's field errors next to their fields.
 */
export function useSubmission<T extends FieldValues, R extends FieldValues>(
  form: UseFormReturn<T, unknown, R>,
  send: (values: R, key: string) => Promise<void>,
) {
  const key = useRef<string>(crypto.randomUUID())
  const inFlight = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const [stale, setStale] = useState(false)

  const submit = form.handleSubmit(async (values) => {
    // isSubmitting only disables the button after a render; this stops a second event at once.
    if (inFlight.current) return
    inFlight.current = true
    setError(null)
    setStale(false)
    try {
      await send(values, key.current)
      key.current = crypto.randomUUID()
    } catch (cause) {
      if (!(cause instanceof ApiError)) throw cause
      setStale(cause.code === 'STALE_VERSION')
      const onForm = Object.entries(cause.fields).filter(([name]) => get(form.getValues(), name) !== undefined)
      onForm.forEach(([name, message]) => form.setError(name as Path<T>, { message }))
      if (cause.code === 'IDEMPOTENCY_KEY_REUSED') {
        // An earlier attempt did go through, so submitting again is now a deliberate new record.
        key.current = crypto.randomUUID()
        setError(`${cause.message} Check the records before you submit again.`)
      } else if (cause.status === 0) {
        setError(`${cause.message} It is safe to submit again: it will only be recorded once.`)
      } else if (onForm.length === 0) {
        setError(cause.message)
      }
    } finally {
      inFlight.current = false
    }
  })

  /** `stale`: somebody else changed the record, so it has to be loaded again before it can be saved. */
  return { submit, error, stale }
}
