import { defineConfig } from 'vitest/config';

// Chỉ dùng để đo độ phủ toàn repo (npm run test:coverage). Mỗi workspace vẫn chạy test riêng bằng npm test.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/{api,worker,extension}'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'apps/{api,worker,extension}/src/**/*.ts'],
      // Phần gắn với VS Code API (đăng ký lệnh, tạo tab, webview) đo bằng test tích hợp chạy trong VS Code (NFR-08), không tính vào độ phủ đơn vị.
      exclude: ['**/*.test.ts', '**/__fixtures__/**', '**/fixtures/**', '**/dist/**', 'apps/extension/src/extension.ts', 'apps/extension/src/panels/sidebar.ts', 'apps/extension/src/update/vscode-updater.ts', 'apps/extension/src/build.ts', 'apps/extension/src/runner/child-main.ts', 'apps/extension/src/webview/**'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      // Ngưỡng sàn sát dưới mức hiện tại (28/11/2026: 63% / 57% / 62% / 64%). Chỉ được nâng, không hạ.
      thresholds: { statements: 60, branches: 55, functions: 60, lines: 60 },
    },
  },
});
