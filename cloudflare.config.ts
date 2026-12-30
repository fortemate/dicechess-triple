import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'dicechess-triple',
    compatibilityDate: '2026-12-30',
    domains: ['rush.fortemate.com'],
    workersDev: false,
    previewUrls: false,
    observability: {
      enabled: true,
      headSamplingRate: 0.1,
      traces: { enabled: true, headSamplingRate: 0.01 },
    },
  },
})
