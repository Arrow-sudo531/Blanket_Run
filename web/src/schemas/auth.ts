import { z } from 'zod'
import { email, requiredText } from './common'

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required.'),
})

/** The rules of the Cognito user pool. */
const password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .regex(/[a-z]/, 'Include a lowercase letter.')
  .regex(/[A-Z]/, 'Include an uppercase letter.')
  .regex(/\d/, 'Include a number.')
const repeated = { path: ['confirm'], message: 'The passwords do not match.' }

export const newPasswordSchema = z
  .object({ password, confirm: z.string() })
  .refine((value) => value.password === value.confirm, repeated)

export const signUpSchema = z
  .object({ name: requiredText('Your name', 2, 120), email, password, confirm: z.string() })
  .refine((value) => value.password === value.confirm, repeated)
