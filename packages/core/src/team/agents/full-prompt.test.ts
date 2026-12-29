import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cleanupTemp, tempDir } from '../runtime/temp-repo';
import { renderFullPrompt } from './full-prompt';

afterEach(cleanupTemp);

const khung = (files: Record<string, string>) => {
  const k = tempDir();
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(dirname(join(k, f)), { recursive: true });
    writeFileSync(join(k, f), text);
  }
  return k;
};

describe('PROMPT-DAY-DU.md (S2-128): một file đủ để dựng lại dự án', () => {
  it('gộp tài liệu, schema, seed, phiên bản, giao diện đã duyệt; bỏ ảnh nhúng, mở lại task, không lấy .env', () => {
    const k = khung({
      'PROMPT.md': '# Nhiệm vụ: Xây dựng hoàn chỉnh Nha Khoa\n\n...',
      'docs/REQUIREMENTS.md': 'R01 Đặt lịch khám\r\n',
      'docs/TASKS.md': '- [x] **T01 – Cài**',
      'backend/prisma/schema.prisma': 'model Slot { id Int @id }',
      'backend/prisma/seed-data.ts': 'export const slots = [1];',
      'frontend/package.json': '{"dependencies":{"react":"19.2.8"}}',
      'docs/mockups/trang-chu.html': '<img src="data:image/png;base64,AAAABBBB"><h1>Nụ cười</h1><script src="proto.js"></script>',
      '.env': 'DATABASE_URL=bi-mat',
    });
    const out = renderFullPrompt(k)!;
    expect(out).toMatch(/^# Dựng lại dự án: Nha Khoa/);
    for (const x of ['docs/REQUIREMENTS.md', 'R01 Đặt lịch khám', 'model Slot', 'export const slots', '"react":"19.2.8"', '<h1>Nụ cười</h1>']) expect(out).toContain(x);
    expect(out).toContain('- [ ] **T01');
    expect(out).not.toMatch(/AAAABBBB|proto\.js|bi-mat|\r/);
    expect(out).not.toContain('docs/API.md">');
    expect(renderFullPrompt(k)).toBe(out);
  });

  it('chưa có khung thì không sinh', () => {
    expect(renderFullPrompt(tempDir())).toBeNull();
  });
});
