import { useQueryClient } from '@tanstack/react-query'
import { PackageSearch, SlidersHorizontal } from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { OfflineBar } from '@/components/common/OfflineBar'
import { Refresh } from '@/components/common/Screen'
import { EmptyState, QueryView, Skeleton } from '@/components/common/States'
import { DeliveryCard } from '@/components/delivery/DeliveryCard'
import { FilterSheet } from '@/components/delivery/FilterSheet'
import { NO_FILTERS, selectAvailable, type AvailableFilters } from '@/features/deliveries/model'
import { refreshDeliveries, useAvailableDeliveries } from '@/features/deliveries/queries'
import { useVolunteer } from '@/features/volunteers/queries'
import { useOnline } from '@/hooks/useOnline'
import { usePosition } from '@/hooks/usePosition'
import { colors, space } from '@/theme'

export default function DeliveriesScreen() {
  const queryClient = useQueryClient()
  const online = useOnline()
  const query = useAvailableDeliveries()
  const volunteer = useVolunteer()
  const location = usePosition()
  const [filters, setFilters] = useState<AvailableFilters>(NO_FILTERS)
  const [open, setOpen] = useState(false)
  const shown = useMemo(() => selectAvailable(query.data ?? [], filters, location.position), [query.data, filters, location.position])
  const active = [filters.item, filters.priority, filters.maxItems, filters.maxPickupKm].filter((value) => value !== null).length
  const withoutPosition = (filters.sort === 'nearest' || filters.maxPickupKm !== null) && !location.position
  const obstacle = !volunteer.data
    ? null
    : volunteer.data.activeDeliveryIds.length > 0
      ? 'You can claim another delivery once your current one has arrived.'
      : volunteer.data.availability !== 'AVAILABLE'
        ? 'You are marked as unavailable. Change that on Home to claim a delivery.'
        : null

  return (
    <View style={styles.fill}>
      <OfflineBar />
      <FlatList
        data={shown}
        keyExtractor={(d) => d.deliveryId}
        renderItem={({ item }) => <DeliveryCard delivery={item} position={location.position} />}
        contentContainerStyle={styles.content}
        refreshControl={online ? <Refresh onRefresh={() => refreshDeliveries(queryClient)} /> : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            {obstacle && <Banner tone="primary">{obstacle}</Banner>}
            {withoutPosition && (
              <Banner tone="primary">
                {location.status === 'blocked'
                  ? 'Distances need your location, which is blocked in your phone settings. Showing all deliveries by priority.'
                  : 'Your location is not known. Showing all deliveries by priority.'}
              </Banner>
            )}
            <View style={styles.bar}>
              <AppText color={colors.muted} style={styles.count}>
                {query.data ? `${shown.length} of ${query.data.length} that fit your vehicle` : ''}
              </AppText>
              <Button label={active ? `Filters (${active})` : 'Sort and filter'} icon={SlidersHorizontal} variant="secondary" onPress={() => setOpen(true)} />
            </View>
          </View>
        }
        ListEmptyComponent={
          <QueryView query={query} skeleton={<Skeleton rows={3} height={220} />}>
            {(all) =>
              all.length > 0 ? (
                <EmptyState icon={SlidersHorizontal} title="No delivery matches" action={{ label: 'Clear filters', onPress: () => setFilters(NO_FILTERS) }}>
                  Other deliveries are available with different filters.
                </EmptyState>
              ) : (
                <EmptyState icon={PackageSearch} title="Nothing to deliver right now">
                  No open order fits your vehicle at the moment. New ones appear here by themselves.
                </EmptyState>
              )
            }
          </QueryView>
        }
      />
      <FilterSheet
        open={open}
        filters={filters}
        location={location}
        onClose={() => setOpen(false)}
        onApply={(next) => {
          setFilters(next)
          setOpen(false)
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, flexGrow: 1 },
  header: { gap: space.md },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  count: { flex: 1 },
})
