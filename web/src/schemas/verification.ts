import { z } from 'zod'
import { CUSTODIES, isDeliveryCode, REASONS } from '@/features/verification/labels'
import { formatNumber } from '@/utils/format'
import { limitedText, requiredText, wholeNumber } from './common'

export const codeSchema = z.object({
  code: z.string().trim().min(1, 'The code is required.').refine((text) => !text || isDeliveryCode(text), 'Enter the complete code, starting with WARMESH:v1:'),
})

export const receiptSchema = (expected: number) =>
  z.object({
    receivedQuantity: wholeNumber('Quantity', 0).refine(
      (value) => value === expected,
      `This delivery is for ${formatNumber(expected)}. If you counted something else, report a discrepancy.`,
    ),
    counted: z.boolean().refine(Boolean, 'Confirm that the supplies were received and counted.'),
  })

export const discrepancySchema = (expected: number) =>
  z
    .object({
      reportedQuantity: wholeNumber('Quantity', 0),
      reason: z.enum(REASONS, 'Choose a reason.'),
      custody: z.enum(CUSTODIES, 'Choose who has the supplies.'),
      condition: limitedText(500),
      notes: limitedText(1000),
    })
    .refine(({ reportedQuantity, reason }) => reportedQuantity !== expected || reason === 'INCORRECT_ITEM' || reason === 'OTHER', {
      path: ['reportedQuantity'],
      message: 'This is the expected quantity. Go back and confirm the delivery instead.',
    })

export const resolutionSchema = z.object({
  resolution: z.enum(['RECOUNT', 'QUANTITY_CORRECTED'], 'Choose what happens next.'),
  details: requiredText('Explanation', 5, 500),
})
