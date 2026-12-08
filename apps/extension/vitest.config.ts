import { defineConfig } from 'vitest/config';

// Chỉ test mã nguồn và script: dist/stack-packs (bộ khung mẫu chép vào khi build) có file *.spec.ts của web sinh ra, không phải test của extension.
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'] },
});
