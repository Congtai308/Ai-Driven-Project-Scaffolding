import { mkdirSync } from 'node:fs';

/**
 * Thiết lập chung cho test (S2-93): AIPSO_TEST_TMP chỉ thư mục tạm cho mọi test (repo git, worktree, khung giả). Máy có ổ hệ
 * thống gần đầy hay chậm thì đặt sang ổ khác, ví dụ AIPSO_TEST_TMP=D:/aipso-test-tmp. os.tmpdir() đọc TMP/TEMP/TMPDIR lúc gọi.
 */
const dir = process.env.AIPSO_TEST_TMP;
if (dir) {
  mkdirSync(dir, { recursive: true });
  process.env.TMP = dir;
  process.env.TEMP = dir;
  process.env.TMPDIR = dir;
}
