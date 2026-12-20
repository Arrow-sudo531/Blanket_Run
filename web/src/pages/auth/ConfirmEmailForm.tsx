import { Loader2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, FormError } from '@/components/common/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'That did not work. Please try again.')

/** Asks for the code from the email, then signs in. */
export function ConfirmEmailForm({ email, password }: { email: string; password: string }) {
  const { confirmEmail, resendCode, signIn } = useAuth()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await confirmEmail(email, code.trim())
      await signIn(email, password)
    } catch (cause) {
      setError(messageOf(cause))
      setBusy(false)
    }
  }
  const resend = () =>
    void resendCode(email).then(
      () => toast.success('A new code is on its way'),
      (cause: unknown) => setError(messageOf(cause)),
    )
  return (
    <>
      <h1 className="text-xl font-semibold">Confirm your email</h1>
      <p className="mt-2 text-muted-foreground">We sent a code to {email}. Enter it to continue.</p>
      <form onSubmit={(event) => void submit(event)} noValidate className="mt-6 grid gap-4">
        <Field label="Code">
          {(control) => (
            <Input {...control} value={code} onChange={(event) => setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" />
          )}
        </Field>
        <FormError message={error} />
        <Button type="submit" disabled={busy || !code.trim()}>
          {busy && <Loader2 className="animate-spin" />}
          Confirm
        </Button>
        <Button type="button" variant="ghost" onClick={resend}>
          Send a new code
        </Button>
      </form>
    </>
  )
}
