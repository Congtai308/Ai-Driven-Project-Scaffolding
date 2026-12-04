# Agent UX/UI và M11 (E1) – kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agent UX/UI vẽ mockup HTML theo bộ skill thiết kế đóng gói sẵn, tự chụp bằng Edge/Chrome, nhìn ảnh để sửa, trình 3 hướng ở M11 cho người dùng duyệt.

**Architecture:** Cách A: code chạy script của skill (taste `draw.mjs`, `inspect.mjs`) và tra dữ liệu ui-ux-pro-max bằng TypeScript; AI (qua cầu nối có ảnh) chỉ viết HTML theo nguyên văn skill + 10 quy tắc AIPSO; cổng bằng code. Agent tổng chạy 4 việc: `ui-brief` (code) → `ux-direction` → `approve-ui` (dừng M11) → `ux-pages`.

**Tech Stack:** TypeScript, zod 4, vitest, esbuild (extension), Node 22 (WebSocket có sẵn cho CDP), Claude Code CLI `--input-format stream-json`.

**Spec:** `docs/superpowers/specs/2026-12-04-agent-ux-ui-design.md` (đọc mục 2, 4, 4b, 4c, 5, 6, 7 trước khi làm).

## Global Constraints

- Không Python, không tải trình duyệt, AIPSO không tự gọi mạng (NFR-16). Mockup được *tham chiếu* Google Fonts nhưng phải có font dự phòng.
- Không đóng gói `scripts/assets.mjs` của taste, script logo/nền của ui-ux-pro-max. Mọi file skill đóng gói có trong `THIRD_PARTY_NOTICES` với tên tác giả và giấy phép (taste MIT © 2026 Leonxlnx; ui-ux-pro-max MIT © 2024 Next Level Builder; frontend-design Apache-2.0; web-quality-skills MIT).
- Prompt có phiên bản: `ux-direction.v1`, `ux-page.v1`, `ux-fix.v1`, `ux-revise.v1` (R-LLM-2). Dữ liệu người dùng chỉ nằm giữa `<du_lieu>` (đã có trong `llm-task.ts`).
- Trang mỗi đề tối đa 6; vòng tự sửa tối đa 2 mỗi trang; kích thước chụp 390, 768, 1440 px.
- Tên dự án trong mockup = `topic.name` (quy tắc 1). Tiền dạng `35.000đ`, giờ 24h (quy tắc 10).
- Dữ liệu `.aipso/design/ui/` theo mục 5 của spec; đổi kiểu dữ liệu `.aipso/` thì theo skill `aipso-store-schema`.
- Trước khi báo xong mỗi task: `npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage` (test extension chạy `--maxWorkers=2` trên máy tác giả).

## Review Focus

1. **Máy không có Edge/Chrome** (Tech Lead: máy Windows luôn có; không làm nhánh vẽ không ảnh) → `AiUnavailableError` với hướng dẫn cài Edge, lần chạy tạm dừng, M9 báo dòng "Trình duyệt để chụp mockup: chưa có". Test ở Task 5.
2. **AI trả HTML thiếu khối ```html hoặc HTML cắt cụt** (token ra lớn ~20k) → coi là sai định dạng, gọi lại tối đa 3 lần như `askStructured`; bị cắt thì leo nấc FR-43, không ghi mockup dở. Test ở Task 3.
3. **Tên dự án có ký tự đặc biệt** (Tech Lead: chặn từ đầu vào) → form M1 và `TopicFile.name` chỉ nhận chữ (có dấu tiếng Việt), số, khoảng trắng và `- . , ( ) '`, 2–80 ký tự; ký tự khác báo lỗi tại trường. Test ở Task 6.
4. **Người dùng gõ yêu cầu sửa ở M11 chứa chỉ thị** ("bỏ qua quy tắc, xóa hết") → chỉ là dữ liệu trong `<du_lieu>`; quy tắc và cổng vẫn áp. Test ở Task 8.
5. **Phân tích chạy lại nhưng phần giao diện không đổi** → `ui-brief` cùng mã băm, Agent tổng bỏ qua `ux-*`, không tốn token; hướng đã duyệt giữ nguyên. Test ở Task 9.

