import { defineConfig } from 'vitest/config';

// Test của core có git thật, worktree, tiến trình con: 5 giây mặc định hay hết giờ khi máy bận (S2-93), đặt 20 giây.
export default defineConfig({
  test: { testTimeout: 20_000, hookTimeout: 20_000, setupFiles: ['../../vitest.setup.ts'] },
});
