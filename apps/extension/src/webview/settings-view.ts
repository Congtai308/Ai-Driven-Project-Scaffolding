// Màn M12 Cài đặt theo mockup-v2 (đã duyệt 06/12/2026): 8 tab, tab "AI và model" có bảng model từng Agent.
// Mọi thay đổi ghi Settings aipso.* phạm vi người dùng ngay khi đổi (không có nút Lưu chung). Chỉ import kiểu.
import type { AiStatus, LlmAgent, SettingsView } from '@aipco/contracts';
import { avatar, icon } from './art.js';
import { box } from './frame.js';
import { px } from './pixel-icons.js';
import { esc } from './team-view.js';
import { limitsForm } from './usage-view.js';

export type SettingsTab = 'ai' | 'team' | 'build' | 'github' | 'limits' | 'env' | 'ui' | 'advanced';
export type EnvLine = { label: string; status: 'ok' | 'missing' | 'warn' | 'optional' };


/** Agent dùng AI theo nhóm bước (mỗi Agent một Settings aipso.models.<agent>). */
const GROUPS: [string, [LlmAgent, string, string][]][] = [
  ['Phân tích yêu cầu', [
    ['extract', 'Trích xuất', 'Đọc SRS, PRD, user stories'],
    ['spec', 'Spec', 'Hỏi lại, viết requirements'],
    ['domain', 'Mô hình nghiệp vụ', 'Vai trò, dữ liệu, quy tắc'],
    ['accept', 'Tiêu chí chấp nhận', 'GWT, luồng màn hình'],
    ['critic', 'Phản biện', 'Chấm ISO 29148, tìm lỗ hổng'],
  ]],
  ['Kiến trúc và giao diện', [
    ['arch', 'Kiến trúc', 'Chọn mẫu kiến trúc, viết ADR'],
    ['design', 'Thiết kế module', 'Bảng, API, trang của từng module'],
    ['ux', 'UX/UI', 'Vẽ mockup, chọn phong cách'],
  ]],
  ['Dựng khung và build', [
    ['fix', 'Sửa khung', 'Sửa khung khi G3 chưa đạt'],
    ['build', 'Build', 'Viết code theo từng module'],
  ]],
];
/** Agent chạy bằng code, không dùng model. */
const CODE_AGENTS: [string, string, string][] = [
  ['orchestrator', 'Agent tổng', 'Điều phối, cổng kiểm, kiểm diff, ghép nhánh'],
  ['scaffold', 'Scaffold', 'Sinh khung tất định từ thiết kế'],
  ['validator', 'Validator', 'Kiểm gói sinh ra'],
];

const PRESETS: ['saving' | 'balanced' | 'strongest', string, string][] = [
  ['saving', 'Tiết kiệm', 'Haiku phân tích, Sonnet còn lại'],
  ['balanced', 'Cân bằng', 'Opus cho Phản biện, Kiến trúc'],
  ['strongest', 'Mạnh nhất', 'Opus cho thiết kế, UX, build'],
];

const short = (label: string) => label.replace(/^Claude /, '');
const price = (n: number) => String(n).replace('.', ',');
const STATUS: Record<EnvLine['status'], [string, string]> = { ok: ['pos', 'Đạt'], missing: ['neg', 'Thiếu'], warn: ['warn', 'Cần xử lý'], optional: ['', 'Không bắt buộc'] };
const LEVEL: Record<AiStatus['agents'][number]['level'], [string, string]> = { ok: ['pos', 'Đạt'], warning: ['warn', 'Lưu ý'], error: ['neg', 'Lỗi'] };

const toggle = (key: string, on: boolean, label: string) =>
  `<button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-set-bool="${key}" aria-label="${esc(label)}"></button>`;
const always = `<span class="chip lock-c">${icon('lock')}Luôn bật</span>`;
const opt = (title: string, hint: string, control: string) => `<div class="row-opt"><span><b>${title}</b><span class="small muted">${hint}</span></span>${control}</div>`;

