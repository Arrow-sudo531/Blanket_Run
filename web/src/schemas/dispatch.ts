import { z } from 'zod'
import { VEHICLES } from '@/features/dispatch/labels'
import { URGENCIES } from '@/features/shelters/labels'
import { formatNumber } from '@/utils/format'
import { email, limitedText, optionalWholeNumber, phone, requiredText, wholeNumber } from './common'
import { requiredBy } from './shelters'

const reason = requiredText('Reason', 5, 500)
const details = { priority: z.enum(URGENCIES, 'Choose a priority.'), pickupInstructions: limitedText(1000), deliveryInstructions: limitedText(1000), notes: limitedText(1000) }

/** @param limits what the chosen centre has and the chosen request still needs */
export const orderSchema = (limits: { available?: number; outstanding?: number }) =>
  z
    .object({
      centreId: z.string().min(1, 'Choose a collection centre.'),
      shelterId: z.string().min(1, 'Choose a shelter.'),
      requestId: z.string().min(1, 'Choose a supply request.'),
      quantity: wholeNumber('Quantity', 1)
        .refine((value) => value <= (limits.outstanding ?? Infinity), `Only ${formatNumber(limits.outstanding ?? 0)} are outstanding.`)
        .refine((value) => value <= (limits.available ?? Infinity), `The centre has only ${formatNumber(limits.available ?? 0)} available.`),
      requiredCapacity: optionalWholeNumber,
      requiredBy: requiredBy(),
      ...details,
    })
    .refine(({ requiredCapacity, quantity }) => requiredCapacity === null || requiredCapacity >= quantity, {
      path: ['requiredCapacity'],
      message: 'Must be at least the quantity.',
    })

/** @param accepted the quantity a volunteer has agreed to, which can only be lowered */
export const editOrderSchema = (deadline: string, accepted: number | null) =>
  z.object({
    quantity: wholeNumber('Quantity', 1).refine(
      (value) => accepted === null || value <= accepted,
      `A volunteer has accepted ${formatNumber(accepted ?? 0)}, so this can only be lowered.`,
    ),
    requiredCapacity: wholeNumber('Carrying capacity', 1),
    requiredBy: requiredBy(deadline),
    ...details,
  })

export const reasonSchema = z.object({ reason })
export const pickupSchema = z.object({ quantityCollected: wholeNumber('Counted quantity', 0) })
export const returnSchema = (collected: number) =>
  z.object({
    quantityReturned: wholeNumber('Returned quantity', 0).refine((value) => value <= collected, `Only ${formatNumber(collected)} were collected.`),
    reason,
  })

export const reallocationSchema = (quantity: number) =>
  z.object({
    destinations: z
      .array(z.object({ requestId: z.string().min(1, 'Choose a destination.'), quantity: wholeNumber('Quantity', 1) }))
      .superRefine((rows, context) => {
        rows.forEach(({ requestId }, index) => {
          if (rows.findIndex((row) => row.requestId === requestId) < index) {
            context.addIssue({ code: 'custom', path: [index, 'requestId'], message: 'This destination is already in the plan.' })
          }
        })
        const total = rows.reduce((sum, row) => sum + row.quantity, 0)
        if (total !== quantity) {
          context.addIssue({ code: 'custom', message: `The quantities add up to ${formatNumber(total)}, but ${formatNumber(quantity)} are in transit.` })
        }
      }),
    reason,
  })

const volunteer = {
  contactNumber: phone('Contact number'),
  vehicleType: z.enum(VEHICLES, 'Choose a vehicle.'),
  carryingCapacity: wholeNumber('Carrying capacity', 1),
  serviceArea: limitedText(200),
}
export const registerVolunteerSchema = z.object({ email, ...volunteer, approve: z.boolean() })
export const editVolunteerSchema = z.object({ ...volunteer, availability: z.enum(['AVAILABLE', 'UNAVAILABLE']) })

/** @param committed already on its way; anything from there up is an ordinary edit */
export const lowerNeedSchema = (committed: number) =>
  z.object({
    neededQuantity: wholeNumber('Needed quantity', 0).refine(
      (value) => value < committed,
      `${formatNumber(committed)} are committed. Edit the request instead when at least that many are needed.`,
    ),
    reason,
  })
