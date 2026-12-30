import { MODEL_PRESETS } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { formFromDraft } from './draft.js';

const draft = (over: Record<string, unknown> = {}) => ({
  name: '  Quán Cà Phê Online ', description: 'Website cho quán cà phê: khách xem menu, đặt món.', sourceKind: 'knowledge', system: 'Bán hàng đồ uống',
  uiStyle: 'am-cung', autoUi: false, runMode: 'auto', budgetTokens: '', budgetMinutes: '90', workers: '3', buildAfterScaffold: true,
  preset: 'balanced', models: { ...MODEL_PRESETS.balanced, build: 'claude-opus-5-5' }, ...over,
});

describe('formFromDraft', () => {
  it('đổi chuỗi số thành số, ô trống thành null (không giới hạn), cắt khoảng trắng, chỉ giữ model khác gói', () => {
    const r = formFromDraft(draft(), 'D:/p', []);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.form.topic.name).toBe('Quán Cà Phê Online');
    expect(r.form.run).toEqual({ runMode: 'auto', budgetTokens: null, budgetMinutes: 90, workers: 3, buildAfterScaffold: true, compareUi: true, agents: { accept: true, critic: true, ux: true, test: false }, acceptance: false, askLevel: 'basic', testLevels: ['security'] });
    expect(r.form.models).toEqual({ build: 'claude-opus-5-5' });
    expect(r.form.source).toEqual({ kind: 'knowledge', system: 'Bán hàng đồ uống' });
  });

  it('ô Skill muốn thêm: mỗi dòng một ý, bỏ trống và trùng; không có ý thì không ghi vào topic', () => {
    const r = formFromDraft(draft({ skillWishes: 'Tối ưu DB\r\n\n  Tối ưu DB \nKiểm thử e2e\nx' }), 'D:/p', []);
    expect(r.ok && r.form.topic.skillWishes).toEqual(['Tối ưu DB', 'Kiểm thử e2e']);
    const none = formFromDraft(draft({ skillWishes: '  ' }), 'D:/p', []);
    expect(none.ok && 'skillWishes' in none.form.topic).toBe(false);
  });

  it('hiệu ứng 3D chỉ có khi tick (S2-116)', () => {
    expect(JSON.stringify(formFromDraft(draft({ ui3d: true }), 'D:/p', []))).toContain('"ui3d":true');
    expect(JSON.stringify(formFromDraft(draft(), 'D:/p', []))).not.toContain('ui3d');
  });

  it('vẽ đủ trang (mặc định) không ghi vào topic; tắt thì uiPages "main" (S2-82)', () => {
    const all = formFromDraft(draft(), 'D:/p', []);
    expect(all.ok && 'uiPages' in all.form.topic).toBe(false);
    const main = formFromDraft(draft({ uiPagesAll: false }), 'D:/p', []);
    expect(main.ok && main.form.topic.uiPages).toBe('main');
  });

  it('mức hỏi: advanced giữ nguyên, giá trị khác hoặc thiếu là basic', () => {
    const adv = formFromDraft(draft({ askLevel: 'advanced' }), 'D:/p', []);
    expect(adv.ok && adv.form.run.askLevel).toBe('advanced');
    const r = formFromDraft(draft({ askLevel: 'lạ' }), 'D:/p', []);
    expect(r.ok && r.form.run.askLevel).toBe('basic');
  });

  it('ô tick Agent ở M1: bỏ tick thì tắt, thiếu thì bật', () => {
    const r = formFromDraft(draft({ agents: { accept: false, critic: true } }), 'D:/p', []);
    expect(r.ok && r.form.run.agents).toEqual({ accept: false, critic: true, ux: true, test: false });
    expect(r.ok && r.form.run.acceptance).toBe(false);
    const on = formFromDraft(draft({ agents: { test: true } }), 'D:/p', []);
    // S2-136: thẻ Agent Test là công tắc test nghiệm thu; bật thì có, tắt thì không sinh không chạy.
    expect(on.ok && on.form.run.acceptance).toBe(true);
    expect(on.ok && on.form.run.agents.test).toBe(true);
  });

  it('nguồn tài liệu dùng đường dẫn extension giữ (từ hộp thoại), không lấy từ webview', () => {
    const r = formFromDraft(draft({ sourceKind: 'docs', paths: ['C:/Windows/win.ini'] }), 'D:/p', ['D:/docs/SRS.docx']);
    expect(r.ok && r.form.source).toEqual({ kind: 'docs', paths: ['D:/docs/SRS.docx'] });
  });

  it('lỗi gắn theo ô: tên quá ngắn, mô tả quá ngắn, chưa chọn thư mục, chưa chọn tài liệu, model lạ', () => {
    const r = formFromDraft(draft({ name: 'Q', description: 'ngắn', sourceKind: 'docs', models: { ...MODEL_PRESETS.balanced, spec: 'gpt-x' } }), null, []);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(['description', 'dir', 'docs', 'models.spec', 'name']);
    expect(r.errors.name).toMatch(/2/);
  });

  it('ngân sách âm hoặc chữ → lỗi ở ô ngân sách', () => {
    const r = formFromDraft(draft({ budgetTokens: '-5', budgetMinutes: 'abc' }), 'D:/p', []);
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(['budgetMinutes', 'budgetTokens']);
  });
});

