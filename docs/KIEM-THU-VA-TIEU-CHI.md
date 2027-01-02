# Kiểm thử và tiêu chí đạt của AIPSO

> Cập nhật 20/12/2026, khớp code ở `develop` (sau S2-91). Tài liệu này là chỗ duy nhất liệt kê **mọi loại test đang có**
> và **tiêu chí đạt** của từng loại. Số ngưỡng ghi ở đây lấy đúng hằng số trong code (cột "Nguồn"); đổi hằng số thì sửa
> tài liệu này. `QUALITY_GATES.md` chỉ ghi kết quả chạy từng lần, `PROJECT_SPEC.md` mục 12 và 19 trỏ về đây.

## 0. Tổng quan: 4 nhóm test

| Nhóm | Kiểm cái gì | Ai viết | Chạy khi nào | Tiêu chí đạt chung |
|---|---|---|---|---|
| **A. Test mã nguồn AIPSO** | Code của chính extension và các package | Nhóm phát triển | Mỗi lần sửa code, mỗi PR (CI) | Mọi test đạt, độ phủ trên ngưỡng sàn, golden 0 lỗi 0 cảnh báo |
| **B. Cổng kiểm của đội Agent** (G1, G2a, G2, G3, cổng từng Agent) | Chất lượng sản phẩm trung gian: requirement, kiến trúc, thiết kế, khung | Code của AIPSO (không dùng AI chấm) | Sau mỗi Agent, trong lúc chạy | Cổng trả về 0 lỗi; trượt thì Agent làm lại theo nấc |
| **C. Test nghiệm thu do Agent Test sinh** | Website build ra có đúng đặc tả không | Agent Test (AI viết, code kiểm) | Sinh trước khi có code; chạy ở G4 lúc build | 100% test của phần đang build đạt; không được sửa test |
| **D. Cổng build G4** | Code Build Agent viết có chạy được không | Code của AIPSO | Sau mỗi phần build (nền tảng, module, tích hợp) | lint, typecheck, build, test đạt (+ health, HDSD ở tích hợp) + nhóm C đạt |

Nguyên tắc chung cho mọi nhóm:
- **Đạt là đạt theo code, không theo AI tự nhận.** Mọi tiêu chí là phép kiểm tất định (mã thoát lệnh, so khớp, đếm). AI chỉ
  dùng ở hai chỗ có ghi rõ: Agent Phản biện (tìm lỗ hổng nặng) và chấm thẩm mỹ giao diện; cả hai không thay được cổng bằng code.
- **Bước không chạy ghi `NOT RUN`, không tính là đạt.** Không tắt, không sửa test để xanh.
- **Trượt thì làm lại theo nấc** (FR-43): 1 `normal` → 2–3 `fix-from-log` → 4 `root-cause` → 5 `stronger-model` → từ 6 `split`;
  chỉ dừng khi chạm ngân sách người dùng đặt (`packages/core/src/team/plan.ts`) hoặc trượt cùng một lỗi 10 lần liền
  (`STUCK_LIMIT`, `packages/core/src/team/engine.ts`).

---

## A. Test mã nguồn AIPSO