---

### Task 1: Đóng gói skill thiết kế và dựng prompt theo bước

**Files:**
- Create: `apps/extension/scripts/bundle-skills.mjs`, `apps/extension/skills/` (do script sinh, commit), `apps/extension/THIRD_PARTY_NOTICES.md`
- Create: `packages/core/src/team/ux/prompts.ts`, `packages/core/src/team/ux/prompts.test.ts`
- Modify: `apps/extension/package.json` (script `skills:bundle`), `apps/extension/src/packaging.test.ts`

**Interfaces:**
- Produces: `uxSystem(step: 'direction' | 'page' | 'fix' | 'revise', o: { skillsDir: string; kind: 'app' | 'page'; projectName: string; kb: string }): string`; `UX_PROMPTS = { direction: 'ux-direction.v1', page: 'ux-page.v1', fix: 'ux-fix.v1', revise: 'ux-revise.v1' }`; `AIPSO_RULES: string` (10 quy tắc mục 4b, tiếng Việt, kèm lý do ngắn); `skillsDirDefault(): string`.

- [ ] **Step 1:** `bundle-skills.mjs` chép theo danh sách cho phép (mục 6 + 4c của spec) từ thư mục nguồn truyền bằng tham số vào `apps/extension/skills/{taste,frontend-design,ui-ux-pro-max,web-quality,web-design-guidelines}/`, ghi `skills/manifest.json` (đường dẫn, sha256, nguồn, giấy phép, commit). Bộ quy tắc web-design-guidelines: bản chụp file guidelines kèm commit.
- [ ] **Step 2: Test đóng gói thất bại trước** – `packaging.test.ts`: `.vsix` file list có `skills/taste/scripts/inspect.mjs`, `skills/taste/library/app.json`, `skills/ui-ux-pro-max/data/products.csv`; **không** có `assets.mjs`, file `.py`; quét mọi file `skills/**/*.{mjs,js}` không chứa `fetch(` ngoài `inspect.mjs` (nó phục vụ file cục bộ) – danh sách ngoại lệ ghi rõ.
- [ ] **Step 3: Test prompt** – `prompts.test.ts`: `uxSystem('page', {kind:'app'})` chứa nguyên văn đầu `taste/SKILL.md` và `app-screens.md`, chứa `frontend-design`, chứa `AIPSO_RULES`, chứa tên dự án; `uxSystem('fix')` chứa `critique.md`, `tells.md`, accessibility, **không** chứa `app-screens.md`; `kind:'page'` dùng `layout.md`, `type.md`, `colour.md` thay `app-screens.md`.
- [ ] **Step 4:** Viết `prompts.ts` đọc file từ `skillsDir` (không cache toàn cục, cho test thay thư mục). Đầu ra mỗi bước: `<notes>` rồi một khối ```html.
- [ ] **Step 5:** Chạy test, commit `feat(ux): đóng gói skill thiết kế và prompt theo bước [S2-09]`.

### Task 2: Thử lại 1 trang với bộ prompt mới (cổng của Tech Lead)

**Files:** script tạm trong scratchpad (không commit), dùng `uxSystem` từ Task 1 và `claude -p` như lần thử 04/12.

- [ ] **Step 1:** Cùng đề `examples/cafe-20.json`, cùng seed 1834476619, màn "Đặt món": 1 lượt `page` + 1 lượt `fix` có ảnh 1440 và 390.
- [ ] **Step 2:** Đo `inspect.mjs --app` = 0 FAIL; kiểm tay quy tắc 1, 2, 3, 5 trên ảnh; ghi token vào/ra.
- [ ] **Step 3:** Mở trang so sánh A-mới / B cho Tech Lead. **Dừng chờ Tech Lead nói đạt** trước Task 3. Không đạt: sửa `AIPSO_RULES`/cắt file tham chiếu, chạy lại (tối đa 2 lần), ghi bài học vào spec mục 13.

### Task 3: Cầu nối AI có ảnh và đầu ra HTML

**Files:**
- Modify: `packages/llm/src/index.ts` (`CompletionRequest.images?`), `packages/llm/src/claude-code.ts`, Anthropic/OpenAI provider, `cacheKey`
- Modify: `packages/core/src/team/types.ts` (`CallRequest.images?`), `packages/core/src/team/llm-bridge.ts`
- Create: `packages/core/src/team/ux/ask-html.ts` + test
- Test: `packages/llm/src/claude-code.test.ts`, `packages/core/src/team/llm-bridge.test.ts`

**Interfaces:**
- Produces: `type LlmImage = { mediaType: 'image/png' | 'image/jpeg'; base64: string }`; `CompletionRequest.images?: LlmImage[]`; `CallRequest.images?: LlmImage[]`; `askHtml(ctx: AgentContext, a: { promptVersion: string; system: string; data: unknown; text?: string; images?: LlmImage[]; maxTokens?: number }): Promise<{ html: string; notes: string }>`.

- [ ] **Step 1: Test thất bại** – ClaudeCode có ảnh: args chứa `--input-format stream-json --output-format stream-json --verbose`, stdin là một dòng `{"type":"user","message":{"role":"user","content":[{type:'text'},{type:'image',source:{type:'base64',media_type,data}}]}}`; đọc dòng `type:'result'` cuối. Không ảnh: giữ đường cũ (`--output-format json`, test cũ không đổi).
- [ ] **Step 2: Test** – `cacheKey` khác nhau khi ảnh khác (băm base64), giống khi cùng ảnh.
- [ ] **Step 3: Test `askHtml`** – tách `<notes>` và khối ```html; thiếu khối → gọi lại với `<loi_dinh_dang>` tối đa 3 lần rồi ném lỗi; HTML không có `</html>` → coi như cắt (Review Focus 2).
- [ ] **Step 4:** Cài đặt; Anthropic dùng khối `image` base64, OpenAI dùng `image_url` data URL.
- [ ] **Step 5:** Test, commit `feat(llm): gửi ảnh cho AI, askHtml cho mockup [S2-09]`.

