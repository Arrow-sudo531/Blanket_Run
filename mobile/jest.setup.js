process.env.EXPO_PUBLIC_API_URL = 'http://api.test'
process.env.EXPO_PUBLIC_AUTH_MODE = 'local'

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
)
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'))
jest.mock('expo-secure-store', () => {
  const values = new Map()
  return {
    getItemAsync: async (key) => values.get(key) ?? null,
    setItemAsync: async (key, value) => void values.set(key, value),
    deleteItemAsync: async (key) => void values.delete(key),
  }
})
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }))
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(async () => ({ coords: { latitude: 28.6, longitude: 77.2 } })),
  getCurrentPositionAsync: jest.fn(),
}))
// The tests are about what the app does with notifications, not about Android's side of them.
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: async () => ({ granted: false, canAskAgain: true }),
  setNotificationHandler: () => {},
  addNotificationReceivedListener: () => ({ remove: () => {} }),
  addNotificationResponseReceivedListener: () => ({ remove: () => {} }),
  getLastNotificationResponseAsync: async () => null,
}))