| Loại | Phạm vi | Lệnh | Tiêu chí đạt | Nguồn |
|---|---|---|---|---|
| A1. Unit + tích hợp (vitest; giới hạn 20 giây mỗi test, `AIPSO_TEST_TMP` đặt thư mục tạm) | 145 file test, khoảng 1.160 test: `packages/core` (72 file: đội Agent, cổng, build, Agent Test, báo cáo, git thật), `apps/extension` (59 file: webview, runner, store, cài đặt), `contracts` (9), `llm` (3), `blueprint` (1), `design-kb` (1) | `npm test` / `npm run test:coverage` | Mọi test đạt. Độ phủ sàn: câu lệnh ≥ 85%, nhánh ≥ 75%, hàm ≥ 85%, dòng ≥ 90% | `vitest.config.ts` |
| A2. Lint + ranh giới package | ESLint, cấm import xuyên package (`apps → packages` một chiều) | `npm run lint` | Thoát 0, 0 lỗi | `eslint.config.*` |
| A3. Typecheck | Toàn monorepo | `npm run typecheck` | Thoát 0 | `tsconfig*.json` |
| A4. Golden (gói mẫu ShopVN 41 chức năng) | Sinh gói bằng mock, chạy Validator | `npm run golden` | Validator **0 lỗi, 0 cảnh báo**; hai lần chạy cho kết quả **giống từng byte** | `packages/core/src/cli.ts`, CI |
| A5. Đóng gói extension | Tạo `aipso.vsix` | `npm run package:ext` | Thoát 0, có file `.vsix` | CI `kiem-tra` |
| A6. Chạy trên Windows, thư mục có dấu | Toàn bộ test trong thư mục tạm có dấu tiếng Việt | CI job `windows` | Mọi test đạt | `.github/workflows/ci.yml` |
| A7. Bảo mật nguồn | Quét bí mật; `npm audit` | `node scripts/secret-scan.mjs .`; `npm audit --omit=dev --audit-level=high` | Thoát 0; 0 lỗ hổng high/critical | CI `kiem-tra` |
| A8. Quy ước repo | Tên nhánh, tên PR, workflow hợp lệ, vùng tài liệu | CI `ten-pull-request`, `workflow` (actionlint), `vung-tai-lieu` | Nhánh `feat|fix|docs/<mã>-<mô-tả>`; tiêu đề PR bắt đầu bằng mã việc (`S2-xx …`); actionlint sạch | `.github/workflows/ci.yml` |

PR chỉ được merge khi cả 5 job CI (`kiem-tra`, `windows`, `workflow`, `ten-pull-request`, `vung-tai-lieu`) đạt.

---

## B. Cổng kiểm của đội Agent (trong lúc chạy)

Mỗi Agent ghi kết quả qua cổng: kiểm schema zod trước, rồi hàm kiểm riêng. Hàm trả về danh sách lỗi; **rỗng là đạt**.

| Cổng | Sau Agent | Tiêu chí đạt (kiểm bằng code) | Nguồn |
|---|---|---|---|
| Trích xuất | Trích xuất | Mỗi yêu cầu trích dẫn đúng một vị trí `⟦dòng n⟧` có trong tài liệu và câu trích có **nguyên văn** trong tài liệu (không bịa nguồn); trích được ít nhất 1 yêu cầu | `agents/extract.ts` |
| Tiêu chí chấp nhận | Tiêu chí chấp nhận | Không dùng chữ bị cấm (TBD, TODO, "tùy chọn", "nếu cần"…) | `agents/accept.ts` |
| **G1** chất lượng requirement | Phản biện (phần code) | Điểm ISO/IEC/IEEE 29148 **≥ 85/100** (`G1_THRESHOLD`). Điểm = trung bình các tiêu chí áp dụng, mỗi tiêu chí là % mục đạt (bảng dưới) | `agents/critic.ts`, `contracts/.../artifacts.ts` |
| **G2a** kiến trúc | Kiến trúc | Mọi requirement thuộc đúng một module; mọi entity thuộc một module | `agents/arch.ts` |
| **G2** thiết kế | Thiết kế module | Blueprint qua Validator **0 lỗi** (bảng Validator ở mục B2); dữ liệu khớp Mô hình nghiệp vụ; không còn chữ bị cấm trong dữ liệu, API, trang | `agents/build.ts` (`designTask`) |
| Giao diện M11 | UX/UI | Mỗi trang mockup: tên sản phẩm đúng ở thanh trên và `<title>`; nút chính (`data-primary`) nằm trong 900 px đầu ở 1440 px; mỗi requirement của trang có phần tử `data-req`; console sạch; inspect/lint không FAIL; tiền đúng dạng `35.000đ`; dùng `shared.css`, không định nghĩa lại `:root`. Tự sửa tối đa 2 vòng. Sau đó chấm thẩm mỹ (AI) trên ảnh thật: dưới 7 thì sửa thêm 1 vòng, bản sửa trượt cổng thì giữ bản đã qua cổng | `agents/ux-gates.ts`, `agents/ux.ts` |
| Dựng khung (Validator gói) | Scaffold | Validator gói **0 lỗi** | `agents/build.ts` (`scaffoldTask`) |
| **G3** khung chạy được | Chạy thử khung | Đủ 6 bước đạt trên máy người dùng (bảng dưới) | `agents/g3.ts`, `runtime/g3-checks.ts` |

