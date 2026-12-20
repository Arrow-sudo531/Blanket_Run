import { useLocalSearchParams } from 'expo-router'
import { LocateFixed, X } from 'lucide-react-native'
import { useState } from 'react'
import { Controller } from 'react-hook-form'
import { View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { DeliveryStage } from '@/components/delivery/DeliveryStage'
import { Choices } from '@/components/forms/Choices'
import { TextField } from '@/components/forms/TextField'
import { DISRUPTION_LABELS, options } from '@/features/deliveries/labels'
import { useDisruption } from '@/features/deliveries/queries'
import { failureMessage, failureTitle } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { usePosition } from '@/hooks/usePosition'
import { useZodForm } from '@/hooks/useZodForm'
import { disruptionSchema } from '@/schemas'
import { colors, space } from '@/theme'
import type { Delivery } from '@/types/api'
import type { Position } from '@/utils/geo'

export default function DisruptionScreen() {
  const { deliveryId } = useLocalSearchParams<{ deliveryId: string }>()
  return (
    <DeliveryStage deliveryId={deliveryId} title="Report a problem" states={['CLAIMED', 'IN_TRANSIT']} form>
      {(delivery) => <DisruptionForm delivery={delivery} />}
    </DeliveryStage>
  )
}

function DisruptionForm({ delivery: d }: { delivery: Delivery }) {
  const online = useOnline()
  const location = usePosition()
  const report = useDisruption(d.deliveryId)
  // Sent only after the volunteer added it to this report.
  const [place, setPlace] = useState<Position | null>(null)
  const [notFound, setNotFound] = useState(false)
  const { control, handleSubmit, unplacedError } = useZodForm(
    disruptionSchema,
    { type: undefined, reason: '', estimatedDelayMinutes: '' },
    report.error,
  )
  const submit = handleSubmit(async (values) => {
    await report.run({ ...values, ...place, version: d.version })
  })

  return (
    <Screen footer={<Button label="Send report" busy={report.busy} disabled={!online} onPress={() => void submit()} />}>
      <AppText>
        {d.pickedUpAt
          ? 'This pauses the delivery until a coordinator has decided. Keep the supplies with you.'
          : 'This pauses the delivery until a coordinator has decided. If you simply cannot go, cancel it instead.'}
      </AppText>
      <Controller
        control={control}
        name="type"
        render={({ field, fieldState }) => (
          <Choices label="What happened?" options={options(DISRUPTION_LABELS)} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />
        )}
      />
      <TextField control={control} name="reason" label="Describe it" multiline maxLength={500} />
      <TextField control={control} name="estimatedDelayMinutes" label="Expected delay in minutes (optional)" inputMode="numeric" maxLength={5} />
      <View style={{ gap: space.sm }}>
        <AppText variant="smallStrong">Where you are (optional)</AppText>
        <AppText variant="small" color={colors.muted}>
          {place ? 'Your current position will be sent with this report.' : 'Sent only if you add it, once, with this report.'}
        </AppText>
        {place ? (
          <Button label="Remove my position" icon={X} variant="secondary" onPress={() => setPlace(null)} />
        ) : (
          <Button
            label="Add my position"
            icon={LocateFixed}
            variant="secondary"
            busy={location.asking}
            onPress={() =>
              void location.request().then(({ position }) => {
                setPlace(position)
                setNotFound(position === null)
              })
            }
          />
        )}
        {notFound && !place && <AppText variant="small">Your position is not available. You can send the report without it.</AppText>}
      </View>
      {d.centre.contactNumber && (
        <AppText variant="small" color={colors.muted}>
          {`In an emergency, call the local emergency number first. The centre's number is ${d.centre.contactNumber}.`}
        </AppText>
      )}
      {unplacedError && (
        <Banner tone="critical" title={failureTitle(unplacedError, 'Report not sent')}>
          {failureMessage(unplacedError)}
        </Banner>
      )}
    </Screen>
  )
}
