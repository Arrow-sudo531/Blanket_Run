import { z } from 'zod'

/*
 * Mirrors the limits in contracts/openapi.yaml. The backend enforces them again; these exist to give
 * feedback before a round trip. Number fields stay text until submission, so that "1.5" or "12abc"
 * is reported instead of being silently converted.
 */

export const requiredText = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be at most ${max} characters.`)

export const limitedText = (max: number) => z.string().trim().max(max, `Must be at most ${max} characters.`)

export const coordinate = (label: string, limit: number) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .regex(/^-?\d+(\.\d+)?$/, 'Enter a decimal number, such as 28.6139.')
    .transform(Number)
    .refine((value) => Math.abs(value) <= limit, `Must be between -${limit} and ${limit}.`)

export const wholeNumber = (label: string, min: number, tooMuch = 'Enter at most 100,000.') =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .regex(/^\d+$/, `Enter a whole number, ${min} or more.`)
    .transform(Number)
    .refine((value) => value >= min, `Enter a whole number, ${min} or more.`)
    .refine((value) => value <= 100_000, tooMuch)

/** A blank field becomes null. */
export const optionalWholeNumber = z
  .string()
  .trim()
  .regex(/^\d*$/, 'Enter a whole number, 0 or more.')
  .transform((value) => (value ? Number(value) : null))
  .refine((value) => value === null || value <= 100_000, 'Enter at most 100,000.')

export const phone = (label: string) =>
  requiredText(label, 7, 20).regex(/^\+?[0-9][0-9 ()-]+[0-9]$/, 'Enter a valid phone number.')

export const email = z.string().trim().min(1, 'Email is required.').pipe(z.email('Enter a valid email address.'))

export const hours = z
  .object({
    open: z.string().min(1, 'Opening time is required.'),
    close: z.string().min(1, 'Closing time is required.'),
  })
  .refine(({ open, close }) => !open || !close || open < close, {
    path: ['close'],
    message: 'Closing time must be after opening time.',
  })
