import { defineConfig } from 'vitest/config';

export default defineConfig({
  // 상대 경로로 빌드해 GitHub Pages 하위 경로/Vercel 어디서든 동작하도록 한다.
  base: './',
  build: { target: 'es2022' },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
