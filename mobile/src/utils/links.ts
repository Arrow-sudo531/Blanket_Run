import { Alert, Linking } from 'react-native'
import { directionsUrl, type Position } from './geo'

async function open(url: string, failure: string) {
  try {
    await Linking.openURL(url)
  } catch {
    Alert.alert(failure)
  }
}

export const navigateTo = (position: Position) => open(directionsUrl(position), 'No app could open the map.')
export const call = (number: string) => open(`tel:${number.replace(/[^+\d]/g, '')}`, 'This device cannot make calls.')
