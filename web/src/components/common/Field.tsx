import { useId, type ReactNode } from 'react'
import { cn } from 'cn'
import { Label } from '@/components/ui/label'

interface ControlProps {
  id: string
  'aria-invalid': boolean
  'aria-describedby': string | undefined
}

interface FieldProps {
  label: string
  error?: string
  hint?: string
  optional?: boolean
  className?: string
  children: (control: ControlProps) => ReactNode
}

/** Label, control and message, wired together for assistive technology. */
export function Field({ label, error, hint, optional, className, children }: FieldProps) {
  const id = useId()
  const message = error ?? hint
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': message ? `${id}-message` : undefined })}
      {message && (
        <p id={`${id}-message`} className={cn('text-xs', error ? 'text-destructive' : 'text-muted-foreground')}>
          {message}
        </p>
      )}
    </div>
  )
}

/** @param action a way out of the problem, such as reloading a record that has changed */
export function FormError({ message, action }: { message: string | null; action?: ReactNode }) {
  return message ? (
    <div role="alert" className="grid justify-items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
      {action}
    </div>
  ) : null
}
