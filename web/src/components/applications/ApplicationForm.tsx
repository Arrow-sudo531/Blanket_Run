import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { SubmissionError } from '@/components/common/SubmissionError'
import { FieldsNeedAttention, newShelter, Section, ShelterFields, shelterValues, type ShelterFormValues } from '@/components/shelters/ShelterFields'
import { Button } from '@/components/ui/button'
import { DOCUMENT_LABELS, MAX_PHOTOS } from '@/features/applications/labels'
import { useSubmitApplication } from '@/features/applications/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { shelterSchema } from '@/schemas/shelters'
import { ApiError } from '@/services/apiClient'
import type { Applicant, DocumentKind } from '@/types/api'
import { DocumentUpload, type UploadedDocument } from './DocumentUpload'

const MISSING: Partial<Record<DocumentKind, string>> = {
  SHELTER_PHOTO: 'Add at least one photo of the shelter.',
  ID_PROOF: 'Add an identity document.',
}

/** The shelter's details and the documents that an administrator needs to check them. */
export function ApplicationForm({ applicant, reload }: { applicant: Applicant; reload: () => void }) {
  const { application } = applicant
  const apply = useSubmitApplication()
  const [documents, setDocuments] = useState<UploadedDocument[]>(application?.documents ?? [])
  const [uploads, setUploads] = useState(0)
  const [attempted, setAttempted] = useState(false)
  const [refused, setRefused] = useState<Record<string, string>>({})
  const form = useForm<ShelterFormValues, unknown, z.output<typeof shelterSchema>>({
    resolver: zodResolver(shelterSchema),
    defaultValues: shelterValues(application?.shelter ?? { managerName: applicant.name, managerEmail: applicant.email }),
  })
  const of = (kind: DocumentKind) => documents.filter((document) => document.kind === kind)
  const missing = (kind: DocumentKind) => (of(kind).length === 0 ? MISSING[kind] : undefined)

  const submission = useSubmission(form, async (values) => {
    if (missing('SHELTER_PHOTO') || missing('ID_PROOF')) throw new ApiError(400, 'DOCUMENTS_MISSING', 'Add the missing documents.')
    try {
      await apply.mutateAsync({
        shelter: newShelter(values),
        documents: documents.map(({ documentId, kind }) => ({ documentId, kind })),
        version: application?.version ?? 0,
      })
      document.documentElement.scrollTop = 0 // The confirmation is at the top of the page.
    } catch (cause) {
      if (cause instanceof ApiError) setRefused(cause.fields)
      throw cause
    }
  })

  const upload = (kind: DocumentKind, max: number, hint: string, optional = false) => (
    <DocumentUpload
      kind={kind}
      label={DOCUMENT_LABELS[kind]}
      hint={hint}
      max={max}
      optional={optional}
      error={refused[kind] ?? (attempted ? missing(kind) : undefined)}
      documents={of(kind)}
      onAdd={(document) => {
        setDocuments((current) => [...current, document])
        setRefused({})
      }}
      onRemove={(id) => {
        setDocuments((current) => current.filter(({ documentId }) => documentId !== id))
        setRefused({})
      }}
      onBusy={(change) => setUploads((count) => count + change)}
    />
  )
  const { isSubmitting, errors } = form.formState
  return (
    <form
      onSubmit={(event) => {
        setAttempted(true)
        void submission.submit(event)
      }}
      noValidate
      className="grid gap-4"
    >
      <ShelterFields form={form} mode="apply" />
      <Section title="Verification">
        <p className="text-muted-foreground sm:col-span-2">Only the administrators who review your application can see these files.</p>
        <div className="sm:col-span-2">
          {upload('SHELTER_PHOTO', MAX_PHOTOS, `Show the entrance and the sleeping area. 1 to ${MAX_PHOTOS} images, up to 10 MB each.`)}
        </div>
        {upload('ID_PROOF', 1, "The manager's government-issued ID, as an image or a PDF up to 10 MB.")}
        {upload('REGISTRATION_PROOF', 1, 'For example an NGO registration or a letter from the owner.', true)}
      </Section>
      <SubmissionError {...submission} reload={reload} />
      <FieldsNeedAttention show={Object.keys(errors).length > 0 && !submission.error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting || uploads > 0}>
          {(isSubmitting || uploads > 0) && <Loader2 className="animate-spin" />}
          {uploads > 0 ? 'Waiting for uploads' : application ? 'Submit again' : 'Submit for approval'}
        </Button>
      </div>
    </form>
  )
}
