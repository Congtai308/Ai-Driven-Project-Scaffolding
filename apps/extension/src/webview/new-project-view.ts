import { WEB_PALETTES, WEB_STYLES } from '@aipco/contracts';
// Màn M1 (Dự án mới, UC-04) theo mockup docs/mockups/extension/M1.png. Chỉ import kiểu để webview không phải gộp zod.
import type { LlmAgent, ModelPreset, NewProjectState } from '@aipco/contracts';
import { avatar, icon, mediaUrl } from './art.js';
import { renderSkillPicker } from './skill-art.js';
import { AGENT_NAME, esc } from './team-view.js';

export interface NewProjectDraft {
  name: string;
  description: string;
  sourceKind: 'docs' | 'knowledge';
  system: string;
  uiStyle: 'ban-hang' | 'doanh-nghiep' | 'am-cung' | 'toi-gian';
  /** Phong cách web và bộ màu (S2-131). Bộ màu '' = theo phong cách; "#chính,#nhấn" = màu riêng. */
  webStyle?: string;
  webPalette?: string;
  autoUi: boolean;
  ui3d: boolean;
  /** Agent UX/UI vẽ đủ mọi trang (S2-82); tắt thì chỉ trang chính. */
  uiPagesAll: boolean;
  runMode: 'auto' | 'review';
  /** Mức hỏi của Spec (S2-26). */
  askLevel: 'basic' | 'advanced';
  /** Mức test thêm ngoài cơ bản và phi chức năng (S2-109). */
  testEdge: boolean;
  testUi: boolean;
  testSecurity: boolean;
  budgetTokens: string;
  budgetMinutes: string;
  workers: string;
  buildAfterScaffold: boolean;
  /** So web với mockup sau build (S2-81), mặc định bật. */
  compareUi: boolean;
  /** Skill muốn thêm cho khung (mỗi dòng một ý), AIPSO tìm trên skills.sh. */
  skillWishes: string;
  /** Agent tick thêm (mặc định bật cả ba). */
  agents: { accept: boolean; critic: boolean; ux: boolean; test: boolean };
  preset: ModelPreset;
  models: Record<LlmAgent, string>;
}

export const SAMPLE = {
  name: 'Quán Cà Phê Online',
  description: 'Website cho quán cà phê: khách xem menu, đặt món mang đi và hẹn giờ lấy, thanh toán tại quầy; nhân viên nhận đơn; chủ quán xem doanh thu theo ngày.',
};

/** Loại hệ thống của bộ tri thức (nội dung bộ tri thức làm ở M10). */
export const KNOWLEDGE_SYSTEMS = ['Bán hàng', 'Bán hàng đồ uống', 'Đặt lịch', 'Quản lý'];

