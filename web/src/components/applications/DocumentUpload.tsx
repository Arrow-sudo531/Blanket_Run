import { FileText, Loader2, Upload, X } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { applicationApi } from '@/features/applications/api'
import { DOCUMENT_TYPES, IMAGE_TYPES, MAX_FILE_BYTES } from '@/features/applications/labels'
import type { DocumentKind } from '@/types/api'

export interface UploadedDocument {
  documentId: string
  kind: DocumentKind
  contentType: string
  /** Shows the file: an object URL of this browser, or an address from the API. */
  url: string | null
  name?: string
}

interface DocumentUploadProps {
  kind: DocumentKind
  label: string
  hint: string
  max: number
  optional?: boolean
  error?: string
  documents: UploadedDocument[]
  onAdd: (document: UploadedDocument) => void
  onRemove: (documentId: string) => void
  onBusy: (change: 1 | -1) => void
}

/** Uploads each file as soon as it is chosen, so that submitting the form is quick. */
export function DocumentUpload({ kind, label, hint, max, optional, error, documents, onAdd, onRemove, onBusy }: DocumentUploadProps) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(0)
  const [problem, setProblem] = useState<string | null>(null)
  const photos = kind === 'SHELTER_PHOTO'
  const types = photos ? IMAGE_TYPES : DOCUMENT_TYPES
  const free = max - documents.length - uploading
  const message = problem ?? error

  const add = async (files: File[]) => {
    setProblem(files.length > free ? `You can add ${max} at most.` : null)
    await Promise.all(
      files.slice(0, free).map(async (file) => {
        if (!types.includes(file.type)) return setProblem(`${file.name}: choose a ${photos ? 'JPEG, PNG or WebP image' : 'JPEG, PNG, WebP or PDF file'}.`)
        if (file.size === 0 || file.size > MAX_FILE_BYTES) return setProblem(`${file.name}: the file must not be empty or larger than 10 MB.`)
        setUploading((count) => count + 1)
        onBusy(1)
        try {
          const documentId = await applicationApi.upload(file)
          onAdd({ documentId, kind, contentType: file.type, url: URL.createObjectURL(file), name: file.name })
        } catch (cause) {
          setProblem(`${file.name}: ${cause instanceof Error ? cause.message : 'the upload failed.'}`)
        } finally {
          setUploading((count) => count - 1)
          onBusy(-1)
        }
      }),
    )
  }

  return (
    <div role="group" aria-labelledby={id} aria-describedby={`${id}-message`} className="grid content-start gap-2">
      <p id={id} className="font-medium">
        {label} {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </p>
      {documents.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {documents.map((document, index) => (
            <li key={document.documentId} className="relative">
              <Preview document={document} label={`${label} ${index + 1}`} />
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="absolute top-1 right-1 bg-card"
                aria-label={`Remove ${label} ${index + 1}`}
                onClick={() => onRemove(document.documentId)}
              >
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {(free > 0 || uploading > 0) && (
        <div>
          <input
            ref={input}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-label={label}
            accept={types.join(',')}
            multiple={max > 1}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])]
              event.target.value = '' // Lets the same file be chosen again.
              void add(files)
            }}
          />
          <Button type="button" variant="outline" onClick={() => input.current?.click()} disabled={uploading > 0}>
            {uploading > 0 ? <Loader2 className="animate-spin" /> : <Upload />}
            {uploading > 0 ? 'Uploading' : photos ? 'Add photos' : 'Choose a file'}
          </Button>
        </div>
      )}
      <p id={`${id}-message`} role={message ? 'alert' : undefined} className={message ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
        {message ?? hint}
      </p>
    </div>
  )
}

/** A thumbnail that opens the whole file in a new tab. */
export function Preview({ document, label }: { document: Pick<UploadedDocument, 'contentType' | 'url' | 'name'>; label: string }) {
  return (
    <a
      href={document.url ?? undefined}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open ${label}`}
      className="grid h-28 w-36 place-items-center overflow-hidden rounded-md border bg-slate-50 focus-visible:outline-2 focus-visible:outline-ring"
    >
      {document.contentType.startsWith('image/') && document.url ? (
        <img src={document.url} alt={label} className="size-full object-cover" />
      ) : (
        <span className="grid max-w-full justify-items-center gap-1 px-2 text-xs text-muted-foreground">
          <FileText className="size-6" aria-hidden />
          <span className="max-w-full truncate">{document.name ?? 'PDF document'}</span>
        </span>
      )}
    </a>
  )
}
