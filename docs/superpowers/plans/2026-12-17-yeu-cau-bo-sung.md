# Yêu cầu bổ sung (CR) – kế hoạch thực hiện

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dự án đã xong 4 bước nhận yêu cầu bổ sung bằng lời (chức năng, bảng, trường, module mới, sửa giao diện tới mức thành phần) và chỉ làm phần chênh, ra web chạy được, không làm lại cả bài.

**Architecture:** Kế hoạch CR = đúng danh sách việc của luồng chính (`aipsoTasks` + `buildTeamTasks`, dựng từ trạng thái mới), giữ nguyên `id`, `inputs`, `optionalInputs`, `output`, `version`, `userInput`, `gate`; chỉ thay `run` bằng một trong ba: `keep` (trả artifact trước đó), `patch` (vá phần chênh), hoặc chạy thường. Engine ghi `meta.inputs` đúng như luồng chính nên sau CR luồng chính bỏ qua hết. Trước kế hoạch CR có một lượt "tiếp nhận" (AI hiểu yêu cầu, thêm chức năng vào `input/features.json`, ghi `input/changes.json`), để `userInput` của hai luồng trùng nhau.

**Tech Stack:** TypeScript, zod 4 (contracts), vitest, engine `runTeam`, `askStructured` (AI trả JSON), `generatePackage` (sinh khung tất định), `git merge-file` (ghép 3 bên), webview VS Code.

**Spec:** `docs/superpowers/specs/2026-12-17-yeu-cau-bo-sung-design.md`

## Global Constraints

- Dự án không có CR: mã băm `meta.inputs` của mọi việc không đổi (trường mới chỉ thêm khi danh sách CR không rỗng; schema mới `.optional()`).
- Sau một CR, chạy luồng chính: mọi việc `task.skip`, 0 lời gọi AI.
- Không ghi đè code đã build của module không bị ảnh hưởng; không xóa file khung.
- Prompt mới có phiên bản riêng: `cr-intake.v1`, `cr-spec.v1`, `cr-design.v1`, `cr-arch.v1`, `cr-ui-parts.v1`, `cr-build.v1`; không đổi phiên bản prompt có sẵn.
- Mã CR `CR-01`, `CR-02`… (2 chữ số); mã task build CR: không đổi mã T của module có sẵn; module mới nhận mã T tiếp theo.
- Một CR chạy một lúc; CR gửi khi đang chạy: `queued`.
- Tiếng Việt cho mọi chữ người dùng thấy; viết theo `docs/NHAT-KY-SUA-LOI.md` khi sửa lỗi; mỗi task kết thúc bằng `npm run lint && npm run typecheck && npx vitest run <file>` xanh và commit `feat(team|extension): … [S2-75]`.
- Ghi file trong Python trên Windows: dùng `newline=''` và không escape `\n` trong chuỗi TS (lỗi đã gặp 17/12).

## Review Focus

1. CR mơ hồ hoặc mâu thuẫn requirement cũ ("bỏ đăng nhập") → tiếp nhận trả câu hỏi; "Có điểm duyệt" dừng M2-CR, "Agent tự quyết" chọn mặc định nhỏ nhất và ghi giả định; không bao giờ viết lại cả đặc tả. Test ở Task 5.
2. Người dùng đã tự sửa file chung trong khung (vd. `router.tsx`) trước CR → ghép 3 bên giữ sửa của họ; xung đột thì phiên `CR-S` giải, không ghi đè. Test ở Task 10.
3. Bấm Tạm dừng giữa CR rồi Chạy tiếp (hoặc tải lại cửa sổ) → chạy tiếp đúng CR đó, không chạy luồng chính, không tiếp nhận lại. Test ở Task 13.
4. Module mới dùng endpoint của module cũ / trang cũ gọi endpoint mới → chủ trang cũ không đổi (ghim bố cục), module cũ không bị build lại ngoài danh sách ảnh hưởng. Test ở Task 3 và Task 11.
5. Hủy yêu cầu sau khi CR đã commit vào khung → `.aipso/` về bản sao trước CR, khung về đúng nội dung trước CR bằng commit hoàn tác (không `reset --hard`). Test ở Task 13.

---

## File Structure

