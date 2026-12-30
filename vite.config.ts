import { replayVersion } from './scripts/version.ts'
import { defineConfig } from 'vite'

export default defineConfig({
  define: { REPLAY_VERSION: JSON.stringify(replayVersion) },
  base: './',
  build: {
    target: 'es2022',
    // The standalone HTML deliberately embeds the entire engine and catalog.
    chunkSizeWarningLimit: 850,
  },
})
