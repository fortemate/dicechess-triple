import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    // The standalone HTML deliberately embeds the entire engine and catalog.
    chunkSizeWarningLimit: 850,
  },
})
