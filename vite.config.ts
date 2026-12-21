import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  define: { __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)) },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          icons: ['lucide-react'],
          framework: ['react', 'react-dom/client'],
          schema: ['zod'],
          language: ['./src/i18n/messages.ts'],
          formats: ['./src/engines/file/detection.ts'],
          geometry: [
            './src/engines/modify/job.ts',
            './src/engines/range/engine.ts',
            './src/engines/quick/engine.ts',
            './src/engines/wand/engine.ts',
            './src/engines/magnetic/engine.ts',
            './src/engines/magnetic/model.ts',
            './src/engines/lasso/raster.ts',
            './src/engines/lasso/persistence.ts',
            './src/engines/lasso/settings.ts',
            './src/engines/styles/professional.ts',
            './src/engines/clipboard/arrays.ts',
            './src/engines/image/filters.ts',
            './src/engines/transform/sampling.ts',
            './src/engines/selection/display.ts',
            './src/engines/selection/filters.ts',
            './src/engines/selection/shapes.ts',
            './src/engines/selection/persistence.ts',
            './src/engines/selection/contours.ts',
            './src/engines/precision/draw.ts',
            './src/engines/precision/snap.ts',
            './src/engines/precision/layouts.ts',
            './src/engines/transform/matrix.ts',

            './src/engines/alignment/solver.ts',
            './src/engines/alignment/snap.ts',
            './src/engines/alignment/config.ts',

            './src/engines/styles/renderer.ts',
            './src/engines/styles/library.ts',
            './src/engines/blend/renderer.ts',
            './src/engines/blend/presets.ts',
          ],
        },
      },
    },
  },
  base: './',
  worker: { format: 'es' },
  optimizeDeps: {
    include: ['ag-psd', 'gifenc'],
    exclude: ['@jsquash/webp', '@jsquash/avif'],
    entries: ['index.html'],
  },
  server: {
    watch: {
      ignored: [
        '**/release/**',
        '**/test-results/**',
        '**/e2e/**',
        '**/docs/**',
        '**/.tmp/**',
        '**/src/tests/**',
      ],
    },
  },
  test: { include: ['src/tests/**/*.test.ts'] },
})
