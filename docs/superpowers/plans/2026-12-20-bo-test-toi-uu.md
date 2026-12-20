# Kế hoạch: Bộ test chặt và gọn (S2-93)

> **Cách thực hiện:** làm lần lượt từng task, mỗi task theo TDD (viết test trượt → code → test đạt → commit). Đánh dấu `- [ ]`.

**Mục tiêu:** sửa 6 lỗ hổng của bộ test hiện tại (`docs/KIEM-THU-VA-TIEU-CHI.md`) và gộp các chỗ kiểm trùng, để "đạt" luôn có
nghĩa là code đúng đặc tả. Mỗi lần build tốn ít thời gian và token hơn.

**Cách làm:** mọi chốt chặn mới đều bằng code, tất định, không gọi thêm AI. Chỗ nào đang gọi AI thì giữ nguyên số lời gọi hoặc
giảm bớt. Chỗ kiểm trùng gộp về một hàm dùng chung, kết quả lưu theo mã băm để không chạy lại.

**Công nghệ:** TypeScript, vitest (AIPSO), Playwright 1.62 + Jest 30 (khung), zod 4.

**Đặc tả gốc:** `docs/KIEM-THU-VA-TIEU-CHI.md` (danh mục test hiện tại), mục "Lỗ hổng" của phân tích ngày 20/12/2026 (ghi lại ở mục 1 dưới đây).

## Ràng buộc chung

- Đầu ra khung tất định từng byte (R-GEN); golden: Validator 0 lỗi, 0 cảnh báo.
- Đổi prompt Agent → tăng `PROMPT_VERSIONS` / phiên bản prompt của Agent đó (R-LLM).
- Không thêm thư viện mới vào gói, trừ khi ghi rõ ở task (R-VER: major ≥ 3 tháng, `npm audit` sạch).
- Dự án cũ mở được: trường mới trong `.aipso/` dùng `.default()`/`.optional()`; dự án đã build bấm Chạy tiếp không bị làm lại cả đội (L-13, L-14, L-15).
- Build Agent không được sửa `acceptance/**`; báo cáo `docs/BAO-CAO-DU-AN.md` ghi mọi thay đổi test.
- Tài liệu, commit, PR bằng tiếng Việt; tiêu đề PR dạng `S2-93 …`.

## Lưu ý khi review

1. Dự án cũ đã build xong, chưa có các trường mới: Chạy tiếp phải coi như đạt, không chạy lại test hay build.
2. Agent Test sửa test và trích "căn cứ" là một câu có trong đặc tả nhưng không chứa giá trị mới: phải bị từ chối, không lọt qua kiểm chuỗi con.
3. Đề không có NFR đo được (chỉ có câu chữ): không sinh test NFR, báo cáo ghi "không kiểm tự động được", G4 không trượt vì thiếu.
4. Module đầu tiên (chưa có module nào xong): bộ hồi quy rỗng, không được chạy cả bộ test.
5. Playwright báo lỗi dựng (DB không bật) ở lần chạy lại test trượt: là lỗi môi trường, không tính là test chập chờn hay code sai.

---

## 1. Lỗ hổng cần sửa và cách sửa