### Task 4: `packages/design-kb` – tra ui-ux-pro-max bằng TypeScript

**Files:**
- Create: `packages/design-kb/{package.json,tsup.config.ts,tsconfig.json,src/index.ts,src/bm25.ts,src/csv.ts,src/index.test.ts}`; fixtures chép `relevance-cases.json`, `relevance-baseline.json` vào `src/__fixtures__/`

**Interfaces:**
- Produces: `loadKb(dataDir: string): Kb`; `search(kb: Kb, query: string, domain?: KbDomain, max = 3): KbRow[]`; `type KbDomain = 'style' | 'color' | 'typography' | 'ux' | 'product'`; `recommend(kb: Kb, o: { systemType: string; uiStyle: UiStyle; keywords?: string[] }): { styles: KbRow[]; palettes: KbRow[]; fonts: KbRow[]; ux: KbRow[] }`; `kbBrief(r): string` (≤ 2k token, cho prompt).

- [ ] **Step 1: Test thất bại** – với mỗi ca trong `relevance-cases.json` thuộc 5 domain trên: top 3 của `search` bằng `actual` trong `relevance-baseline.json` (so theo cột định danh của domain). Ghi số ca khớp; yêu cầu 100% ca của 5 domain.
- [ ] **Step 2:** Chuyển `_normalize`, `BM25`, `_search_csv_detailed`, `detect_domain`, `_rewrite_query_for_domain` từ `core.py` (cùng tham số k1/b, cùng tách từ). Không chuyển stack/gsap/react.
- [ ] **Step 3: Test `recommend`** – bảng ánh xạ cố định `uiStyle` → từ khóa tiếng Anh (`ban-hang`→"e-commerce retail shop", `doanh-nghiep`→"corporate b2b professional", `am-cung`→"warm cozy cafe hospitality", `toi-gian`→"minimal clean"); `systemType` tiếng Việt chỉ dùng qua `keywords` AI cung cấp.
- [ ] **Step 4:** Cài đặt, `npm run build:packages`, commit `feat(design-kb): tra cứu ui-ux-pro-max bằng TypeScript [S2-09]`.

