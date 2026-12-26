import { defineConfig, devices } from '@playwright/test';

// Geliştirme sunucularıyla (4000 ve 5173) çakışmasın diye ayrı portlar.
const API_URL = 'http://localhost:4100';
const WEB_URL = 'http://localhost:4173';

// Testler geliştirme verisine dokunmasın diye ayrı veritabanı; yoksa migration sırasında oluşur.
const DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5433/canli_quiz_e2e';

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: 3,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    // Bilgisayarda kurulu Chrome kullanılır (GitHub Actions'ta da hazır gelir); ayrıca tarayıcı
    // indirmek gerekmez.
    channel: 'chrome',
    launchOptions: { args: ['--mute-audio'] },
    baseURL: WEB_URL,
    locale: 'tr-TR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  // İkisi de canlıdaki gibi derlenip çalıştırılır. Zaten açık bir sunucu kullanılmaz; yoksa
  // eski bir sürüm test edilebilir.
  webServer: [
    {
      name: 'sunucu',
      command: 'npm run build:prod && npm start',
      cwd: '../apps/server',
      url: `${API_URL}/health/db`,
      timeout: 120_000,
      env: {
        NODE_ENV: 'production',
        PORT: '4100',
        CLIENT_ORIGIN: WEB_URL,
        DATABASE_URL,
        JWT_SECRET: 'e2e-only-secret-that-is-at-least-32-characters',
      },
    },
    {
      name: 'site',
      command:
        'npx vite build --outDir dist/e2e && npx vite preview --outDir dist/e2e --port 4173 --strictPort',
      cwd: '../apps/web',
      url: WEB_URL,
      timeout: 120_000,
      env: { VITE_SERVER_URL: API_URL },
    },
  ],
});
