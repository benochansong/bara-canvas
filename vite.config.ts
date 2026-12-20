import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  base: './',
  worker: { format: 'es' },
  optimizeDeps: {
    include: ['ag-psd', 'gifenc'],
    exclude: ['@jsquash/webp', '@jsquash/avif'],
    entries: ['index.html'],
  },
  server: {
    watch: {
      ignored: ['**/test-results/**', '**/e2e/**', '**/docs/**', '**/.tmp/**', '**/src/tests/**'],
    },
  },
  test: { include: ['src/tests/**/*.test.ts'] },
})
