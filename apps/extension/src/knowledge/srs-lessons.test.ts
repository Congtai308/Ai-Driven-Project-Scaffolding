import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LessonStore, lessonsFrom, withLessons } from './srs-lessons';

const dir = () => mkdtempSync(join(tmpdir(), 'srs-'));
const project = () => {
  const a = join(dir(), '.aipso');
  mkdirSync(join(a, 'spec'), { recursive: true });
  const issue = (kind: string, severity: string, owner: string, message: string) => ({ target: 'R04', kind, severity, owner, message, suggestion: '' });
  writeFileSync(join(a, 'spec', 'critic.json'), JSON.stringify({ data: { issues: [
    issue('missing', 'critical', 'spec', 'R04: không nêu khách chọn dịch vụ ở đâu.'),
    issue('unclear', 'minor', 'spec', 'chuyện nhỏ'),
    issue('contradiction', 'major', 'acceptance', 'AC do Agent tự thêm'),
  ] } }));
  writeFileSync(join(a, 'spec', 'proposal.json'), JSON.stringify({ data: { questions: [{ question: 'Tài khoản lễ tân tạo ở đâu?' }] } }));
  return a;
};

describe('bài học cho prompt viết SRS (S2-129)', () => {
  it('lấy lỗi nặng do thiếu, mâu thuẫn, mơ hồ của đặc tả; câu phải hỏi lại chỉ tính khi đầu vào là tài liệu', () => {
    expect(lessonsFrom(project(), true)).toEqual(['Thiếu: R04: không nêu khách chọn dịch vụ ở đâu.', 'Phải hỏi lại vì tài liệu chưa nói: Tài khoản lễ tân tạo ở đâu?']);
    expect(lessonsFrom(project(), false)).toEqual(['Thiếu: R04: không nêu khách chọn dịch vụ ở đâu.']);
    expect(lessonsFrom(join(dir(), '.aipso'), true)).toEqual([]);
  });

  it('gộp không trùng (khác mã vẫn là một), mới nhất đứng đầu, giữ tối đa 40', async () => {
    const s = new LessonStore(dir());
    await s.add(['Thiếu: R04: không nêu A.']);
    await s.add(['Thiếu: R09: không nêu A.', 'Thiếu: B']);
    expect(await s.list()).toEqual(['Thiếu: B', 'Thiếu: R09: không nêu A.']);
    await s.add(Array.from({ length: 50 }, (_, i) => `Lỗi số ${'x'.repeat(i + 1)}`));
    expect(await s.list()).toHaveLength(40);
  });

  it('nối vào cuối prompt; chưa có bài học thì giữ nguyên', () => {
    expect(withLessons('P', [])).toBe('P');
    expect(withLessons('P', ['Thiếu: A'])).toMatch(/^P\n\n# Lỗi thật[\s\S]*- Thiếu: A$/);
  });
});
