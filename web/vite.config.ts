import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

import { publicEnv } from './src/features/demo/publicEnv'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'warmmesh-public-settings',
      configResolved(config) {
        // Filter before Vite serializes import.meta.env, including in development.
        const allowed = publicEnv(config.env)
        for (const key of Object.keys(config.env)) {
          if (key.startsWith('VITE_') && !allowed.has(key)) delete config.env[key]
        }
      },
    },
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    testTimeout: 15_000,
    env: { VITE_API_URL: 'http://api.test', VITE_AUTH_MODE: 'local' },
  },
})