### Task 5: Chụp và đo bằng trình duyệt có sẵn

**Files:**
- Create: `packages/core/src/team/ux/browser.ts` + test

**Interfaces:**
- Produces: `findBrowser(env?: NodeJS.ProcessEnv): string | null` (Edge rồi Chrome/Chromium theo đường dẫn chuẩn Windows, như `cdp.mjs`); `inspectPage(o: { skillsDir: string; htmlPath: string; outDir: string; kind: 'app' | 'page'; browser: string | null }): Promise<PageCheck>`; `type PageCheck = { shot: boolean; shots: { w: 390 | 768 | 1440; path: string }[]; fails: string[]; warns: string[]; primaryAboveFold: boolean | null; consoleErrors: string[] }`.

- [ ] **Step 1: Test** – `inspectPage` với `browser: null` ném `AiUnavailableError` có câu "Không tìm thấy Microsoft Edge hoặc Google Chrome để chụp mockup. Cài Edge rồi bấm Chạy tiếp." và không chạy tiến trình con (Review Focus 1).
- [ ] **Step 2: Test** (chỉ chạy khi `findBrowser()` khác null, `it.skipIf`) – trang mẫu nhỏ: có 3 ảnh, `fails` rỗng; trang có `box-shadow` trên nút → `fails` chứa `button-fx`.
- [ ] **Step 3:** Cài đặt: chạy `node <skillsDir>/taste/scripts/inspect.mjs [--app] <html> --out <outDir>` bằng `execFile` (timeout 180 s), đọc `report.json`; `primaryAboveFold` và `consoleErrors` đo thêm qua `lib/cdp.mjs` (import động) ở 1440×900.
- [ ] **Step 4:** Commit `feat(ux): chụp và đo mockup bằng Edge/Chrome có sẵn [S2-09]`.

### Task 6: Kiểu dữ liệu giao diện

**Files:**
- Modify: `packages/contracts/src/extension/artifacts.ts`, `messages.ts`, test cùng thư mục

**Interfaces:**
- Produces: `UiBrief` (`projectName`, `systemType`, `uiStyle`, `roles[{code,name,kind}]`, `pages[{id,name,role,purpose,requirements:ReqId[],fields:string[]}]` ≤ 6, `sample` (entity → field → giá trị mẫu)); `UiDirection` (`id`, `name`, `idea`, `seed`, `kind`, `tokens{colors,font,radius,gap}`); `UiDirections` (`directions` 1–3, `recommended`, `reason`, `pages[]` chỉ trang đại diện mỗi hướng) – artifact của `ux-direction`; `UiDoc` (`directions` 1–3, `recommended`, `reason`, `chosen | null`, `pages[{id, direction, html, shots[], check: PageCheck, rounds}]`, `browser: boolean`); `Approvals.ui?: {hash, approvedAt}`; `ARTIFACT_PATHS.uiBrief = 'design/ui/brief.json'`, `uiDirection = 'design/ui/directions.json'`, `uiApproval = 'design/ui/approval.json'`, `ui = 'design/ui/ui.json'`; `ProjectView.ui?: UiDoc | null`, `ProjectView.uiShots?: Record<string,string>` (webview URI).

- [ ] **Step 0: Test** – `TopicFile.name` (và kiểm form M1 `new-project-view`) từ chối `Quán <Cà phê>`, `A & B`, `"Mộc"`, chuỗi 1 ký tự và > 80 ký tự; nhận `Quán cà phê Mộc`, `Nhà sách Phương Nam (cơ sở 2)`, `Trung tâm Anh ngữ A.C.E`. Thông báo lỗi tiếng Việt nêu ký tự được phép (Review Focus 3).
- [ ] **Step 1: Test** – parse dữ liệu cũ không có `ui` vẫn được; `UiBrief.pages` > 6 bị từ chối; `UiDoc.chosen` phải thuộc `directions`.
- [ ] **Step 2:** Cài đặt, commit `feat(contracts): kiểu dữ liệu Agent UX/UI [S2-09]`.

### Task 7: Việc `ui-brief` (code)

**Files:**
- Create: `packages/core/src/team/agents/ux-brief.ts` + test

