import { useRef, useState } from 'react'

/** Runs a sign-in step once at a time, and keeps its message if it fails. */
export function useAuthStep() {
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(step: () => Promise<void>) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)
    try {
      await step()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'That did not work. Please try again.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }
  return { run, busy, error }
}
