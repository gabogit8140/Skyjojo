import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 35_000,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      testMatch: /apple-devices\.spec\.ts/,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'apple-webkit',
      testMatch: /apple-webkit-gate\.spec\.ts/,
      use: {
        ...devices['iPhone 15 Pro Max'],
        browserName: 'webkit',
      },
    },
  ],
  webServer: {
    command: 'npm run preview -- --host localhost --port 4173',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