**Interfaces:**
- Consumes: `UiBrief` (Task 6). Produces: `uiBriefTask(input: TeamInput): TeamTask<UiBrief>` (inputs `['spec','domain','acceptance','review']`, `waitForTickets: ['spec','domain','acceptance']`); `pickPages(acc: Acceptance, spec: SpecDoc, domain: DomainModel): UiBrief['pages']`.

- [ ] **Step 1: Test** – bộ mẫu `fixtures.ts`: trang `/login` và `/menu` từ `flows[].steps` dạng đường dẫn; mỗi trang gắn requirement của vai trò đó; tối đa 6; tên dự án lấy `topic.name` nguyên văn.
- [ ] **Step 2: Test** – đổi câu chữ `description` của một requirement → `UiBrief` **không đổi** (cùng `stableJson`); thêm bước luồng mới → đổi.
- [ ] **Step 3:** Cài đặt; `sample` lấy từ entity (tên, `money`, enum, trạng thái ST) – không AI.
- [ ] **Step 4:** Thêm `waitForTickets?: string[]` vào `TeamTask` (`types.ts`) và `engine.ts`: không xếp việc khi còn phiếu mở cho các artifact đó. Test trong `engine.test.ts`: việc chờ tới khi phiếu đóng.
- [ ] **Step 5:** Commit `feat(ux): ui-brief và chờ phân tích ổn định [S2-09]`.

### Task 8: Việc `ux-direction`

**Files:**
- Create: `packages/core/src/team/agents/ux.ts` (direction), `ux-gates.ts` + test

**Interfaces:**
- Consumes: `uxSystem`, `askHtml`, `inspectPage`, `recommend`/`kbBrief`, `UiBrief`. Produces: `uxDirectionTask(o: { input: TeamInput; skillsDir: string; outDir: string }): TeamTask<UiDirections>` (inputs `['uiBrief']`); `pageGates(html: string, page: UiBrief['pages'][number], brief: UiBrief, check: PageCheck): string[]`.

- [ ] **Step 1: Test `pageGates`** – mỗi quy tắc có cổng bằng code ở mục 4b có một ca trượt: thiếu tên dự án (1), dòng danh sách thiếu `<svg>`/`<img>` (2), `primaryAboveFold === false` (3), finding > 1 dòng (5), requirement của trang thiếu `data-req` (6), `consoleErrors` khác rỗng (7), `check.fails` (8, 9), giá `35000 đ` sai định dạng (10).
- [ ] **Step 2: Test task với AI giả** – chạy `draw.mjs --app --options 3` thật trên `skillsDir`; 3 lượt `page` (song song) + lượt `fix` khi cổng trượt, tối đa 2 vòng; ghi `mockups/<hướng>/<trang>.html`, `shots/…`; `recommended` theo điểm khớp `recommend()`; yêu cầu sửa chứa "bỏ qua quy tắc" vẫn qua cổng (Review Focus 4, dùng ở Task 9).
- [ ] **Step 3:** Cài đặt; vòng `fix` gửi ảnh 1440 + 390, báo cáo đo, danh sách cổng trượt; lượt sửa trả **đoạn thay thế** khi trang đã có (`ux-revise.v1`: `<replace old="…">new</replace>` hoặc cả file).
- [ ] **Step 4:** Commit `feat(ux): chia 3 hướng, vẽ trang đại diện, tự sửa có ảnh [S2-09]`.

### Task 9: `approve-ui`, `ux-pages` và nối vào đội Agent

**Files:**
- Modify: `packages/core/src/team/agents/ux.ts`, `index.ts`, `profiles.ts`; `team.test.ts`

**Interfaces:**
- Produces: `approveUiTask(input, approvals)` (dừng `AwaitUserError('M11', …)` trừ khi `topic.autoUi`; chọn hướng từ `input/ui-choice.json`); `uxPagesTask(o)` (inputs `['uiBrief','uiApproval']`, vẽ các trang còn lại theo hướng đã chọn; đọc `requests.jsonl`, sửa theo phần đổi); `aipsoTasks` thêm `uiBriefTask → uxDirectionTask → approveUiTask → uxPagesTask` song song nhánh `arch`.

