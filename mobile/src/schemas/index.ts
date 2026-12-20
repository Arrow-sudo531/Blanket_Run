import { z } from 'zod'

const text = (name: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min > 1 ? `${name} must have at least ${min} characters.` : `${name} is required.`)
    .max(max, `${name} must have at most ${max} characters.`)

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'))

export const signInSchema = z.object({ email, password: z.string().min(1, 'Password is required.') })
export const emailSchema = z.object({ email })

/** The rules of the Cognito user pool. */
const password = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .regex(/[a-z]/, 'Include a lowercase letter.')
  .regex(/[A-Z]/, 'Include an uppercase letter.')
  .regex(/\d/, 'Include a number.')
const code = z.string().trim().min(1, 'Enter the code from the email.')
const same = (value: { password: string; confirm: string }) => value.password === value.confirm
const repeated = { path: ['confirm'], message: 'The passwords do not match.' }

export const newPasswordSchema = z.object({ password, confirm: z.string() }).refine(same, repeated)
export const registerSchema = z
  .object({ name: text('Your name', 2, 120), email, password, confirm: z.string() })
  .refine(same, repeated)
export const codeSchema = z.object({ code })
export const resetSchema = z.object({ code, password, confirm: z.string() }).refine(same, repeated)

const contactNumber = z
  .string()
  .trim()
  .regex(/^\+?\d[\d ()-]{5,18}\d$/, 'Enter a valid phone number.')

export const contactSchema = z.object({ contactNumber, serviceArea: text('Service area', 2, 200) })

/** Typed into a text field. */
const wholeNumber = (max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,6}$/, message)
    .transform(Number)
    .refine((value) => value >= 1 && value <= max, message)

export const vehicleSchema = z.object({
  vehicleType: z.enum(['BICYCLE', 'TWO_WHEELER', 'CAR', 'VAN', 'OTHER'], 'Choose how you travel.'),
  carryingCapacity: wholeNumber(100_000, 'Enter a whole number, at least 1.'),
})

const reason = text('The reason', 5, 500)
export const reasonSchema = z.object({ reason })

export const disruptionSchema = z.object({
  type: z.enum(
    ['VEHICLE_BREAKDOWN', 'DELAY', 'CENTRE_UNAVAILABLE', 'SHELTER_UNAVAILABLE', 'QUANTITY_DISCREPANCY', 'VOLUNTEER_EMERGENCY', 'OTHER'],
    'Choose what happened.',
  ),
  reason: text('The description', 5, 500),
  estimatedDelayMinutes: z.union([
    z.literal('').transform(() => undefined),
    wholeNumber(10_080, 'Enter whole minutes, at most one week.'),
  ]),
})
