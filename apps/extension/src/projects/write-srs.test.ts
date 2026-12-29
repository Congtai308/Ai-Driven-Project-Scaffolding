import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { saveSrs, writeSrs } from './write-srs';

const ai = { models: { spec: 'claude-sonnet-5-5' } } as never;
const provider = (text: string, seen: { system: string; user: string }[] = []) => () => ({
  name: 'mock',
  complete: async (r: { system: string; user: string }) => { seen.push(r); return { text, inputTokens: 1, outputTokens: 1 }; },
}) as never;
const SRS = `# SRS Đặt lịch\n\n## 1. Giới thiệu\n${'nội dung '.repeat(80)}`;

describe('AI viết SRS từ tên đề tài (S2-129)', () => {
  it('gửi prompt chuẩn + tên, mô tả, dặn không hỏi lại; bỏ khung ``` bọc ngoài', async () => {
    const seen: { system: string; user: string }[] = [];
    const out = await writeSrs(ai, { name: 'Đặt Lịch Spa', description: 'khách đặt giờ' }, 'PROMPT CHUẨN', provider(`\`\`\`markdown\n${SRS}\n\`\`\``, seen));
    expect(out).toBe(SRS.trim());
    expect(seen[0]!.system).toContain('PROMPT CHUẨN');
    expect(seen[0]!.user).toContain('Đặt Lịch Spa');
    expect(seen[0]!.user).toContain('khách đặt giờ');
    expect(seen[0]!.user).toContain('Không hỏi lại');
  });

  it('AI trả câu hỏi hay câu cụt thay vì SRS thì báo lỗi, không lưu', async () => {
    await expect(writeSrs(ai, { name: 'X spa', description: '' }, 'P', provider('1. Bạn muốn gì?'))).rejects.toThrow('chưa viết được SRS');
  });

  it('lưu SRS-<tên>.md trong thư mục dự án, không ghi đè file cũ', () => {
    const d = mkdtempSync(join(tmpdir(), 'srs-save-'));
    writeFileSync(join(d, 'SRS-dat-lich-spa.md'), 'cũ');
    const f = saveSrs(d, 'Đặt Lịch Spa!', 'mới');
    expect(f).toBe(join(d, 'SRS-dat-lich-spa-2.md'));
    expect(readFileSync(f, 'utf8')).toBe('mới\n');
    expect(readFileSync(join(d, 'SRS-dat-lich-spa.md'), 'utf8')).toBe('cũ');
  });
});
