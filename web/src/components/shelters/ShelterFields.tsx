import type { ReactNode } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import type { z } from 'zod'
import { Field } from '@/components/common/Field'
import { NativeSelect } from '@/components/common/NativeSelect'
import { Panel } from '@/components/common/Panel'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { ITEM_LABELS, ITEM_TYPES } from '@/features/inventory/labels'
import { SHELTER_TYPE_LABELS } from '@/features/shelters/labels'
import type { shelterSchema } from '@/schemas/shelters'
import type { RegisterShelter, Shelter } from '@/types/api'
import { CapacityWarning } from './CapacityWarning'
import { LazyShelterMap } from './LazyShelterMap'

export type ShelterFormValues = z.input<typeof shelterSchema>

const text = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value))
const place = (value: string) => (/^-?\d+(\.\d+)?$/.test(value.trim()) ? Number(value) : Number.NaN)
/** About 10 cm, which is more than precise enough for a building. */
const rounded = (degrees: number) => String(Number(degrees.toFixed(6)))

export const shelterValues = (shelter?: Partial<Shelter> | Partial<RegisterShelter>): ShelterFormValues => ({
  name: shelter?.name ?? '',
  shelterType: shelter?.shelterType as ShelterFormValues['shelterType'],
  organizationName: shelter?.organizationName ?? '',
  description: shelter?.description ?? '',
  address: shelter?.address ?? '',
  city: shelter?.city ?? '',
  state: shelter?.state ?? '',
  postalCode: shelter?.postalCode ?? '',
  latitude: text(shelter?.latitude),
  longitude: text(shelter?.longitude),
  managerName: shelter?.managerName ?? '',
  managerEmail: shelter?.managerEmail ?? '',
  contactNumber: shelter?.contactNumber ?? '',
  deliveryHours: shelter?.deliveryHours ?? { open: '09:00', close: '17:00' },
  capacity: text(shelter?.capacity),
  currentOccupancy: text(shelter?.currentOccupancy),
  expectedOccupancy: text(shelter?.expectedOccupancy),
  stock: ITEM_TYPES.map((itemType) => ({
    itemType,
    usableQuantity: text(shelter?.stock?.find((item) => item.itemType === itemType)?.usableQuantity),
  })),
})

/** The details of a new shelter, in the form the API takes. */
export const newShelter = ({ stock, ...details }: z.output<typeof shelterSchema>) => ({
  ...details,
  stock: stock.flatMap(({ itemType, usableQuantity }) => (usableQuantity === null ? [] : [{ itemType, usableQuantity }])),
})

interface ShelterFieldsProps {
  form: UseFormReturn<ShelterFormValues, unknown, z.output<typeof shelterSchema>>
  /** `apply` is for people signing up; `contact` leaves only what a shelter's manager may change. */
  mode: 'edit' | 'contact' | 'apply'
}

