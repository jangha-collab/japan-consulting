import { defineConfig, devices } from '@playwright/test';

const use = {
  ...devices['Pixel 7'],
  permissions: ['camera', 'microphone'],
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  projects: [
    // Supabase 미설정(기기 단독 모드)
    { name: 'local', testMatch: /(record|fontsize)\.spec/, use: { ...use, baseURL: 'http://localhost:5173' } },
    // 가짜 Supabase 주소로 회원가입 흐름 확인(네트워크는 테스트에서 가로챔)
    { name: 'auth', testMatch: /auth\.spec/, use: { ...use, baseURL: 'http://localhost:5174' } },
  ],
  webServer: [
    { command: 'npx vite --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: true, env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' } },
    {
      command: 'npx vite --port 5174 --strictPort',
      url: 'http://localhost:5174',
      reuseExistingServer: true,
      env: { VITE_SUPABASE_URL: 'https://fake-project.supabase.co', VITE_SUPABASE_ANON_KEY: 'test-anon-key' },
    },
  ],
});