### B1. G1: 5 tiêu chí ISO/IEC/IEEE 29148 (chấm bằng code)

| Tiêu chí | Một requirement đạt khi | Không áp dụng khi |
|---|---|---|
| Đơn nghĩa | Không chứa từ mơ hồ trong danh sách `VAGUE_WORDS` (nhanh, dễ dùng, phù hợp, tối ưu, khoảng…). Một danh sách chung cho G1, cổng Tiêu chí chấp nhận, G2 và Validator: `packages/core/src/quality-words.ts` ở tiêu đề, mô tả, luồng (không chấm story; "khoảng", "một số" chỉ tính khi là ước lượng), kết quả, ràng buộc, lỗi | — |
| Đơn nhất | Tiêu đề chỉ một hành vi: không nối bằng " và ", " hoặc ", ";" (`multiAction`). Dấu `/` và `,` không tính ("Đăng nhập / đăng xuất" là một chức năng) | — |
| Kiểm chứng được | Có kịch bản Given/When/Then đủ loại: thuận, lỗi (khi requirement có lỗi), biên | Tắt Agent Tiêu chí chấp nhận |
| Truy vết được | Requirement trỏ đúng chức năng có thật, vai trò có trong mô hình; chức năng nào cũng có requirement; kịch bản trỏ đúng requirement | — |
| Đầy đủ | Requirement nào cũng có vai trò được phép trong ma trận quyền; trạng thái nào cũng có đường vào | — |

Trượt G1: mở phiếu cho Agent sở hữu từng chỗ lỗi (Spec, Mô hình nghiệp vụ, Tiêu chí chấp nhận), tối đa 1 vòng phiếu
(`G1_TICKET_ROUNDS`; phiếu của Phản biện tối đa 2 vòng, `CRITIC_TICKET_ROUNDS`); hết vòng thì phiếu thường được ghi nhận, phiếu nghiêm trọng dừng hỏi người dùng (Có điểm duyệt).

### B2. Validator (dùng ở G2, dựng khung và golden)

| Mức | Luật | Ý nghĩa |
|---|---|---|
| Lỗi | `bắt-buộc`, `trùng-id`, `tham-chiếu`, `đặt-tên`, `tên-file` | Đủ trường, id không trùng, mọi tham chiếu (module, entity, enum, endpoint) có thật, tên đúng quy ước |
| Lỗi | `đặc-tả-đủ`, `mơ-hồ`, `phủ-yêu-cầu` | Đặc tả đủ cụ thể để Agent build không phải hỏi; requirement nào cũng có endpoint/trang và test |
| Lỗi | `test`, `test-khớp-api`, `test-khớp-ui` | Test nghiệm thu chỉ gọi endpoint, testid, route có thật trong thiết kế |
| Lỗi | `task`, `task-phủ`, `task-phụ-thuộc`, `task-skill` | Mọi requirement có task, phụ thuộc giữa task không vòng, skill được nhắc có thật |
| Lỗi | `prompt`, `prompt-tham-chiếu`, `prompt-anchor` | PROMPT.md và tài liệu chỉ trỏ tới file và mục có thật |
| Lỗi | `forbidden-pattern`, `secret` | Không có cú pháp cũ bị cấm của stack, không có bí mật trong gói |
| Cảnh báo | `bảo-mật`, `phủ-endpoint`, `phủ-yêu-cầu`, `đặc-tả-đủ`, `prompt-kích-thước`, `test` | Gợi ý cải thiện. Golden phải 0 cảnh báo; khi chạy thật cảnh báo không chặn |

Nguồn: `packages/core/src/validate.ts`.

### B3. G3: khung project chạy được