Mới:
- `packages/contracts/src/extension/change.ts` – schema CR, danh sách CR đã áp, kết quả tiếp nhận.
- `packages/core/src/team/change/affected.ts` – requirement đổi, module và trang bị ảnh hưởng (so hai bản).
- `packages/core/src/team/change/intake.ts` – lượt tiếp nhận (AI) `cr-intake`.
- `packages/core/src/team/change/patch-analysis.ts` – bản vá spec, domain, accept, critic, arch.
- `packages/core/src/team/change/patch-design.ts` – bản vá thiết kế, ghim bố cục.
- `packages/core/src/team/change/ui-parts.ts` – gắn `data-part`, dàn ý, thay khối, lượt sửa khối.
- `packages/core/src/team/change/khung-patch.ts` – vá khung 3 bên.
- `packages/core/src/team/change/patch-build.ts` – runner build CR (file chung, module ảnh hưởng, giữ module khác).
- `packages/core/src/team/change/plan.ts` – `changeTasks()` ghép kế hoạch CR.
- `packages/core/src/team/change/index.ts` – export.
- `apps/extension/src/projects/changes.ts` – gửi, xếp hàng, hủy CR; đọc trạng thái cho màn hình.
- Test cạnh từng file (`*.test.ts`).

Sửa:
- `packages/contracts/src/extension/{store,runner,team,projects,messages}.ts` – đường dẫn, `RunFile.cr`, lệnh chạy CR, view, thông điệp webview.
- `packages/blueprint/src/…` – `Blueprint.layoutPin` tùy chọn.
- `packages/core/src/assemble/modules.ts` – `moduleLayout` tôn trọng `layoutPin`.
- `packages/core/src/team/agents/{analysis,build,ux,index}.ts` – `TeamInput.changes`; `userInput`/dữ liệu của spec, design, ux-pages khi có CR.
- `apps/extension/src/runner/{child,team-input}.ts` – chế độ CR.
- `apps/extension/src/extension.ts`, `apps/extension/src/panels/router.ts`, `apps/extension/src/webview/{team-view,result-view,m2-view,m11-view,story-view}.ts`, `apps/extension/src/projects/{view,story}.ts` – giao diện.
- `packages/core/src/team/profiles.ts` (+ `npm run agents:doc`), `PROCESS.md`, `docs/QUALITY_GATES.md`.

---

### Task 1: Contracts của CR

**Files:**
- Create: `packages/contracts/src/extension/change.ts`
- Modify: `packages/contracts/src/extension/store.ts` (STORE_PATHS, RunFile), `runner.ts` (lệnh start), `index.ts` (export)
- Test: `packages/contracts/src/extension/change.test.ts`

**Interfaces:**
- Produces:
  - `ChangeKind = z.enum(['feature','ui','both'])`
  - `ChangeRequest = z.object({ id: /^CR-\d{2}$/, text: string 1..4000, createdAt: IsoDate, status: z.enum(['queued','running','paused','done','failed','cancelled']), kind: ChangeKind.optional(), runId: string.optional(), backup: z.object({ aipso: string, khungHead: string }).optional(), summary: ChangeSummary.optional() })`
  - `ChangeSummary = z.object({ added: z.array(z.string()), modified: z.array(z.string()), removed: z.array(z.string()), modules: z.array(z.string()), pages: z.array(z.string()), parts: z.array(z.string()), files: z.array(z.string()), notes: z.array(z.string()) })`
  - `ChangeIntake = z.object({ kind: ChangeKind, summary: Text, features: z.array(Feature) /* thêm hoặc sửa theo id */, removeRequirements: z.array(z.string()), uiTargets: z.array(z.object({ page: z.string(), parts: z.array(z.string()), wholePage: z.boolean() })), questions: z.array(Question), assumptions: z.array(z.string()) })`
  - `AppliedChange = z.object({ id, text, kind: ChangeKind })`; `ChangeList = z.object({ changes: z.array(AppliedChange) })`
  - `STORE_PATHS.changes = 'input/changes.json'`, `STORE_PATHS.request = (id) => \`requests/${id}.json\``, `STORE_PATHS.intake = (id) => \`requests/${id}.intake.json\``
  - `RunFile.cr: z.string().optional()`; lệnh `start` thêm `cr: z.string().regex(/^CR-\d{2}$/).optional()`
  - `nextChangeId(existing: string[]): string` (CR-01 khi rỗng; số lớn nhất + 1)
  - `Feature.origin` thêm giá trị `'cr'` (chức năng do yêu cầu bổ sung thêm); dữ liệu cũ vẫn đọc được.

