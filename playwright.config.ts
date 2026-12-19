import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://localhost:4313', launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {} },
  webServer: { command: 'npx vite preview --port 4313 --strictPort', url: 'http://localhost:4313', reuseExistingServer: !process.env.CI },
})