| Bước | Lệnh trong khung | Đạt khi |
|---|---|---|
| Cài thư viện | `npm ci` khi có lockfile, không thì `npm install`; đã cài khớp lockfile thì bỏ qua | Thoát 0 |
| Lint | `npm run lint` | Thoát 0 |
| Typecheck | `npm run typecheck` | Thoát 0 |
| Build | `npm run build` | Thoát 0 |
| Test | `npm test` (Jest backend, có `health.controller.spec.ts`) | Thoát 0 |
| Health | `npm run db:up`, chạy backend | `GET /api/health` trả **200** và `db: "ok"` (backend chạy `SELECT 1` vào PostgreSQL) |

Lệnh kiểm của khung không làm lại việc đã làm (S2-93): eslint `--cache`, tsc `--incremental` dùng chung tsbuildinfo giữa typecheck và build, `prisma generate` chỉ chạy khi `schema.prisma`, `prisma.config.ts` hoặc phiên bản Prisma đổi (`scripts/prisma-generate.mjs`); bộ nhớ đệm ở `.cache/`, bỏ khỏi git.

Trượt: Agent sửa khung sửa tối đa **2 vòng** (`MAX_FIX_ROUNDS`), "Agent tự quyết" thêm 1 vòng bằng model mạnh hơn. Agent
tổng kiểm diff bằng code: không được sửa `docs/`, `acceptance/`, `schema.prisma`, `PROMPT.md`; sửa sai chỗ thì hoàn tác
cả vòng. Lỗi nằm ở file mẫu của stack pack thì gắn nhãn `[lỗi mẫu AIPSO]` (lỗi của nhóm phát triển, không mở phiếu cho
Agent). Docker tắt hoặc cổng bận: dừng báo người dùng, không tính là trượt.

---

## C. Test nghiệm thu do Agent Test sinh (riêng)

Agent Test viết **Definition of Done** của website từ đặc tả, **trước khi có code**. Build Agent phải làm các test này
đạt và không được sửa chúng. Công tắc ở M1, mặc định tắt: tắt thì không sinh, không chạy, G4 chỉ còn lint, kiểm kiểu, build, test đơn vị (S2-136). Bật lại được ở tab Cấu hình. Dự án tạo trước S2-136 vẫn tự bật khi build.

### C1. Gồm những test gì

| Loại (`level`) | Thư mục trong khung | Kiểm |
|---|---|---|
| `api` | `acceptance/api/` | Gọi endpoint, mã trạng thái, dữ liệu trả về đúng số liệu tính từ seed, thông báo lỗi đúng nguyên văn |
| `e2e` | `acceptance/e2e/` | Mở trang, điền, bấm theo testid, thấy đúng kết quả trên giao diện |
| `security` | `acceptance/security/` (lô `SEC`) | 401/403 đúng vai trò, không lộ mật khẩu, chống SQL injection, CORS |

Mỗi test gắn mã requirement (`@R05`) để chạy riêng: `npx playwright test --grep "@R05"`.

**Test NFR** (S2-95, `tests/nfr-tests.ts`): sinh bằng code (không AI) từ NFR đã ánh xạ thành cấu hình, thêm vào bộ test của
Agent Test, chạy cùng file `api` của requirement có danh sách đó (id `AT-Rxx-9x`, tiêu đề bắt đầu bằng mã NFR). Hiện có:
phân trang (`PAGE_SIZE`, `PAGE_SIZE_MAX`): không gửi `limit` thì `meta.limit` = mức mặc định; `limit` vượt tối đa thì dùng
mức tối đa. Không sinh test cho giới hạn tần suất (middleware AIPSO viết sẵn; gửi dồn yêu cầu làm các file test chạy sau bị
429), CORS (test SEC đã kiểm), thời hạn JWT, độ trễ (đo trên máy dev chập chờn). Báo cáo dự án mục 7 ghi NFR nào có test
tự động, NFR nào không kèm lý do.

### C2. Tiêu chí một bộ test được nhận vào khung (lúc sinh)