| # | Lỗ hổng | Cách sửa | Task |
|---|---|---|---|
| L1 | Agent Test tự chấm test của mình, có thể nới giá trị kỳ vọng cho khớp code | Chốt bằng code: bản sửa chỉ được đổi phần kỳ vọng; giá trị mới phải có **căn cứ** trích nguyên văn từ đặc tả/seed (code kiểm); giá trị mới trùng đúng giá trị code trả về mà không có căn cứ thì từ chối; trần 20% số test được sửa, vượt trần thì dừng hỏi người dùng | T2 |
| L2 | Bước `test` của khung chỉ có 1 test health; Build không phải viết unit test | G4 module chạy Jest **của riêng module** kèm ngưỡng độ phủ service (dòng ≥ 70%); nền tảng và tích hợp giữ như cũ | T6 |
| L3 | NFR có số đo không có test | Code (không AI) đọc `metric` dạng số đo hiểu được (thời gian phản hồi, số bản ghi/trang…) → sinh `acceptance/nfr/*.spec.ts`; chạy ở G4 tích hợp | T7 |
| L4 | Không kiểm giao diện build ra khớp mockup M11 | G4 tích hợp mở các trang có mockup, đo bằng code: màu nền/nhấn, font, bo góc khớp `DesignTheme`; nút chính trong màn đầu; không lỗi console | T8 |
| L5 | Số kỳ vọng không được kiểm trước khi chạy | "Máy tính seed": code tính lại các kỳ vọng tính được từ seed (đếm, giá trị theo mã/id, sắp xếp) ngay ở cổng sinh test; sai thì lô làm lại như lỗi Validator | T3 |
| L6 | Lỗi lây sang module đã xong bị phát hiện muộn | G4 module chạy thêm **bộ hồi quy**: 1 test luồng đúng của mỗi module đã xong; phần build sửa file chung (schema, app.module, router) thì chạy test của mọi module đã xong | T4 |
| L7 | `retries: 0`: một lần chập chờn bị tính là code sai | Trước khi vào vòng xét lại, chạy lại **chỉ các test trượt** một lần (`--last-failed`); đạt ở lần 2 thì ghi "chập chờn" vào báo cáo, không tốn lượt AI | T4 |
| L8 | G1 "đơn nhất" báo động giả (`/`, `,` trong tiêu đề) | Chỉ tính " và ", " hoặc ", ";" nối hai động từ; bỏ `/` và `,` | T1 |
| L9 | Test AIPSO trượt khi máy bận (git, worktree, thời gian) | Thư mục tạm của test dùng `AIPSO_TEST_TMP` (mặc định tmpdir, máy tác giả đặt ổ D); tăng `testTimeout` riêng cho file git thật | T9 |

## 2. Gộp chỗ trùng, tối ưu thời gian và token

| # | Đang trùng / chậm | Viết lại thành | Lợi |
|---|---|---|---|
| G1 | Từ mơ hồ / từ bị cấm có 3 danh sách: `VAGUE_WORDS` (G1), `AMBIGUOUS` (Validator, Tiêu chí, G2) | Một module `quality-words.ts`: `BANNED` (TBD, TODO, tùy chọn, nếu cần, v.v.) ⊂ `VAGUE` (thêm nhanh, dễ dùng…); mọi cổng gọi `findWords(text, level)` | Không lệch giữa các cổng; Agent không bị trượt ở bước sau vì từ mà bước trước cho qua |
| G2 | Validator blueprint chạy ở G2 rồi chạy lại lúc dựng khung | **Bỏ ý này** (đo 20/12: cả Validator golden chỉ ~200 ms; tính mã băm để nhớ tốn gần bằng) | — |
| G3 | Mỗi G4 chạy lint và typecheck lại từ đầu; trong một lần G4, `tsc` của frontend chạy 2 lần (typecheck + build) và `prisma generate` chạy 3 lần (typecheck, build, test) | eslint `--cache`, tsc `--incremental` dùng chung một tsbuildinfo cho typecheck và build; `scripts/prisma-generate.mjs` bỏ qua khi schema, prisma.config.ts, phiên bản Prisma không đổi (`.cache/` bỏ khỏi git) | G4 thứ 2 trở đi nhanh hơn rõ; bỏ việc làm trùng ngay trong một lần G4 |
| G4 | Test chập chờn đi thẳng vào vòng xét lại của Agent Test (1 lời gọi AI + 1 lượt Build) | Chạy lại test trượt trước (L7) | Bỏ lời gọi AI và lượt Build cho lỗi không có thật |
| G5 | Test số kỳ vọng sai chỉ lộ lúc build, tốn phiên Build + lượt xét lại | Bắt ngay ở cổng sinh test (L5): làm lại một lô nhỏ thay vì cả phiên Build | Ít token Build hơn |
| G6 | Tích hợp chạy lại toàn bộ test kể cả phần không đổi từ lần G4 module | **Giữ**: đây là lần duy nhất kiểm cả bộ trên code cuối | — |
| G7 | G3 và G4 cùng chạy lint/typecheck/build/test | **Giữ**, đã dùng chung `runG3Checks`; nhờ G3 ở trên, lần sau nhanh hơn | — |
| G8 | Chạy lint song song với typecheck | **Bỏ ý này**: typecheck backend ghi Prisma Client trong lúc lint đọc, dễ chập chờn; có bộ nhớ đệm rồi lợi còn ít | — |

Ước tính: mỗi lần build bớt ít nhất một vòng xét lại cho mỗi test chập chờn hoặc sai số seed (mỗi vòng ≈ 1 lời gọi Agent
Test + 1 lượt Build). Bước kiểm mới đều bằng code, chạy mili giây đến vài giây; riêng NFR và giao diện thêm khoảng 30–60 giây
ở tích hợp.