- [ ] **Step 1: Test** `change.test.ts`: `Feature.parse({...,origin:'cr'})` đạt; `ChangeRequest.parse` nhận bản tối thiểu `{id:'CR-01',text:'Thêm bình luận',createdAt,status:'queued'}`; từ chối `id:'CR-1'` và `text:''`; `nextChangeId([])==='CR-01'`, `nextChangeId(['CR-01','CR-09'])==='CR-10'`; `RunFile.parse` bản cũ không có `cr` vẫn đạt; `RunnerCommand.parse({type:'start',…,cr:'CR-02'})` đạt.
- [ ] **Step 2:** `npx vitest run packages/contracts/src/extension/change.test.ts` → FAIL (module không có).
- [ ] **Step 3:** Viết schema và hàm theo Interfaces.
- [ ] **Step 4:** Chạy lại → PASS; `npm run build -w @aipco/contracts`.
- [ ] **Step 5:** Commit `feat(contracts): kiểu dữ liệu Yêu cầu bổ sung [S2-75]`.

### Task 2: Luồng chính mang danh sách CR (không đổi mã băm khi chưa có CR)

**Files:**
- Modify: `packages/core/src/team/agents/analysis.ts` (`TeamInput.changes?: AppliedChange[]`; `specTask` userInput + pick), `build.ts` (`designTask` userInput + dữ liệu thiết kế), `ux.ts` (`uxPagesTask` userInput)
- Modify: `apps/extension/src/runner/team-input.ts` (đọc `input/changes.json` vào `TeamInput.changes`)
- Test: `packages/core/src/team/agents/changes-input.test.ts`, `apps/extension/src/runner/team-input.test.ts`

**Interfaces:**
- Produces: `withChanges<T extends object>(base: T, changes?: AppliedChange[]): T & { changes?: AppliedChange[] }` (chỉ thêm khóa khi mảng không rỗng) trong `analysis.ts`; dữ liệu AI của spec và design thêm `yeuCauBoSung: changes.map(c => c.text)` chỉ khi không rỗng.

- [ ] **Step 1: Test** `changes-input.test.ts`: với `changes` undefined và `[]`, `specTask(input).userInput`, `designTask(input).userInput`, `uxPagesTask(o,input).userInput` bằng đúng giá trị hiện tại (so `stableJson` với bản dựng từ input không có trường); với 1 CR, cả ba có `changes` và dữ liệu `pick` của spec có `yeuCauBoSung: ['Thêm bình luận']`. Test team-input: có `input/changes.json` thì `loadTeamInput` trả `changes`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Cài đặt; không đổi `promptVersion`.
- [ ] **Step 4:** Chạy test file + `npx vitest run packages/core/src/team` → PASS (golden không đổi: `npm run golden` Validator 0/0).
- [ ] **Step 5:** Commit `feat(team): luồng chính mang danh sách yêu cầu bổ sung đã áp [S2-75]`.

### Task 3: Ghim bố cục module (mã task và chủ trang ổn định)

**Files:**
- Modify: `packages/blueprint/src/…` (schema Blueprint: `layoutPin?: { order: string[]; pageOwner: Record<string, string | null> }`), `packages/core/src/assemble/modules.ts` (`moduleLayout`)
- Test: `packages/core/src/assemble/modules.test.ts`

**Interfaces:**
- Produces: `pinOf(bp: Blueprint): NonNullable<Blueprint['layoutPin']>` (bố cục hiện tại của bp, để ghim); `moduleLayout(bp)` khi có `bp.layoutPin`: `ordered` = module trong `order` (còn tồn tại, giữ thứ tự) rồi module mới theo thứ tự topo; `pageOwner` của route có trong pin giữ nguyên (nếu module chủ còn), route mới tính như cũ.

- [ ] **Step 1: Test**: bp mẫu ShopVN; `bp2` = bp + module mới `comments` (endpoint mới, trang mới `/comments`) và trang cũ `/products/:id` thêm api của `comments` nhiều hơn api cũ; với `bp2.layoutPin = pinOf(bp)`: `buildPlan(bp2).modules.map(m=>m.taskIds[0])` của module cũ y hệt `buildPlan(bp)`; `comments` nhận mã ngay sau mã module cuối; `moduleLayout(bp2).pageOwner.get('/products/:id')` = chủ cũ. Không có pin: kết quả `buildPlan(bp)` bằng đúng hiện tại (snapshot).
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Cài đặt; `generatePackage` không đổi khi không có pin (golden).
- [ ] **Step 4:** PASS; `npm run golden` 0/0.
- [ ] **Step 5:** Commit `feat(assemble): ghim thứ tự module và chủ trang theo blueprint [S2-75]`.

### Task 4: Tính phần chênh

**Files:**
- Create: `packages/core/src/team/change/affected.ts`
- Test: `packages/core/src/team/change/affected.test.ts`