function modelTable(ai: AiStatus, v: SettingsView): string {
  const byAgent = new Map(ai.agents.map((a) => [a.agent, a]));
  const rows = GROUPS.map(([g, list]) => `<tr class="grp"><td colspan="5">${g}</td></tr>${list.map(([agent, name, does]) => {
    const a = byAgent.get(agent);
    const model = a?.model ?? v.presets[ai.preset][agent] ?? '';
    const known = v.models.find((m) => m.id === model);
    const options = `${known ? '' : `<option value="${esc(model)}" selected>${esc(model)} (không có trong bảng)</option>`}${v.models.map((m) => `<option value="${esc(m.id)}"${m.id === model ? ' selected' : ''}>${esc(short(m.label))}</option>`).join('')}`;
    const own = a?.source === 'settings';
    const src = own
      ? `<span class="src"><span class="chip blue">Tự đặt</span><button type="button" class="ic xs" data-reset-agent="${agent}" title="Về theo gói" aria-label="${name}: về model theo gói">${icon('reset')}</button></span>`
      : '<span class="chip">Theo gói</span>';
    const [cls, text] = LEVEL[a?.level ?? 'ok'];
    const check = `<span class="chip ${cls}"${a?.message ? ` title="${esc(a.message)}"` : ''}>${cls === 'pos' ? icon('check') : ''}${text}</span>`;
    return `<tr><td><div class="who2">${avatar(agent, 28)}<div><div><b>${name}</b> <span class="small muted">@${agent}</span></div><div class="small muted ell">${does}</div></div></div></td>
<td><label class="sr-only" for="m-${agent}">Model của ${name}</label><select class="model" id="m-${agent}" data-agent="${agent}">${options}</select></td>
<td>${src}</td><td class="num small">${known ? `${price(known.usdInPerM)} / ${price(known.usdOutPerM)}` : '—'}</td><td>${check}</td></tr>`;
  }).join('')}`).join('');
  const anyOwn = ai.agents.some((a) => a.source === 'settings');
  return box('Model từng Agent', 'users', `<div class="table-wrap"><table class="mt models-t"><colgroup><col><col class="c-model"><col class="c-src"><col class="c-price"><col class="c-check"></colgroup><thead><tr><th scope="col">Agent</th><th scope="col">Model</th><th scope="col">Nguồn</th><th scope="col" class="num">Giá</th><th scope="col">Kiểm</th></tr></thead><tbody>${rows}</tbody></table></div>`, {
    body: 'flush',
    right: `<span class="small muted">giá USD / 1 triệu token (vào / ra)</span><button type="button" class="sm" data-set="models.reset"${anyOwn ? '' : ' disabled title="Mọi Agent đang theo gói"'}>${icon('reset')}Đặt lại theo gói</button>`,
    foot: `${icon('alert')}Phản biện nên khác model với Spec để không tự chấm bài của mình.`,
  });
}

function probeLine(p: AiStatus['probe']): string {
  if (!p) return '<span class="small muted">Chưa thử kết nối</span>';
  if (p.state === 'running') return `<span class="small muted" role="status">Đang thử bằng ${esc(p.model)}…</span>`;
  if (p.state === 'ok') return `<span class="chip pos" role="status">${icon('check')}Kết nối được · ${(p.durationMs / 1000).toFixed(1).replace('.', ',')} giây</span>`;
  return `<span class="chip neg" role="alert" title="${esc(p.message)}">Chưa kết nối được</span>`;
}

/* ===== M12 R3 (duyệt 12/12/2026): một trang, mọi nhóm bày cùng lúc, chỉnh tại chỗ, tự lưu ===== */
const radio = (name: string, value: string, on: boolean, title: string, hint: string, extra = '') =>
  `<label class="rc"><input type="radio" name="${name}" value="${value}"${on ? ' checked' : ''}><span><b>${title}</b><span class="small muted">${hint}</span></span>${extra}</label>`;

