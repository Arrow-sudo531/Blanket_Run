import { z } from 'zod'
import { ITEM_TYPES } from '@/features/inventory/labels'
import { SHELTER_TYPES, URGENCIES } from '@/features/shelters/labels'
import { coordinate, email, hours, limitedText, optionalWholeNumber, phone, requiredText, wholeNumber } from './common'

export const shelterSchema = z.object({
  name: requiredText('Name', 2, 120),
  shelterType: z.enum(SHELTER_TYPES, 'Choose a shelter type.'),
  organizationName: limitedText(120),
  description: limitedText(1000),
  address: requiredText('Address', 5, 300),
  city: requiredText('City', 2, 80),
  state: requiredText('State', 2, 80),
  postalCode: z.string().trim().min(1, 'PIN code is required.').regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code.'),
  latitude: coordinate('Latitude', 90),
  longitude: coordinate('Longitude', 180),
  managerName: requiredText('Manager name', 2, 120),
  contactNumber: phone('Contact number'),
  managerEmail: email,
  deliveryHours: hours,
  capacity: wholeNumber('Capacity', 1),
  currentOccupancy: wholeNumber('Current occupants', 0),
  expectedOccupancy: optionalWholeNumber,
  stock: z.array(z.object({ itemType: z.enum(ITEM_TYPES), usableQuantity: optionalWholeNumber })),
})

export const occupancySchema = z.object({
  currentOccupancy: wholeNumber('Current occupants', 0),
  expectedOccupancy: optionalWholeNumber,
})

export const suppliesSchema = z.object({
  items: z.array(
    z
      .object({ itemType: z.enum(ITEM_TYPES), usableQuantity: optionalWholeNumber, version: z.number() })
      .refine(({ usableQuantity, version }) => usableQuantity !== null || version === 0, {
        path: ['usableQuantity'],
        message: 'Enter 0 if there are none left.',
      }),
  ),
})

/** @param unchanged a stored deadline, which may stay even if it has passed */
export const requiredBy = (unchanged = '') =>
  z.string().refine((value) => !value || value === unchanged || new Date(value) > new Date(), 'Choose a time in the future.')

export const requestSchema = z.object({
  shelterId: z.string().min(1, 'Choose a shelter.'),
  items: z
    .array(
      z.object({
        itemType: z.enum(ITEM_TYPES, 'Choose an item category.'),
        requestedQuantity: wholeNumber('Quantity', 1),
      }),
    )
    .superRefine((items, context) =>
      items.forEach(({ itemType }, index) => {
        if (items.findIndex((item) => item.itemType === itemType) < index) {
          context.addIssue({ code: 'custom', path: [index, 'itemType'], message: 'This item is already in the request.' })
        }
      }),
    ),
  urgency: z.enum(URGENCIES, 'Choose an urgency.'),
  requiredBy: requiredBy(),
  reason: requiredText('Reason', 5, 500),
  notes: limitedText(1000),
})

/** @param settled already committed or fulfilled, so the quantity cannot go below it */
export const editRequestSchema = (settled: number, deadline: string) =>
  z.object({
    requestedQuantity: wholeNumber('Quantity', 1).refine(
      (value) => value >= settled,
      `${settled} are already committed or fulfilled, so the quantity cannot be lower.`,
    ),
    urgency: z.enum(URGENCIES),
    requiredBy: requiredBy(deadline),
    reason: requiredText('Reason', 5, 500),
    notes: limitedText(1000),
  })

export const rejectSchema = z.object({ reason: requiredText('Reason', 5, 500) })
export const approveSchema = z.object({ reason: z.string() })

export const cancelRequestSchema = z.object({ reason: limitedText(500) })