/** Gói model: tên, dòng mô tả, và chú rồng minh họa (ảnh media/dragons/<model>.webp, biệt danh, câu đùa). */
const PRESETS: { id: ModelPreset; label: string; hint: string; model: string; dragon: string; joke: string; tone: 'g' | 'b' | 'o'; pick?: true }[] = [
  { id: 'saving', label: 'Tiết kiệm', hint: 'Haiku cho phân tích, Sonnet để build', model: 'Haiku', dragon: 'Rồng ngố', joke: 'Ăn ít token, hơi ngơ, vẫn xong việc.', tone: 'g' },
  { id: 'balanced', label: 'Cân bằng', hint: 'Sonnet, Opus cho Kiến trúc và Phản biện', model: 'Sonnet', dragon: 'Rồng điềm tĩnh', joke: 'Đủ khôn, đủ nhanh, ít khi cáu.', tone: 'b', pick: true },
  { id: 'strongest', label: 'Mạnh nhất', hint: 'Opus cho thiết kế và build', model: 'Opus', dragon: 'Rồng chúa', joke: 'Cháy hết mình, cháy luôn hạn mức.', tone: 'o' },
];
/** Ý skill trong bản nháp (mỗi dòng một ý). */
export const wishList = (d: NewProjectDraft) => d.skillWishes.split('\n').map((l) => l.trim()).filter(Boolean);
type Optional = 'accept' | 'critic' | 'ux' | 'test';
/** Thẻ Agent ở M1, xếp theo bước như M3. opt = Agent tắt được; còn lại luôn chạy (Agent tổng, Scaffold, Validator chạy bằng code nên không liệt kê). */
/** Agent luôn chạy nhưng chỉ khi có điều kiện; còn lại ghi "Luôn chạy". */
const WHEN: Partial<Record<LlmAgent, string>> = { extract: 'Khi có tài liệu', fix: 'Khi G3 trượt', build: 'Khi bạn bấm' };
/** Chữ ngắn trên khóa xanh của thẻ (bản vẽ v4). */
const WHEN_SHORT: Partial<Record<LlmAgent, string>> = { extract: 'có tài liệu', fix: 'G3 trượt', build: 'khi bấm' };
/** Tên ngắn trên thẻ Agent ở M1 (bản vẽ v4); tên đầy đủ ở M3. */
const SHORT_NAME: Partial<Record<LlmAgent, string>> = { domain: 'Nghiệp vụ', accept: 'Tiêu chí', design: 'Thiết kế' };
const CODE_AGENTS = ['orchestrator', 'scaffold', 'validator'];
const GROUPS: [string, [LlmAgent, string, Optional?][]][] = [
  ['Phân tích', [
    ['extract', 'đọc SRS, PRD, user stories (khi có tài liệu)'],
    ['spec', 'đề xuất chức năng, hỏi chỗ còn thiếu, viết requirements'],
    ['domain', 'vai trò, dữ liệu, quy tắc, trạng thái'],
    ['accept', 'kịch bản Given/When/Then, luồng màn hình', 'accept'],
    ['critic', 'AI bắt lỗi nặng, sửa 1 vòng; kiểm kiến trúc với lộ trình', 'critic'],
  ]],
  ['Thiết kế', [
    ['arch', 'chọn mẫu kiến trúc theo quy mô, ADR'],
    ['design', 'thiết kế từng module theo kiểu bài toán'],
    ['ux', 'vẽ mockup, bạn duyệt giao diện ở M11', 'ux'],
  ]],
  ['Dựng và build', [
    ['test', 'test nghiệm thu sinh trước code; tự bật khi build', 'test'],
    ['fix', 'sửa khung khi G3 chưa đạt'],
    ['build', 'build đủ chức năng khi bạn bấm'],
  ]],
];
/** Mockup mẫu (S2-139): có thì Agent UX/UI vẽ theo đúng mẫu, không có thì vẽ theo phong cách và SRS. */
const mockupRow = (s: NewProjectState) => `<div class="srs4"><button type="button" class="sm" data-action="m1.pickMockup" title="Chọn file index.html của bản thiết kế. AIPSO đọc từng trang để vẽ giống mẫu.">${icon('file')}Mockup mẫu…</button>${
  s.mockup
    ? `<span class="small">${esc(s.mockup.split(/[\\/]/).slice(-2).join('/'))}. Giao diện vẽ theo mẫu này.</span><button type="button" class="link" data-action="m1.clearMockup">Bỏ chọn</button>`
    : '<span class="muted small">Không bắt buộc. Chọn file index.html nếu muốn web giống một bản thiết kế có sẵn.</span>'
}${field(s, 'mockup').msg}</div>`;

export function emptyDraft(s: NewProjectState): NewProjectDraft {
  return {
    name: '', description: '', sourceKind: 'knowledge', system: KNOWLEDGE_SYSTEMS[0]!, uiStyle: 'ban-hang', webStyle: 'san', webPalette: '', autoUi: false, ui3d: false, uiPagesAll: true, runMode: 'auto', askLevel: 'basic', testEdge: false, testUi: false, testSecurity: true,
    budgetTokens: '', budgetMinutes: '', workers: '3', buildAfterScaffold: false, compareUi: true, skillWishes: '', agents: { accept: true, critic: true, ux: true, test: false }, preset: s.preset, models: { ...s.models },
  };
}