describe('tên đề tài có ký tự đặc biệt (chặn từ đầu vào M1)', () => {
  it('lỗi hiện ngay ô tên, nêu ký tự được phép', async () => {
    const { PROJECT_NAME_RULE } = await import('@aipco/contracts');
    const r = formFromDraft(draft({ name: 'Quán <Cà phê> & "Mộc"' }), 'D:/du-an', []);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.name).toBe(PROJECT_NAME_RULE);
  });
});

describe('mức test ở M1 (S2-109)', () => {
  it('ba công tắc thành testLevels; không tick gì thì chỉ cơ bản', () => {
    const levels = (o: Record<string, unknown>) => {
      const r = formFromDraft(draft(o), 'D:/p', []);
      return r.ok ? r.form.run.testLevels : null;
    };
    expect(levels({ testEdge: true, testUi: true, testSecurity: true })).toEqual(['edge', 'ui', 'security']);
    expect(levels({ testSecurity: false })).toEqual([]);
  });
});

describe('phong cách web và bộ màu (S2-131)', () => {
  it('chọn phong cách thì lưu vào đề tài và suy ra phong cách khung; không chọn thì đề tài như cũ', () => {
    const r = JSON.stringify(formFromDraft(draft({ webStyle: 'cong-nghe', webPalette: 'neon-dem' }), 'D:/p', []));
    expect(r).toContain('"webStyle":"cong-nghe"');
    expect(r).toContain('"webPalette":"neon-dem"');
    expect(r).toContain('"uiStyle":"toi-gian"');
    expect(JSON.stringify(formFromDraft(draft(), 'D:/p', []))).not.toContain('webStyle');
    expect(JSON.stringify(formFromDraft(draft({ webStyle: '', webPalette: 'neon-dem' }), 'D:/p', []))).not.toContain('webPalette');
  });
});

describe('theo giao diện trong SRS (S2-134)', () => {
  const srs = (over: Record<string, unknown> = {}) => formFromDraft(draft({ webStyle: 'srs', webPalette: 'neon-dem', sourceKind: 'docs', ...over }), 'D:/p', ['D:/p/SRS.md']);

  it('lưu webStyle "srs", giữ phong cách khung đang chọn, bỏ bộ màu', () => {
    const r = srs();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.form.topic).toMatchObject({ webStyle: 'srs', uiStyle: 'am-cung' });
    expect(JSON.stringify(r)).not.toContain('webPalette');
  });

  it('cần tài liệu và Agent UX/UI bật', () => {
    const none = srs({ sourceKind: 'knowledge' });
    expect(none.ok ? '' : none.errors.webStyle).toContain('Tài liệu');
    const off = srs({ agents: { ux: false } });
    expect(off.ok ? '' : off.errors.webStyle).toContain('UX/UI');
  });
});

describe('mockup mẫu (S2-139)', () => {
  it('có chọn thì vào form; tắt Agent UX/UI thì báo lỗi; không chọn thì form không có khóa này', () => {
    const ok = formFromDraft(draft(), 'D:/p', [], 'D:/mau/index.html');
    expect(ok.ok && ok.form.mockup).toBe('D:/mau/index.html');
    const off = formFromDraft(draft({ agents: { accept: true, critic: true, ux: false, test: false } }), 'D:/p', [], 'D:/mau/index.html');
    expect(!off.ok && off.errors.mockup).toContain('Agent UX/UI');
    const none = formFromDraft(draft(), 'D:/p', []);
    expect(none.ok && 'mockup' in none.form).toBe(false);
  });
});
