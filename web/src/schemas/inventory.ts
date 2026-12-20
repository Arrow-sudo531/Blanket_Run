import { z } from 'zod'
import { CONDITIONS, ITEM_TYPES } from '@/features/inventory/labels'
import { todayIso } from '@/utils/format'
import { coordinate, hours, limitedText, phone, requiredText, wholeNumber } from './common'

const optionalText = (max: number) => limitedText(max).transform((value) => value || null)

export const donationSchema = z.object({
  centreId: z.string().min(1, 'Choose a collection centre.'),
  itemType: z.enum(ITEM_TYPES, 'Choose an item category.'),
  quantity: wholeNumber('Quantity', 1, 'Enter at most 100,000. Split larger donations.'),
  condition: z.enum(CONDITIONS, 'Choose the item condition.'),
  receivedAt: z
    .string()
    .min(1, 'Received date is required.')
    .refine((value) => value <= todayIso(), 'The date cannot be in the future.'),
  donorName: optionalText(120),
  notes: optionalText(1000),
})

export const centreSchema = z.object({
  name: requiredText('Name', 2, 120),
  address: requiredText('Address', 5, 300),
  latitude: coordinate('Latitude', 90),
  longitude: coordinate('Longitude', 180),
  coordinatorName: requiredText('Coordinator name', 2, 120),
  contactNumber: phone('Contact number'),
  pickupHours: hours,
})

export const adjustmentSchema = z.object({
  change: z
    .string()
    .trim()
    .min(1, 'Change is required.')
    .regex(/^[+-]?\d+$/, 'Enter a whole number, such as -5 or 12.')
    .transform(Number)
    .refine((value) => value !== 0, 'The change cannot be zero.')
    .refine((value) => Math.abs(value) <= 100_000, 'Must be between -100,000 and 100,000.'),
  reason: requiredText('Reason', 5, 500),
})
