import { describe, expect, it } from 'vitest';
import { crCode, crSection, keepCrSections, upsertCrSection } from './tasks-md';

const md = '# Task\n\n- [x] **T04 – Module orders**\n  - Đạt khi: x\n';

describe('TASKS.md: mục yêu cầu bổ sung (A3)', () => {
  it('mã dòng: CR01-S cho file chung, CR01-<module> cho module', () => {
    expect(crCode('CR-01', null)).toBe('CR01-S');
    expect(crCode('CR-12', 'orders')).toBe('CR12-orders');
  });

  it('mục có nội dung yêu cầu và mỗi phiên một dòng chưa tick; ghi lại thì thay đúng mục, không nhân đôi', () => {
    const s = crSection({ id: 'CR-01', text: 'Thêm bình luận' }, [{ code: 'CR01-S', title: 'File dùng chung' }, { code: 'CR01-orders', title: 'Module orders' }]);
    expect(s).toContain('## Yêu cầu bổ sung CR-01');
    expect(s).toContain('> Thêm bình luận');
    expect(s).toContain('- [ ] **CR01-orders – Module orders**');
    const once = upsertCrSection(md, 'CR-01', s);
    expect(upsertCrSection(once, 'CR-01', s)).toBe(once);
    expect(once.startsWith(md.trimEnd())).toBe(true);
  });

  it('vá khung: bản TASKS.md mới giữ các mục yêu cầu bổ sung của bản hiện tại (kể cả tick)', () => {
    const cur = upsertCrSection(md, 'CR-01', crSection({ id: 'CR-01', text: 'x' }, [{ code: 'CR01-S', title: 'File dùng chung' }])).replace('- [ ] **CR01-S', '- [x] **CR01-S');
    const next = keepCrSections('# Task mới\n', cur);
    expect(next).toContain('# Task mới');
    expect(next).toContain('- [x] **CR01-S – File dùng chung**');
  });
});