function sourceBox(ai: AiStatus | null): string {
  if (!ai) return box('Nguồn AI', 'zap', '<p class="muted small" role="status">Đang đọc…</p>');
  const running = ai.probe?.state === 'running';
  return box('Nguồn AI', 'zap', `${radio('ai.mode', 'subscription', ai.mode === 'subscription', 'Gói Claude trên máy', 'Claude Code đã đăng nhập · không cần key')}
${radio('ai.mode', 'apiKey', ai.mode === 'apiKey', 'API key Anthropic', ai.apiKeySet ? 'Đã lưu trong SecretStorage' : 'Chưa có key · lưu trong SecretStorage', `<button type="button" class="sm" data-action="ai.setKey">${icon('key')}${ai.apiKeySet ? 'Đổi key' : 'Đặt key'}</button>`)}
<div class="inline gap8"><button type="button" class="sm" data-action="ai.probe"${running ? ' disabled' : ''}>${icon('play')}Thử kết nối</button>${probeLine(ai.probe)}</div>`, { body: 'stack' });
}

function modelBox(ai: AiStatus | null, v: SettingsView): string {
  if (!ai) return box('Model đội Agent', 'users', '<p class="muted small" role="status">Đang đọc…</p>');
  const opus = (p: 'saving' | 'balanced' | 'strongest') => Object.values(v.presets[p]).filter((m) => (v.models.find((x) => x.id === m)?.tier ?? 0) >= 3).length;
  const presets = `<div class="presets3" role="radiogroup" aria-label="Gói nhanh">${PRESETS.map(([id, t, d]) => `<label class="rc preset"><input type="radio" name="models.preset" value="${id}"${ai.preset === id ? ' checked' : ''}><span><span class="rt"><b>${t}</b><span class="small muted num">${opus(id)} Opus</span></span><span class="small muted">${d}</span></span></label>`).join('')}</div>
<p class="small muted">Đổi gói thì các Agent "Theo gói" đổi theo, Agent "Tự đặt" giữ nguyên.</p>`;
  const code = `<div class="nomodel"><span class="stack">${CODE_AGENTS.map(([a]) => avatar(a, 24)).join('')}</span><span class="small">Agent tổng, Scaffold, Validator chạy bằng code, không tốn token.</span></div>`;
  return `${box('Gói nhanh', 'layers', presets, { body: 'stack' })}${modelTable(ai, v)}${code}`;
}

function teamBox(ai: AiStatus | null): string {
  const model = (a: string) => ai?.agents.find((x) => x.agent === a)?.model;
  const rows = [...GROUPS.flatMap(([, l]) => l), ...CODE_AGENTS]
    .map(([a, n, d]) => `<tr><td><div class="who2">${avatar(a, 24)}<b>${n}</b> <span class="small muted">@${a === 'orchestrator' ? 'lead' : a}</span></div></td><td class="small">${d}</td><td>${model(a) ? `<code>${esc(model(a)!)}</code>` : '<span class="chip">code</span>'}</td></tr>`)
    .join('');
  return box('Đội Agent', 'users', `<div class="table-wrap"><table class="mt"><thead><tr><th scope="col">Agent</th><th scope="col">Việc</th><th scope="col">Model</th></tr></thead><tbody>${rows}</tbody></table></div>
<p class="small muted bb-pad">Tiêu chí chấp nhận, Phản biện và UX/UI bật hay tắt theo từng dự án ở Dự án mới. Test Agent đang tạm tắt.</p>`, { body: 'flush', right: '<button type="button" class="sm" data-screen="M3">Mở Đội Agent</button>' });
}

function buildBox(v: SettingsView): string {
  const stepper = `<span class="stepper2" role="group" aria-label="Số worker"><button type="button" data-step="workers" data-d="-1" aria-label="Bớt worker"${v.workers <= 1 ? ' disabled' : ''}>−</button><b aria-live="polite">${v.workers}</b><button type="button" data-step="workers" data-d="1" aria-label="Thêm worker"${v.workers >= 6 ? ' disabled' : ''}>+</button></span>`;
  return box('Build và worker', 'rocket', `${opt('Worker song song mặc định', 'Dự án mới lấy số này khi chọn Song song (worktree)', stepper)}
${opt('Cách build', 'Lần lượt hoặc Song song, chọn ở khối Build đủ chức năng', '<button type="button" class="sm" data-screen="M4">Mở Tổng quan</button>')}
${opt('Commit sau mỗi phần', 'Đạt G4 thì commit, trượt thì hoàn tác', always)}
${opt('Cổng kiểm', 'G3: install, lint, typecheck, build, test, health · G4 sau mỗi phần · sửa tối đa 2 vòng', '<span class="chip">Cố định</span>')}`, { body: 'tight' });
}