**Interfaces:**
- Produces:
  - `changedRequirements(prev: SpecDoc, next: SpecDoc): { added: string[]; modified: string[]; removed: string[] }` (so `stableJson` từng requirement theo `id`)
  - `affectedParts(prev: Blueprint, next: Blueprint, o: { requirements: string[]; uiPages: string[] }): { modules: string[]; newModules: string[]; pages: string[]; sharedFiles: boolean }` – module có entity/endpoint/page khác nhau giữa hai bản, module sở hữu requirement đổi, module sở hữu trang trong `uiPages`; `newModules` = có trong next, không có trong prev; `sharedFiles` = entity hoặc trường đổi, hoặc route mới.

- [ ] **Step 1: Test**: sửa `constraints` của R02 → `modified:['R02']`; thêm R07 → `added`; bỏ R03 → `removed`. `affectedParts`: thêm trường vào entity của module `orders` → `modules` chứa `orders`, `sharedFiles:true`; đổi chỉ `uiPages:['/menu']` → chỉ module chủ `/menu`, `sharedFiles:false`; thêm module → `newModules`.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): tính requirement và module bị ảnh hưởng của yêu cầu bổ sung [S2-75]`.

### Task 5: Tiếp nhận yêu cầu (`cr-intake`)

**Files:**
- Create: `packages/core/src/team/change/intake.ts`
- Test: `packages/core/src/team/change/intake.test.ts`

**Interfaces:**
- Consumes: `ChangeIntake`, `askStructured`
- Produces: `CHANGE_PROMPTS = { intake: 'cr-intake.v1', spec: 'cr-spec.v1', design: 'cr-design.v1', arch: 'cr-arch.v1', uiParts: 'cr-ui-parts.v1', build: 'cr-build.v1' }`; `intakeTask(o: { cr: ChangeRequest; prev: { proposal: Proposal; confirmed: Confirmed; spec: SpecDoc; ui: UiDoc | null }; runMode: 'auto'|'review'; approved: boolean }): TeamTask<ChangeIntake>` – id `cr-intake`, agent `spec`, step `analyze`, output `{ kind: 'changeIntake', path: STORE_PATHS.intake(cr.id) }`, `userInput: { cr: cr.id, text: cr.text, approved }`. AI nhận: yêu cầu (dữ liệu), chức năng hiện có (id, name, description), requirement (id, title, featureId), trang (id, name, route, khối `data-part` nếu có). Chức năng mới mã F tiếp theo, origin `'cr'` (Task 1). Code kiểm: feature sửa phải có id tồn tại; `removeRequirements` phải tồn tại; `uiTargets.page` phải tồn tại. `runMode==='review' && !approved` → `AwaitUserError('M2', 'AIPSO đã hiểu yêu cầu bổ sung CR-01. Xem phần thay đổi ở màn "Chức năng & hỏi lại" rồi bấm Duyệt để chạy tiếp.')`; `auto` và có `questions` → chọn `suggested`, chuyển thành `assumptions`.

- [ ] **Step 1: Test** (AI giả theo mẫu `domain.test.ts`): yêu cầu "thêm bình luận có duyệt" → output có feature mới `F0n` origin `cr`; AI trả feature sửa với id lạ → lượt hỏi lại một lần kèm lỗi, vẫn lạ → task ném lỗi (không ghi bậy); `review` chưa duyệt → `AwaitUserError` màn `M2`; `auto` có câu hỏi → `assumptions` chứa "Mặc định: …", `questions` rỗng; dữ liệu gửi AI không chứa toàn bộ requirement (chỉ id, title, featureId).
- [ ] **Step 2–4:** FAIL → cài đặt (prompt theo mẫu `COMMON`, `DATA_RULE`) → PASS.
- [ ] **Step 5:** Commit `feat(team): tiếp nhận yêu cầu bổ sung [S2-75]`.

### Task 6: Vá đặc tả (`cr-spec`)

**Files:**
- Create: `packages/core/src/team/change/patch-analysis.ts` (phần spec)
- Test: `packages/core/src/team/change/patch-spec.test.ts`

**Interfaces:**
- Consumes: `ChangeIntake`, `SpecDoc`, `bannedGate`
- Produces: `patchSpecRun(prev: SpecDoc, intake: ChangeIntake, cr: ChangeRequest): TeamTask<SpecDoc>['run']` – AI nhận yêu cầu, intake, chức năng mới hoặc sửa, requirement liên quan đầy đủ (của feature bị sửa) và danh sách id+title còn lại; trả `{ requirements: SpecRequirement[] /* thêm hoặc sửa */, removed: string[] }`; requirement mới đánh mã tiếp theo bằng code (AI trả mã tạm `NEW1…`, code đổi thành `R(n+1)…` và thay trong mọi tham chiếu của bản vá). Ghép, kiểm schema `SpecDoc`; lỗi thì một lượt hỏi lại kèm lỗi; vẫn lỗi → ném `NeedsFixError` (không viết lại cả đặc tả). Chức năng mới không có requirement nào → lỗi cổng.

- [ ] **Step 1: Test**: prev 2 requirement; AI giả trả 1 mới (`NEW1`) + sửa R02 → kết quả R01 nguyên byte, R02 sửa, R03 mới, `nonFunctional` nguyên; AI trả JSON hỏng 2 lần → `NeedsFixError`; feature mới không có requirement → lần hỏi lại có chữ "chức năng F03 chưa có requirement".
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): vá đặc tả theo yêu cầu bổ sung [S2-75]`.

