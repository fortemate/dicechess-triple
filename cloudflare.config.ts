import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'dicechess-triple',
    entrypoint: './worker/index.ts',
    env: {
      RANKINGS: bindings.d1({
        id: process.env.RUSH_DATABASE_ID || '00000000-0000-0000-0000-000000000000',
      }),
      REQUESTS: bindings.rateLimit({ namespace: '9021', simple: { limit: 60, period: 60 } }),
    },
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
