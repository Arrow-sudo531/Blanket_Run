import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, vi } from 'vitest'

// Pages load on demand, which can take longer than the default second on a busy machine.
configure({ asyncUtilTimeout: 5_000 })

afterEach(() => {
  cleanup()
  toast.dismiss() // Sonner keeps toasts in module state, which outlives the component tree.
  vi.restoreAllMocks()
  sessionStorage.clear()
})

// jsdom has no layout engine; Recharts and Radix only need these to exist.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.scrollIntoView ??= () => {}
Element.prototype.hasPointerCapture ??= () => false