### Task 7: Vá Nghiệp vụ, Tiêu chí, Phản biện, Kiến trúc

**Files:**
- Modify: `packages/core/src/team/change/patch-analysis.ts`; `analysis.ts` (export `patchDomain`), `accept.ts` (export `writeBatch`), `critic.ts` (export hàm hỏi một lô)
- Test: `packages/core/src/team/change/patch-analysis.test.ts`

**Interfaces:**
- Consumes: `changedRequirements` (Task 4)
- Produces:
  - `patchDomainRun(prev: DomainModel, prevSpec: SpecDoc)` – phản hồi giả lập "requirement thêm/sửa: R…" cho `patchDomain`; không có requirement đổi → trả `prev`.
  - `patchAcceptRun(prev: Acceptance, prevSpec: SpecDoc)` – giữ kịch bản của requirement không đổi, bỏ của requirement bị bỏ, gọi `writeBatch` chỉ cho thêm/sửa (lô 15); `flows` gọi lại chỉ khi có vai trò hoặc requirement mới.
  - `patchCriticRun(prev: CriticReview, prevSpec: SpecDoc)` – chỉ hỏi lô chứa requirement thêm/sửa; giữ phát hiện cũ của requirement khác.
  - `patchArchRun(prev: ArchitectureDoc)` – không có module mới (theo intake features có module mới) → trả `prev`; có → lượt nhỏ `cr-arch.v1` xếp module mới vào kiến trúc, giữ `pattern`.

- [ ] **Step 1: Test**: sửa R02 → `patchAcceptRun` chỉ gọi 1 lô chứa R02, kịch bản R01 nguyên; không requirement đổi → 0 lời gọi AI cho domain/accept/critic; arch không module mới → 0 lời gọi, `pattern` nguyên.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): vá nghiệp vụ, tiêu chí, phản biện, kiến trúc theo phần chênh [S2-75]`.

### Task 8: Vá thiết kế module (`cr-design`)

**Files:**
- Create: `packages/core/src/team/change/patch-design.ts`
- Test: `packages/core/src/team/change/patch-design.test.ts`

**Interfaces:**
- Consumes: `DesignBundle`, `designInputs`, `pinOf` (Task 3), `blueprintOf` (export từ `build.ts`)
- Produces: `patchDesignRun(prev: DesignBundle, prevBp: Blueprint, input: TeamInput, packsDir?: string)` – AI nhận requirement thêm/sửa đầy đủ, entity/endpoint/page hiện có (dạng gọn), trả `{ data: {entities upsert theo code}, endpoints upsert theo id, pages upsert theo id, modules mới (append) }`; code ghép, module mới nối cuối, đặt `layoutPin = pinOf(prevBp)` vào kết quả để blueprint mới mang ghim. Cổng G2 của `designTask` vẫn chạy (không đổi gate).

- [ ] **Step 1: Test**: thêm requirement bình luận → design mới có entity `Comment`, endpoint mới, trang mới; entity/endpoint cũ nguyên byte; `blueprintOf(...)` của kết quả có `layoutPin` bằng `pinOf(prevBp)`; G2 trên kết quả đạt với fixture.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): vá thiết kế module theo yêu cầu bổ sung [S2-75]`.

### Task 9: Sửa giao diện theo khối (`cr-ui-parts`)

**Files:**
- Create: `packages/core/src/team/change/ui-parts.ts`
- Modify: `packages/core/src/team/ux/prompts.ts` hoặc nơi có quy tắc vẽ trang: thêm quy tắc gắn `data-part` – **chỉ** áp cho lượt vẽ trong CR (prompt `cr-ui-parts.v1`), không đổi `UX_PROMPTS` hiện có.
- Test: `packages/core/src/team/change/ui-parts.test.ts`

