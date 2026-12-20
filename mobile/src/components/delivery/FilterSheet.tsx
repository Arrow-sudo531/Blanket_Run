import { useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AppText } from '@/components/common/AppText'
import { Button } from '@/components/common/Button'
import { Choices } from '@/components/forms/Choices'
import { ITEM_LABELS, options, PRIORITY_LABELS } from '@/features/deliveries/labels'
import { NO_FILTERS, type AvailableFilters, type SortOrder } from '@/features/deliveries/model'
import type { usePosition } from '@/hooks/usePosition'
import { colors, radius, space } from '@/theme'

const SORTS: { value: SortOrder; label: string }[] = [
  { value: 'priority', label: 'Highest priority' },
  { value: 'nearest', label: 'Nearest pickup' },
  { value: 'deadline', label: 'Earliest deadline' },
  { value: 'recent', label: 'Newest' },
]
const any = { value: null, label: 'Any' }
const upTo = (values: number[], unit: string) => [any, ...values.map((value) => ({ value, label: `Up to ${value} ${unit}` }))]

interface FilterSheetProps {
  open: boolean
  filters: AvailableFilters
  location: ReturnType<typeof usePosition>
  onApply: (filters: AvailableFilters) => void
  onClose: () => void
}

export function FilterSheet({ open, filters, location, onApply, onClose }: FilterSheetProps) {
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.back}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
        {open && <Sheet filters={filters} location={location} onApply={onApply} />}
      </View>
    </Modal>
  )
}

function Sheet({ filters, location, onApply }: Pick<FilterSheetProps, 'filters' | 'location' | 'onApply'>) {
  const insets = useSafeAreaInsets()
  const [draft, setDraft] = useState(filters)
  const set = (change: Partial<AvailableFilters>) => setDraft({ ...draft, ...change })
  const needsLocation = draft.sort === 'nearest' || draft.maxPickupKm !== null

  async function apply() {
    // Asked only now, because it is the first moment that the position is of any use.
    if (needsLocation && !location.position) await location.request()
    onApply(draft)
  }

  return (
    <View style={styles.sheet} accessibilityViewIsModal>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText variant="title">Sort and filter</AppText>
        <Choices label="Show first" options={SORTS} value={draft.sort} onChange={(sort) => set({ sort })} />
        <Choices label="Priority" options={[any, ...options(PRIORITY_LABELS)]} value={draft.priority} onChange={(priority) => set({ priority })} />
        <Choices label="Supplies" options={[any, ...options(ITEM_LABELS)]} value={draft.item} onChange={(item) => set({ item })} />
        <Choices label="Size of the load" options={upTo([10, 25, 50, 100], 'items')} value={draft.maxItems} onChange={(maxItems) => set({ maxItems })} />
        <Choices label="Distance to the collection centre, in a straight line" options={upTo([2, 5, 10, 25], 'km')} value={draft.maxPickupKm} onChange={(maxPickupKm) => set({ maxPickupKm })} />
        {needsLocation && !location.position && (
          <AppText variant="small" color={colors.muted}>
            This needs your location while the app is open. It stays on your phone. Without it, all deliveries are shown by priority.
          </AppText>
        )}
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: space.lg + insets.bottom }]}>
        <Button label="Clear" variant="secondary" onPress={() => onApply(NO_FILTERS)} style={styles.action} />
        <Button label="Show deliveries" busy={location.asking} onPress={() => void apply()} style={styles.wide} />
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  back: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: { maxHeight: '88%', backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  content: { padding: space.xl, gap: space.xl },
  actions: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.xl, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  action: { flex: 1 },
  wide: { flex: 2 },
})
