import { defineConfig } from 'vitest/config';

// Chỉ dùng để đo độ phủ toàn repo (npm run test:coverage). Mỗi workspace vẫn chạy test riêng bằng npm test.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/{api,worker,extension}'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'apps/{api,worker,extension}/src/**/*.ts'],
      exclude: ['**/*.test.ts', '**/__fixtures__/**', '**/fixtures/**', '**/dist/**'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      // Ngưỡng sàn sát dưới mức hiện tại (28/11/2026: 63% / 57% / 62% / 64%). Chỉ được nâng, không hạ.
      thresholds: { statements: 60, branches: 55, functions: 60, lines: 60 },
    },
  },
});
