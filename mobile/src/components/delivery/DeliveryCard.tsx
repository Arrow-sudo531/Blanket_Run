import { useRouter } from 'expo-router'
import { ChevronRight } from 'lucide-react-native'
import { Pressable, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Badge } from '@/components/common/Badge'
import { ITEM_LABELS, PRIORITY_LABELS, PRIORITY_TONES, STATUS_LABELS, STATUS_TONES } from '@/features/deliveries/labels'
import { pickupKm, screenFor } from '@/features/deliveries/model'
import { colors, radius, space } from '@/theme'
import type { Delivery } from '@/types/api'
import { formatAgo, formatDateTime, formatKm, formatNumber } from '@/utils/format'
import type { Position } from '@/utils/geo'
import { RouteRail } from './RouteRail'

export const supplies = (d: Pick<Delivery, 'quantity' | 'itemType'>) =>
  `${formatNumber(d.quantity)} ${ITEM_LABELS[d.itemType].toLowerCase()}`

export function DeliveryCard({ delivery: d, position = null }: { delivery: Delivery; position?: Position | null }) {
  const router = useRouter()
  const open = d.status === 'PENDING'
  const distance = open ? pickupKm(d, position) : null
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${supplies(d)} from ${d.centre.name} to ${d.shelter.name}. ${
        open ? `${PRIORITY_LABELS[d.priority]} priority` : STATUS_LABELS[d.status]
      }`}
      onPress={() => router.push(screenFor(d))}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.row}>
        {open ? (
          <Badge label={`${PRIORITY_LABELS[d.priority]} priority`} tone={PRIORITY_TONES[d.priority]} />
        ) : (
          <Badge label={STATUS_LABELS[d.status]} tone={STATUS_TONES[d.status]} />
        )}
        <AppText variant="small" color={colors.muted} style={styles.id} numberOfLines={1}>
          {d.deliveryId}
        </AppText>
      </View>
      <View style={styles.row}>
        <AppText variant="title" accessibilityRole="text" style={styles.fill}>
          {supplies(d)}
        </AppText>
        <ChevronRight size={22} color={colors.muted} />
      </View>
      <RouteRail from={d.centre} to={d.shelter}>
        {distance === null
          ? `${formatKm(d.straightLineKm)} between them`
          : `${formatKm(distance)} from you to the centre, then ${formatKm(d.straightLineKm).toLowerCase()}`}
      </RouteRail>
      <View style={styles.facts}>
        <AppText variant="smallStrong">{d.requiredBy ? `Needed by ${formatDateTime(d.requiredBy)}` : 'No deadline'}</AppText>
        {open && <AppText variant="small" color={colors.muted}>{`Room for ${formatNumber(d.requiredCapacity)} items. Posted ${formatAgo(d.createdAt)}`}</AppText>}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  pressed: { backgroundColor: colors.subtle },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  id: { flex: 1, textAlign: 'right' },
  fill: { flex: 1 },
  facts: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: space.md, gap: 2 },
})
