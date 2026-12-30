import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:5276'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  use: { baseURL, reducedMotion: 'reduce' },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        channel: process.env.CI ? undefined : 'chrome',
        viewport: { width: 1360, height: 852 },
      },
    },
    {
      name: 'touch',
      use: {
        browserName: 'webkit',
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
  webServer: {
    command:
      'node_modules/.bin/vite preview --host 127.0.0.1 --port 5276 --strictPort --bypass-lock',
    url: baseURL,
  },
})
