import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import type { z } from 'zod'
import { Field, FormError } from '@/components/common/Field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { useAdjustStock } from '@/features/inventory/queries'
import { useSubmission } from '@/hooks/useSubmission'
import { adjustmentSchema } from '@/schemas/inventory'
import type { InventoryItem } from '@/types/api'
import { formatNumber } from '@/utils/format'

/** Open while `item` is set. */
export function AdjustStockDialog({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  return (
    <Dialog open={item !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        {item && (
          <>
            <DialogHeader>
              <DialogTitle>Adjust {ITEM_LABELS[item.itemType].toLowerCase()}</DialogTitle>
              <DialogDescription>
                {item.centreName} has {formatNumber(item.available)} available. The change, your reason and your name are kept in the audit
                history.
              </DialogDescription>
            </DialogHeader>
            <AdjustStockForm item={item} onDone={onClose} />
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function AdjustStockForm({ item, onDone }: { item: InventoryItem; onDone: () => void }) {
  const adjust = useAdjustStock()
  const form = useForm<z.input<typeof adjustmentSchema>, unknown, z.output<typeof adjustmentSchema>>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: { change: '', reason: '' },
  })
  const { submit, error } = useSubmission(form, async ({ change, reason }, key) => {
    const updated = await adjust.mutateAsync({
      body: { centreId: item.centreId, itemType: item.itemType, change, reason },
      key,
    })
    toast.success('Stock adjusted', { description: `${formatNumber(updated.available)} now available at ${updated.centreName}` })
    onDone()
  })
  const { errors, isSubmitting } = form.formState
  const change = Number(form.watch('change') || Number.NaN)
  const result = item.available + change

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
      <Field
        label="Change in quantity"
        error={errors.change?.message}
        hint={
          Number.isInteger(change)
            ? result < 0
              ? 'This would take available stock below zero.'
              : `Available stock becomes ${formatNumber(result)}.`
            : 'Use a minus sign to remove stock, such as -5.'
        }
      >
        {(control) => <Input {...control} {...form.register('change')} autoComplete="off" />}
      </Field>
      <Field label="Reason" error={errors.reason?.message}>
        {(control) => (
          <Textarea {...control} {...form.register('reason')} rows={2} placeholder="For example, 5 damaged by damp in storage" />
        )}
      </Field>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={isSubmitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          Adjust stock
        </Button>
      </DialogFooter>
    </form>
  )
}
