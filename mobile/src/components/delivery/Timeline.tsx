import { Check } from 'lucide-react-native'
import { StyleSheet, View } from 'react-native'
import { AppText } from '@/components/common/AppText'
import type { TimelineStep } from '@/features/deliveries/model'
import { colors, space } from '@/theme'
import { formatDateTime } from '@/utils/format'

const SPOKEN = { done: 'done', current: 'now', next: 'not yet' }

export function Timeline({ steps }: { steps: TimelineStep[] }) {
  return (
    <View>
      {steps.map((step, index) => {
        const last = index === steps.length - 1
        return (
          <View
            key={step.label}
            style={styles.step}
            accessible
            accessibilityLabel={`${step.label}, ${SPOKEN[step.state]}${step.at ? `, ${formatDateTime(step.at)}` : ''}`}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, styles[step.state]]}>
                {step.state === 'done' && <Check size={14} color={colors.onSlate} strokeWidth={3} />}
              </View>
              {!last && <View style={[styles.line, step.state === 'done' && styles.passed]} />}
            </View>
            <View style={[styles.text, !last && styles.spaced]}>
              <AppText variant={step.state === 'current' ? 'strong' : 'body'} color={step.state === 'next' ? colors.muted : colors.text}>
                {step.label}
              </AppText>
              {step.at && (
                <AppText variant="small" color={colors.muted}>
                  {formatDateTime(step.at)}
                </AppText>
              )}
            </View>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  step: { flexDirection: 'row', gap: space.md },
  rail: { width: 24, alignItems: 'center' },
  dot: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: colors.slate, borderColor: colors.slate },
  current: { backgroundColor: colors.surface, borderColor: colors.primary, borderWidth: 7 },
  next: { backgroundColor: colors.surface, borderColor: colors.input },
  line: { flex: 1, width: 2, backgroundColor: colors.border },
  passed: { backgroundColor: colors.slate },
  text: { flex: 1 },
  spaced: { paddingBottom: space.lg },
})
