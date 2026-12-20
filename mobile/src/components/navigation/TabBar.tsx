import { Tabs } from 'expo-router'
import { History, House, Package, UserRound, type LucideIcon } from 'lucide-react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, fonts } from '@/theme'

const TABS: { name: string; title: string; icon: LucideIcon }[] = [
  { name: 'index', title: 'Home', icon: House },
  { name: 'deliveries', title: 'Deliveries', icon: Package },
  { name: 'history', title: 'History', icon: History },
  { name: 'profile', title: 'Profile', icon: UserRound },
]

export function TabBar() {
  const insets = useSafeAreaInsets()
  return (
    <Tabs
      screenOptions={{
        ...headerOptions,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarHideOnKeyboard: true,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 13 },
        tabBarStyle: {
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: 8 + insets.bottom,
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
      }}
    >
      {TABS.map(({ name, title, icon: Icon }) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title, headerShown: name !== 'index', tabBarIcon: ({ color }) => <Icon size={24} color={String(color)} /> }}
        />
      ))}
    </Tabs>
  )
}

export const headerOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTitleStyle: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  headerTintColor: colors.text,
  headerShadowVisible: false,
} as const
