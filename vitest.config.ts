import { defineConfig } from 'vitest/config';

// Chỉ dùng để đo độ phủ toàn repo (npm run test:coverage). Mỗi workspace vẫn chạy test riêng bằng npm test.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/extension'],
    passWithNoTests: true,
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'apps/extension/src/**/*.ts'],
      // Phần gắn với VS Code API (đăng ký lệnh, tạo tab, webview) đo bằng test tích hợp chạy trong VS Code (NFR-08), không tính vào độ phủ đơn vị.
      exclude: ['**/*.test.ts', '**/__fixtures__/**', '**/fixtures/**', '**/dist/**', 'apps/extension/src/extension.ts', 'apps/extension/src/panels/sidebar.ts', 'apps/extension/src/update/vscode-updater.ts', 'apps/extension/src/build.ts', 'apps/extension/src/runner/child-main.ts', 'apps/extension/src/webview/**'],
      reporter: ['text-summary', 'json-summary'],
      reportsDirectory: 'coverage',
      // Ngưỡng sàn sát dưới mức hiện tại (04/12/2026, sau khi bỏ bản web: 89% / 79% / 88% / 93%). Chỉ được nâng, không hạ.
      thresholds: { statements: 85, branches: 75, functions: 85, lines: 90 },
    },
  },
});