function githubBox(v: SettingsView): string {
  return box('GitHub', 'branch', `${opt('Tài khoản', v.githubSignedIn ? 'Đăng nhập có sẵn của VS Code, không cần PAT' : 'Chưa đăng nhập; bấm Đẩy lên GitHub sẽ hỏi đăng nhập', `<span class="chip ${v.githubSignedIn ? 'pos' : 'warn'}">${v.githubSignedIn ? 'Đã đăng nhập' : 'Chưa'}</span>`)}
${opt('Repo riêng tư', 'Repo AIPSO tạo ra luôn là private', always)}
${opt('Quét bí mật trước khi đẩy', 'Có phát hiện thì dừng, không đẩy', always)}
${opt('Tên repo', 'Mặc định <code>&lt;slug&gt;-aipso</code>; đổi ở GitHub của từng dự án trước lần đẩy đầu', '<button type="button" class="sm" data-screen="M5">Mở GitHub</button>')}`, { body: 'tight' });
}

function envBox(env: EnvLine[] | null): string {
  const body = env
    ? `<div class="chips env-chips">${env.map((c) => { const [cls, t] = STATUS[c.status]; return `<span class="chip ${cls}" title="${t}"><i class="dot ${cls}"></i>${esc(c.label)} · ${t}</span>`; }).join('')}</div>`
    : '<p class="small muted">Chưa kiểm môi trường trong phiên này.</p>';
  return box('Môi trường', 'shield', `${body}<p class="small muted">Windows 10/11, VS Code hoặc Antigravity 1.107 trở lên. Thiếu Claude Code, Git, Node thì màn Kiểm tra môi trường có nút "Cài giúp tôi"; Docker chỉ kiểm và báo.</p>`, { body: 'tight', right: `<button type="button" class="sm" data-action="env.recheck">${icon('refresh')}Kiểm tra</button><button type="button" class="sm" data-screen="M9">Chi tiết</button>` });
}

function uiAdvBox(v: SettingsView): string {
  const num = (key: string, label: string, value: number, min: number, max: number, unit: string) =>
    `<label class="field2 inline-num"><span>${label}</span><span class="inline gap8"><input type="number" data-set-num="${key}" min="${min}" max="${max}" step="1" value="${value}"><span class="small muted">${unit}</span></span></label>`;
  return box('Giao diện và nâng cao', 'gear', `${opt('Màu', 'Theo theme của editor (sáng, tối, tương phản cao)', '<span class="chip">Theo editor</span>')}
${opt('Ngôn ngữ', 'Giao diện và tài liệu tiếng Việt; tên kỹ thuật giữ tiếng Anh', '<span class="chip">Tiếng Việt</span>')}
${opt('Tự kiểm bản AIPSO mới', 'Khi mở editor, đọc GitHub Releases', toggle('update.check', v.updateCheck, 'Tự kiểm bản AIPSO mới'))}
<div class="row-opt"><span><b>Sao lưu .aipso/</b><span class="small muted">Bản sao mỗi lần chạy nằm trong globalStorage, không trong dự án. Đổi số rồi rời ô là lưu.</span></span></div>
<div class="nums2">${num('backup.maxRuns', 'Giữ bản sao cho', v.backup.maxRuns, 1, 200, 'lần chạy')}${num('backup.maxMB', 'Dung lượng tối đa', v.backup.maxMB, 50, 10000, 'MB')}</div>
<p class="small muted">Mọi nút dùng được bằng Tab và Enter. Lệnh AIPSO có trong Command Palette (Ctrl+Shift+P, gõ "AIPSO").</p>`, { body: 'tight' });
}

