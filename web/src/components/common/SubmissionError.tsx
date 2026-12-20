import { Button } from '@/components/ui/button'
import { FormError } from './Field'

interface SubmissionErrorProps {
  error: string | null
  stale: boolean
  reload: () => void
}

/** A failed save. When somebody else changed the record, it offers the only way forward. */
export function SubmissionError({ error, stale, reload }: SubmissionErrorProps) {
  return (
    <FormError
      message={error}
      action={
        stale && (
          <Button type="button" variant="outline" size="sm" onClick={reload}>
            Load the latest details
          </Button>
        )
      }
    />
  )
}
