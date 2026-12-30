import type { NewProjectState } from '@aipco/contracts';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { setMediaBase } from './art.js';
import { emptyDraft, estimate, renderNewProject, SAMPLE } from './new-project-view.js';

const H = 'claude-haiku-5-5';
const S = 'claude-sonnet-5-5';
const O = 'claude-opus-5-5';
const balanced = { extract: H, spec: S, domain: S, accept: S, critic: O, arch: O, design: S, ux: S, test: S, fix: S, build: S };
const state = (over: Partial<NewProjectState> = {}): NewProjectState => ({
  dir: 'D:\\projects\\quan-ca-phe', dirHasProject: false, docs: [], envMissing: [], limitOver: false,
  presets: { saving: balanced, balanced, strongest: balanced }, modelIds: [H, S, O, 'claude-fable-5-2'], preset: 'balanced', models: balanced, errors: {}, systems: [{ name: 'Bán hàng', features: 15, mine: false }, { name: 'Phòng khám nha khoa', features: 15, mine: true }], ...over,
});

describe('renderNewProject', () => {
  it('đủ các ô theo mockup: tên, thư mục, bắt đầu từ, mô tả, gói model, model từng Agent, phong cách, cách chạy, ngân sách, build luôn', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    for (const name of ['name', 'description', 'sourceKind', 'system', 'preset', 'uiStyle', 'autoUi', 'runMode', 'budgetTokens', 'budgetMinutes', 'workers', 'buildAfterScaffold', 'compareUi', 'uiPagesAll', 'ui3d']) {
      expect(html).toContain(`name="${name}"`);
    }
    expect(html).toContain('D:\\projects\\quan-ca-phe');
    // So web với mockup sau build (S2-81): mặc định bật.
    expect(html).toMatch(/name="compareUi"[^>]*checked/);
    // Vẽ đủ mọi trang (S2-82): mặc định bật.
    expect(html).toMatch(/name="uiPagesAll"[^>]*checked/);
    // CSP của webview chặn style trong thẻ: màu mẫu phong cách đi qua class.
    expect(html).not.toContain('style=');
    expect(html).toContain('ws ws-san');
    expect(html.match(/<select name="model\./g)).toHaveLength(11);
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
    const d = { ...emptyDraft(state()), agents: { accept: true, critic: false, ux: true, test: false } };
    const html = renderNewProject(state(), d);
    expect(html.match(/<li class="agent-card/g)).toHaveLength(11);
    expect(html.match(/class="av av-28/g)?.length).toBeGreaterThanOrEqual(10);
    // Model nằm trong thẻ của đúng Agent.
    expect(html).toMatch(/<li class="agent-card[^"]*" data-agent="build">[\s\S]*?<select name="model\.build"/);
    // Công tắc có role switch, nhãn; Agent tắt có chữ "Đang tắt" và avatar mờ.
    expect(html).toMatch(/<input type="checkbox" role="switch" name="agent\.critic" aria-label="Bật Agent Phản biện">/);
    expect(html).toMatch(/data-agent="critic">[\s\S]*?av-28[^"]*off[\s\S]*?Đang tắt/);
    expect(html).toMatch(/name="agent\.ux" aria-label="Bật Agent UX\/UI" checked/);
    expect(html).toMatch(/data-agent="spec">[\s\S]*?Luôn chạy/);
    for (const [g, n] of [['Phân tích', 5], ['Thiết kế', 3], ['Dựng và build', 3]]) expect(html).toContain(`<h3>${g}<span>${n}</span></h3>`);
    // Không còn khối model rời và khối chip riêng.
    expect(html).not.toContain('class="models"');
    expect(html).not.toContain('team-pick');
  });

  it('skill thêm cho khung: thẻ đã chọn cùng một hàng trong ô (biểu tượng, tên, nút bỏ), thẻ vẽ sẵn đánh dấu đã thêm, giải thích trong i', () => {
    const html = renderNewProject(state(), { ...emptyDraft(state()), skillWishes: 'Bảo mật\nTối ưu <DB>' });
    const box = /<div class="sk-box">([\s\S]*?)<\/div>/.exec(html)![1]!;
    expect(box.match(/class="sk-tag"/g)).toHaveLength(2);
    expect(box).toContain('data-skill-del="Tối ưu &lt;DB&gt;" aria-label="Bỏ skill Tối ưu &lt;DB&gt;"');
    expect(box).toContain('data-skill-input');
    expect(html).toMatch(/data-skill-add="Bảo mật" aria-pressed="true">[\s\S]*?Đã thêm/);
    expect(html).toMatch(/data-skill-add="Kiểm thử e2e" aria-pressed="false">/);
    expect(html.match(/class="sk-card/g)).toHaveLength(8);
    expect(html).toMatch(/class="info"[^>]*title="[^"]*skills.sh/);
  });

  it('phong cách web: 6 thẻ hình thu nhỏ theo bố cục và 12 bộ màu kèm màu riêng (S2-131)', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    for (const id of ['san', 'cong-nghe', 'ke-chuyen', 'tap-chi', 'brutal', 'kinh']) expect(html).toContain(`class="ws ws-${id}"`);
    expect(html).toMatch(/<label class="style-card on"[^>]*><input type="radio" name="webStyle" value="san" checked>/);
    expect(html.match(/name="webPalette"/g)).toHaveLength(14);
    expect(html).toMatch(/name="webPalette" value="" checked/);
    expect(html).toContain('name="uiStyle" value="ban-hang"');
    const own = renderNewProject(state(), { ...emptyDraft(state()), webStyle: 'tap-chi', webPalette: '#112233,#ffcc00' });
    expect(own).toMatch(/name="webPalette" value="custom" checked/);
    expect(own).toContain('name="webC1" value="#112233"');
    expect(own).not.toContain('style=');
  });

  it('mức hỏi: Cơ bản (mặc định) và Nâng cao, có mô tả', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    expect(html).toMatch(/name="askLevel" value="basic" checked/);
    expect(html).toContain('Tối đa 5 câu, đúng phạm vi tài liệu');
    expect(html).toMatch(/name="askLevel" value="advanced">[\s\S]*10 khía cạnh/);
  });

  describe('thẻ gói model có rồng', () => {
    afterEach(() => setMediaBase(null));
    it('có data-media: mỗi gói một ảnh rồng, biệt danh, gói đang chọn có lớp on', () => {
      setMediaBase('vscode-webview://x/media/');
      const html = renderNewProject(state(), emptyDraft(state()));
      for (const m of ['haiku', 'sonnet', 'opus']) expect(html).toContain(`src="vscode-webview://x/media/dragons/${m}.webp"`);
      for (const n of ['Rồng ngố', 'Rồng điềm tĩnh', 'Rồng chúa']) expect(html).toContain(n);
      expect(html).toMatch(/class="drg-card b on"[^>]*><input type="radio" name="preset" value="balanced" checked>/);
      expect(html).toContain('role="radiogroup"');
    });
    it('không có data-media: không chèn ảnh, vẫn đủ ba lựa chọn', () => {
      const html = renderNewProject(state(), emptyDraft(state()));
      expect(html).not.toContain('dragons/');
      expect(html.match(/name="preset"/g)).toHaveLength(3);
    });
  });

  it('đề mẫu có tên và mô tả hợp lệ', () => {
    expect(SAMPLE.name.length).toBeGreaterThanOrEqual(2);
    expect(SAMPLE.description.length).toBeGreaterThanOrEqual(10);
  });
});

describe('M1 bản 4: 3 loại Agent và tóm tắt', () => {
  it('chú thích 3 loại, điều kiện chạy, thẻ tự chọn có lớp opt, dòng Agent chạy bằng code', () => {
    const html = renderNewProject(state(), { ...emptyDraft(state()), agents: { accept: true, critic: false, ux: true, test: false } });
    expect(html).toMatch(/class="agent-legend"[\s\S]*?Luôn chạy <b>7<\/b>[\s\S]*?Tự chọn thêm <b>2\/4<\/b>/);
    expect(html).not.toContain('không tốn token');
    expect(html).not.toContain('Không cần liệt kê chức năng');
    expect(html).toMatch(/data-agent="extract">[\s\S]*?Khi có tài liệu/);
    expect(html).toMatch(/data-agent="fix">[\s\S]*?Khi G3 trượt/);
    expect(html).toMatch(/data-agent="build">[\s\S]*?Khi bạn bấm/);
    expect(html).toMatch(/<li class="agent-card opt" data-agent="accept">[\s\S]*?Tự chọn/);
    expect(html).toContain('<li class="agent-card opt off" data-agent="critic">');
    expect(html).toMatch(/class="code-agents"[\s\S]*?Agent tổng · Scaffold · Validator/);
    const none = renderNewProject(state(), { ...emptyDraft(state()), agents: { accept: false, critic: false, ux: false, test: false } });
    expect(none).toContain('Tự chọn thêm <b>0/4</b>');
  });
  it('tóm tắt: số Agent AI đang bật, skill đã chọn (thoát HTML) hoặc Chưa chọn', () => {
    const none = renderNewProject(state(), { ...emptyDraft(state()), agents: { accept: false, critic: false, ux: false, test: false } });
    expect(none).toMatch(/class="sum-team"[\s\S]*?7 \/ 11 Agent AI/);
    expect(none).toMatch(/data-sum-skills[\s\S]*?Chưa chọn/);
    const some = renderNewProject(state(), { ...emptyDraft(state()), skillWishes: 'Bảo mật\n<b>x' });
    expect(some).toMatch(/data-sum-skills[\s\S]*?Bảo mật · &lt;b&gt;x/);
    expect(some).toMatch(/class="sum-team"[\s\S]*?10 \/ 11 Agent AI/);
  });
});

describe('M1 giống bản vẽ v4', () => {
  it('3 thẻ đánh số, tiêu đề riêng có Dùng đề mẫu, nguồn là thanh phân đoạn, model hiện tên ngắn nhưng gửi ID đầy đủ', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    expect(html).toMatch(/<header class="hd4"><h1>Dự án mới<\/h1><button type="button" data-action="m1.sample">/);
    for (const [n, t] of [['1', 'Đề tài'], ['2', 'Đội Agent và model'], ['3', 'Cách chạy']]) expect(html).toContain(`<span class="n">${n}</span>${t}`);
    expect(html).toMatch(/class="seg4" role="radiogroup" aria-label="Bắt đầu từ"><label class=""><input type="radio" name="sourceKind" value="docs">[\s\S]*?<label class="on"><input type="radio" name="sourceKind" value="knowledge" checked>/);
    expect(html).toContain('<option value="claude-haiku-5-5" selected>haiku-5-5</option>');
    expect(html).toMatch(/data-agent="domain">[\s\S]*?<b[^>]*>Nghiệp vụ<\/b>/);
    expect(html).toContain('Đề xuất chức năng <kbd>Ctrl ⏎</kbd>');
  });
  it('worker là ô số có nút −/+ (tắt nút ở biên 1 và 6); ngân sách hai ô cạnh nhau', () => {
    const one = renderNewProject(state(), { ...emptyDraft(state()), workers: '1' });
    expect(one).toMatch(/data-step="-1" aria-label="Bớt worker" disabled>/);
    expect(one).toContain('name="workers" min="1" max="6" value="1"');
    const six = renderNewProject(state(), { ...emptyDraft(state()), workers: '9' });
    expect(six).toContain('value="6"');
    expect(six).toMatch(/data-step="1" aria-label="Thêm worker" disabled>/);
  });
  it('ước lượng đổi theo Agent bật, tài liệu và build luôn; tắt UX/UI thì giảm đúng phần UX/UI', () => {
    const base = emptyDraft(state());
    const full = estimate(base);
    const noUx = estimate({ ...base, agents: { ...base.agents, ux: false } });
    expect(full.minutes - noUx.minutes).toBe(full.uxMinutes);
    expect(full.tokens - noUx.tokens).toBe(full.uxTokens);
    expect(estimate({ ...base, sourceKind: 'docs' }).tokens).toBeGreaterThan(full.tokens);
    expect(estimate({ ...base, buildAfterScaffold: true }).minutes).toBeGreaterThan(full.minutes);
    const html = renderNewProject(state(), base);
    expect(html).toContain(`~${full.minutes}<small>phút</small>`);
    expect(html).toMatch(/tắt UX\/UI: −\d+ phút/);
    expect(renderNewProject(state(), { ...base, agents: { ...base.agents, ux: false } })).toContain('Tắt UX/UI: khung dùng phong cách đã chọn, bỏ bước duyệt M11.');
  });
  it('mục Máy: chấm vàng khi thiếu Docker', () => {
    const html = renderNewProject(state({ envMissing: ['Docker'] }), emptyDraft(state()));
    expect(html).toMatch(/dot warn[^>]*><\/i>Docker chưa chạy/);
    expect(html).toMatch(/dot pos[^>]*><\/i>Claude Code · đã đăng nhập/);
  });
});

describe('M1 Cách chạy đỡ trống', () => {
  it('mỗi dòng có icon, tên, câu giải thích theo từng lựa chọn; ngân sách có nhãn đơn vị, để trống là không giới hạn', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    expect(html.match(/class="lt4"/g)).toHaveLength(5);
    for (const k of ['auto', 'review', 'basic', 'advanced', 'san', 'cong-nghe', 'ke-chuyen', 'tap-chi', 'brutal', 'kinh']) expect(html).toContain(`class="d4 d-${k}"`);
    expect(html).toMatch(/name="budgetTokens" value="" inputmode="numeric" placeholder="Không giới hạn"><span class="u">token<\/span>/);
    expect(html).toMatch(/name="budgetMinutes"[^>]*><span class="u">phút<\/span>/);
  });
});

describe('icon pixel-art của Cách chạy', () => {
  afterEach(() => setMediaBase(null));
  it('có data-media: 5 dòng dùng ảnh media/run; không có thì icon SVG', () => {
    setMediaBase('vscode-webview://x/media/');
    const html = renderNewProject(state(), emptyDraft(state()));
    for (const k of ['review', 'questions', 'web-style', 'workers', 'budget']) expect(html).toContain(`src="vscode-webview://x/media/run/${k}.webp"`);
    setMediaBase(null);
    expect(renderNewProject(state(), emptyDraft(state()))).not.toContain('media/run/');
  });
});

describe('mức test trong thẻ Agent test (S2-119)', () => {
  it('ba công tắc nằm trong thẻ test, chỉ xổ ra khi Agent test bật (CSS)', () => {
    const html = renderNewProject(state(), emptyDraft(state()));
    const card = html.slice(html.indexOf('data-agent="test"'));
    const inside = card.slice(0, card.indexOf('</li>'));
    for (const n of ['testSecurity', 'testEdge', 'testUi']) {
      expect(inside).toContain(`name="${n}"`);
      expect(html.split(`name="${n}"`)).toHaveLength(2);
    }
    const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
    expect(css).toContain('.agent-card:has(input[name="agent.test"]:checked) .ac-levels { display: flex; }');
  });
});

describe('thẻ "Theo SRS" (S2-134)', () => {
  it('là thẻ thứ 7; chọn nó thì báo màu tìm thấy trong tài liệu, không tìm thấy thì nói rõ', () => {
    const d = { ...emptyDraft(state()), sourceKind: 'docs' as const, webStyle: 'srs' };
    const found = renderNewProject({ ...state(), srsColors: ['#f5f6f8', '#1550ff'] }, d);
    expect(found).toMatch(/<input type="radio" name="webStyle" value="srs" checked>/);
    expect(found).toContain('fill="#1550ff"');
    expect(found).toContain('Đã đọc bảng màu');
    expect(renderNewProject(state(), d)).toContain('chưa có bảng màu');
    expect(renderNewProject({ ...state(), errors: { webStyle: 'Lỗi thử' } }, d)).toContain('Lỗi thử');
  });
});

describe('mockup mẫu (S2-139)', () => {
  it('có nút chọn; chọn rồi thì ghi tên file và cho bỏ; chưa chọn thì không có nút bỏ', () => {
    const none = renderNewProject(state(), emptyDraft(state()));
    expect(none).toContain('data-action="m1.pickMockup"');
    expect(none).not.toContain('data-action="m1.clearMockup"');
    const picked = renderNewProject(state({ mockup: 'D:\\thiet-ke\\mau\\index.html' }), emptyDraft(state()));
    expect(picked).toContain('mau/index.html');
    expect(picked).toContain('data-action="m1.clearMockup"');
  });
});
