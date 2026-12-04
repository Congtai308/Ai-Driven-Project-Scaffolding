import { describe, expect, it } from 'vitest';
import { Approvals, ARTIFACT_PATHS, ProjectView, UiBrief, UiDirections, UiDoc, NewProjectForm, PROJECT_NAME_RULE } from '../index';

const form = (name: string) => ({
  topic: { name, description: 'Website đặt đồ uống mang đi cho quán', uiStyle: 'am-cung', autoUi: false },
  source: { kind: 'knowledge', system: 'Bán hàng' },
  dir: 'D:/du-an',
  run: { runMode: 'auto', budgetTokens: null, budgetMinutes: null, workers: 2, buildAfterScaffold: false },
  preset: 'balanced',
  models: {},
});

describe('tên dự án ở form M1 (chặn ký tự đặc biệt từ đầu vào)', () => {
  it.each(['Quán cà phê Mộc', 'Nhà sách Phương Nam (cơ sở 2)', 'Trung tâm Anh ngữ A.C.E', "Tiệm bánh Bà Tư - Q.3, Huế"])('nhận "%s"', (n) => {
    const r = NewProjectForm.safeParse(form(n));
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
  it.each(['Quán <Cà phê>', 'A & B', '"Mộc"', 'X', 'a'.repeat(81), 'Cà phê/Trà', 'Shop#1'])('từ chối "%s"', (n) => {
    const r = NewProjectForm.safeParse(form(n));
    expect(r.success).toBe(false);
  });
  it('thông báo lỗi tiếng Việt nêu ký tự được phép', () => {
    const r = NewProjectForm.safeParse(form('Quán <Cà phê>'));
    expect(r.error?.issues[0]?.message).toBe(PROJECT_NAME_RULE);
    expect(PROJECT_NAME_RULE).toMatch(/chữ.*số.*khoảng trắng/);
  });
});

const brief = {
  projectName: 'Quán cà phê Mộc', systemType: 'Bán hàng', uiStyle: 'am-cung',
  roles: [{ code: 'ROLE-CUSTOMER', name: 'Khách', kind: 'customer' }],
  pages: [{ id: 'dat-mon', name: 'Đặt món', role: 'ROLE-CUSTOMER', purpose: 'Chọn món và hẹn giờ lấy', requirements: ['R02'], fields: ['ENT-ORDER.status'] }],
  sample: { 'ENT-ORDER': { status: 'Chờ pha' } },
};
const direction = { id: 'achromatic-ledger', name: 'Sổ cái trung tính', idea: 'Dải giờ lấy là nhân vật chính', seed: 1834476619, kind: 'app', tokens: { colors: { ground: '#f4f3f1', text: '#0a0a0a', accent: '#1d5fbf' }, font: 'Geist', radius: 8, gap: 12 } };
const check = { shots: [{ w: 1440, path: 'shots/a/dat-mon-1440.jpg' }], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [] };
const page = { id: 'dat-mon', direction: 'achromatic-ledger', html: 'mockups/achromatic-ledger/dat-mon.html', check, rounds: 1, notes: '' };

describe('kiểu dữ liệu Agent UX/UI', () => {
  it('UiBrief tối đa 6 trang', () => {
    expect(UiBrief.safeParse(brief).success).toBe(true);
    expect(UiBrief.safeParse({ ...brief, pages: Array.from({ length: 7 }, (_, i) => ({ ...brief.pages[0], id: `p${i}` })) }).success).toBe(false);
  });
  it('UiDirections 1–3 hướng, hướng đề xuất phải thuộc danh sách', () => {
    const ok = { directions: [direction], recommended: 'achromatic-ledger', reason: 'Quán bán mang đi, khách cần thấy giờ lấy', pages: [page] };
    expect(UiDirections.safeParse(ok).success).toBe(true);
    expect(UiDirections.safeParse({ ...ok, recommended: 'khac' }).success).toBe(false);
    expect(UiDirections.safeParse({ ...ok, directions: [1, 2, 3, 4].map((i) => ({ ...direction, id: `d${i}` })) }).success).toBe(false);
  });
  it('UiDoc: hướng đã chọn phải thuộc danh sách', () => {
    const doc = { directions: [direction], recommended: 'achromatic-ledger', reason: 'x', chosen: 'achromatic-ledger', pages: [page] };
    expect(UiDoc.safeParse(doc).success).toBe(true);
    expect(UiDoc.safeParse({ ...doc, chosen: 'khac' }).success).toBe(false);
    expect(UiDoc.safeParse({ ...doc, chosen: null }).success).toBe(true);
  });
  it('đường dẫn artifact, điểm duyệt giao diện; ProjectView cũ không có ui vẫn đọc được', () => {
    expect(ARTIFACT_PATHS).toMatchObject({ uiBrief: 'design/ui/brief.json', uiDirection: 'design/ui/directions.json', uiApproval: 'design/ui/approval.json', ui: 'design/ui/ui.json' });
    expect(Approvals.parse({ ui: { hash: 'h', approvedAt: '2026-12-05T00:00:00.000Z' } }).ui?.hash).toBe('h');
    const view = { dir: 'D:/x', name: 'x', runMode: 'auto', proposal: null, confirmed: null, answers: null, review: null, architecture: null, designHash: null, designApproved: false, scaffold: null };
    expect(ProjectView.safeParse(view).success).toBe(true);
  });
});
