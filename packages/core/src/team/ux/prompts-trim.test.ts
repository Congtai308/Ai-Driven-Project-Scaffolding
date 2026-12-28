import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { uxSystem } from './prompts';

const skillsDir = join(dirname(fileURLToPath(import.meta.url)), '../../../../../apps/extension/skills');
const of = (step: Parameters<typeof uxSystem>[0], kind: 'app' | 'page' = 'page') => uxSystem(step, { skillsDir, kind, projectName: 'x', kb: '' });

describe('hướng dẫn vẽ gọn (S2-114)', () => {
  it('lượt vẽ bỏ các mục chỉ dùng được khi có công cụ, giữ phần thiết kế', () => {
    const s = of('page');
    for (const gone of ['### 3. Draw the direction', '### 7. Gate', '### 8. Look', '### 10. Report', '## 3. Real pictures from the open collections', '## 11. Video']) expect(s, gone).not.toContain(`\n${gone}`);
    for (const kept of ['### 4. Find the idea', '### 5. Write the words', '### 6. Build it, still', '### 9. Move', '## 4. The dealt photographs', '## 8. Drawing the subject']) expect(s, kept).toContain(kept);
  });

  it('lượt vẽ nhắc tiêu đề mạnh và hình minh họa sản phẩm sống động', () => {
    for (const kind of ['page', 'app'] as const) expect(of('page', kind)).toContain('TIÊU ĐỀ VÀ HÌNH SẢN PHẨM');
    expect(of('fix')).not.toContain('TIÊU ĐỀ VÀ HÌNH SẢN PHẨM');
  });

  it('lượt sửa theo yêu cầu vẫn nhận nguyên văn skill', () => {
    expect(of('revise')).toContain('### 7. Gate');
  });
});