export function ShelterFields({ form, mode }: ShelterFieldsProps) {
  const { errors, isSubmitted } = form.formState
  const isNew = mode === 'apply'

  const [latitude, longitude] = form.watch(['latitude', 'longitude']).map(place)
  const located = Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
  const pick = (lat: number, lng: number) => {
    form.setValue('latitude', rounded(lat), { shouldDirty: true, shouldValidate: isSubmitted })
    form.setValue('longitude', rounded(lng), { shouldDirty: true, shouldValidate: isSubmitted })
  }

  return (
    <>
      <Section title="Basic information">
        {mode !== 'contact' && (
          <>
            <Field label="Shelter name" error={errors.name?.message}>
              {(control) => <Input {...control} {...form.register('name')} autoComplete="off" />}
            </Field>
            <Field label="Shelter type" error={errors.shelterType?.message}>
              {(control) => (
                <NativeSelect {...control} {...form.register('shelterType')}>
                  <option value="">Choose a type</option>
                  {Object.entries(SHELTER_TYPE_LABELS).map(([type, label]) => (
                    <option key={type} value={type}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Managing organization" optional error={errors.organizationName?.message}>
              {(control) => <Input {...control} {...form.register('organizationName')} autoComplete="off" />}
            </Field>
          </>
        )}
        <Field label="Description" optional error={errors.description?.message} className="sm:col-span-2">
          {(control) => <Textarea {...control} {...form.register('description')} rows={2} />}
        </Field>
      </Section>

      {mode !== 'contact' && (
        <Section title="Location">
          <Field label="Address" error={errors.address?.message} className="sm:col-span-2">
            {(control) => <Input {...control} {...form.register('address')} autoComplete="off" />}
          </Field>
          <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
            <Field label="City" error={errors.city?.message}>
              {(control) => <Input {...control} {...form.register('city')} autoComplete="off" />}
            </Field>
            <Field label="State" error={errors.state?.message}>
              {(control) => <Input {...control} {...form.register('state')} autoComplete="off" />}
            </Field>
            <Field label="PIN code" error={errors.postalCode?.message}>
              {(control) => <Input {...control} {...form.register('postalCode')} inputMode="numeric" autoComplete="off" />}
            </Field>
          </div>
          <div className="sm:col-span-2">
            <p className="mb-2 text-muted-foreground">Click the map or drag the pin to set the location, or type the coordinates below.</p>
            <LazyShelterMap
              className="rounded-md border"
              label="Choose the shelter's location"
              pins={located ? [{ id: 'shelter', name: 'Shelter location', latitude, longitude }] : []}
              onPick={pick}
            />
          </div>
          <Field label="Latitude" error={errors.latitude?.message}>
            {(control) => <Input {...control} {...form.register('latitude')} autoComplete="off" />}
          </Field>
          <Field label="Longitude" error={errors.longitude?.message}>
            {(control) => <Input {...control} {...form.register('longitude')} autoComplete="off" />}
          </Field>
        </Section>
      )}

      <Section title="Management">
        <Field label="Manager name" error={errors.managerName?.message}>
          {(control) => <Input {...control} {...form.register('managerName')} autoComplete="off" />}
        </Field>
        <Field label="Contact number" error={errors.contactNumber?.message}>
          {(control) => <Input {...control} {...form.register('contactNumber')} type="tel" autoComplete="off" />}
        </Field>
        <Field label="Email" error={errors.managerEmail?.message} className="sm:col-span-2" hint={mode === 'edit' ? "For contact only. Link a sign-in account on the shelter's page, under Portal access." : undefined}>
          {(control) => <Input {...control} {...form.register('managerEmail')} type="email" autoComplete="off" />}
        </Field>
        <Field label="Deliveries from" error={errors.deliveryHours?.open?.message}>
          {(control) => <Input {...control} {...form.register('deliveryHours.open')} type="time" />}
        </Field>
        <Field label="Deliveries until" error={errors.deliveryHours?.close?.message}>
          {(control) => <Input {...control} {...form.register('deliveryHours.close')} type="time" />}
        </Field>
      </Section>

      {mode !== 'contact' && (
        <Section title="Capacity">
          <Field label="Maximum capacity" error={errors.capacity?.message}>
            {(control) => <Input {...control} {...form.register('capacity')} inputMode="numeric" autoComplete="off" />}
          </Field>
          {isNew && (
            <>
              <Field label="Current occupants" error={errors.currentOccupancy?.message}>
                {(control) => <Input {...control} {...form.register('currentOccupancy')} inputMode="numeric" autoComplete="off" />}
              </Field>
              <Field label="Expected occupants" optional error={errors.expectedOccupancy?.message} hint="Your own estimate.">
                {(control) => <Input {...control} {...form.register('expectedOccupancy')} inputMode="numeric" autoComplete="off" />}
              </Field>
              <div className="sm:col-span-2">
                <CapacityWarning occupants={form.watch('currentOccupancy')} capacity={Number(form.watch('capacity')) || 0} />
              </div>
            </>
          )}
        </Section>
      )}

      {isNew && (
        <Section title="Supplies already on site">
          <p className="text-muted-foreground sm:col-span-2">
            Usable items at the shelter now. Leave a field blank if you do not know. This does not change collection centre stock.
          </p>
          {ITEM_TYPES.map((itemType, index) => (
            <Field key={itemType} label={ITEM_LABELS[itemType]} optional error={errors.stock?.[index]?.usableQuantity?.message}>
              {(control) => <Input {...control} {...form.register(`stock.${index}.usableQuantity`)} inputMode="numeric" autoComplete="off" />}
            </Field>
          ))}
        </Section>
      )}
    </>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel title={title}>
      <div className="grid gap-4 p-4 sm:grid-cols-2">{children}</div>
    </Panel>
  )
}

export function FieldsNeedAttention({ show }: { show: boolean }) {
  return show ? (
    <p role="alert" className="text-destructive">
      Some fields need attention. Check the messages above.
    </p>
  ) : null
}
