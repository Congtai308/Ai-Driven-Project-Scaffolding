# Giao diện bản 4 · Đợt 1 (nền hiệu ứng, thanh bên, M0 thẻ lớn) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lớp hiệu ứng "đang chạy" dùng chung, thanh bên đủ mục theo bản vẽ, thẻ dự án M0 lớn theo bản 4.

**Architecture:** Giữ webview chuỗi HTML (hướng C của spec). Thêm `fx.ts` (hàm nhỏ trả lớp/HTML hiệu ứng) và một khối CSS `fx` có keyframes trong `prefers-reduced-motion: no-preference`. Sửa `sidebar-view.ts` và hàm `card()` của `projects-view.ts`; `main.ts` gán thêm `data-p`.

**Tech Stack:** TypeScript, esbuild, vitest 5 (môi trường node, test so chuỗi HTML), CSS thuần theo token `--vscode-*`.

**Spec:** `docs/superpowers/specs/2026-12-11-nang-cap-giao-dien-v4-design.md` (mục 5 dòng Thanh bên, M0; mục 6.1, 6.2, 6.7 đợt 1). Bản vẽ: `D:\aipco\rieng-tu\mockup-nang-cap\screens-v4.html` mục "Dự án (M0) · thẻ lớn".

## Global Constraints

- Màu: nền/chữ/viền từ `--vscode-*`; màu nhấn chỉ từ token `:root` của `style.css` (`--orange`, `--blue`, `--pos`, `--warn`, `--neg`, `--border`, `--sheet`). Không mã màu mới ngoài khối token.
- CSP: không thuộc tính `style=` trong HTML; độ rộng qua `data-w`, phần trăm vòng qua `data-p` (gán `--p`).
- Mọi `animation:` của lớp `fx-*` nằm trong `@media (prefers-reduced-motion: no-preference)`; chỉ animate `transform`, `opacity`, `background-position`, `box-shadow`, `stroke-dashoffset`.
- Lớp hiệu ứng chỉ gắn khi trạng thái là đang chạy (`status === 'running'` / `StepState === 'running'`).
- Chuỗi người dùng qua `esc()`; nút `<button type="button">`; trạng thái luôn có chữ hoặc ký hiệu, không chỉ màu.
- Không tràn ngang ở 300 px, 800 px, 1280 px.
- Commit theo `scripts/git-hooks/check.mjs`: `<loại>(<phạm vi>): <mô tả ≤72> [S2-43]`, không ghi Claude.

## Review Focus

1. Dự án `running` nhưng `steps` là `null` (đọc tiến độ lỗi): thẻ vẫn vẽ, không có vạch sáng, ghi "Không đọc được tiến độ." → test ở Task 3.
2. Dự án `paused`/`done` có bước còn ghi `running` (dữ liệu cũ): không gắn `fx-*` vì dự án không chạy → test ở Task 3.
3. Tên dự án dài 80 ký tự và `detail` dài: một dòng, cắt "…", có `title` → test ở Task 3 (kiểm lớp `ell` và `title`).
4. Theme tương phản cao: bỏ bóng phát sáng, vạch sáng thành màu đặc → quy tắc CSS ở Task 1, kiểm bằng ảnh chụp Task 4.
5. `stats` là `null` (mất thư mục): không có hàng 3 số, nút chính là Khôi phục/Tìm lại như cũ → test ở Task 3.

---

### Task 1: Lớp hiệu ứng dùng chung

**Files:**
- Create: `apps/extension/src/webview/fx.ts`
- Create: `apps/extension/src/webview/fx.test.ts`
- Modify: `apps/extension/src/webview/style.css` (thêm khối cuối file giữa `/* fx:start */` và `/* fx:end */`)
- Modify: `apps/extension/src/webview/main.ts:104-107` (`applySizes`)

**Interfaces:**
- Produces:
  - `fxRun(running: boolean, ...cls: FxClass[]): string` — trả `' fx-a fx-b'` (có dấu cách đầu) khi `running`, `''` khi không. `type FxClass = 'breath' | 'shim' | 'pulse' | 'ring' | 'flow' | 'spark' | 'caret' | 'sweep'`.
  - `progressBar(pct: number, running: boolean, label: string): string` — `<span class="fxbar" role="img" aria-label="${label}"><i data-w="${pct}"${running ? ' class="fx-shim"' : ''}></i>${running ? '<b class="head fx-pulse" data-l="${pct}"></b>' : ''}</span>`; `pct` kẹp 0–100, làm tròn.
  - `ringAvatar(agent: string, size: 20 | 24 | 28 | 44, running: boolean): string` — `running` thì bọc `avatar()` trong `<span class="ring fx-ring">…</span>`, không thì trả `avatar()`.
  - `applySizes` gán thêm `[data-l]` → `style.left = pct%` và `[data-p]` → `style.setProperty('--p', p)`.