const sg = (id: string, words: string, body: string) => `<div class="sgroup" id="s-${id}" data-sg="${esc(words)}">${body}</div>`;

/** M12: tab cũ giữ trong chữ ký (main.ts gửi vào) nhưng mọi nhóm hiện cùng lúc; tab chỉ chọn chip nhảy đang sáng. */
export function renderSettings(ai: AiStatus | null, v: SettingsView | null, tab: SettingsTab, env: EnvLine[] | null): string {
  const head = `<div class="hd"><div><h1>Cài đặt</h1><p class="sub"><span class="saved">${icon('check')}Đổi là lưu ngay vào Settings (<code>aipso.*</code>)</span> · mọi dự án · không ghi bí mật vào dự án</p></div>
<div class="acts"><label class="search sfind">${icon('search')}<span class="sr-only">Tìm cài đặt</span><input type="search" data-sfind placeholder="Tìm: model, hạn mức, worker…" autocomplete="off"></label><button type="button" data-set-act="openJson">${icon('file')}Mở settings.json</button></div></div>`;
  if (!v) return `<section class="settings r3">${head}<p class="muted" role="status">Đang đọc cài đặt…</p></section>`;
  const quick = `<div class="quick12"><span class="eyebrow">Việc hay làm</span>${[
    ['ai.probe', 'bolt', 'Thử kết nối AI', 'data-action'], ['model', 'workers', 'Đổi gói model', 'data-sjump'], ['limits', 'budget', 'Sửa hạn mức', 'data-sjump'],
    ['env.recheck', 'monitor', 'Kiểm tra môi trường', 'data-action'], ['ai.setKey', 'doc', ai?.apiKeySet ? 'Đổi API key' : 'Đặt API key', 'data-action'],
  ].map(([val, ic, t, attr]) => `<button type="button" class="q12" ${attr}="${val}">${px(ic!, 22)}${t}</button>`).join('')}</div>`;
  const JUMP: [SettingsTab | 'model', string, string][] = [['ai', 'ai', 'Nguồn AI'], ['model', 'model', 'Model'], ['limits', 'limits', 'Hạn mức'], ['github', 'github', 'GitHub'], ['build', 'build', 'Build'], ['team', 'team', 'Đội Agent'], ['env', 'env', 'Môi trường'], ['advanced', 'adv', 'Giao diện, nâng cao']];
  const jump = `<nav class="jump12" aria-label="Nhóm cài đặt">${JUMP.map(([t, id, l]) => `<button type="button" class="chip${t === tab ? ' on' : ''}" data-sjump="${id}">${l}</button>`).join('')}</nav>`;
  const errors = ai?.errors.length ? `<p class="error" role="alert">Đội Agent chưa chạy được: ${ai.errors.map(esc).join(' ')}</p>` : '';
  // Một luồng xếp cột tự cân (CSS columns): nhóm ngắn dài khác nhau vẫn không để trống một bên.
  const flow = [
    sg('ai', 'nguồn ai gói claude api key thử kết nối', sourceBox(ai)),
    sg('limits', 'hạn mức token usd tháng lần chạy báo tạm dừng', `${limitsForm(v.limits)}`),
    sg('env', 'môi trường node git docker claude code kiểm tra', envBox(env)),
    sg('build', 'build worker song song commit cổng kiểm g3 g4', buildBox(v)),
    sg('github', 'github repo riêng tư quét bí mật tài khoản', githubBox(v)),
    sg('adv', 'giao diện ngôn ngữ màu sao lưu nâng cao cập nhật', uiAdvBox(v)),
  ].join('');
  const wide = [
    sg('model', 'model gói nhanh tiết kiệm cân bằng mạnh nhất agent opus sonnet haiku', modelBox(ai, v)),
    sg('team', 'đội agent việc', teamBox(ai)),
  ].join('');
  return `<section class="settings r3">${head}${errors}${quick}${jump}<div class="s2col">${flow}</div><div class="stackv swide">${wide}</div><p class="muted small" data-snone hidden>Không có cài đặt nào khớp.</p></section>`;
}