| Tiêu chí | Kiểm bằng |
|---|---|
| Mỗi requirement có **ít nhất 1 luồng đúng và 1 luồng lỗi** | Validator `phủ-yêu-cầu` |
| Test chỉ dùng endpoint, testid, route **có thật** trong thiết kế | `test-khớp-api`, `test-khớp-ui` |
| Id không trùng, đúng scope requirement, đặt tên đúng quy ước | `trùng-id`, `đặt-tên` |
| Số kỳ vọng khớp seed; tài khoản test có trong seed | **Máy tính seed** (`tests/seed-oracle.ts`, S2-94), chỉ kiểm khi chắc chắn: quản trị xem danh sách không lọc thì số phần tử = số bản ghi seed; danh sách khác không vượt seed; giá trị một trường và mã trong đường dẫn chi tiết (test luồng đúng) có trong seed; có thao tác ghi đứng trước (API ghi, bấm/điền/chọn trên giao diện) trong cùng file thì bỏ qua. Validator kiểm tài khoản (`tham-chiếu`). Trường hợp không kiểm được do vòng xét lại C3 xử lý |

Sinh theo lô 4 requirement + 1 lô bảo mật, chạy song song. Lô lỗi làm lại kèm danh sách lỗi tối đa **2 vòng**
(`TEST_FIX_ROUNDS`); test vẫn sai thì **bỏ** và ghi lý do, không để test sai chắc chắn vào khung. Test được biên dịch ra
Playwright, khóa bằng checksum `acceptance/.lock`; Build Agent bị chặn quyền sửa `acceptance/**`.

### C3. Tiêu chí đạt lúc build

| Thời điểm | Chạy | Đạt khi |
|---|---|---|
| G4 mỗi module | Test của requirement thuộc module đó + **bộ hồi quy**: test luồng đúng đứng đầu file của mỗi module đã xong; phần build sửa file chung (`schema.prisma`, `app.module.ts`, `router.tsx`) thì mọi test của các module đã xong (`runtime/regression.ts`) | Playwright thoát 0, **0 test trượt**, không lỗi dựng (bật được PostgreSQL, có báo cáo) |
| G4 tích hợp | Toàn bộ bộ test | Như trên, cho cả bộ |

**Chạy lại test trượt** (S2-94): còn ít test trượt (≤ 3 hoặc ≤ 20% tổng) thì chạy lại một lần các file chứa chúng (không chạy riêng một test, vì test sau dựa vào dữ liệu test trước). Đạt ở lần 2 là **chập chờn**: không tính trượt, ghi vào báo cáo dự án mục 7. Trượt nhiều hay lỗi dựng thì không chạy lại.

Một phần build **không bao giờ tính là xong khi còn test nghiệm thu trượt**. Hết vòng sửa mà còn trượt thì Agent Test xét
lại từng test trượt với đặc tả:
- **Test sai đặc tả** (`test-wrong`): Agent Test sửa test, khóa lại checksum, commit riêng; Build chạy tiếp. Bản sửa chỉ được
  nhận khi qua **chốt chặn bằng code** (`agents/test-guard.ts`, S2-94):
  1. Chỉ đổi giá trị kỳ vọng; bước, đường dẫn, testid, vai trò, dữ liệu gửi giữ nguyên.
  2. Kèm căn cứ: câu trích **nguyên văn** từ requirement, quy tắc BR, API hoặc bản ghi seed; code kiểm câu có thật.
  3. Mỗi giá trị kỳ vọng mới phải có trong câu trích (seed: số đếm bằng số bản ghi khớp).
  4. Giá trị mới trùng đúng giá trị code đang trả về mà không có căn cứ: từ chối ("chép theo code").
  5. Qua Validator và máy tính seed.
  6. **Trần**: tối đa 20% tổng số test được sửa trong cả dự án (`MAX_FIXED_SHARE`, ít nhất 1). Vượt trần thì phần vượt giữ
     nguyên, tính là code sai; "Có điểm duyệt" dừng báo người dùng.

  Bản sửa bị từ chối thì test tính là code sai, lý do từ chối ghi kèm. Báo cáo dự án mục 6 liệt kê từng test đã sửa: căn cứ,
  câu trích, kỳ vọng trước và sau.
