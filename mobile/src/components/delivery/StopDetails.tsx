import { Navigation, Phone } from 'lucide-react-native'
import { View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Button } from '@/components/common/Button'
import { Fact, Surface } from '@/components/common/Surface'
import { colors, space } from '@/theme'
import type { DeliveryPlace } from '@/types/api'
import { formatHours } from '@/utils/format'
import { call, navigateTo } from '@/utils/links'

interface StopDetailsProps {
  place: DeliveryPlace
  hoursLabel: string
  instructions: string | null
  /** Leave it out where the screen has its own, larger button. */
  navigate?: string
}

/** Who and where. The server sends a contact only to whoever has the delivery. */
export function StopDetails({ place, hoursLabel, instructions, navigate }: StopDetailsProps) {
  return (
    <Surface>
      <View>
        <AppText variant="heading">{place.name}</AppText>
        <AppText color={colors.muted}>{place.address}</AppText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.lg }}>
        <Fact label={hoursLabel}>{place.hours ? formatHours(place.hours) : 'Not given'}</Fact>
        {place.contactName && <Fact label="Contact">{place.contactName}</Fact>}
      </View>
      <Fact label="Instructions">{instructions ?? 'None'}</Fact>
      {place.contactNumber && (
        <Button label={`Call ${place.contactNumber}`} icon={Phone} variant="secondary" onPress={() => call(place.contactNumber!)} />
      )}
      {navigate && <Button label={navigate} icon={Navigation} variant="secondary" onPress={() => navigateTo(place)} />}
    </Surface>
  )
}