**Interfaces:**
- Produces:
  - `ensureParts(html: string): string` – gắn `data-part` tất định (`header`, `footer`, `main-1`, `main-2`… theo thứ tự con cấp đầu của `<main>`; không có `<main>` thì con cấp đầu của `<body>`) cho phần tử chưa có; phần tử có sẵn giữ nguyên; tách thẻ bằng bộ quét thẻ đơn giản (không thêm thư viện).
  - `outline(html: string): { id: string; tag: string; text: string }[]` (text ≤ 80 ký tự đầu).
  - `replaceParts(html: string, parts: { id: string; html: string; after?: string }[]): string` – thay đúng phần tử, phần ngoài khối giữ nguyên byte; `after` chèn khối mới.
  - `patchPagePartsRun` dùng trong ux-pages CR: AI nhận dàn ý + HTML riêng các khối đích + yêu cầu, trả `{ parts, wholePage, note }`; `wholePage` → `drawPage` với `prior` như cũ; ngược lại thay khối, chụp, đo, chạy `pageGates`; trượt → tối đa 2 lượt sửa khối kèm ảnh và lỗi.
  - `uxPagesChangeRun(prev: UiDoc, intake: ChangeIntake, …)`: trang mới vẽ thường (hướng đã chọn); trang trong `uiTargets` sửa khối; trang khác giữ.

- [ ] **Step 1: Test**: `ensureParts` trên HTML không có `data-part` gắn `header`, `main-1`, `main-2`, `footer`, chạy 2 lần cho cùng kết quả; `replaceParts` thay `main-2`, phần còn lại so `===` theo đoạn trước/sau; AI giả nhận đúng HTML của `main-2` (không có HTML `main-1`); `wholePage:true` → gọi `UX_PROMPTS.revise`; trang không nằm trong đích → 0 lời gọi.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): sửa giao diện theo khối, không vẽ lại cả trang [S2-75]`.

### Task 10: Vá khung

**Files:**
- Create: `packages/core/src/team/change/khung-patch.ts`
- Test: `packages/core/src/team/change/khung-patch.test.ts`

**Interfaces:**
- Produces:
  - `type Merge3 = (base: string, ours: string, theirs: string) => Promise<{ text: string; conflict: boolean }>`; `gitMerge3(cwd: string): Merge3` (ghi 3 file tạm trong `.aipso/tmp/merge/`, `git merge-file -p --diff3`, mã thoát >0 = xung đột).
  - `planKhungPatch(o: { oldFiles: Map<string,string>; newFiles: Map<string,string>; read: (p: string) => string | null; merge: Merge3 }): Promise<{ writes: Map<string,string>; conflicts: string[]; created: string[] }>` – luật theo spec 5.3; `docs/TASKS.md`: lấy bản mới rồi đặt lại dấu tick `[x]` của task id đã tick trong bản hiện tại, thêm mục CR do Task 11 ghi; `DECISIONS.md`, `BAO-CAO-KHUNG.md`: không ghi; file chỉ có ở bản cũ: không xóa.
  - `scaffoldChangeRun(o: { prevBp: Blueprint; writer: ScaffoldWriter; merge: Merge3; khungDir: string })` – sinh `oldFiles = generatePackage(prevBp).files` và `newFiles` từ blueprint mới (như `scaffoldTask`), gọi `planKhungPatch`, ghi `writes`, ghi `blueprint.json`, trả `ScaffoldReport` như `scaffoldTask` (cùng schema; `validator.issues` thêm "Xung đột ghép: <file>" cho mỗi xung đột). Không ném "Dựng lại khung".

- [ ] **Step 1: Test** (Merge3 thật bằng git trên thư mục tạm): file không ai sửa → bản mới; file đã sửa ở dòng khác với phần đổi → ghép sạch giữ cả hai; sửa cùng dòng → `conflicts` chứa file, nội dung hiện tại không bị ghi; file mới → `created`; TASKS.md giữ `[x] T04`; file chỉ có trong bản cũ vẫn tồn tại.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): vá khung ghép 3 bên thay vì dựng lại [S2-75]`.

### Task 11: Build của CR

**Files:**
- Create: `packages/core/src/team/change/patch-build.ts`
- Modify: `packages/core/src/team/agents/build-agent.ts` (export bộ dựng phiên build một phần để runner CR dùng lại; không đổi hành vi luồng chính), `runtime/build-context.ts` (gói ngữ cảnh CR: `docs/build/CR-01-<phần>.md`)
- Test: `packages/core/src/team/change/patch-build.test.ts`

