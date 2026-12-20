import { useLocalSearchParams, useRouter } from 'expo-router'
import { Navigation, PackageX } from 'lucide-react-native'
import { Fragment, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Banner } from '@/components/common/Banner'
import { Button } from '@/components/common/Button'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Screen } from '@/components/common/Screen'
import { EmptyState, QueryView } from '@/components/common/States'
import { Divider, Fact, Section, Surface } from '@/components/common/Surface'
import { supplies } from '@/components/delivery/DeliveryCard'
import { LastSync } from '@/components/delivery/LastSync'
import { ReasonForm } from '@/components/forms/ReasonForm'
import { ITEM_LABELS } from '@/features/deliveries/labels'
import { useAcceptPlan, useDeclinePlan, usePlan } from '@/features/reallocation/queries'
import { failureMessage, failureTitle } from '@/hooks/useAction'
import { useOnline } from '@/hooks/useOnline'
import { ApiError } from '@/services/apiClient'
import { colors, space } from '@/theme'
import type { ReallocationPlan } from '@/types/api'
import { formatDateTime, formatNumber } from '@/utils/format'
import { navigateTo } from '@/utils/links'

export default function ReallocationScreen() {
  const { planId } = useLocalSearchParams<{ planId: string }>()
  const query = usePlan(planId)
  if (query.error instanceof ApiError && [403, 404].includes(query.error.status)) {
    return (
      <Screen>
        <EmptyState icon={PackageX} title="Not available">
          This plan is not for one of your deliveries.
        </EmptyState>
      </Screen>
    )
  }
  if (!query.data) {
    return (
      <Screen>
        <QueryView query={query}>{() => null}</QueryView>
      </Screen>
    )
  }
  return <Plan plan={query.data} refresh={query.refetch} syncedAt={query.dataUpdatedAt} />
}

const CLOSED: Record<Exclude<ReallocationPlan['status'], 'PROPOSED'>, { tone: 'good' | 'primary'; title: string; body: string }> = {
  APPLIED: { tone: 'good', title: 'You accepted this plan', body: 'Your deliveries now go to these destinations.' },
  DECLINED: { tone: 'primary', title: 'You declined this plan', body: 'A coordinator is deciding what happens next. Keep the supplies with you.' },
  WITHDRAWN: { tone: 'primary', title: 'This plan was withdrawn', body: 'A coordinator took it back. Your delivery shows what to do now.' },
}

function Plan({ plan, refresh, syncedAt }: { plan: ReallocationPlan; refresh: () => Promise<unknown>; syncedAt: number }) {
  const router = useRouter()
  const online = useOnline()
  const accept = useAcceptPlan(plan.planId)
  const decline = useDeclinePlan(plan.planId)
  const [asking, setAsking] = useState(false)
  const [declining, setDeclining] = useState(false)
  const open = plan.status === 'PROPOSED'
  const closed = plan.status === 'PROPOSED' ? null : CLOSED[plan.status]
  const refused = accept.error

  return (
    <Screen
      onRefresh={refresh}
      footer={
        open && !declining ? (
          <>
            <Button label="Accept the new plan" busy={accept.busy} disabled={!online} onPress={() => setAsking(true)} />
            <Button label="I cannot do this" variant="plain" disabled={accept.busy} onPress={() => setDeclining(true)} />
          </>
        ) : closed ? (
          <Button label="Go to your deliveries" onPress={() => router.dismissTo('/(tabs)')} />
        ) : undefined
      }
    >
      {closed ? (
        <Banner tone={closed.tone} title={closed.title}>
          {closed.body}
        </Banner>
      ) : (
        <AppText variant="display">Your delivery assignment has changed.</AppText>
      )}
      {open && refused && (
        <Banner tone="critical" title={failureTitle(refused, 'Not accepted')}>
          {failureMessage(refused)}
        </Banner>
      )}
      <Surface>
        <Fact label="Reason">{plan.reason}</Fact>
        <AppText variant="small" color={colors.muted}>{`${plan.proposedByName}, ${formatDateTime(plan.createdAt)}`}</AppText>
      </Surface>
      <Section title="Was going to">
        <Surface>
          <Destination name={plan.original.shelterName} address={plan.original.address} quantity={plan.quantity} item={plan.itemType} />
        </Surface>
      </Section>
      <Section title={plan.destinations.length > 1 ? `Now goes to ${plan.destinations.length} shelters` : 'Now goes to'}>
        <Surface>
          {plan.destinations.map((to, index) => (
            <Fragment key={to.requestId}>
              {index > 0 && <Divider />}
              <Destination name={to.shelterName} address={to.address} quantity={to.quantity} item={plan.itemType} />
              <Button label="Show on the map" spoken={`Show ${to.shelterName} on the map`} icon={Navigation} variant="secondary" onPress={() => navigateTo(to)} />
            </Fragment>
          ))}
        </Surface>
      </Section>
      {open && declining && (
        <Section title="Decline the plan">
          <AppText color={colors.muted}>Nothing moves yet. A coordinator reads your reason and decides again.</AppText>
          <ReasonForm
            label="Why can you not do it?"
            submit="Decline the plan"
            busy={decline.busy}
            error={decline.error}
            onSubmit={(reason) => void decline.run({ reason, version: plan.version })}
          />
          <Button label="Go back" variant="plain" onPress={() => setDeclining(false)} />
        </Section>
      )}
      <LastSync at={syncedAt} />
      <ConfirmDialog
        open={asking}
        title="Accept the new plan?"
        confirm="Yes, accept it"
        onClose={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false)
          void accept.run({ version: plan.version })
        }}
      >
        {plan.destinations.map((to) => `${supplies({ quantity: to.quantity, itemType: plan.itemType })} to ${to.shelterName}`).join('\n')}
      </ConfirmDialog>
    </Screen>
  )
}

function Destination({ name, address, quantity, item }: { name: string; address: string; quantity: number; item: ReallocationPlan['itemType'] }) {
  return (
    <View style={styles.destination}>
      <View style={styles.place}>
        <AppText variant="strong">{name}</AppText>
        <AppText variant="small" color={colors.muted}>
          {address}
        </AppText>
      </View>
      <View>
        <AppText variant="title" accessibilityRole="text" style={styles.number}>
          {formatNumber(quantity)}
        </AppText>
        <AppText variant="small" color={colors.muted} style={styles.number}>
          {ITEM_LABELS[item].toLowerCase()}
        </AppText>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  destination: { flexDirection: 'row', gap: space.md },
  place: { flex: 1 },
  number: { textAlign: 'right' },
})