---

## 3. Các task

### T1: Một danh sách từ chất lượng (xong 20/12), G1 bớt báo động giả (G1, L8)

**File:**
- Tạo `packages/core/src/team/agents/quality-words.ts` (+ `.test.ts`)
- Sửa `agents/vague.ts` (re-export, giữ tên cũ), `validate.ts` (`AMBIGUOUS` lấy từ module mới), `agents/analysis.ts` (`bannedIn`), `agents/critic.ts` (luật đơn nhất)

**Giao diện:**
- `export const BANNED_WORDS: readonly string[]`, `export const VAGUE_WORDS: readonly string[]` (chứa cả `BANNED_WORDS`)
- `export function findWords(text: string, level: 'banned' | 'vague'): string[]`: từ tìm thấy, so khớp theo ranh giới chữ Unicode
- `export function multiAction(title: string): boolean`

- [ ] Test: `findWords('Hiển thị nhanh, TODO', 'banned')` = `['TODO']`; `findWords(…, 'vague')` = `['nhanh', 'TODO']`; "nhanh" trong "nhanh-chóng-hơn" vẫn bắt, "thanh toán" không bắt "nhanh"
- [ ] Test: `multiAction('Đăng nhập / đăng xuất') === false`, `multiAction('Thêm sản phẩm, danh mục') === false`, `multiAction('Thêm và xóa sản phẩm') === true`, `multiAction('Xem; sửa') === true`
- [ ] Code, rồi đổi 4 chỗ gọi sang module mới; test cũ của Validator, G1, Tiêu chí chấp nhận đều đạt
- [ ] `npm run golden`: 0 lỗi, 0 cảnh báo; commit `refactor(quality): một danh sách từ chất lượng cho mọi cổng [S2-93]`

### T2: Chốt chặn Agent Test sửa test (L1) (xong 20/12, PR S2-94)

**File:**
- Sửa `agents/test.ts` (`reviewFailingTests`), prompt xét lại (tăng phiên bản)
- Tạo `agents/test-guard.ts` (+ `.test.ts`)
- Sửa `contracts/src/extension/artifacts.ts` (`TestDisputes`: thêm `basis`, `before`, `after`)

**Giao diện:**
- Prompt xét lại: verdict `test-wrong` phải kèm `basis: { source: 'requirement' | 'rule' | 'seed', ref: string, quote: string }`
- `export function guardFix(orig: AcceptanceTest, fixed: AcceptanceTest, basis: Basis, ctx: { bp: Blueprint; received?: string }): { ok: true } | { ok: false; reason: string }`
- `export const MAX_FIXED_SHARE = 0.2`

Luật của `guardFix`:
1. Các bước không đổi về hành động: cùng `do`, `method`, `path`, `testid`, `as` theo thứ tự; chỉ được đổi `expect`, `text`, `count`, `value` của bước kỳ vọng.
2. `basis.quote` có nguyên văn trong `ref` (requirement theo id, BR theo mã, hoặc bản ghi seed theo entity + id).
3. Mỗi giá trị kỳ vọng mới (chuỗi, số) phải xuất hiện trong `quote`.
4. Giá trị mới trùng đúng giá trị code trả về (`received`, lấy từ lỗi Playwright) mà luật 3 không đạt thì từ chối với lý do "chép theo code".

Trần: số test đã sửa trong cả dự án (cộng dồn qua các lượt, đọc `test-disputes.json`) vượt `MAX_FIXED_SHARE × tổng` thì
dừng. Có điểm duyệt: hỏi người dùng (danh sách test, bản cũ/bản mới, căn cứ). Agent tự quyết: coi phần vượt là `code-wrong`.

- [ ] Test `guardFix`: đổi `path` → từ chối; đổi `count` 3→4, quote "hiển thị 4 sản phẩm nổi bật" có trong R24 → nhận; quote có trong R24 nhưng không chứa "4" → từ chối; quote không có trong requirement → từ chối; giá trị mới = `received` và không có căn cứ → từ chối "chép theo code"
- [ ] Test trần: 10 test, đã sửa 2, lượt này muốn sửa thêm 1 → Có điểm duyệt ném `AwaitUserError('M4', …)`; Agent tự quyết → test đó thành `code-wrong`
- [ ] Test dữ liệu cũ: `test-disputes.json` không có `basis` vẫn đọc được
- [ ] Code, tăng phiên bản prompt xét lại; báo cáo dự án (mục 6) liệt kê bản cũ, bản mới, căn cứ của mỗi test bị sửa
- [ ] Chạy `build-test-review.test.ts`, `test.test.ts`; commit `feat(test): chốt chặn Agent Test sửa test bằng căn cứ trong đặc tả [S2-93]`