**Interfaces:**
- Consumes: `affectedParts` (Task 4), `ChangeSummary`, `buildTeamTasks`
- Produces: `changeBuildRuns(o: { cr: ChangeRequest; affected: ReturnType<typeof affectedParts>; prevResults: Map<string, BuildPartResult>; conflicts: string[]; uiParts: { page: string; parts: string[] }[] }): Map<string /* task id */, TeamTask['run']>`:
  - `build-foundation` → nếu `affected.sharedFiles || conflicts.length`: phiên file chung (vùng `backend/prisma/**`, seed, `frontend/src/router.tsx`, file trong `conflicts`; tạo migration tên `cr_01`; G4) else `keep`.
  - `build-module:<m>`: `m ∈ newModules` → chạy thường; `m ∈ modules` → phiên CR (`cr-build.v1`: "chỉ làm phần CR-01: <requirement thêm/sửa>, trang/khối đổi kèm HTML khối"); khác → `keep` (trả `prevResults.get(id)`).
  - `build-integration` → chạy thường.
  - Ghi TASKS.md mục "## Yêu cầu bổ sung CR-01" liệt kê `CR01-S`, `CR01-<m>`, tick khi xong.

- [ ] **Step 1: Test** (shell và code-agent giả như `build-agent.test.ts`): CR chỉ sửa trang của `orders` → chỉ phiên `orders` chạy, các module khác 0 phiên, foundation `keep`; CR thêm trường → phiên file chung chạy trước module; module mới → phiên thường với mã T kế tiếp; TASKS.md có mục CR và tick đúng.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): build chỉ phần bị ảnh hưởng của yêu cầu bổ sung [S2-75]`.

### Task 12: Ghép kế hoạch CR và chứng minh luồng chính không chạy lại

**Files:**
- Create: `packages/core/src/team/change/plan.ts`, `index.ts`; export từ `packages/core/src/team/index.ts`
- Test: `packages/core/src/team/change/plan.test.ts`

**Interfaces:**
- Produces: `changeTasks(main: TeamTask[], runs: Map<string, TeamTask['run'] | 'keep'>, prev: Map<string /* kind */, unknown>): TeamTask[]` – trả bản sao từng việc, chỉ thay `run`; `'keep'` → trả `prev.get(task.output.kind)`; kiểm (ném lỗi lập trình) khi `keep` mà không có prev. `changeRunsFor(o)` gom runner của Task 6–11 theo id việc: `spec`, `domain`, `accept`, `critic`, `arch`, `arch-review`(keep), `design`, `ux-direction`(keep), `ux-pages`, `scaffold`, `build-*`.

- [ ] **Step 1: Test** (Agent giả `demoTasks`-style + `MemoryStore`): chạy luồng chính tới xong; áp CR (features thêm, changes.json) và chạy `changeTasks`; rồi chạy lại luồng chính với cùng input → mọi sự kiện là `task.skip`, số lời gọi `ctx.call` = 0. Test thứ hai: dự án không CR, `meta.inputs` của mọi artifact trước và sau khi nâng cấp code bằng nhau.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(team): kế hoạch yêu cầu bổ sung dùng chính việc của luồng chính [S2-75]`.

### Task 13: Bộ chạy và kho CR ở extension

**Files:**
- Create: `apps/extension/src/projects/changes.ts`
- Modify: `apps/extension/src/runner/child.ts`, `team-input.ts`, `apps/extension/src/extension.ts`
- Test: `apps/extension/src/projects/changes.test.ts`, `apps/extension/src/runner/child.test.ts`

**Interfaces:**
- Produces (`changes.ts`): `submitChange(dir, text, now): Promise<ChangeRequest>` (status `queued`, lưu bản sao `.aipso/` bằng `backupAipso` và `khungHead`); `openChange(dir): Promise<ChangeRequest | null>` (CR `queued|running|paused|failed` cũ nhất); `cancelChange(dir, id): Promise<void>` (khôi phục `.aipso/` từ bản sao, khung: `git revert --no-edit <khungHead>..HEAD` nếu có commit mới; status `cancelled`); `approveIntake(dir, id)`; `listChanges(dir)`.
- `child.ts`: lệnh `start` có `cr` → (1) chạy `intakeTask` một mình (dừng nếu chờ duyệt); (2) ghi `features.json` (thêm hoặc sửa feature), `changes.json` (thêm CR), `answers` giữ `proposalHash`; (3) `loadTeamInput` lại; (4) `aipsoTasks` + `buildTeamTasks` (luôn có bước build khi khung đã build) → `changeTasks(…)`; (5) `run.json.cr`, cập nhật `requests/CR-xx.json` (status, runId, summary). Intake đã có (artifact intake còn hợp lệ) → bỏ qua bước (1)–(2).
- `extension.ts`: "Chạy tiếp" khi `openChange(dir)` khác null → chạy CR đó; CR `queued` tự chạy sau khi lần chạy hiện tại xong.

