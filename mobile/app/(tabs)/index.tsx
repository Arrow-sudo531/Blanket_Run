import { useQueryClient } from '@tanstack/react-query'
import { useIsFocused } from 'expo-router/react-navigation'
import { useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Bell, Clock, PackageSearch, TriangleAlert } from 'lucide-react-native'
import { Fragment } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/common/AppText'
import { Button } from '@/components/common/Button'
import { ListRow } from '@/components/common/ListRow'
import { Logo } from '@/components/common/Logo'
import { Screen } from '@/components/common/Screen'
import { EmptyState, QueryView, Skeleton } from '@/components/common/States'
import { Divider, Section, Surface } from '@/components/common/Surface'
import { DeliveryCard } from '@/components/delivery/DeliveryCard'
import { LastSync } from '@/components/delivery/LastSync'
import { useAuth } from '@/features/auth/AuthProvider'
import { alertsFor, isOpen, NO_FILTERS, ownTotals, recentActivity, selectAvailable } from '@/features/deliveries/model'
import { refreshDeliveries, useAvailableDeliveries, useOwnDeliveries } from '@/features/deliveries/queries'
import { AvailabilityToggle } from '@/features/volunteers/AvailabilityToggle'
import { useVolunteer } from '@/features/volunteers/queries'
import { usePosition } from '@/hooks/usePosition'
import { colors, radius, space, touch } from '@/theme'
import { formatAgo, formatNumber } from '@/utils/format'

const SHOWN = 3

export default function HomeScreen() {
  const { state } = useAuth()
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const focused = useIsFocused()
  const queryClient = useQueryClient()
  const volunteer = useVolunteer()
  const own = useOwnDeliveries()
  const available = useAvailableDeliveries()
  const { position } = usePosition()

  const items = own.data?.items ?? []
  const complete = own.data && !own.data.partial
  const totals = ownTotals(items)
  const alerts = alertsFor(items, new Date())
  const current = items.filter(isOpen)
  const orders = selectAvailable(available.data ?? [], NO_FILTERS, null)
  const urgent = orders.filter((d) => d.priority !== 'NORMAL')
  const others = orders.filter((d) => d.priority === 'NORMAL')
  const activity = recentActivity(items, 4)
  const busy = totals.active > 0

  return (
    <Screen
      inTabs
      onRefresh={() => refreshDeliveries(queryClient)}
      top={
        <View style={[styles.top, { paddingTop: insets.top + space.md }]}>
          {focused && <StatusBar style="light" />}
          <View style={styles.bar}>
            <Logo />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={alerts.length ? `Alerts, ${alerts.length} new` : 'Alerts'}
              onPress={() => router.push('/alerts')}
              style={styles.bell}
            >
              <Bell size={24} color={colors.onSlate} />
              {alerts.length > 0 && (
                <View style={styles.count}>
                  <AppText variant="smallStrong" color={colors.slate} maxFontSizeMultiplier={1}>
                    {alerts.length}
                  </AppText>
                </View>
              )}
            </Pressable>
          </View>
          <AppText variant="title" color={colors.onSlate}>
            {state.status === 'volunteer' ? state.name : ''}
          </AppText>
          <AvailabilityToggle volunteer={volunteer.data} failed={volunteer.isError} />
        </View>
      }
    >
      {alerts.length > 0 && (
        <Surface style={styles.alerts}>
          {alerts.map((alert, index) => (
            <Fragment key={alert.id}>
              {index > 0 && <Divider />}
              <ListRow
                icon={TriangleAlert}
                iconColor={alert.tone === 'critical' ? colors.critical : colors.primary}
                title={alert.title}
                detail={alert.body}
                onPress={() =>
                  alert.planId
                    ? router.push({ pathname: '/reallocation/[planId]', params: { planId: alert.planId } })
                    : router.push({ pathname: '/delivery/active/[deliveryId]', params: { deliveryId: alert.deliveryId } })
                }
              />
            </Fragment>
          ))}
        </Surface>
      )}

      {current.length > 0 && (
        <Section title={current.length > 1 ? 'Your deliveries' : 'Your delivery'}>
          {current.map((d) => (
            <DeliveryCard key={d.deliveryId} delivery={d} />
          ))}
          {own.isError && <LastSync at={own.dataUpdatedAt} failed />}
        </Section>
      )}

      <Surface style={styles.metrics}>
        <Metric label="Available orders" value={available.data?.length} />
        <Metric label="Active deliveries" value={own.data && totals.active} />
        <Metric label="Verified completed" value={complete ? totals.verified : undefined} />
        <Metric label="Verified supplies" value={complete ? totals.verifiedItems : undefined} />
      </Surface>
      {own.isError && own.data && current.length === 0 && <LastSync at={own.dataUpdatedAt} failed />}

      {busy ? (
        <AppText color={colors.muted}>You can claim another delivery once the shelter has verified this one.</AppText>
      ) : (
        <QueryView query={available} skeleton={<Skeleton rows={2} height={220} />}>
          {() =>
            orders.length === 0 ? (
              <EmptyState icon={PackageSearch} title="Nothing to deliver right now">
                No open order fits your vehicle at the moment. New ones appear here by themselves.
              </EmptyState>
            ) : (
              <>
                {urgent.length > 0 && (
                  <Section title="High priority">
                    {urgent.slice(0, SHOWN).map((d) => (
                      <DeliveryCard key={d.deliveryId} delivery={d} position={position} />
                    ))}
                  </Section>
                )}
                {others.length > 0 && (
                  <Section title="You can also take">
                    {others.slice(0, SHOWN).map((d) => (
                      <DeliveryCard key={d.deliveryId} delivery={d} position={position} />
                    ))}
                  </Section>
                )}
                <Button label={`See all ${formatNumber(orders.length)} available`} variant="secondary" onPress={() => router.push('/deliveries')} />
              </>
            )
          }
        </QueryView>
      )}

      {activity.length > 0 && (
        <Section title="Recent activity">
          <Surface style={styles.list}>
            {activity.map((event, index) => (
              <Fragment key={event.id}>
                {index > 0 && <Divider />}
                <ListRow
                  icon={Clock}
                  title={event.label}
                  detail={`${event.deliveryId}, ${formatAgo(event.at)}`}
                  onPress={() => router.push({ pathname: '/delivery/[deliveryId]', params: { deliveryId: event.deliveryId } })}
                />
              </Fragment>
            ))}
          </Surface>
        </Section>
      )}
    </Screen>
  )
}

function Metric({ label, value }: { label: string; value: number | undefined }) {
  return (
    <View style={styles.metric} accessible accessibilityLabel={`${label}: ${value ?? 'not known'}`}>
      <AppText variant="title" accessibilityRole="text">
        {value === undefined ? '–' : formatNumber(value)}
      </AppText>
      <AppText variant="small" color={colors.muted}>
        {label}
      </AppText>
    </View>
  )
}

const styles = StyleSheet.create({
  top: { backgroundColor: colors.slate, paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bell: { width: touch, height: touch, marginRight: -space.md, alignItems: 'center', justifyContent: 'center' },
  count: { position: 'absolute', top: 4, right: 4, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: radius.full, alignItems: 'center', backgroundColor: colors.amber },
  alerts: { borderColor: colors.critical, paddingVertical: space.xs, gap: 0 },
  list: { paddingVertical: space.xs, gap: 0 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg, columnGap: 0 },
  metric: { width: '50%' },
})