### T3: Máy tính seed: kiểm số kỳ vọng ngay lúc sinh test (L5, G5) (xong 20/12, PR S2-94)

**File:** tạo `packages/core/src/tests/seed-oracle.ts` (+ `.test.ts`); sửa `agents/test.ts` (cổng của `test-plan`)

**Giao diện:**
- `export function seedIssues(bp: Blueprint, tests: AcceptanceTest[]): { id: string; message: string }[]`

Chỉ kiểm khi suy được chắc chắn, còn lại bỏ qua (không báo động giả):
- `GET` danh sách của một entity, không query, actor xem toàn bộ → `length` = số bản ghi seed (đã lọc trạng thái ẩn nếu thiết kế ghi rõ)
- `GET /<entity>/:code` với code có trong seed → trường kỳ vọng bằng giá trị trường trong seed
- Kỳ vọng `sorted` → kiểm trường đó có trong entity
- Test chạy sau test khác cùng file (cùng scope + level) có `POST`/`PATCH`/`DELETE` trước đó → bỏ qua (dữ liệu đã đổi)

- [ ] Test với fixture ShopVN: test R03 kỳ vọng `length` sai 1 → có lỗi nêu id test và số đúng; test có `POST` trước → không kiểm; test đúng → không lỗi
- [ ] Đưa `seedIssues` vào cổng lô (như lỗi Validator: lô làm lại kèm lỗi, 2 vòng rồi bỏ)
- [ ] `npm run golden` (208 test ShopVN): nếu lộ test sai số thì sửa fixture, ghi vào `NHAT-KY-SUA-LOI.md`
- [ ] Commit `feat(test): máy tính seed kiểm số kỳ vọng lúc sinh test [S2-93]`

### T4: Chạy lại test trượt và bộ hồi quy ở G4 module (L6, L7, G4) (xong 20/12, PR S2-94)

**File:** sửa `runtime/acceptance.ts`, `runtime/g4.ts`, `agents/build-agent.ts` (chỗ tạo `grep`); tạo `runtime/regression.ts` (+ `.test.ts`)

**Giao diện:**
- `runAcceptance(..., o: { grep; channel; logDir; signal; rerunFailed?: boolean })`: trượt thì chạy lại `--last-failed` một lần; trả thêm `flaky: string[]` (trượt lần 1, đạt lần 2); lỗi dựng không chạy lại
- `export function regressionScopes(bp: Blueprint, doneModules: string[], changedFiles: string[], current: string): string[]`: requirement của module hiện tại + 1 requirement có test luồng đúng của mỗi module đã xong; sửa file chung (`backend/prisma/schema.prisma`, `backend/src/app.module.ts`, `frontend/src/router.tsx`) thì lấy mọi requirement của module đã xong
- `BuildPartResult.g4.acceptance.flaky` (`.default([])`)

- [ ] Test `regressionScopes`: module đầu → chỉ module hiện tại; 2 module đã xong, không sửa file chung → thêm đúng 2 requirement; có sửa `schema.prisma` → thêm mọi requirement của 2 module
- [ ] Test `runAcceptance` (shell giả): lần 1 trượt AT-R01-02, lần 2 đạt → `ok: true`, `flaky: ['AT-R01-02']`; lỗi dựng → không chạy lại
- [ ] Code; báo cáo dự án ghi test chập chờn ở mục 7
- [ ] Commit `feat(g4): chạy lại test trượt, bộ hồi quy theo module đã xong [S2-93]`

### T5: lint/typecheck có bộ nhớ đệm, prisma generate khi cần (G3) (xong 20/12)

**File:** sửa `validate.ts`, `agents/build.ts`, `scaffold/s1.ts` (script), file `.gitignore` của stack pack

- [ ] Test: gọi `validateBlueprint` 2 lần cùng blueprint → lần 2 trả kết quả nhớ (đếm số lần chạy bằng spy); blueprint đổi 1 trường → chạy lại
- [ ] Script khung: `lint: eslint . --cache --cache-location .cache/eslint/`, `typecheck: tsc -p tsconfig.json --noEmit --incremental --tsBuildInfoFile .cache/tsc.tsbuildinfo` (backend giữ `prisma generate &&` phía trước); `.gitignore` thêm `.cache/`
- [ ] Sinh golden, rồi trong `.golden/ecommerce`: `npm install && npm run lint && npm run typecheck` 2 lần, ghi thời gian lần 1 và lần 2 vào `QUALITY_GATES.md`
- [ ] Commit `perf(khung): lint, typecheck có bộ nhớ đệm; Validator không chạy trùng [S2-93]`

