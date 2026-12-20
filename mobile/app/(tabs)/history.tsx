import { useQueryClient } from '@tanstack/react-query'
import { History } from 'lucide-react-native'
import { useState } from 'react'
import { FlatList, StyleSheet, View } from 'react-native'
import { Banner } from '@/components/common/Banner'
import { OfflineBar } from '@/components/common/OfflineBar'
import { Refresh } from '@/components/common/Screen'
import { EmptyState, QueryView, Skeleton } from '@/components/common/States'
import { Choices } from '@/components/forms/Choices'
import { DeliveryCard } from '@/components/delivery/DeliveryCard'
import { selectHistory, type HistoryFilter } from '@/features/deliveries/model'
import { refreshDeliveries, useOwnDeliveries } from '@/features/deliveries/queries'
import { useOnline } from '@/hooks/useOnline'
import { colors, space } from '@/theme'

const FILTERS: { value: HistoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'awaiting', label: 'Awaiting verification' },
  { value: 'verified', label: 'Verified completed' },
  { value: 'cancelled', label: 'Cancelled' },
]

const EMPTY: Record<HistoryFilter, [string, string]> = {
  all: ['No deliveries yet', 'Deliveries that you claim appear here.'],
  active: ['No active delivery', 'Claim one under Deliveries.'],
  awaiting: ['Nothing is waiting', 'Deliveries appear here after you report your arrival, until the shelter confirms them.'],
  verified: ['No verified deliveries yet', 'A delivery counts as completed once the shelter has scanned your code and confirmed the supplies.'],
  cancelled: ['No cancelled deliveries', 'Deliveries that you or a coordinator cancelled appear here.'],
}

export default function HistoryScreen() {
  const queryClient = useQueryClient()
  const online = useOnline()
  const query = useOwnDeliveries()
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [title, text] = EMPTY[filter]
  return (
    <View style={styles.fill}>
      <OfflineBar />
      <FlatList
        data={selectHistory(query.data?.items ?? [], filter)}
        keyExtractor={(d) => d.deliveryId}
        renderItem={({ item }) => <DeliveryCard delivery={item} />}
        contentContainerStyle={styles.content}
        refreshControl={online ? <Refresh onRefresh={() => refreshDeliveries(queryClient)} /> : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            <Choices label="Show" hideLabel options={FILTERS} value={filter} onChange={setFilter} />
            {query.data?.partial && <Banner tone="primary">Only your open deliveries are stored on this phone. The rest needs a connection.</Banner>}
          </View>
        }
        ListEmptyComponent={
          <QueryView query={query} skeleton={<Skeleton rows={3} height={220} />}>
            {({ partial }) =>
              partial ? null : (
                <EmptyState icon={History} title={title}>
                  {text}
                </EmptyState>
              )
            }
          </QueryView>
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  content: { padding: space.lg, gap: space.md, flexGrow: 1 },
  header: { gap: space.md },
})