/**
 * Ước lượng thô thời gian và token tới khung project chạy được (phút, nghìn token) cho đề cỡ nhỏ.
 * Spec, Nghiệp vụ, Thiết kế, UX/UI và Build lấy từ lần chạy thật đề Cà Phê Mộc (06/12/2026, .aipso/runs/*\/calls.jsonl);
 * các Agent còn lại cùng cỡ với Agent gần nhất. Sửa khung chỉ chạy khi G3 trượt nên không tính.
 */
const EST: Partial<Record<LlmAgent, [number, number]>> = {
  extract: [1, 40], spec: [2, 51], domain: [0.5, 32], accept: [1.5, 60], critic: [1.5, 60], arch: [2, 80], design: [4, 134], ux: [20, 982], test: [3, 150], build: [14, 4100],
};
/** Dựng khung + G3 (chạy bằng code, không tốn token AI). */
const SCAFFOLD_MIN = 2;
export function estimate(d: NewProjectDraft): { minutes: number; tokens: number; uxMinutes: number; uxTokens: number } {
  const on = (a: LlmAgent) => (a === 'accept' || a === 'critic' || a === 'ux' ? d.agents[a] : a === 'test' ? d.agents.test || d.buildAfterScaffold : a === 'extract' ? d.sourceKind === 'docs' : a === 'build' ? d.buildAfterScaffold : a !== 'fix');
  let minutes = SCAFFOLD_MIN;
  let tokens = 0;
  for (const [a, [m, t]] of Object.entries(EST) as [LlmAgent, [number, number]][]) if (on(a)) { minutes += m; tokens += t * 1000; }
  return { minutes: Math.round(minutes), tokens, uxMinutes: EST.ux![0], uxTokens: EST.ux![1] * 1000 };
}
/** 982000 → "1"; 900000 → "0,9" (triệu, một chữ số lẻ). */
const mil = (n: number) => (Math.round(n / 100_000) / 10).toLocaleString('vi-VN');

/** Tên model ngắn trong ô chọn (bản vẽ: haiku-5-5); giá trị gửi đi vẫn là model ID đầy đủ. */
const short = (m: string) => m.replace(/^claude-/, '');
const checked = (b: boolean) => (b ? ' checked' : '');
function field(s: NewProjectState, key: string): { attrs: string; msg: string } {
  const err = s.errors[key];
  return err
    ? { attrs: ` aria-invalid="true" aria-describedby="err-${key.replace('.', '-')}"`, msg: `<span class="field-error" id="err-${key.replace('.', '-')}">${esc(err)}</span>` }
    : { attrs: '', msg: '' };
}
/** Nhóm nút chọn một (radio thật, vẽ thành thanh phân đoạn như bản vẽ). */
const seg = (name: string, label: string, cur: string, items: [string, string][]) =>
  `<div class="seg4" role="radiogroup" aria-label="${esc(label)}">${items.map(([v, t]) => `<label class="${cur === v ? 'on' : ''}"><input type="radio" name="${name}" value="${v}"${checked(cur === v)}><span>${t}</span></label>`).join('')}</div>`;
/** Công tắc: checkbox thật, vẽ thành nút gạt. */
const toggle = (name: string, label: string, on: boolean) => `<span class="ac-toggle"><input type="checkbox" role="switch" name="${name}" aria-label="${esc(label)}"${checked(on)}></span>`;

