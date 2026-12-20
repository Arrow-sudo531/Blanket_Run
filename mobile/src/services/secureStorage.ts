import * as SecureStore from 'expo-secure-store'

/** Encrypted with a key from the Android keystore. Other characters than these are not allowed in names. */
const safe = (key: string) => key.replace(/[^A-Za-z0-9.-]/g, (c) => `_${c.charCodeAt(0)}_`)

const known = new Set<string>()

export const secureStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(safe(key)),
  async setItem(key: string, value: string) {
    known.add(key)
    await SecureStore.setItemAsync(safe(key), value)
  },
  async removeItem(key: string) {
    known.delete(key)
    await SecureStore.deleteItemAsync(safe(key))
  },
  /** Part of Amplify's interface. Signing out removes every token by name, so this has little to do. */
  async clear() {
    await Promise.all([...known].map((key) => this.removeItem(key)))
  },
}
