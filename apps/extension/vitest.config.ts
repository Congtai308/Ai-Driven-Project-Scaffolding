import { defineConfig } from 'vitest/config';

// Chỉ test mã nguồn và script: dist/stack-packs (bộ khung mẫu chép vào khi build) có file *.spec.ts của web sinh ra, không phải test của extension.
export default defineConfig({
  // Có git thật, tiến trình con: 20 giây thay 5 giây mặc định (S2-93); AIPSO_TEST_TMP đặt thư mục tạm (vitest.setup.ts).
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'], testTimeout: 20_000, hookTimeout: 20_000, setupFiles: ['../../vitest.setup.ts'] },
});