- [ ] **Step 1: Test**: `submitChange` hai lần → CR-01, CR-02 đều `queued`; `openChange` trả CR-01; `cancelChange` sau khi khung có commit mới → nội dung file khung bằng trước CR và lịch sử còn commit (đếm `git log`); child với Agent giả: CR tạm dừng ở M2 (review) → `run.json.cr==='CR-01'`, `requests/CR-01.json.status==='paused'`; chạy lại sau `approveIntake` → không gọi lại intake, đi hết, status `done`.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Commit `feat(extension): gửi, chạy tiếp, hủy yêu cầu bổ sung [S2-75]`.

### Task 14: Màn hình

**Files:**
- Modify: `packages/contracts/src/extension/messages.ts` (webview→ext: `change.submit {text}`, `change.cancel {id}`, `change.approve {id}`; `ProjectView.changes?: ChangeRequest[]`, `ProjectView.done4: boolean`), `apps/extension/src/panels/router.ts`, `apps/extension/src/projects/view.ts`, `apps/extension/src/webview/{team-view,result-view,m2-view,m11-view,story-view,main}.ts`, `apps/extension/src/projects/story.ts`, `style.css`
- Test: các `*-view.test.ts`, `router.test.ts`

**Interfaces:**
- Đội Agent và M4 khi `done4 && !running`: dải "Đã xong 4 bước" + ô "Yêu cầu bổ sung" (textarea ≤ 4000 ký tự, nút "Gửi yêu cầu", gợi ý "Ví dụ: thêm bình luận có duyệt cho bài viết; trang chủ đổi khối tin nổi bật thành 3 cột"); danh sách CR (mã, trạng thái, tóm tắt, nút "Hủy yêu cầu" khi chưa xong hoặc vừa xong).
- M2 chế độ CR (`view.changes` có CR chờ duyệt): bảng chức năng thêm/sửa, requirement sẽ bỏ, khối giao diện đích, câu hỏi; nút "Duyệt và chạy tiếp" → `change.approve`.
- M11 sau khi build: ô yêu cầu sửa giao diện gửi `change.submit` (CR loại ui) thay vì `ui.request`.
- Story: mốc "Yêu cầu bổ sung CR-01: <tóm tắt>" kèm token, thời gian.

- [ ] **Step 1: Test**: `renderTeam` với snapshot done + view `done4:true` có textarea và nút `data-action="change.submit"`; đang chạy thì không có; M2 chế độ CR hiện "CR-01" và feature mới; router chuyển `change.submit` gọi `submitChange`; text rỗng bị từ chối.
- [ ] **Step 2–4:** FAIL → cài đặt → PASS.
- [ ] **Step 5:** Chụp Team và M4 ở 390 và 1280 px (Playwright, theo `webview-ui-design`), mở ảnh kiểm, sửa; commit `feat(extension): màn Yêu cầu bổ sung [S2-75]`.

### Task 15: Tài liệu, kiểm toàn bộ, chạy thử

**Files:**
- Modify: `packages/core/src/team/profiles.ts` (Agent tổng: dòng flow về CR; Spec, Thiết kế, UX/UI, Build: dòng vá), chạy `npm run agents:doc`; `PROCESS.md`, `docs/QUALITY_GATES.md`; `CLAUDE.md` mục 8 một dòng.

- [ ] **Step 1:** `npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage && npm run golden && npm run package:ext` → tất cả thoát 0, golden 0/0.
- [ ] **Step 2:** Chạy thử Agent giả qua `dist/runner.cjs` một CR thêm module có bảng mới tới G4 (shell giả) – ghi kết quả.
- [ ] **Step 3:** (Cần người dùng đồng ý, tốn token) chạy thật một CR trên bản sao WEB Tin Tức; ghi token, thời gian, so với chạy lại cả bài.
- [ ] **Step 4:** Cập nhật PROCESS/QUALITY_GATES theo kết quả thật (NOT RUN nếu bỏ); commit `docs: yêu cầu bổ sung [S2-75]`.