### T6: Unit test bắt buộc cho service của module (L2) – BỎ (20/12)

Rà code: Agent Test tự bật khi người dùng yêu cầu build, nên lúc build luôn có test nghiệm thu đầu-cuối kiểm hành vi. Bắt
Build viết thêm unit test service là kiểm trùng và tốn token ở mọi module. Bước `test` của khung giữ vai trò không để Build làm
hỏng test sẵn có.

**File:** sửa `assemble/tasks.ts` (điều kiện xong của task module), `runtime/g4.ts`, `scaffold/s1.ts` (cấu hình Jest `coverageThreshold` theo thư mục); stack pack `rules/testing.md`

**Giao diện:**
- G4 module thêm bước `unit`: `npx jest src/modules/<m> --coverage --collectCoverageFrom='src/modules/<m>/**/*.service.ts'`, đạt khi thoát 0 và dòng ≥ `UNIT_COVERAGE_MIN = 70`
- Frontend **không thêm** unit test: e2e của Agent Test đã phủ luồng giao diện; tránh thêm thư viện (R-VER)

- [ ] Test G4 (shell giả): module có service mà Jest báo độ phủ 50% → trượt, lỗi nêu số; 80% → đạt; module không có service (chỉ trang) → bỏ bước `unit`
- [ ] Task module trong `TASKS.md` có dòng điều kiện xong "unit test service ≥ 70% dòng"; skill `crud-module` có mẫu test service
- [ ] Golden 0/0; thử trong `.golden/ecommerce`: `npx jest src/modules/auth --coverage` chạy được
- [ ] Commit `feat(g4): unit test service của module có ngưỡng độ phủ [S2-93]`

### T7: Test NFR có số đo (L3) (xong 20/12, PR S2-95, thu gọn)

Làm: test phân trang sinh bằng code từ cấu hình đã ánh xạ (`tests/nfr-tests.ts`), tài liệu khung ghi rõ limit vượt tối đa
thì dùng mức tối đa, báo cáo ghi NFR có/không test. Không làm: giới hạn tần suất (gửi dồn yêu cầu làm file test sau bị 429;
middleware do AIPSO viết sẵn), CORS (SEC đã kiểm), độ trễ p95 (chập chờn trên máy dev). Phần dưới là thiết kế ban đầu.

**File:** tạo `packages/core/src/tests/nfr.ts` (+ `.test.ts`); sửa bộ biên dịch test (`tests/compiler.ts`), `runtime/g4.ts` (tích hợp)

**Giao diện:**
- `export function parseMetric(n: Nfr): NfrCheck | null`, `NfrCheck = { kind: 'latency'; p95Ms: number } | { kind: 'pageSize'; max: number } | { kind: 'payload'; maxKb: number }`
- Hiểu được: "p95 ≤ 500 ms", "dưới 2 giây", "tối đa 20 bản ghi mỗi trang", "phản hồi dưới 1 MB"; còn lại `null`
- Sinh `acceptance/nfr/nfr.spec.ts`: latency đo 20 lần mỗi endpoint `GET` công khai, lấy p95; chạy ở G4 tích hợp (`grep @NFR`)

- [ ] Test `parseMetric` với 6 câu mẫu (4 hiểu được, 2 `null`); spec sinh ra tất định (golden không lệch khi không có NFR)
- [ ] Báo cáo dự án mục 7: NFR nào kiểm tự động, NFR nào không (kèm câu gốc)
- [ ] Commit `feat(test): test NFR có số đo từ đặc tả [S2-93]`

### T8: Kiểm giao diện build ra khớp mockup M11 (L4) – BỎ (20/12)

Rà code: đã có `build-visual` (S2-81, `runtime/visual.ts`): chụp web, AI so với mockup đã duyệt, dưới 7/10 thì Build sửa một
vòng; bật bằng tùy chọn ở M1. Theme đã duyệt do AIPSO tự áp vào `index.css` (không qua AI), nên đo màu/font bằng code gần như
không bắt thêm lỗi. Lỗ hổng L4 trong phân tích ban đầu là kết luận sai.

