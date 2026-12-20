import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { BellOff, TriangleAlert } from 'lucide-react-native'
import { Fragment } from 'react'
import { ListRow } from '@/components/common/ListRow'
import { Screen } from '@/components/common/Screen'
import { EmptyState, QueryView } from '@/components/common/States'
import { Divider, Surface } from '@/components/common/Surface'
import { LastSync } from '@/components/delivery/LastSync'
import { alertsFor } from '@/features/deliveries/model'
import { refreshDeliveries, useOwnDeliveries } from '@/features/deliveries/queries'
import { colors, space } from '@/theme'

export default function AlertsScreen() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const own = useOwnDeliveries()
  return (
    <Screen onRefresh={() => refreshDeliveries(queryClient)}>
      <QueryView query={own}>
        {({ items }) => {
          const alerts = alertsFor(items, new Date())
          if (alerts.length === 0) {
            return (
              <EmptyState icon={BellOff} title="Nothing needs your attention">
                Changes to your deliveries appear here.
              </EmptyState>
            )
          }
          return (
            <Surface style={{ paddingVertical: space.xs, gap: 0 }}>
              {alerts.map((alert, index) => (
                <Fragment key={alert.id}>
                  {index > 0 && <Divider />}
                  <ListRow
                    icon={TriangleAlert}
                    iconColor={alert.tone === 'critical' ? colors.critical : colors.primary}
                    title={alert.title}
                    detail={`${alert.deliveryId}. ${alert.body}`}
                    onPress={() =>
                      alert.planId
                        ? router.push({ pathname: '/reallocation/[planId]', params: { planId: alert.planId } })
                        : router.push({ pathname: '/delivery/[deliveryId]', params: { deliveryId: alert.deliveryId } })
                    }
                  />
                </Fragment>
              ))}
            </Surface>
          )
        }}
      </QueryView>
      <LastSync at={own.dataUpdatedAt} />
    </Screen>
  )
}
