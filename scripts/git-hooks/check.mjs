#!/usr/bin/env node
// Hook git chạy trên máy từng thành viên (thay cho quy tắc bảo vệ nhánh của GitHub Pro).
//   node check.mjs commit-msg <file>  : kiểm mẫu commit
//   node check.mjs pre-push           : chặn đẩy thẳng lên main/develop, quét bí mật
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [mode, arg] = process.argv.slice(2);
const fail = (msg) => { console.error(`\n✖ ${msg}\n`); process.exit(1); };

export const COMMIT_RE = /^(feat|fix|docs|test|refactor|perf|chore)(\([a-z0-9-]+\))?: .{3,72}( \[(S\d-\d{2,3}|B\d{2}|N\d{2}|issue-\d+)\])?$/u;
export const PROTECTED = ['refs/heads/main', 'refs/heads/develop'];

if (mode === 'commit-msg') {
  const first = readFileSync(arg, 'utf8').split(/\r?\n/)[0].trim();
  if (/^(Merge|Revert) /.test(first) || first.startsWith('fixup!') || first.startsWith('squash!')) process.exit(0);
  if (!COMMIT_RE.test(first)) {
    fail(`Commit chưa đúng mẫu "<loại>(<phạm vi>): <mô tả> [<mã việc>]".
  Ví dụ: feat(store): ghi file tạm rồi đổi tên khi lưu .aipso [S2-02]
  Loại: feat, fix, docs, test, refactor, perf, chore. Xem CONTRIBUTING.md.`);
  }
} else if (mode === 'pre-push') {
  // stdin: <local ref> <local sha> <remote ref> <remote sha>
  const lines = readFileSync(0, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    const remoteRef = line.split(' ')[2];
    if (PROTECTED.includes(remoteRef) && process.env.AIPSO_ALLOW_PROTECTED_PUSH !== '1') {
      fail(`Không đẩy thẳng lên ${remoteRef.replace('refs/heads/', '')}. Tạo nhánh feat/<mã việc>-<mô-tả> rồi mở Pull Request vào develop.`);
    }
  }
  try {
    execFileSync(process.execPath, ['scripts/secret-scan.mjs', '.'], { stdio: 'inherit' });
  } catch {
    fail('Quét bí mật phát hiện vấn đề. Gỡ bí mật khỏi commit rồi đẩy lại.');
  }
}