**File:** tạo `runtime/ui-match.ts` (+ `.test.ts`); sửa `runtime/g4.ts` (tích hợp), `agents/build-agent.ts` (đọc `DesignTheme` đã duyệt)

**Giao diện:**
- `export async function uiMatch(dir: string, theme: DesignTheme, pages: { path: string; as: Actor }[], o): Promise<{ ok: boolean; issues: string[] }>`
- Dùng Playwright có sẵn trong khung: mở từng trang có mockup ở 1440 px, đọc `getComputedStyle`: màu nền `body` = `colors.ground`, màu nút chính (`data-primary` hoặc testid nút chính) = `colors.accent` (sai lệch ≤ 2 mỗi kênh), `font-family` chứa `theme.font`, bo góc nút = `radius` ±2; nút chính trong 900 px đầu; console không lỗi
- Không duyệt giao diện (không có `uiFinal`) thì bỏ bước

- [ ] Test với trang HTML tĩnh dựng sẵn (đúng theme → đạt; sai màu nhấn → lỗi nêu trang, giá trị đo, giá trị mong đợi)
- [ ] Trượt thì lỗi vào phản hồi của Build như lỗi G4 khác (sửa đúng phiên)
- [ ] Commit `feat(g4): kiểm giao diện khớp mockup đã duyệt [S2-93]`

### T9: Test AIPSO ổn định khi máy bận (L9) (xong 20/12)

**File:** sửa `runtime/temp-repo.ts` (thư mục tạm), `vitest.config.ts`, các file test git thật (`git.test`, `worktree.test`, `review-fixes.test`)

- [ ] Thư mục tạm của test lấy `process.env.AIPSO_TEST_TMP ?? tmpdir()`; test git thật đặt `testTimeout` 30 giây
- [ ] Chạy `npm run test:coverage` 2 lần liền với `AIPSO_TEST_TMP=D:/claude-tmp/t`: 0 test trượt cả 2 lần; ghi vào `QUALITY_GATES.md`
- [ ] Commit `test: thư mục tạm cấu hình được, tăng thời gian cho test git thật [S2-93]`

### T10: Tài liệu và kiểm tra cuối

- [ ] Cập nhật `docs/KIEM-THU-VA-TIEU-CHI.md` (bảng nhóm C, D thêm luật mới, bỏ mục "lỗ hổng" đã sửa), `CLAUDE.md`, `docs/agents/test.md` (`npm run agents:doc` nếu đổi hồ sơ)
- [ ] `npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage && npm run golden`: thoát 0, golden 0/0
- [ ] Secret-scan; PR vào `develop`, tiêu đề `S2-93 Bộ test chặt và gọn`

---

## 4. Thứ tự và chia PR

| PR | Task | Vì sao gộp |
|---|---|---|
| 1 | T1, T5, T9 | Gộp chỗ trùng, tăng tốc, không đổi hành vi người dùng thấy; rủi ro thấp |
| 2 | T2, T3, T4 | Lõi chống "đạt giả" của Agent Test và G4; cùng đụng `test.ts`, `build-agent.ts` |
| 3 | T6, T7, T8 | Thêm loại kiểm mới cho website build ra; cần chạy thử trên `.golden/ecommerce` |
| — | T10 | Mỗi PR cập nhật phần tài liệu của mình; T10 là lần rà cuối |

## 5. Chưa làm trong kế hoạch này

- Chạy webview trong VS Code thật bằng `@vscode/test-electron` (thêm thư viện; để sau khi có máy CI Windows có giao diện).
- Kiểm 151 test R10–R41 của ShopVN với một web mẫu: T3 bắt phần sai số seed; phần còn lại cần một lần build thật (có AI, Docker, người dùng đồng ý tốn token).
- So ảnh giao diện bằng AI (chấm thẩm mỹ bản build): T8 chỉ đo bằng code; muốn chấm bằng AI thì làm thành tùy chọn ở M1 sau.

## 6. Cần bạn chốt

1. **Trần test được sửa**: đề xuất 20% tổng số test. Thấp quá thì hay phải hỏi, cao quá thì lỏng.
2. **Ngưỡng unit test service**: đề xuất 70% dòng, chỉ tính file `*.service.ts` của module.
3. **NFR, giao diện chỉ kiểm ở tích hợp** (không kiểm ở từng module) để không làm chậm vòng build module. Đồng ý?
4. **Chia 3 PR** như mục 4, hay gộp một PR?
