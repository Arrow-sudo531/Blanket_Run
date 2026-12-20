import { Stack, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import { Badge } from '@/components/common/Badge'
import { Button } from '@/components/common/Button'
import { Screen } from '@/components/common/Screen'
import { Fact, Surface } from '@/components/common/Surface'
import { useAuth } from '@/features/auth/AuthProvider'
import { VEHICLE_LABELS } from '@/features/deliveries/labels'
import { NotificationSetting } from '@/features/notifications/NotificationSetting'
import { colors, space } from '@/theme'
import type { VolunteerApplicant } from '@/types/api'
import { formatNumber } from '@/utils/format'

type Approval = NonNullable<VolunteerApplicant['volunteer']>['approvalStatus']

/** The states are the server's. Being approved leads away from here by itself. */
const TEXT: Record<'applicant' | 'paused', Record<Approval, { badge: string; tone: 'primary' | 'critical'; title: string; body: string }>> = {
  applicant: {
    PENDING: {
      badge: 'Waiting for approval',
      tone: 'primary',
      title: 'A coordinator is checking your application',
      body: 'You can claim deliveries as soon as they approve it. You start as available, and can change that on Home.',
    },
    INACTIVE: {
      badge: 'Not approved',
      tone: 'critical',
      title: 'Your application was not approved',
      body: 'Contact a coordinator if you think this is a mistake. You can correct your details and apply again.',
    },
    APPROVED: { badge: 'Approved', tone: 'primary', title: 'You are approved', body: 'Check again to start.' },
  },
  paused: {
    PENDING: {
      badge: 'Waiting for approval',
      tone: 'primary',
      title: 'A coordinator is checking your account',
      body: 'You can claim deliveries again as soon as they approve it.',
    },
    INACTIVE: {
      badge: 'Inactive',
      tone: 'critical',
      title: 'Your account is paused',
      body: 'A coordinator has to activate it before you can claim deliveries again.',
    },
    APPROVED: { badge: 'Approved', tone: 'primary', title: 'You are approved', body: 'Check again to start.' },
  },
}

export default function ApprovalScreen() {
  const { state, reload, signOut } = useAuth()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const timer = setInterval(() => void reload(), 30_000)
    return () => clearInterval(timer)
  }, [reload])

  const kind = state.status === 'paused' ? 'paused' : 'applicant'
  const volunteer = state.status === 'paused' ? state.volunteer : state.status === 'applicant' ? state.application.volunteer : null
  if (!volunteer) return null
  const text = TEXT[kind][volunteer.approvalStatus]
  return (
    <Screen onRefresh={reload}>
      <Stack.Screen options={{ title: kind === 'paused' ? 'Your account' : 'Your application', headerBackVisible: false, headerLeft: () => null }} />
      <Surface>
        <Badge label={text.badge} tone={text.tone} />
        <AppText variant="title">{text.title}</AppText>
        <AppText color={colors.muted}>{text.body}</AppText>
        <Button
          label="Check again"
          busy={busy}
          onPress={() => {
            setBusy(true)
            void reload().finally(() => setBusy(false))
          }}
        />
      </Surface>
      <Surface>
        <NotificationSetting />
      </Surface>
      <Surface>
        <Fact label="Name">{volunteer.name}</Fact>
        <Fact label="Phone number">{volunteer.contactNumber}</Fact>
        <Fact label="Service area">{volunteer.serviceArea ?? 'Not given'}</Fact>
        <View style={{ flexDirection: 'row', gap: space.lg }}>
          <Fact label="Vehicle">{VEHICLE_LABELS[volunteer.vehicleType]}</Fact>
          <Fact label="Can carry">{`${formatNumber(volunteer.carryingCapacity)} items`}</Fact>
        </View>
        {kind === 'applicant' && (
          <Button
            label={volunteer.approvalStatus === 'INACTIVE' ? 'Correct and apply again' : 'Change my details'}
            variant="secondary"
            onPress={() => router.push('/onboarding/profile')}
          />
        )}
      </Surface>
      <Button label="Sign out" variant="plain" onPress={() => void signOut()} />
    </Screen>
  )
}
