import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation } from 'react-router'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { env } from '@/config/env'
import type { DemoSignIn } from '@/features/demo/demo'
import { useAuth } from '@/hooks/useAuth'
import { AuthLayout } from '@/layouts/AuthLayout'
import { newPasswordSchema, signInSchema } from '@/schemas/auth'
import { ConfirmEmailForm } from './ConfirmEmailForm'

const messageOf = (error: unknown) => (error instanceof Error ? error.message : 'Sign-in failed. Please try again.')

export default function LoginPage() {
  const { state } = useAuth()
  const location = useLocation()
  const [needsNewPassword, setNeedsNewPassword] = useState(false)
  const [unconfirmed, setUnconfirmed] = useState<{ email: string; password: string } | null>(null)

  if (state.status === 'applicant') return <Navigate to="/apply" replace />
  // Accounts without access go on to the role guard, which explains why they cannot come in.
  if (state.status === 'signedIn' || state.status === 'denied') {
    return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/portal'} replace />
  }
  return (
    <AuthLayout>
      {needsNewPassword ? (
        <NewPasswordForm />
      ) : unconfirmed ? (
        <ConfirmEmailForm {...unconfirmed} />
      ) : (
        <SignInForm onNewPassword={() => setNeedsNewPassword(true)} onUnconfirmed={setUnconfirmed} />
      )}
    </AuthLayout>
  )
}

interface SignInFormProps {
  onNewPassword: () => void
  onUnconfirmed: (account: { email: string; password: string }) => void
}

function SignInForm({ onNewPassword, onUnconfirmed }: SignInFormProps) {
  const { signIn } = useAuth()
  const demo = (useLocation().state as DemoSignIn | null)?.demo
  const [error, setError] = useState<string | null>(null)
  const form = useForm<z.infer<typeof signInSchema>>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: demo?.email ?? '', password: demo?.password ?? '' },
  })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async ({ email, password }) => {
    setError(null)
    try {
      const result = await signIn(email, password)
      if (result === 'newPasswordRequired') onNewPassword()
      if (result === 'confirmEmail') onUnconfirmed({ email, password })
    } catch (cause) {
      setError(messageOf(cause))
    }
  })
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
      {import.meta.env.DEV && env.authMode === 'local' && (
        <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-amber-950">
          Local development sign-in. The test accounts are in <code className="text-xs break-all">backend/src/test/resources/local</code>.
        </p>
      )}
      {demo && <p className="mt-3 text-muted-foreground">The demo account is filled in. Choose Sign in to continue.</p>}
      <form onSubmit={(event) => void submit(event)} noValidate className="mt-6 grid gap-4">
        <Field label="Email" error={errors.email?.message}>
          {(control) => <Input {...control} {...form.register('email')} type="email" autoComplete="username" />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(control) => <Input {...control} {...form.register('password')} type="password" autoComplete="current-password" />}
        </Field>
        <FormError message={error} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          Sign in
        </Button>
      </form>
      <p className="mt-6 text-muted-foreground">
        Do you run a shelter?{' '}
        <Link to="/signup" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">
          Create a shelter account
        </Link>
      </p>
    </>
  )
}

function NewPasswordForm() {
  const { completeNewPassword } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<z.infer<typeof newPasswordSchema>>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirm: '' },
  })
  const { errors, isSubmitting } = form.formState
  const submit = form.handleSubmit(async ({ password }) => {
    setError(null)
    try {
      await completeNewPassword(password)
    } catch (cause) {
      setError(messageOf(cause))
    }
  })
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">Choose a new password</h1>
      <p className="mt-2 text-muted-foreground">Your temporary password works only once.</p>
      <form onSubmit={(event) => void submit(event)} noValidate className="mt-6 grid gap-4">
        <Field label="New password" error={errors.password?.message} hint="At least 12 characters, with upper and lower case letters and a number.">
          {(control) => <Input {...control} {...form.register('password')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Repeat the new password" error={errors.confirm?.message}>
          {(control) => <Input {...control} {...form.register('confirm')} type="password" autoComplete="new-password" />}
        </Field>
        <FormError message={error} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          Save and sign in
        </Button>
      </form>
    </>
  )
}