- [ ] **Step 1: Viết test hỏng** (`fx.test.ts`)

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fxRun, progressBar, ringAvatar } from './fx.js';

describe('fx', () => {
  it('chỉ gắn lớp khi đang chạy', () => {
    expect(fxRun(true, 'breath', 'shim')).toBe(' fx-breath fx-shim');
    expect(fxRun(false, 'breath')).toBe('');
  });
  it('vạch tiến độ: kẹp 0–100, đầu vạch chỉ khi chạy', () => {
    expect(progressBar(140, true, 'Build 14/16')).toContain('data-w="100"');
    expect(progressBar(62.4, true, 'x')).toContain('class="head fx-pulse" data-l="62"');
    expect(progressBar(62, false, 'x')).not.toContain('head');
    expect(progressBar(-3, false, 'x')).toContain('data-w="0"');
  });
  it('vòng xoay quanh ảnh chỉ khi chạy', () => {
    expect(ringAvatar('build', 28, true)).toMatch(/^<span class="ring fx-ring">/);
    expect(ringAvatar('build', 28, false)).not.toContain('fx-ring');
  });
  it('mọi animation fx nằm trong prefers-reduced-motion: no-preference', () => {
    const css = readFileSync(new URL('./style.css', import.meta.url), 'utf8');
    const block = css.slice(css.indexOf('/* fx:start */'), css.indexOf('/* fx:end */'));
    expect(block).toContain('@media (prefers-reduced-motion: no-preference)');
    const outside = css.replace(block, '');
    expect(outside).not.toMatch(/\.fx-[a-z]+[^{]*\{[^}]*animation:/);
  });
});
```

- [ ] **Step 2: Chạy, thấy hỏng** — `npx vitest run src/webview/fx.test.ts` (trong `apps/extension`) → FAIL "Cannot find module './fx.js'".

- [ ] **Step 3: Viết `fx.ts`** theo Interfaces (dùng `avatar` từ `art.js`). Thêm khối CSS:
  - `.ring` (viền conic xoay bằng `::before`, mask vòng 2,5 px), `.fxbar` (cao 8 px, nền `color-mix(in srgb, var(--vscode-foreground) 14%, transparent)`, `<i>` màu `var(--blue)`, `.head` chấm 10 px), `.fx-sweep` (ánh quét `::after`).
  - Trong `@media (prefers-reduced-motion: no-preference)`: keyframes `fx-shim` (background-position, 1,6 s), `fx-pulse` (box-shadow, 1,8 s), `fx-ring` (rotate, 1,4 s), `fx-flow` (stroke-dashoffset, 1 s), `fx-breath` (box-shadow, 2,4 s), `fx-spark` (scale+opacity, 1,6 s), `fx-caret` (opacity steps, 1 s), `fx-sweep` (translateX, 2,6 s). Giá trị lấy từ `screens-v4.html`.
  - `body.vscode-high-contrast`: `.fx-shim { background: var(--blue) !important }`, `.fx-breath, .fx-pulse { box-shadow: none !important }`.
- [ ] **Step 4: Sửa `applySizes`** thêm 2 dòng `[data-l]`, `[data-p]`.
- [ ] **Step 5: Chạy pass** — `npx vitest run src/webview/fx.test.ts` → 4 passed.
- [ ] **Step 6: Commit** — `feat(webview): lớp hiệu ứng đang chạy dùng chung [S2-43]`.

### Task 2: Thanh bên đủ mục

**Files:**
- Modify: `apps/extension/src/webview/sidebar-view.ts`
- Test: `apps/extension/src/webview/sidebar-view.test.ts`

**Interfaces:**
- Consumes: `ringAvatar` (Task 1); `SidebarState` (không đổi contract).
- Produces: nút `data-go="M0" data-filter="waiting"` "Cần bạn" khi `s.waiting > 0`; `main.ts` xử lý `data-filter` bằng cách đặt bộ lọc M0 = `waiting` trước khi mở M0.

- [ ] **Step 1: Test hỏng** — thêm vào `sidebar-view.test.ts`:

```ts
it('mục Cần bạn có số đếm, ẩn khi 0', () => {
  expect(renderSidebar({ ...base, waiting: 2 }, null)).toMatch(/data-filter="waiting"[^>]*>.*Cần bạn.*<span class="r warn">2<\/span>/s);
  expect(renderSidebar({ ...base, waiting: 0 }, null)).not.toContain('Cần bạn');
});
it('Usage hiện % hạn mức khi đã đặt', () => {
  expect(renderSidebar({ ...base, usage: { tokens: 1_200_000, limit: 5_000_000 } }, null)).toMatch(/Usage &amp; hạn mức<\/span><span class="r">24%<\/span>/);
});
it('đội đang chạy: ảnh có vòng xoay; nghỉ: không', () => {
  expect(renderSidebar({ ...base, team: { status: 'running', agents: ['build'], active: 1, workers: 3 } }, null)).toContain('ring fx-ring');
  expect(renderSidebar({ ...base, team: { status: 'idle', agents: [], active: 0, workers: 3 } }, null)).not.toContain('fx-ring');
});
```
(`base` = hằng `state` có sẵn trong `sidebar-view.test.ts`; đổi tên trong test thành `state`.)

- [ ] **Step 2: Chạy hỏng** — `npx vitest run src/webview/sidebar-view.test.ts`.
- [ ] **Step 3: Sửa `renderSidebar`**: thêm `item('M0', 'bell', 'Cần bạn', String(s.waiting), 'warn')` ngay sau "Dự án" khi `s?.waiting` (hàm `item` thêm tham số `extra = ''` để chèn ` data-filter="waiting"`); Usage phải = `${Math.round(tokens/limit*100)}%` khi `limit > 0`; avatar đội dùng `ringAvatar(a, 24, running)` khi `running` (giữ `avatar(a,24,'off')` khi nghỉ).
- [ ] **Step 4: Sửa `main.ts`**: handler `button[data-go]` (`main.ts:69`) đọc `dataset.filter` → gán `projView.filter` (`main.ts:82`) rồi `screen('M0')`.
- [ ] **Step 5: Chạy pass** cả `sidebar-view.test.ts`.
- [ ] **Step 6: Commit** — `feat(sidebar): mục Cần bạn, % hạn mức, vòng xoay đội đang chạy [S2-43]`.

### Task 3: M0 thẻ dự án lớn

**Files:**
- Modify: `apps/extension/src/webview/projects-view.ts` (`stepper`, `card`, thêm `bigNums`)
- Modify: `apps/extension/src/webview/style.css` (khối `.pcard` dòng ~1080–1100: cỡ mới)
- Test: `apps/extension/src/webview/projects-view.test.ts`

**Interfaces:**
- Consumes: `fxRun`, `progressBar` (Task 1).
- Produces: `stepper(p)` trả `<ol class="pstep big">` mỗi bước: số/ký hiệu (`✓` xong, `!` chờ/lỗi, số 1–4 còn lại), tên bước, vạch, dòng trạng thái (`Xong` · `Đang chạy` · `Chờ bạn` · `Tạm dừng` · `Lỗi` · `–`). Bước Build khi chạy và có `stats.tasksTotal > 0`: vạch `progressBar(tasksDone/tasksTotal*100, true, 'Build x/y task')`, dòng trạng thái `x/y task`.
- Produces: `bigNums(st)` → `<dl class="bignums">` 3 ô: Token (`tokensShort`), Task build (`x/y` hoặc `–`), Đạt G4 (`x/y` hoặc `–`); không còn ô "Lần chạy" trên thẻ (vẫn ở dạng Bảng).

- [ ] **Step 1: Test hỏng** — thêm vào `projects-view.test.ts` (dùng hàm `p(over)` và `now` có sẵn trong file; trong ví dụ dưới, `running` = `p({ status: 'running' })`, `missing` = `p({ status: 'missing' })`, `stats` = một đối tượng `stats` đủ trường như các test M0 hiện có):

```ts
it('thẻ đang chạy có viền nhịp thở và vạch Build sáng theo task', () => {
  const p = { ...running, steps: { analyze: 'done', design: 'done', scaffold: 'done', build: 'running' }, stats: { ...stats, tasksDone: 14, tasksTotal: 16 } };
  const html = renderProjects([p], { filter: 'all', query: '' }, now);
  expect(html).toContain('class="pcard big fx-breath"');
  expect(html).toContain('data-w="88"');
  expect(html).toContain('14/16 task');
  expect(html).toMatch(/<span class="n">✓<\/span>Phân tích/);
});
it('không chạy thì không có fx dù bước còn ghi running', () => {
  const p = { ...running, status: 'paused', pauseReason: 'user', steps: { analyze: 'done', design: 'running', scaffold: 'pending', build: 'pending' } };
  expect(renderProjects([p], { filter: 'all', query: '' }, now)).not.toContain('fx-');
});
it('steps null: vẫn vẽ thẻ, ghi không đọc được tiến độ', () => {
  expect(renderProjects([{ ...running, steps: null }], { filter: 'all', query: '' }, now)).toContain('Không đọc được tiến độ.');
});
it('stats null: không có hàng 3 số', () => {
  expect(renderProjects([{ ...missing, stats: null }], { filter: 'all', query: '' }, now)).not.toContain('bignums');
});
it('tên dài cắt một dòng, có title', () => {
  const name = 'Hệ thống quản lý chuỗi cửa hàng đồ uống nhiều chi nhánh toàn quốc phiên bản hai';
  expect(renderProjects([{ ...running, name }], { filter: 'all', query: '' }, now)).toMatch(new RegExp(`class="name ell"[^>]*title="[^"]*${name.slice(0, 20)}`));
});
```

- [ ] **Step 2: Chạy hỏng** — `npx vitest run src/webview/projects-view.test.ts`.
- [ ] **Step 3: Sửa `card()`**: lớp `pcard big${fxRun(p.status === 'running', 'breath')}`; nút tên có `class="name ell"` và `title` = tên; chip trạng thái thêm chấm `fx-pulse` khi chạy; thay `stats` bằng `bigNums(st)`; giữ tags, meta, `handover`, `nextAction`, `more`. Nút chính của `nextAction` dùng lớp `cta` (to 36 px) thay `sm`/`link` trên thẻ (dạng Bảng giữ như cũ: truyền cờ `inCard`).
- [ ] **Step 4: CSS `.pcard.big`**: padding 18 px, bo 14 px, tiêu đề 17 px, ô biểu tượng 44 px; `.pstep.big` vạch 8 px, số bước 18 px tròn; `.bignums` lưới 3 cột, số 20 px; nút bàn giao 34 px. Lưới `.pcards` `minmax(420px, 1fr)`; dưới 760 px một cột. Màu theo token.
- [ ] **Step 5: Chạy pass** — cả file test + `npm test -w aipso` (toàn bộ, 0 fail).
- [ ] **Step 6: Commit** — `feat(m0): thẻ dự án lớn, 4 bước có số, 3 số lớn, hiệu ứng khi chạy [S2-43]`.

### Task 4: Chụp ảnh kiểm tra và mở PR

**Files:** không sửa mã (chỉ sửa nếu ảnh lộ lỗi, rồi quay lại task liên quan).

- [ ] **Step 1:** `npm run build -w aipso` rồi dựng trang xem trước theo skill `webview-ui-design` (gọi `renderSidebar`, `renderProjects` với 4 dự án mẫu: đang chạy Build 14/16, web chạy, chờ duyệt UI, tạm dừng; nhúng `dist/webview.css`; bộ biến `--vscode-*` tối, sáng, tương phản cao).
- [ ] **Step 2:** Chụp 300 px, 800 px, 1280 px × 3 theme; chạy `document.documentElement.scrollWidth <= innerWidth` → `true` ở cả 9 ảnh.
- [ ] **Step 3:** Mở từng ảnh, so với mục M0 của `screens-v4.html`; ghi lệch nếu có, sửa, chụp lại.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test -w aipso` → sạch, 0 fail; `node scripts/secret-scan.mjs .` → thoát 0.
- [ ] **Step 5:** Đẩy nhánh `feat/S2-43-giao-dien-dot-1` (tách từ `develop` sau khi #47, #48 đã gộp), mở PR vào `develop` kèm ảnh chụp tối/sáng 1280 px.

---

**Các đợt sau** (mỗi đợt một kế hoạch riêng, viết khi đợt trước đã gộp): 2 = M1 · 3 = M3 Dòng chảy VIP · 4 = M2, M3 Phân tích, M3 Duyệt kiến trúc, M11, M4 · 5 = M5, M6, M10 (kèm đổi contract mục 6.4–6.6) · 6 = M7, M8, M9, M12.
