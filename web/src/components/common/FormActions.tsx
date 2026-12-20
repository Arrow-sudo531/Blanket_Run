import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'

interface FormActionsProps {
  submit: string
  submitting: boolean
  onCancel: () => void
  cancel?: string
  destructive?: boolean
}

/** Submit and cancel. Submitting is disabled while a request is under way. */
export function FormActions({ submit, submitting, onCancel, cancel = 'Cancel', destructive }: FormActionsProps) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel} disabled={submitting}>
        {cancel}
      </Button>
      <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={submitting}>
        {submitting && <Loader2 className="animate-spin" />}
        {submit}
      </Button>
    </DialogFooter>
  )
}
