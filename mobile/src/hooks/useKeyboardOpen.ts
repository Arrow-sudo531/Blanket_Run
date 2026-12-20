import { useEffect, useState } from 'react'
import { Keyboard } from 'react-native'

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const listeners = [
      Keyboard.addListener('keyboardDidShow', () => setOpen(true)),
      Keyboard.addListener('keyboardDidHide', () => setOpen(false)),
    ]
    return () => listeners.forEach((listener) => listener.remove())
  }, [])
  return open
}
