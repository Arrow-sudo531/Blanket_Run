import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate } from 'react-router'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'
import { AuthLayout } from '@/layouts/AuthLayout'
import { signUpSchema } from '@/schemas/auth'
import { ConfirmEmailForm } from './ConfirmEmailForm'

/** The first step towards a shelter account. The shelter's details and documents follow once signed in. */
export default function SignUpPage() {
  const { state, signUp, signIn } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [unconfirmed, setUnconfirmed] = useState<{ email: string; password: string } | null>(null)
  const form = useForm<z.infer<typeof signUpSchema>>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: '', email: '', password: '', confirm: '' },
  })
  const { errors, isSubmitting } = form.formState

  if (state.status === 'applicant') return <Navigate to="/apply" replace />
  if (state.status === 'signedIn' || state.status === 'denied') return <Navigate to="/portal" replace />

  const submit = form.handleSubmit(async ({ name, email, password }) => {
    setError(null)
    try {
      if ((await signUp(name, email, password)) === 'confirmEmail') setUnconfirmed({ email, password })
      else await signIn(email, password)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The account could not be created. Please try again.')
    }
  })
  if (unconfirmed) {
    return (
      <AuthLayout>
        <ConfirmEmailForm {...unconfirmed} />
      </AuthLayout>
    )
  }
  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold tracking-tight">Create a shelter account</h1>
      <p className="mt-2 text-muted-foreground">
        Next, you will add your shelter&apos;s details, photos and an identity document. An administrator checks them before the account becomes active.
      </p>
      <form onSubmit={(event) => void submit(event)} noValidate className="mt-6 grid gap-4">
        <Field label="Your name" error={errors.name?.message}>
          {(control) => <Input {...control} {...form.register('name')} autoComplete="name" />}
        </Field>
        <Field label="Email" error={errors.email?.message}>
          {(control) => <Input {...control} {...form.register('email')} type="email" autoComplete="username" />}
        </Field>
        <Field label="Password" error={errors.password?.message} hint="At least 12 characters, with upper and lower case letters and a number.">
          {(control) => <Input {...control} {...form.register('password')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Repeat the password" error={errors.confirm?.message}>
          {(control) => <Input {...control} {...form.register('confirm')} type="password" autoComplete="new-password" />}
        </Field>
        <FormError message={error} />
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          Continue
        </Button>
      </form>
      <p className="mt-6 text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-medium text-foreground underline underline-offset-2 hover:text-primary">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
