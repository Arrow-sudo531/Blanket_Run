import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Camera, CheckCircle2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { Detail, DetailList } from '@/components/common/Detail'
import { Field, FormError } from '@/components/common/Field'
import { Panel } from '@/components/common/Panel'
import { QueryContent } from '@/components/common/States'
import { DeliveryStatusIndicator } from '@/components/dispatch/indicators'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { DeliveryReceipt } from '@/components/verification/DeliveryReceipt'
import { QRScanner } from '@/components/verification/QRScanner'
import { ConfirmReceiptForm, DiscrepancyForm } from '@/components/verification/ReceiptForms'
import { ReceiptList } from '@/components/verification/ReceiptList'
import { ITEM_LABELS } from '@/features/inventory/labels'
import { verificationApi } from '@/features/verification/api'
import { useReceipts } from '@/features/verification/queries'
import { codeSchema } from '@/schemas/verification'
import type { DeliveryReceipt as Receipt, Discrepancy, VerifiableDelivery } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'

type Step =
  | { name: 'scan' }
  | { name: 'confirm' | 'discrepancy'; code: string; delivery: VerifiableDelivery }
  | { name: 'verified'; receipt: Receipt }
  | { name: 'reported'; discrepancy: Discrepancy }

const SCANNER = '/shelter/verify'

/** The code stays in memory. It must not end up in the address or the browser history. */
export default function VerifyPage() {
  const [step, setStep] = useState<Step>({ name: 'scan' })
  const { step: address } = useParams()
  const navigate = useNavigate()
  const restart = () => navigate(SCANNER)
  if (address !== 'confirmation') {
    return (
      <ScanStep
        onFound={(code, delivery) => {
          setStep({ name: 'confirm', code, delivery })
          void navigate(`${SCANNER}/confirmation`)
        }}
      />
    )
  }
  switch (step.name) {
    case 'scan':
      return <Navigate to={SCANNER} replace />
    case 'confirm':
    case 'discrepancy': {
      const { code, delivery } = step
      return (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <DeliveryDetails delivery={delivery} />
          <Panel title={step.name === 'confirm' ? 'Confirm receipt' : 'Report quantity discrepancy'}>
            <div className="grid gap-4 p-4">
              {step.name === 'confirm' ? (
                <ConfirmReceiptForm
                  code={code}
                  delivery={delivery}
                  onDone={(receipt) => setStep({ name: 'verified', receipt })}
                  onOther={() => setStep({ ...step, name: 'discrepancy' })}
                />
              ) : (
                <DiscrepancyForm
                  code={code}
                  delivery={delivery}
                  onDone={(discrepancy) => setStep({ name: 'reported', discrepancy })}
                  onOther={() => setStep({ ...step, name: 'confirm' })}
                />
              )}
              <button type="button" onClick={restart} className="justify-self-start text-xs underline underline-offset-2 hover:text-primary">
                Scan another code
              </button>
            </div>
          </Panel>
        </div>
      )
    }
    case 'verified':
      return (
        <div className="grid gap-4">
          <div role="status" className="flex max-w-2xl flex-wrap items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-950">
            <CheckCircle2 className="size-6 shrink-0 text-emerald-700" aria-hidden />
            <div className="flex-1">
              <p className="font-semibold">Delivery verified successfully</p>
              <p>The supplies were added to your on-site stock. Do not add them again.</p>
            </div>
            <Button variant="outline" onClick={restart}>
              Verify another delivery
            </Button>
          </div>
          <DeliveryReceipt receipt={step.receipt} />
        </div>
      )
    case 'reported':
      return (
        <Panel title="Discrepancy reported" className="max-w-2xl">
          <div role="status" className="grid justify-items-start gap-4 p-4">
            <p>
              You counted {formatNumber(step.discrepancy.reportedQuantity)} of {formatNumber(step.discrepancy.expectedQuantity)}. An administrator
              will decide what happens next. The delivery is not recorded as received, so do not add it to your on-site stock.
            </p>
            <p className="text-muted-foreground">Once it is settled, the volunteer shows you a new code to scan.</p>
            <Button variant="outline" onClick={restart}>
              Back to the scanner
            </Button>
          </div>
        </Panel>
      )
  }
}

function ScanStep({ onFound }: { onFound: (code: string, delivery: VerifiableDelivery) => void }) {
  const [scanning, setScanning] = useState(false)
  const receipts = useReceipts()
  const form = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } })
  const validate = useMutation({
    mutationFn: verificationApi.validate,
    onSuccess: (delivery, code) => onFound(code, delivery),
  })
  const checking = useRef(false)
  const check = (code: string) => {
    if (checking.current) return
    checking.current = true
    setScanning(false)
    validate.mutate(code, { onSettled: () => (checking.current = false) })
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Verify a delivery">
        <div className="grid gap-4 p-4">
          <p className="text-muted-foreground">
            Ask the volunteer to open the delivery in their app and show its QR code. Scanning only looks the delivery up. You confirm it after counting
            the supplies.
          </p>
          {scanning ? (
            <QRScanner onCode={check} onClose={() => setScanning(false)} />
          ) : (
            <Button
              className="justify-self-start"
              disabled={validate.isPending}
              onClick={() => {
                validate.reset()
                setScanning(true)
              }}
            >
              <Camera />
              {validate.isPending ? 'Checking the code' : 'Start scanner'}
            </Button>
          )}
          <FormError message={validate.error?.message ?? null} />
          <form
            onSubmit={(event) => void form.handleSubmit(({ code }) => check(code))(event)}
            noValidate
            className="grid gap-3 border-t pt-4"
          >
            <Field
              label="No camera? Enter the complete code"
              hint="The volunteer's app can show it as text. The delivery ID alone is not enough."
              error={form.formState.errors.code?.message}
            >
              {(control) => (
                <Input {...control} {...form.register('code')} autoComplete="off" autoCapitalize="off" spellCheck={false} className="font-mono text-xs" />
              )}
            </Field>
            <Button type="submit" variant="outline" className="justify-self-start" disabled={validate.isPending}>
              Check code
            </Button>
          </form>
        </div>
      </Panel>
      <Panel
        title="Recently verified"
        action={
          <Link to="/shelter/delivery-receipts" className="text-xs underline underline-offset-2 hover:text-primary">
            View all
          </Link>
        }
      >
        <QueryContent query={receipts}>{({ items }) => <ReceiptList receipts={items} />}</QueryContent>
      </Panel>
    </div>
  )
}

function DeliveryDetails({ delivery: d }: { delivery: VerifiableDelivery }) {
  return (
    <Panel title="Delivery details">
      <DetailList className="p-4">
        <Detail term="Delivery">
          <span className="font-mono text-xs">{d.deliveryId}</span>
        </Detail>
        <Detail term="Status">
          <DeliveryStatusIndicator status={d.status} />
        </Detail>
        <Detail term="From">{d.centreName}</Detail>
        <Detail term="To">{d.shelterName}</Detail>
        <Detail term="Volunteer">{d.volunteerName}</Detail>
        <Detail term="Item">{ITEM_LABELS[d.itemType]}</Detail>
        <Detail term="Expected quantity">
          <strong className="text-lg tabular-nums">{formatNumber(d.expectedQuantity)}</strong>
        </Detail>
        <Detail term="Picked up">{formatDateTime(d.pickedUpAt)}</Detail>
        <Detail term="Arrived">{formatDateTime(d.arrivedAt)}</Detail>
      </DetailList>
    </Panel>
  )
}