- **Test đúng, code sai** (`code-wrong`): Build nhận id test, lý do và lỗi, sửa code; từ lượt 3 dùng model mạnh hơn.
- **Dừng** khi 2 lượt liền số test trượt không giảm, hoặc quá **5 lượt** xét lại (`TEST_REVIEW_CYCLES`): thông báo VS Code
  ghi id và lý do từng test, nút "Sửa lỗi" cho Build sửa tiếp theo đúng các lý do đó.

Nguồn: `packages/core/src/team/agents/test.ts`, `agents/build-agent.ts` (`withTestReview`), `runtime/acceptance.ts`.

---

## D. Cổng build G4 (sau mỗi phần build)

| Phần | Bước | Đạt khi |
|---|---|---|
| Nền tảng (T01–T03), từng module | lint, typecheck, build, test trong khung | Cả 4 lệnh thoát 0 |
| | Test nghiệm thu của phần đó (nhóm C) | 0 test trượt (chỉ chạy khi 4 lệnh trên đã đạt) |
| | Diff trong vùng sở hữu | Không sửa file ngoài vùng (`runtime/zones.ts`); sửa ngoài vùng thì hoàn tác |
| Tích hợp | Như trên + health | `/api/health` 200, `db: "ok"` |
| | Toàn bộ test nghiệm thu | 0 test trượt |
| | `docs/HDSD.md` | Có đủ 4 mục: Cài đặt, Tài khoản dùng thử, Chức năng, Câu hỏi thường gặp (`HDSD_SECTIONS`) |

Trượt: sửa tiếp đúng phiên tối đa **2 vòng** (`BUILD_FIX_ROUNDS`), rồi tới vòng xét lại của Agent Test (C3). Đạt thì
AIPSO tự tick `docs/TASKS.md`, ghi `DECISIONS.md` và commit. Build song song: G4 chạy lại trên nhánh chính sau mỗi lần ghép
worktree; trượt thì hoàn tác lần ghép.

Nguồn: `packages/core/src/team/runtime/g4.ts`, `runtime/build-session.ts`.

---

## E. Tiêu chí đánh giá cả hệ thống (thực nghiệm)

| Chỉ tiêu | Đạt khi | Đo bằng |
|---|---|---|
| Độ ổn định build (NFR-13) | Đề mẫu cơ bản build đạt **5/5 lần**, đề mẫu chuẩn **3/3 lần** (đạt = qua G3, G4 mọi phần, 100% test nghiệm thu) | Chạy lặp, `.metrics/build-report.json` |
| Test nghiệm thu đạt | Số test đạt / tổng | `npm run metrics:report -- --checks` |
| Task xong | Task tick / tổng task | `docs/TASKS.md` |
| Zero-question rate | % lần build người dùng không phải nhắn thêm, Agent không hỏi lại | Hook trong khung |
| Thời gian, token, chi phí | Theo lần chạy, theo chức năng | `.aipso/runs/*/calls.jsonl`, báo cáo `docs/BAO-CAO-DU-AN.md` mục 8 |

Mỗi lần chạy thật, kết quả cổng G3, G4 và test nghiệm thu được ghi vào `docs/BAO-CAO-DU-AN.md` của khung (mục 5–7).

## Tiêu chí hiện ở tab Kiểm thử (S2-150)

Tab Kiểm thử của extension và file `docs/BAO-CAO-KIEM-THU.html` trong khung dùng đúng danh sách ở `apps/extension/src/webview/criteria.ts`: G1 từ 85/100; Validator 0 lỗi; G3 mọi bước đạt; G4 mọi phần đạt; `docs/HDSD.md` đủ mục; chạy lại lint, typecheck, build, test đạt 4/4; test nghiệm thu (nếu bật) đạt 100%; giao diện đã được người dùng duyệt. Kết luận: có tiêu chí trượt là KHÔNG ĐẠT; tiêu chí bắt buộc chưa chạy là CHƯA ĐỦ DỮ LIỆU.
