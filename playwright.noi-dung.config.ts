import { defineConfig, devices } from '@playwright/test';

// Vẽ mọi sơ đồ Mermaid của nội dung THẬT (content/) trên bản build dist/ (npm run build).
// helpers.ts đọc questions.json theo biến này; tiến trình worker kế thừa biến môi trường của tiến trình chính.
process.env.E2E_DU_LIEU = 'generated/data';

export default defineConfig({
  testDir: './app/e2e',
  testMatch: 'mermaid.spec.ts',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174/', trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4174/',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