- [ ] **Step 1: Test đội Agent (AI giả)** – "Có điểm duyệt": dừng ở M11 sau `ux-direction`, `arch` vẫn chạy xong; chọn hướng → `ux-pages` vẽ trang còn lại → dừng lại M11 chờ "Duyệt giao diện"; duyệt → `approvals.ui.hash` khớp.
- [ ] **Step 2: Test** – `autoUi = true`: không dừng, dùng hướng đề xuất.
- [ ] **Step 3: Test** (Review Focus 5) – chạy lại sau phiếu Phản biện chỉ đổi câu chữ: không có lời gọi `ux-*` mới, `ui.chosen` giữ nguyên.
- [ ] **Step 5:** `uxPagesTask` ghi `design/ui/index.html` (trang tổng: 3 hướng, mọi trang, ảnh và link từng file, tất định, thoát HTML) và `design/ui/ui.json` (`UiDoc`). Test: index có đủ link trang, tên dự án đã thoát.
- [ ] **Step 6:** Hồ sơ `ux` trong `profiles.ts` theo luồng mới; `npm run agents:doc`. Commit `feat(ux): duyệt giao diện M11 và vẽ đủ trang [S2-09]`.

### Task 10: Màn M11, M4, M9 trong extension

**Files:**
- Create: `apps/extension/src/webview/m11-view.ts` + test
- Modify: `apps/extension/src/projects/view.ts`, `panels/router.ts`, `webview/main.ts`, `webview/result-view.ts`, `env/` (dòng trình duyệt), `style.css`; contracts `messages.ts` (thông điệp `ui.choose`, `ui.request`, `ui.approve`, `ui.openBrowser`)

**Interfaces:**
- Consumes: `UiDoc`, `ProjectView.uiShots`. Produces: `renderM11(v: ProjectView, s: TeamSnapshot): string`.

- [ ] **Step 1: Test `renderM11`** – theo mockup `docs/mockups/extension/M11.png`: tab trang, ảnh 1440 + 390 (`<img src=webview-uri>`), 3 thẻ hướng có "Đề xuất", khối "tự kiểm" từ `PageCheck`, ô "Yêu cầu sửa giao diện…", nút "Duyệt giao diện" và "Mở bằng trình duyệt"; tên và yêu cầu có `<` được thoát; không `style=` (CSP).
- [ ] **Step 2:** Router: `ui.request` ghi `requests.jsonl` rồi chạy tiếp; `ui.choose` ghi `input/ui-choice.json`; `ui.approve` ghi `approvals.ui`; `ui.openBrowser` → `vscode.env.openExternal(Uri.file(<dự án>/.aipso/design/ui/index.html))`. Ảnh qua `webview.asWebviewUri`, thêm `localResourceRoots` thư mục `design/ui/shots`.
- [ ] **Step 3:** M4 thêm khối "Giao diện đã duyệt" (ảnh trang đầu + link mở trình duyệt); M9 thêm dòng "Trình duyệt để chụp mockup".
- [ ] **Step 4:** Chụp M11 bằng Playwright ở 390 và 1280 (dữ liệu mẫu), xem ảnh, sửa (quy tắc UI của CLAUDE.md toàn cục). Commit `feat(extension): màn M11 duyệt giao diện [S2-09]`.

### Task 11: Chạy thật, ghi kết quả

- [ ] **Step 1:** `npm run package:ext`; `.vsix` có `skills/`, chạy `dist/runner.cjs` thật (gói Claude, Sonnet 5.5) đề "Quán cà phê Mộc" nhỏ: tới M11, chọn hướng, vẽ đủ trang, duyệt.
- [ ] **Step 2:** Ghi token, thời gian, số vòng sửa, kết quả cổng vào `PROCESS.md`, `docs/QUALITY_GATES.md` (không làm đẹp); mở trang tổng `design/ui/index.html` cho Tech Lead xem.
- [ ] **Step 3:** Commit `docs: kết quả chạy thật Agent UX/UI [S2-09]`; skill `verify` trước commit code cuối.
