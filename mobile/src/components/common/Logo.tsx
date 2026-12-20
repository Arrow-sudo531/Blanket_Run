import { View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { colors, space } from '@/theme'
import { AppText } from './AppText'

/** The mark from the WarmMesh website. */
export function Logo({ size = 28, color = colors.onSlate }: { size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }} accessible accessibilityLabel="WarmMesh">
      <Svg width={size} height={size} viewBox="2 5 28 21">
        <Path
          d="M6 10l5 12 5-10 5 10 5-12"
          fill="none"
          stroke={colors.amber}
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <Circle cx={6} cy={10} r={2.5} fill={colors.amber} />
        <Circle cx={16} cy={12} r={2.5} fill={colors.amber} />
        <Circle cx={26} cy={10} r={2.5} fill={colors.amber} />
      </Svg>
      <AppText variant="heading" color={color} accessibilityRole="text">
        WarmMesh
      </AppText>
    </View>
  )
}
