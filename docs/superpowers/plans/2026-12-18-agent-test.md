# S2-83 Agent Test hoàn chỉnh (test nghiệm thu sinh trước code)

**Mục tiêu:** web build ra được kiểm "dùng được thật" bằng bộ test nghiệm thu khách quan (Definition of Done), sinh từ đặc
tả trước khi có code. Build Agent phải làm test đạt và không được sửa test.

**Hiện trạng:** hạ tầng có từ bản CLI: DSL `TestPlan` (blueprint), `testAgent()` (lô 4 requirement + lô SEC), Validator kiểm
test khớp API/UI và ma trận phủ, `compileTests` ra Playwright (`acceptance/api|e2e|security`), `.lock` checksum,
`npm run acceptance` trong khung. Khung của đội Agent đã có `acceptance/helpers`, `playwright.config.ts`, `.lock` nhưng 0 test.

## Quyết định đã chốt (18/12/2026)

1. **Tắt mặc định, cần thì tự bật.** Công tắc "Agent Test" ở M1 mặc định tắt (theo mentor 25/11). Khi người dùng yêu cầu build
   (nút "Build đủ chức năng" ở M4 hoặc "Xong khung thì build luôn" ở M1), Agent Test tự bật: test được sinh trước bước build.
   Bật công tắc thì test sinh ngay sau thiết kế và có trong khung (dùng tay với Claude Code cũng có test).
2. **Test không được trượt.** Không có chuyện "ghi nhận rồi cho build xong" khi test còn trượt. Ba lớp chặn:
   - Lúc sinh: cổng bằng code (Validator: endpoint, testid, route có thật; mỗi requirement có luồng đúng và luồng lỗi; id
     không trùng). Lô lỗi làm lại tối đa 2 vòng; test vẫn sai sau 2 vòng thì bỏ test đó (test sai chắc chắn trượt), ghi lý do.
   - Lúc build: mỗi phần build thấy test của requirement mình làm trong gói ngữ cảnh, tự chạy được; G4 của mỗi module chạy test
     nghiệm thu của module đó, G4 của tích hợp chạy toàn bộ. Trượt thì Build sửa đúng phiên tối đa 2 vòng (+1 vòng model mạnh
     hơn khi Agent tự quyết), có id test và lỗi.
   - Hết vòng mà còn trượt: Agent Test xét lại bằng AI từng test trượt so với đặc tả. Test sai đặc tả thì Agent Test sửa test,
     AIPSO biên dịch lại, cập nhật `.lock`, ghi `design/test-disputes.json` rồi Build chạy tiếp với số vòng mới. Test đúng (code
     sai) thì dừng, báo id test và lý do; người dùng bấm Chạy tiếp để Build sửa tiếp. Cả hai cách chạy đều dừng ở đây.

## Việc

| # | Việc | File |
|---|---|---|
| 1 | Agent `test` (AgentId, LlmAgent, hồ sơ, model mặc định), `AgentChoice.test` mặc định false | contracts `team.ts`, `models.ts`, `projects.ts`; core `profiles.ts` |
| 2 | Việc `test-plan`: lô 4 requirement + SEC song song, đầu vào thiết kế + GWT của Agent Tiêu chí chấp nhận, cổng Validator, làm lại lô lỗi 2 vòng, bỏ test vẫn sai | core `team/agents/test.ts`, `agents.ts` (tách `testPrompt`) |
| 3 | Việc `test-files` (code): biên dịch test vào khung (`acceptance/`, `playwright.config.ts`, `docs/TESTING.md`, `.lock`, `blueprint.json`), xóa spec cũ, áp bản sửa từ tranh chấp | `team/agents/test.ts` |
| 4 | `aipsoTasks`: có test khi bật ở M1 hoặc khi có build; `build-preflight` chờ `testFiles` (không bắt buộc, compat) | `agents/index.ts`, `build-agent.ts` |
| 5 | G4: bước `acceptance` (module: `--grep` theo requirement của module; tích hợp: toàn bộ); dùng Edge có sẵn (channel msedge) hoặc cài chromium; lỗi gửi Build kèm id test | `runtime/g4.ts`, `runtime/acceptance.ts`, `shell.ts` (env), `tests/compiler.ts` (channel theo env) |
| 6 | Gói ngữ cảnh mỗi phần liệt kê test của phần đó và lệnh tự chạy | `runtime/build-context.ts` |
| 7 | Tranh chấp: hết vòng mà còn trượt thì Agent Test xét lại, sửa test sai, chạy tiếp; còn trượt thì dừng | `build-agent.ts`, `team/agents/test.ts` |
| 8 | M1 công tắc "Agent Test" (mặc định tắt, ghi "tự bật khi build"); M4 hiện kết quả nghiệm thu | extension webview |
| 9 | Tài liệu: `docs/agents` (sinh lại), CLAUDE.md, nhật ký | |

## Chi phí ước tính

- **Sinh test:** đề 41 requirement khoảng 11 lô + 1 lô SEC, tổng khoảng 0,3M token vào, 0,1M token ra (1,5–2 USD với Sonnet).
- **Làm test đạt lúc build:** ước thêm 30–60% token của bước build; mỗi G4 có test thêm 1–3 phút (bật web, reset DB).