export function renderNewProject(s: NewProjectState, d: NewProjectDraft): string {
  const name = field(s, 'name');
  const desc = field(s, 'description');
  const dir = field(s, 'dir');
  const docsErr = field(s, 'docs');
  const tb = field(s, 'budgetTokens');
  const tm = field(s, 'budgetMinutes');
  const wish = field(s, 'skillWishes');
  const warn = [
    s.envMissing.length ? `<p class="note" role="status">Máy còn thiếu: ${s.envMissing.map(esc).join(', ')}. Vẫn tạo dự án được; AIPSO nhắc trước bước dựng khung. <button type="button" class="link" data-screen="M9">Mở Kiểm tra môi trường</button></p>` : '',
    s.limitOver ? '<p class="note bad" role="alert">Đã hết hạn mức tháng: vẫn tạo dự án được nhưng chưa cho chạy đội Agent. Xem Usage &amp; hạn mức.</p>' : '',
    s.dirHasProject ? '<p class="note" role="status">Thư mục này đã có dự án AIPSO. Bấm "Đề xuất chức năng" sẽ mở dự án đó thay vì tạo mới.</p>' : '',
  ].join('');
  const docsList = s.docs.length ? `<ul class="files">${s.docs.map((p) => `<li>${esc(p.split(/[\\/]/).pop() ?? p)}</li>`).join('')}</ul><button type="button" class="link" data-action="m1.clearDocs">Bỏ chọn</button>` : '';

  // Thẻ 2: gói model (rồng), chú thích 3 loại Agent, lưới Agent theo bước, dòng Agent chạy bằng code.
  const presets = PRESETS.map((p) => {
    const on = d.preset === p.id;
    const src = mediaUrl(`dragons/${p.model.toLowerCase()}.webp`);
    const art = src ? `<span class="drg-art"><img src="${src}" alt="" width="640" height="360"></span>` : '';
    const models = p.id === 'balanced' ? 'Sonnet · Opus' : p.model;
    return `<label class="drg-card ${p.tone}${on ? ' on' : ''}" title="${esc(`${p.dragon}: “${p.joke}” ${p.hint}`)}"><input type="radio" name="preset" value="${p.id}"${checked(on)}>${art}`
      + `<span class="drg-top"><b>${p.label}</b><span class="drg-chip">${models}</span></span><span class="sr-only">${p.dragon}. ${p.hint}</span></label>`;
  }).join('');
  // Mức test (S2-109) nằm ngay trong thẻ Agent test; vẫn hiện khi Agent tắt vì build sẽ tự bật (S2-119).
  const level = (name: string, label: string, text: string, on: boolean) => `<label class="tg-line">${toggle(name, label, on)}<span>${text}</span></label>`;
  const testLevels = `<div class="ac-levels"><p>API cơ bản và phi chức năng luôn có. Bật thêm thì tốn thêm token:</p>${level('testSecurity', 'Test bảo mật', 'Bảo mật', d.testSecurity)}${level('testEdge', 'Test ngoại lệ', 'Tình huống ngoại lệ', d.testEdge)}${level('testUi', 'Test giao diện', 'Giao diện trên trình duyệt', d.testUi)}</div>`;
  const card = ([a, what, opt]: [LlmAgent, string, Optional?]) => {
    const f = field(s, `models.${a}`);
    const opts = s.modelIds.map((m) => `<option value="${esc(m)}"${d.models[a] === m ? ' selected' : ''}>${esc(short(m))}</option>`).join('');
    const unknown = s.modelIds.includes(d.models[a]) ? '' : `<option value="${esc(d.models[a])}" selected>${esc(short(d.models[a]))}</option>`;
    const nm = SHORT_NAME[a] ?? AGENT_NAME[a] ?? a;
    const on = opt ? d.agents[opt] : true;
    const state = opt
      ? `<span class="opt-tag">Tự chọn</span><span class="sp"></span>${toggle(`agent.${opt}`, `Bật Agent ${nm}`, on)}<span class="sr-only">${on ? 'Đang bật' : 'Đang tắt'}</span>`
      : `<span class="sp"></span><span class="lk" title="${esc(WHEN[a] ?? 'Luôn chạy')}">${icon('lock')}${esc(WHEN_SHORT[a] ?? 'Luôn')}</span><span class="sr-only">${esc(WHEN[a] ?? 'Luôn chạy')}</span>`;
    return `<li class="agent-card${opt ? ' opt' : ''}${on ? '' : ' off'}" data-agent="${a}">${avatar(a, 28, on ? '' : 'off')}<div class="ac-head"><b title="${esc(what)}">${esc(nm)}</b>${state}</div>`
      + `<label class="ac-model"><span class="sr-only">Model cho ${esc(nm)}</span><select name="model.${a}"${f.attrs}>${unknown}${opts}</select></label>${f.msg}${a === 'test' ? testLevels : ''}</li>`;
  };
  const all = GROUPS.flatMap(([, list]) => list);
  const optOn = all.filter(([, , o]) => o && d.agents[o]).length;
  const optTotal = all.filter(([, , o]) => o).length;
  const always = all.length - optTotal;
  const legend = `<div class="agent-legend"><span class="l1">${icon('lock')}Luôn chạy <b>${always}</b></span><span class="l2"><span class="mini-tgl${optOn ? '' : ' off'}" aria-hidden="true"></span>Tự chọn thêm <b>${optOn}/${optTotal}</b> đang bật</span></div>`;
  const codeRow = `<div class="code-agents"><span class="stack">${CODE_AGENTS.map((a) => avatar(a, 24)).join('')}</span><span>Agent tổng · Scaffold · Validator chạy bằng code, luôn chạy, không cần model</span></div>`;
  const uxOff = d.agents.ux ? '' : '<p class="ac-note">Tắt UX/UI: khung dùng phong cách đã chọn, bỏ bước duyệt M11.</p>';
  const testNote = d.agents.test ? '' : '<p class="ac-note">Agent Test tắt: không sinh và không chạy test nghiệm thu. Build nhanh hơn nhưng không ai kiểm web có đúng SRS; web vẫn phải build và khởi động được.</p>';
  const team = legend + `<div class="ac-groups">${GROUPS.map(([g, list]) => `<div class="ac-group"><h3>${g}<span>${list.length}</span></h3><ul class="agent-cards">${list.map(card).join('')}</ul>${g === 'Thiết kế' ? uxOff : g === 'Dựng và build' ? testNote : ''}</div>`).join('')}</div>` + codeRow;

  // Thẻ 1: đề tài, nguồn, mô tả, skill.
  const list = s.systems?.length ? s.systems : KNOWLEDGE_SYSTEMS.map((name) => ({ name, features: 0, mine: false }));
  const opt = (x: { name: string; features: number }) => `<option value="${esc(x.name)}"${d.system === x.name ? ' selected' : ''}>${esc(x.name)}${x.features ? ` · ${x.features} CN` : ''}</option>`;
  const mineList = list.filter((x) => x.mine);
  const systems = `<optgroup label="Có sẵn">${list.filter((x) => !x.mine).map(opt).join('')}</optgroup>${mineList.length ? `<optgroup label="Của tôi">${mineList.map(opt).join('')}</optgroup>` : ''}`;
  const source = d.sourceKind === 'docs'
    ? `<button type="button" data-action="m1.pickDocs">${icon('file')}Chọn tài liệu…</button><span class="muted small">SRS, PRD, user stories (Word, PDF, Markdown)</span>${docsList}${docsErr.msg}<select name="system" hidden>${systems}</select>`
    : `<label class="sel4"><span class="sr-only">Loại hệ thống</span><select name="system">${systems}</select></label><button type="button" class="link" data-screen="M10">Quản lý bộ tri thức</button>`;
  const card1 = `<section class="card4"><h2 class="ch4"><span class="n">1</span>Đề tài</h2>
<div class="r2"><label><span class="sr-only">Tên đề tài</span><input name="name" value="${esc(d.name)}" placeholder="Tên đề tài, ví dụ Quán Cà Phê Mộc" minlength="2" maxlength="80" required${name.attrs}>${name.msg}</label>
<div class="dir4"><code${dir.attrs} title="Thư mục dự án">${esc(s.dir ?? 'Chưa chọn thư mục')}</code><button type="button" class="ic" data-action="m1.pickDir" aria-label="Chọn thư mục dự án">${icon('folder')}</button>${dir.msg}</div></div>
<div class="srs4"><button type="button" class="sm" data-action="m1.writeSrs" title="Một lời gọi AI, vài phút. File SRS lưu vào thư mục dự án để bạn đọc và sửa trước khi chạy.">${icon('file')}AI viết SRS cho đề tài này</button><span class="muted small">Cần tên đề tài và thư mục. Mô tả càng rõ, SRS càng đúng ý.</span></div>
<div class="src4">${seg('sourceKind', 'Bắt đầu từ', d.sourceKind, [['docs', 'Tài liệu'], ['knowledge', 'Bộ tri thức']])}${source}</div>
<label><span class="sr-only">Mô tả ngắn</span><textarea name="description" rows="2" minlength="10" maxlength="4000" placeholder="Mô tả ngắn: ai dùng, làm được gì…" required${desc.attrs}>${esc(d.description)}</textarea>${desc.msg}</label>
${renderSkillPicker(wishList(d), wish.msg)}</section>`;
  const card2 = `<section class="card4 team-cards"><h2 class="ch4"><span class="n">2</span>Đội Agent và model<span class="sub">gói chỉ điền sẵn model</span></h2>
<div class="drg-grid" role="radiogroup" aria-label="Gói model">${presets}</div>${team}</section>`;

  // Thẻ 3: cách chạy (từng dòng: nhãn trái, lựa chọn phải).
  const styles = WEB_STYLES.map((s) => `<label class="style-card${d.webStyle === s.id ? ' on' : ''}" title="${esc(s.hint)}"><input type="radio" name="webStyle" value="${s.id}"${checked(d.webStyle === s.id)}><span class="ws ws-${s.id}" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>${s.name}</b><span class="sr-only">${s.hint}</span></label>`).join('');
  // "Theo giao diện trong SRS" (S2-134): màu lấy từ tài liệu nên không có hàng bộ màu (CSS ẩn khi thẻ này được chọn).
  const srsCard = `<label class="style-card srs${d.webStyle === 'srs' ? ' on' : ''}" title="Màu, chữ, bố cục theo mục Giao diện trong tài liệu"><input type="radio" name="webStyle" value="srs"${checked(d.webStyle === 'srs')}><span class="ws ws-srs" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>Theo SRS</b><span class="sr-only">Màu, chữ, bố cục theo mục Giao diện trong tài liệu</span></label>`;
  const swatch = (c: string) => `<svg class="swatch" width="28" height="18" viewBox="0 0 28 18" aria-hidden="true"><rect width="28" height="18" rx="3" fill="${esc(c)}" stroke="#d4d2ce"/></svg>`;
  const srsNote = `<p class="srs-note small" role="status">${s.srsColors?.length ? `Đã đọc bảng màu trong tài liệu: ${s.srsColors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).map(swatch).join('')}` : 'Tài liệu đang chọn chưa có bảng màu ở mục Giao diện. Mẫu bảng nằm trong prompt viết SRS ở Bộ tri thức.'}</p>`;
  const own = /^(#[0-9a-f]{6}),(#[0-9a-f]{6})$/.exec(d.webPalette ?? '');
  const pal = (value: string, cls: string, label: string, on: boolean) => `<label class="pal-chip"><input type="radio" name="webPalette" value="${value}"${checked(on)}><i class="pp ${cls}" aria-hidden="true"></i>${label}</label>`;
  const palettes = [pal('', 'pp-auto', 'Theo phong cách', !d.webPalette), ...WEB_PALETTES.map((p) => pal(p.id, `pp-${p.id}`, p.name, d.webPalette === p.id)), pal('custom', 'pp-custom', 'Màu riêng', !!own)].join('');
  const colors = `<span class="own-colors"><input type="color" name="webC1" value="${own?.[1] ?? '#1550ff'}" aria-label="Màu chính"><input type="color" name="webC2" value="${own?.[2] ?? '#ffcf33'}" aria-label="Màu nhấn"></span>`;
  const workers = Math.min(6, Math.max(1, Number(d.workers) || 3));
  // Mỗi dòng: ô icon màu + tên + câu giải thích (đổi theo lựa chọn bằng :has, không vẽ lại màn) bên trái, nút chọn bên phải.
  // Icon pixel-art media/run/<tên>.webp; không có data-media thì vẽ icon SVG.
  const lt = (ic: string, img: string, name: string, descs: string) => {
    const src = mediaUrl(`run/${img}.webp`);
    const face = src ? `<span class="ic4 px" aria-hidden="true"><img src="${src}" alt="" width="40" height="40"></span>` : `<span class="ic4" aria-hidden="true">${icon(ic)}</span>`;
    return `<div class="lt4">${face}<span class="tx4"><b class="k">${name}</b>${descs}</span></div>`;
  };
  const dd = (key: string, text: string) => `<span class="d4 d-${key}">${text}</span>`;
  const unit = (name: string, value: string, u: string, label: string, f: { attrs: string; msg: string }) =>
    `<label class="unit4"><span class="sr-only">${label}</span><input name="${name}" value="${esc(value)}" inputmode="numeric" placeholder="Không giới hạn"${f.attrs}><span class="u">${u}</span>${f.msg}</label>`;
  const card3 = `<section class="card4 run4"><h2 class="ch4"><span class="n">3</span>Cách chạy</h2>
<div class="rw4">${lt('eye', 'review', 'Duyệt', dd('auto', 'Chạy một mạch, không hỏi bạn. Lỗi thì tự làm lại đến khi đạt.') + dd('review', 'Dừng cho bạn chọn mẫu kiến trúc và duyệt giao diện rồi chạy tiếp.'))}${seg('runMode', 'Cách chạy', d.runMode, [['auto', 'Agent tự quyết'], ['review', 'Có điểm duyệt']])}</div>
<div class="rw4">${lt('chat', 'questions', 'Mức hỏi', dd('basic', 'Tối đa 5 câu, đúng phạm vi tài liệu. Nhanh, ít token.') + dd('advanced', 'Hỏi theo 10 khía cạnh để ra web hoàn chỉnh, tối đa 3 vòng.'))}${seg('askLevel', 'Mức hỏi', d.askLevel, [['basic', 'Cơ bản · ≤5 câu'], ['advanced', 'Nâng cao · 10 khía cạnh']])}</div>
<div class="rw4 top web">${lt('monitor', 'web-style', 'Phong cách web', WEB_STYLES.map((s) => dd(s.id, `${s.hint}. Dùng khi bật Agent UX/UI.`)).join('') + dd('srs', 'Màu, chữ, bố cục theo mục Giao diện trong tài liệu. Dùng khi bật Agent UX/UI.'))}<div class="sty4"><input type="hidden" name="uiStyle" value="${d.uiStyle}"><div class="sty-grid six" role="radiogroup" aria-label="Phong cách web">${styles}${srsCard}</div>${srsNote}${field(s, 'webStyle').msg}${mockupRow(s)}<div class="pal-row" role="radiogroup" aria-label="Bộ màu">${palettes}${colors}</div>
<label class="tg-line">${toggle('autoUi', 'Tự dùng giao diện đề xuất', d.autoUi)}<span>Tự dùng giao diện @ux đề xuất, bỏ qua bước duyệt</span></label>
<label class="tg-line">${toggle('ui3d', 'Hiệu ứng 3D', d.ui3d)}<span>Hiệu ứng 3D: vật thể nổi khối, nghiêng theo chuột (vẽ lâu hơn)</span></label>
<label class="tg-line">${toggle('uiPagesAll', 'Vẽ đủ mọi trang', d.uiPagesAll)}<span>${d.uiPagesAll ? 'Vẽ đủ mọi trang (đẹp đều, tốn hơn)' : 'Chỉ trang cho khách và 2 trang quản trị mẫu (tiết kiệm)'}</span></label></div></div>
<div class="rw4">${lt('cpu', 'workers', 'Worker song song', '<span class="d4 on">Số module build cùng lúc khi bấm Build đủ chức năng (1–6).</span>')}<div class="stp4"><button type="button" data-action="m1.workers" data-step="-1" aria-label="Bớt worker"${workers <= 1 ? ' disabled' : ''}>−</button><input type="number" name="workers" min="1" max="6" value="${workers}" aria-label="Worker build song song"><button type="button" data-action="m1.workers" data-step="1" aria-label="Thêm worker"${workers >= 6 ? ' disabled' : ''}>+</button></div></div>
<div class="rw4">${lt('coin', 'budget', 'Ngân sách', '<span class="d4 on">Để trống = không giới hạn. Chạm ngân sách thì tạm dừng, chạy tiếp được.</span>')}<div class="bud4">${unit('budgetTokens', d.budgetTokens, 'token', 'Ngân sách token', tb)}${unit('budgetMinutes', d.budgetMinutes, 'phút', 'Thời gian tối đa (phút)', tm)}</div></div></section>`;

  // Cột phải: ước lượng, đội, skill, máy, build luôn, nút chính.
  const active = all.filter(([, , o]) => !o || d.agents[o]).map(([a]) => a);
  const skills = wishList(d);
  const est = estimate(d);
  const missing = (k: string) => s.envMissing.some((m) => m.toLowerCase().includes(k));
  const machine = [['claude', 'Claude Code · đã đăng nhập', 'Claude Code · chưa sẵn sàng'], ['docker', 'Docker đang chạy', 'Docker chưa chạy']]
    .map(([k, ok, bad]) => `<div class="chk"><i class="dot ${missing(k!) ? 'warn' : 'pos'}" aria-hidden="true"></i>${missing(k!) ? bad : ok}</div>`).join('');
  const aside = `<aside class="sum4" aria-label="Tóm tắt lần chạy">
<span class="l first">Ước lượng</span><div class="big4">~${est.minutes}<small>phút</small></div><div class="big4 sm">~${mil(est.tokens)}<small>tr token</small></div>
<p class="note4">${d.agents.ux ? `tắt UX/UI: −${est.uxMinutes} phút, −${mil(est.uxTokens)} tr` : 'đã tắt UX/UI'} · ước lượng thô theo đề cỡ nhỏ</p>
<div class="sum-team"><span class="l">Đội chạy lần này</span><span class="row"><span class="stack">${active.slice(0, 7).map((a) => avatar(a, 24)).join('')}</span><b>${active.length} / ${all.length} Agent AI</b></span></div>
<div class="sum-skills" data-sum-skills><span class="l">Skill thêm</span><span class="v">${skills.length ? skills.map(esc).join(' · ') : 'Chưa chọn'}</span></div>
<span class="l">Máy</span>${machine}
<span class="l">Sau khi dựng khung</span><label class="tg-line">${toggle('buildAfterScaffold', 'Xong khung thì build luôn đủ chức năng', d.buildAfterScaffold)}<span>Build luôn đủ chức năng</span></label>
<label class="tg-line">${toggle('compareUi', 'So web với mockup sau build', d.compareUi)}<span>So web với mockup sau build</span></label>
<button type="button" class="primary big" data-action="m1.create">Đề xuất chức năng <kbd>Ctrl ⏎</kbd></button>
<p class="note4">${d.buildAfterScaffold ? 'Xong khung thì build tiếp đủ chức năng.' : 'Dừng ở khung project chạy được, bấm "Build đủ chức năng" sau.'}</p></aside>`;

  return `<form class="m1 m1v4" data-form="m1" novalidate>
<header class="hd4"><h1>Dự án mới</h1><button type="button" data-action="m1.sample">Dùng đề mẫu</button></header>
${warn}
<div class="m1-grid"><div class="m1-main">${card1}${card2}${card3}</div>${aside}</div></form>`;
}
