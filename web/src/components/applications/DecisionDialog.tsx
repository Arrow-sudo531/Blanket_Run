import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Field } from '@/components/common/Field'
import { FormActions } from '@/components/common/FormActions'
import { FormDialog } from '@/components/common/FormDialog'
import { SubmissionError } from '@/components/common/SubmissionError'
import { Textarea } from '@/components/ui/textarea'
import { useDecideApplication } from '@/features/applications/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { approveSchema, rejectSchema } from '@/schemas/shelters'
import type { DecideApplication, ShelterApplication } from '@/types/api'

export type Decision = DecideApplication['decision']

interface DecisionDialogProps {
  application: ShelterApplication
  /** Null while the dialog is closed. */
  decision: Decision | null
  onClose: () => void
  reload: () => void
}

/** Confirms an approval, or asks for the reason of a rejection. */
export function DecisionDialog({ application, decision, onClose, reload }: DecisionDialogProps) {
  const reject = decision === 'REJECT'
  return (
    <FormDialog
      open={decision !== null}
      onClose={onClose}
      title={reject ? 'Reject this application?' : 'Approve this shelter?'}
      description={
        reject
          ? 'The applicant sees your reason and can correct the application.'
          : `${application.shelter.name} becomes an active shelter, and ${application.applicantName} can sign in to manage it and request supplies.`
      }
    >
      <DecisionForm key={decision} application={application} reject={reject} onClose={onClose} reload={reload} />
    </FormDialog>
  )
}

interface DecisionFormProps {
  application: ShelterApplication
  reject: boolean
  onClose: () => void
  reload: () => void
}

function DecisionForm({ application, reject, onClose, reload }: DecisionFormProps) {
  const decide = useDecideApplication()
  const form = useForm<{ reason: string }>({ resolver: zodResolver(reject ? rejectSchema : approveSchema), defaultValues: { reason: '' } })
  const submission = useSubmission(form, async ({ reason }) => {
    await decide.mutateAsync({
      id: application.applicantId,
      body: { version: application.version, ...(reject ? { decision: 'REJECT', reason } : { decision: 'APPROVE' }) },
    })
    toast.success(reject ? 'Application rejected' : 'Shelter account activated', { description: application.shelter.name })
    onClose()
  })
  return (
    <form onSubmit={(event) => void submission.submit(event)} noValidate className="grid gap-4">
      {reject && (
        <Field label="Reason" error={form.formState.errors.reason?.message}>
          {(control) => <Textarea {...control} {...form.register('reason')} rows={3} />}
        </Field>
      )}
      <SubmissionError
        {...submission}
        reload={() => {
          reload()
          onClose()
        }}
      />
      <FormActions
        submit={reject ? 'Reject application' : 'Approve and activate'}
        destructive={reject}
        submitting={form.formState.isSubmitting}
        onCancel={onClose}
      />
    </form>
  )
}
