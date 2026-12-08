import type { NewProjectState } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { emptyDraft, renderNewProject, SAMPLE } from './new-project-view.js';

const H = 'claude-haiku-5-5';
const S = 'claude-sonnet-5-5';
const O = 'claude-opus-5-5';
const balanced = { extract: H, spec: S, domain: S, accept: S, critic: O, arch: O, design: S, ux: S, fix: S, build: S };
const state = (over: Partial<NewProjectState> = {}): NewProjectState => ({
  dir: 'D:\\projects\\quan-ca-phe', dirHasProject: false, docs: [], envMissing: [], limitOver: false,
  presets: { saving: balanced, balanced, strongest: balanced }, modelIds: [H, S, O, 'claude-fable-5-2'], preset: 'balanced', models: balanced, errors: {}, systems: [{ name: 'Bán hàng', features: 15, mine: false }, { name: 'Phòng khám nha khoa', features: 15, mine: true }], ...over,
});

describe('renderNewProject', () => {
  it('đủ các ô theo mockup: tên, thư mục, bắt đầu từ, mô tả, gói model, model từng Agent, phong cách, cách chạy, ngân sách, build luôn', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    for (const name of ['name', 'description', 'sourceKind', 'system', 'preset', 'uiStyle', 'autoUi', 'runMode', 'budgetTokens', 'budgetMinutes', 'workers', 'buildAfterScaffold']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('D:\\projects\\quan-ca-phe');
    // CSP của webview chặn style trong thẻ: màu mẫu phong cách đi qua class.
    expect(html).not.toContain('style=');
    expect(html).toContain('swatch sw-am-cung');
    expect(html.match(/<select name="model\./g)).toHaveLength(10);
    expect(html).toContain('data-action="m1.create"');
    expect(html).toContain('Đề xuất chức năng');
    expect(html).toContain('data-action="m1.sample"');
  });

  it('ngân sách để trống nghĩa là không giới hạn (không điền sẵn 800.000)', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    expect(html).toContain('name="budgetTokens" value=""');
    expect(html).toMatch(/Để trống = không giới hạn/);
    expect(html).not.toContain('800000');
  });

  it('giữ bản nháp khi vẽ lại; select chọn đúng model; chọn tài liệu hiện danh sách file', () => {
    const d = { ...emptyDraft(state()), name: 'Shop', sourceKind: 'docs' as const, models: { ...balanced, build: O } };
    const html = renderNewProject(state({ docs: ['D:\\docs\\SRS.docx'] }), d);
    expect(html).toContain('name="name" value="Shop"');
    expect(html).toMatch(/<select name="model\.build"[^>]*>[\s\S]*?<option value="claude-opus-5-5" selected>/);
    expect(html).toContain('SRS.docx');
    expect(html).toMatch(/value="docs" checked/);
  });

  it('lỗi hiện cạnh ô, ô có aria-invalid; thư mục đã có dự án thì báo mở dự án đó', () => {
    const html = renderNewProject(state({ errors: { name: 'Tên đề tài cần 2–80 ký tự' }, dirHasProject: true }), emptyDraft(state()));
    expect(html).toMatch(/name="name"[^>]*aria-invalid="true"/);
    expect(html).toContain('Tên đề tài cần 2–80 ký tự');
    expect(html).toMatch(/đã có dự án AIPSO/);
  });

  it('thiếu công tụ → cảnh báo kèm nút mở M9; hết hạn mức → cảnh báo không cho chạy', () => {
    const html = renderNewProject(state({ envMissing: ['Docker'], limitOver: true }), emptyDraft(state()));
    expect(html).toContain('Docker');
    expect(html).toContain('data-screen="M9"');
    expect(html).toMatch(/hết hạn mức tháng/);
  });

  it('Đội Agent là lưới thẻ: avatar, model trong thẻ, Agent tùy chọn có công tắc, Agent bắt buộc ghi Luôn chạy', () => {
    const d = { ...emptyDraft(state()), agents: { accept: true, critic: false, ux: true } };
    const html = renderNewProject(state(), d);
    expect(html.match(/<li class="agent-card/g)).toHaveLength(10);
    expect(html.match(/class="av av-28/g)?.length).toBeGreaterThanOrEqual(10);
    // Model nằm trong thẻ của đúng Agent.
    expect(html).toMatch(/<li class="agent-card[^"]*" data-agent="build">[\s\S]*?<select name="model\.build"/);
    // Công tắc có role switch, nhãn; Agent tắt có chữ "Đang tắt" và avatar mờ.
    expect(html).toMatch(/<input type="checkbox" role="switch" name="agent\.critic" aria-label="Bật Agent Phản biện">/);
    expect(html).toMatch(/data-agent="critic">[\s\S]*?av-28[^"]*off[\s\S]*?Đang tắt/);
    expect(html).toMatch(/name="agent\.ux" aria-label="Bật Agent UX\/UI" checked/);
    expect(html).toMatch(/data-agent="spec">[\s\S]*?Luôn chạy/);
    for (const g of ['Phân tích', 'Thiết kế', 'Dựng và build']) expect(html).toContain(`<h3>${g}</h3>`);
    // Không còn khối model rời và khối chip riêng.
    expect(html).not.toContain('class="models"');
    expect(html).not.toContain('team-pick');
  });

  it('ô Skill muốn thêm cạnh mô tả, có chip gợi ý nhanh; giữ nội dung đã gõ', () => {
    const html = renderNewProject(state(), { ...emptyDraft(state()), skillWishes: 'Tối ưu <DB>' });
    expect(html).toMatch(/<textarea name="skillWishes"[^>]*>Tối ưu &lt;DB&gt;<\/textarea>/);
    expect(html).toContain('data-action="m1.wish" data-wish="Bảo mật"');
    expect(html).toContain('skills.sh');
  });

  it('đề mẫu có tên và mô tả hợp lệ', () => {
    expect(SAMPLE.name.length).toBeGreaterThanOrEqual(2);
    expect(SAMPLE.description.length).toBeGreaterThanOrEqual(10);
  });
});
