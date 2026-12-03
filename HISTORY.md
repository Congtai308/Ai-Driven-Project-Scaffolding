# HISTORY – Nhật ký đề tài (Nhóm 4)

> Ghi theo ngày, mới nhất ở trên. Mỗi mục: việc đã làm · kết quả · quyết định.
> Trạng thái hiện tại xem `PROCESS.md`.
> File này chỉ ghi việc của **đề tài AIPSO**. Lịch sử từng web sinh ra nằm ở `history/<tên repo>/HISTORY.md`.

## Dự án sinh ra (chỉ mục)

| Tên | Repo (private) | Thư mục history | Lần build gần nhất | Nghiệm thu |
|---|---|---|---|---|
| *(chưa có – Build Agent đang làm)* | | | | |

## 03/12/2026
- **Kiến trúc theo requirement và Agent UX/UI theo góp ý mentor (SRS mục 2.5, 2.6; UC-26; FR-63 đến FR-70; NFR-16).**
  - Agent Kiến trúc chọn mẫu kiến trúc theo quy mô, người sử dụng, tính chất nghiệp vụ; code chấm điểm, ghi ADR; Có điểm duyệt trình 2–3 mẫu kèm điểm (M3d).
  - Agent thiết kế chuyên biệt nạp bộ ngữ cảnh theo kiểu bài toán của module.
  - Agent UX/UI vẽ mockup, người dùng duyệt ở M11 (dừng ở cả hai cách chạy, trừ khi bật "Tự dùng giao diện đề xuất").
  - Gói skill thiết kế (MIT, Apache-2.0) đóng gói sẵn trong .vsix: không cần mạng, Python hay tải trình duyệt.
- PR #1 (CI/CD) đã squash vào develop; PR #2 kiểu dữ liệu chung cho extension.

## 27/11/2026
- **Chuyển AIPSO sang extension VS Code / Antigravity theo góp ý mentor ngày 26/11.**
  - Mentor góp ý: scaffolding là dựng khung chạy được theo kiến trúc và best practice; phân tích yêu cầu là trọng tâm; kiến trúc phải chịu được 50–100 chức năng; không giới hạn số chức năng; web hoàn chỉnh là mức cao nhất; bản web bắt người dùng nhập PAT và key; use case còn ít actor là Agent; làm việc nhỏ ngay.
  - Quyết định của Tech Lead:
    - Phát hành bằng file `.vsix`, chưa đăng ký Marketplace. Khai báo `engines.vscode ^1.107.0` vì Antigravity 2.6 dựa trên VS Code OSS 1.107.0.
    - Bốn cấp đầu ra; cấp 4 là Must, đạt 5/5 và 3/3.
    - Dữ liệu trong `.aipso/` chia theo thư mục; sao lưu vào globalStorage; có lệnh xuất và nhập lịch sử.
    - AI dùng gói Claude hoặc API key tùy Settings. GitHub qua đăng nhập của VS Code.
    - Docker chỉ kiểm tra và báo; Claude Code, Git, Node có nút "Cài giúp tôi".
  - Tài liệu:
    - `docs/superpowers/specs/2026-11-27-aipso-extension-design.md` (đã duyệt).
    - `docs/SRS-AIPSO-v1.1.docx` và PDF (29 trang): 19 use case, trong đó 6 do Agent thực hiện; 41 FR; 15 NFR; mục 2.3 về 4 cấp và chống lỗi cấp 4; mục 2.4 về checklist best practice theo 10 nhóm thành phần web app; dữ liệu chuyển sang `.aipso/`.
    - Kế hoạch (12 trang) và sheet (62 việc) xếp lại Sprint 1–4 quanh extension. Thêm 3 việc làm ngay: S1-07, S1-11, S1-12.
    - Bản SRS v1.0 vẫn giữ trong `docs/`.
  - Còn lại:
    - Mockup webview chưa vẽ lại (việc S2-17). SRS v1.1 tạm dùng ảnh bố cục bản web.
    - Code extension bắt đầu từ việc S2-01.

- **SRS v1.1 chỉnh theo góp ý của Tech Lead (tối 27/11):**
  - Mục đích và phạm vi nói rõ đội Agent là bộ não của AIPSO, Agent tổng là trung tâm điều phối.
  - Thêm bảng các Agent nhận từ ai, giao cho ai và Agent tổng kiểm gì.
  - Bỏ toàn bộ cột trạng thái trong SRS.
  - Vẽ lại sơ đồ use case: Agent tổng điều phối các Agent bằng «include», chuỗi đầu ra giữa các Agent, đường trả kết quả và phiếu lỗi về Agent tổng.
  - Vẽ lại Hình 1 có thêm Validator và các cấp đầu ra.
  - Thay ảnh giao diện bằng mockup extension M0–M9 (`docs/mockups/extension/`).
  - Phạm vi chỉ còn Windows 10 và 11; macOS và Linux chuyển sang hướng phát triển. Kế hoạch và sheet sửa việc S3-14 theo.

- **Kế hoạch và sheet (27/11):** TV01 ghi là Nhóm trưởng thay cho Tech Lead; thêm S2-00 (chốt kiến trúc tổng thể và kiểu dữ liệu chung) và S3-00 (tích hợp toàn hệ thống hằng ngày) cho nhóm trưởng; bỏ việc S1-10. Tuần tính từ thứ Hai đến Chủ nhật, hạn chót dời về thứ Hai đến thứ Bảy, mốc M2, M3, M4 vào thứ Bảy 05/12, 12/12, 19/12. Kế hoạch có mục 6.1 quy ước nhánh, 6.2 quy ước commit và Pull Request, 6.3 tiêu chí hoàn thành; sheet thêm tab Quy ước. Gantt vẽ lại.
- **Dời lịch 8 tuần (27/11):** Tuần 1 là buổi Kick-off, bắt đầu thứ Hai 23/11/2026; Tuần 8 (Demo Day) 11/01–17/01/2027. Sprint 1 = Tuần 1, Sprint 2 = Tuần 2–3, Sprint 3 = Tuần 4–5 (có Mid-term Review), Sprint 4 = Tuần 6–7 (nghỉ 01/01). Mốc M1 28/11, M2 12/12, M3 Mid-term Tuần 4, M4 26/12, M5 code freeze 09/01, M6 Demo Day. Demo MVP và slide giữa kỳ chuyển thành S3-15, S3-16 (17/12). Hạn chót của các việc được giãn theo sprint 2 tuần; kế hoạch, sheet, Gantt, SRS (mục Hướng phát triển) cập nhật.

## 26/11/2026
- **Nhóm còn 11 thành viên, đã ghi họ tên vào kế hoạch và sheet phân công.** Bỏ vai Spec Kit riêng: Khanh (Design Agent) làm phần renderer Spec Kit, Phát (Spec Agent) sửa prompt theo đặc tả. Số TV05–TV12 cũ dồn lên thành TV04–TV11. Kế hoạch ghi "Thành viên" thay cho "Nhân sự", cột người làm ghi tên thật, câu văn viết lại theo giọng người lập kế hoạch. Gán vai theo thứ tự danh sách nhóm đưa, đang chờ nhóm xác nhận.

## 25/11/2026
- **Bộ tài liệu nộp đồng bộ (tối):** SRS v1.0 giữ các chỉnh sửa của Tech Lead, chốt tối đa **50 chức năng**, đánh số lại use case theo luồng (UC-01 Tất cả dự án … UC-13 Dashboard), sửa văn cho tự nhiên (bỏ dấu "·", mũi tên trong câu văn, câu dài nhiều dấu chấm phẩy), NFR-11 đo được, bìa có phiên bản. Kế hoạch thực hiện viết theo giọng Tech Lead (TV01) giao việc: 54 việc, mỗi việc có người làm chính, hỗ trợ, hạn chót, mã yêu cầu SRS, tiêu chí xong; mốc M2 = đội Agent chạy song song build được web (06/12). Sheet `PHAN-CONG-AIPSO.xlsx`: hạn chót dạng ngày, cột Cảnh báo tự báo "Quá hạn", tổng hợp theo thành viên và ưu tiên (đã kiểm công thức trong Excel). Mockup M1 sửa "tối đa 50". **Code vẫn đang cho 60 chức năng** – sửa ở việc S2-11.
- **SRS v1.0 bản nộp mentor (cập nhật cuối ngày):** 25 trang – đội Agent chạy song song theo module (Core Contract, sở hữu độc quyền, worktree, phiếu lỗi chéo module), Spec Kit + harness (mục 2.3), 13 use case (thêm UC-10 Tất cả dự án, UC-11 Story, UC-12 Usage & hạn mức, UC-13 Bàn giao ZIP/GitHub/HDSD), 33 FR có ưu tiên MoSCoW và tuần dự kiến, 11 NFR, ảnh mockup 9 màn hình bản 5 (mục 6.1), bảng dữ liệu mới `module_runs`, `module_issues`, `usage_limits`, ma trận truy vết. File: `docs/SRS-AIPSO-v1.0-moi.docx` (bản cũ đang mở trong Word nên chưa ghi đè được) + `docs/SRS-AIPSO-v1.0.pdf`; ảnh màn hình ở `docs/mockups/png/`, sơ đồ ở `docs/diagrams/`. Kế hoạch, sheet phân công, `UI-AIPSO.md`, `PROJECT_SPEC.md` chưa cập nhật theo (chờ lệnh).
- **UI đã duyệt làm chuẩn:** mockup 8 màn (Dự án mới + chọn model, Hỏi lại, Đội Agent song song, Tổng quan + điều khiển, GitHub, Story, Usage & hạn mức, Dashboard) theo skill taste (framed-sheet, teal #1B6C80, IBM Plex), logo tên lửa mới (`docs/brand/`). Chuẩn ghi ở `docs/design/UI-AIPSO.md`. Thiết kế đội Agent song song theo module (hướng A) ở `docs/superpowers/specs/2026-11-25-agent-team-parallel-design.md` – chờ duyệt.
- **Thu hẹp phạm vi theo v9:** chỉ còn một stack React · NestJS · Prisma · PostgreSQL · Docker. `FrontendId`/`BackendId` chỉ còn `react`/`nestjs`, danh mục chỉ còn S1, form "Dự án mới" bỏ chọn FE/BE (thẻ stack cố định), API vẫn nhận đầu vào cũ (mặc định react/nestjs).
- **Tạm tắt Test Agent** (mentor: hoàn thiện bộ Agent build web trước): biến `TEST_AGENT_ENABLED` (worker mặc định `false`; CLI/golden giữ Test Agent nếu không đặt). Khi tắt: không gọi Test Agent, không có vòng tự sửa, Validator bỏ phần phủ test, PROMPT/TASKS không đòi `npm run acceptance`, TESTING.md ghi rõ đang tắt, Build Agent bỏ bước nghiệm thu (đọc `blueprint.json`). 107 test pass (thêm 4), typecheck sạch, golden 0/0 (không đổi).
- **Tài liệu nộp mentor:** `docs/SRS-AIPSO-v1.0.docx` (IEEE 830; đội Agent v9, 9 use case có tiền/hậu điều kiện, luồng chính/phụ, 21 FR, 9 NFR, chỉ tiêu v9, ma trận truy vết), `docs/KE-HOACH-THUC-HIEN-AIPSO.docx` (8 tuần, 6 sprint, 6 pipeline × 2 người, Gantt, mốc, rủi ro), `docs/PHAN-CONG-AIPSO.xlsx` (thành viên, phân công sprint, Gantt, pipeline, lịch báo cáo, tổng hợp). Sơ đồ ở `docs/diagrams/`.
- **Mockup 5 màn hình (chờ duyệt):** `docs/mockups/` (M1 Dự án mới · M2 Phân tích & xác nhận · M3 Tiến độ đội Agent · M4 Kết quả · M5 Dashboard). Duyệt xong thì chèn ảnh vào SRS mục 6.1.
- **Hoãn có chủ đích:** quy trình đo Accuracy và chức năng "chi phí biết trước" (làm ở Tuần 6).

## 24/11/2026
- **Chạy AI thật lần đầu (`LLM_PROVIDER=claude-code`, đề Sổ Chi Tiêu 6 chức năng):** dừng vì vượt ngân sách 830k/800k token. Nguyên nhân gốc (xem phản hồi thô): lô test R05–R08 sinh ~40,6k token > giới hạn 32k → Claude Code tự cho model viết tiếp sang lượt mới, `result` chỉ còn lượt cuối nên JSON hỏng; AIPSO tưởng đủ nên thử lại 3 lần (~370k token). Sửa 6 điểm, mỗi điểm có test viết trước: (1) `claude-code` coi `output_tokens > maxTokens` là bị cắt; (2) bị cắt → `OutputTruncatedError`, dừng ngay, Test Agent tự chia đôi lô; (3) `maxTokens` interface-ui + Test Agent 32k → 64k (model Claude hiện tại cho 128k); (4) `extractJson` quét ngoặc cân bằng thay regex fence (chuỗi chứa ``` làm cắt nhầm); (5) thành công ở lần thử lại → cache cả theo yêu cầu gốc (trước đây luôn trượt cache), vượt ngân sách vẫn ghi bước + token; (6) id test trùng (model đánh số api/e2e riêng) → đánh lại tất định; mẫu `PROCESS.md` bỏ anchor cứng `#products` của ShopVN. Kiểm chứng trên đề thật: lô R05–R08 đạt ngay lần 1, blueprint 189 test · 14 task · Validator 0 lỗi (1 cảnh báo hợp lý: không có vai trò quản trị). 103 test pass, typecheck sạch, golden 0/0.
- **Claude cho tất cả:** thêm nhà cung cấp AI `claude-code` (`LLM_PROVIDER=claude-code`) – Spec/Design/Test Agent gọi `claude -p` dùng gói Claude đang đăng nhập, không cần API key; API key vẫn cấu hình được (`CLAUDE_USE_API_KEY=true` hoặc `LLM_PROVIDER=anthropic`). Sửa 3 lỗi nhỏ Build Agent: API trả đúng tiến độ giữa chừng; web bị bỏ lại khi worker chết nay được nhận diện theo thư mục build và dừng được (cách theo pid không dùng được trên Windows – đã thử và bỏ); bỏ gia hạn khóa trùng; thêm tự dừng DB gói cũ đang giữ cổng 5432. 92 test pass.
- **Build Agent – code (Task 0–8):** spike xác nhận cờ CLI (phát hiện: thư mục mới chưa "trusted" nên phải truyền quyền qua --allowedTools/--disallowedTools; tắt MCP tài khoản bằng --strict-mcp-config); module `apps/worker/src/build/` (config, command, stream, tasks, proc, workspace, run-build, recover, job) + hàng đợi `aipco-build` (1 build/lúc), tự build sau khi sinh gói sạch, dừng → commit wip + Tiếp tục build; API `POST /projects/:id/build`, `POST /runs/:id/cancel`, `POST /projects/:id/app/stop`; thẻ Build trên trang dự án. Test: worker 38, api 12 (tổng repo 70) pass; typecheck sạch; golden 0 lỗi 0 cảnh báo. Chạy tích hợp (mock + Agent giả, gói ShopVN thật): sinh gói → tự build → doctor thật → web thật chạy :3000 → BUILT trong 3,8 phút; Build lại / chặn bấm 2 lần (409) / Dừng web đều đúng. Tích hợp bắt 2 lỗi (BUILD_BUDGET_USD rỗng làm worker chết; nghiệm thu 0 test hiện 0/0 như đạt) – đã sửa kèm test. Review ảnh 3 viewport, sửa 5 lỗi UI (xem docs/SCREENSHOT_POLICY.md). Tổng 75 test pass. Còn: build thật bằng Claude (chờ người dùng quyết).
- **Build Agent:** duyệt thiết kế `docs/superpowers/specs/2026-11-24-build-agent-design.md` (chạy trên máy, gọi Claude Code CLI, song song trong 1 dự án, mỗi lúc 1 build, dừng thì lưu commit `wip` và có nút Tiếp tục build). Kế hoạch: `docs/superpowers/plans/2026-11-24-build-agent.md`.
- **Môi trường:** gỡ nvm (trình gỡ chính thức lỗi do đường dẫn có dấu → gỡ tay, chỉ xóa mục đã xác nhận của nvm). Cài GitHub CLI 2.105.0 dạng zip chính thức (đã kiểm checksum) vào `C:\tools\gh\bin`, thêm vào User PATH.
- **GitHub (quyết định):** repo private; mã nguồn đề tài (AIPSO) một repo riêng, mỗi web sinh ra một repo riêng; quét bí mật (API key, mật khẩu, `.env`) trước mỗi lần đẩy.
- **Skill `git-push-safety`** (`.claude/skills/git-push-safety/SKILL.md`): quy trình đẩy an toàn 7 bước, quy tắc tên repo `ai-driven-project-scaffolding` (mã đề tài) / `<slug>-aipso` (web sinh ra), mẫu description + topics, lịch sử mỗi dự án một thư mục `history/<slug>-aipso/`.
- **`scripts/secret-scan.mjs`:** quét tất định API key (Anthropic, OpenAI, GitHub, AWS, Google, Slack), khóa riêng, chuỗi kết nối DB có mật khẩu thật, file `.env`/khóa. Đã thử: bắt đủ 5/5 mẫu giả, không báo nhầm `.env.example` dev; gói golden và repo AIPSO đều sạch. `.gitignore` bổ sung chặn `.env.*`, `*.pem`, `*.key`, `id_rsa*`, `.npmrc`, `settings.local.json`.

## 23/11/2026
- **Môi trường:** bỏ dùng nvm (lỗi quyền, đường dẫn có dấu); cài Node 22.23.5 dạng zip chính thức (đã kiểm checksum) vào `D:\Nodejs`, bản cũ giữ ở `D:\Nodejs-20.12.1`. `npm ci` + build + 22/22 unit test + typecheck + golden (Validator 0 lỗi, 0 cảnh báo) đều PASS.
- **Góp ý mentor:** làm theo hướng custom Agent (1 Agent tổng + Agent chuyên trách), tận dụng Spec Kit và harness; chỉ giữ 1 stack tốt nhất; test viết gọn cơ bản; Agent chạy song song, tự hoàn thiện và chạy local, đẩy GitHub để lưu lịch sử.
- **Quyết định:** gom còn 5 Agent (Agent tổng, Spec, Design, Test, Build); stack duy nhất React + NestJS + Prisma + PostgreSQL.
- **Tài liệu:** viết `docs/MO-TA-DE-TAI-NHOM4.docx` (2 trang) theo yêu cầu: tên đề tài, vấn đề, lý do, giải pháp, đầu vào/đầu ra, kết quả mong muốn, hướng phát triển.
- **Tài liệu v2:** `docs/MO-TA-DE-TAI-NHOM4-v2.docx` (3 trang) – nhấn tiết kiệm thời gian và chi phí, bảng bộ khung dựng sẵn, bộ rule .md, đầu ra là website chạy được ngay, mục tiêu token và chi phí (ước tính ≈ 9,7 USD cho đề 20 chức năng theo bảng giá 11/2026).
- **Tài liệu v3:** `docs/MO-TA-DE-TAI-NHOM4-v3.docx` (3 trang) – bảng tóm tắt bài toán/giải pháp/giá trị; vấn đề và lý do nhấn mô tả chặt chẽ, Agent điều phối + Agent làm, chạy song song; test có 2 mức tùy chọn (Cơ bản / Đầy đủ).
- **Tài liệu v4:** `docs/MO-TA-DE-TAI-NHOM4-v4.docx` (3 trang) – bảng tóm tắt theo bản nhóm viết lại (requirements chặt chẽ cho FE/BE/DB + quy tắc thiết kế → PROMPT lắp ghép → Agent điều phối + Agent song song); thêm mục "Giá trị của file PROMPT sau lắp ghép" (dùng lại, nhân rộng nhiều website).
- **Tài liệu v5:** `docs/MO-TA-DE-TAI-NHOM4-v5.docx` (3 trang) – mục Vấn đề tách rõ từng phần bị lệch khi không có quy tắc chung: FE, BE, DB, API, bảo mật, test, phiên bản/môi trường.
- **Tài liệu v6:** `docs/MO-TA-DE-TAI-NHOM4-v6.docx` (3 trang) – thêm đoạn "AIPCO là gì"; Agent tổng chỉ huy và kiểm duyệt mạnh; Spec Agent phủ cả API, phân quyền, lỗi, nghiệp vụ; test chọn Cơ bản hoặc E2E; code khung có Docker; tách rõ rules / security / skills; ví dụ đầu ra dạng khái quát.
- **Đổi tên sản phẩm:** AIPCO (AI Project Context Orchestrator) → **AIPSO – AI-driven Project Scaffolding Orchestrator**, lặp đúng tên đề tài và thêm Orchestrator (Agent tổng điều hành). Chỉ đổi trong tài liệu; mã nguồn giữ định danh `aipco`.
- **Tài liệu v7:** `docs/MO-TA-DE-TAI-NHOM4-v7.docx` (3 trang) – đầu file có tên sản phẩm và ý nghĩa từng chữ AI · P · S · O; toàn bộ văn bản dùng tên AIPSO.
- **Tài liệu v8:** `docs/MO-TA-DE-TAI-NHOM4-v8.docx` (3 trang) – bỏ đoạn giải thích tên ở đầu file; ý nghĩa tên chuyển thành dòng "Tên sản phẩm" ngay dưới "Nhóm chủ đề" trong bảng tóm tắt.
- **Quyết định:** thêm **Scaffold Agent** tự động dựng khung từ thiết kế bằng bộ mẫu chuẩn (stack pack tất định), sau đó Build Agent code nghiệp vụ trên khung. Đội Agent thành 1 Agent tổng + 5 Agent chuyên trách (Spec, Design, Test, Scaffold, Build).
- **Tài liệu v9:** `docs/MO-TA-DE-TAI-NHOM4-v9.docx` (3 trang) – thêm Scaffold Agent; nhấn "tự động hóa toàn bộ" ở tên sản phẩm, giải pháp, giá trị, lý do và mục 3.
- **Rà soát code so với `docs/PROJECT_SPEC.md`:** phần lớn khớp; phát hiện 3 điểm lệch (gói có lỗi Validator vẫn xuất ZIP; chưa có Sinh lại/Thử lại; màn xác nhận chưa hiện phiên bản thư viện).
- **Kiểm tra:** chưa chạy được vì máy đang Node 20.12.1, repo cần Node ≥ 22.12.
- Hoàn thành Dashboard 2 chặng và mẫu ShopVN 41 chức năng; spec 2.0 thay bản ScaffoldAI.

## 22/11/2026
- Cài môi trường 1 lệnh (`setup.ps1` / `setup.sh`), `doctor --fix`, Dev Container.
- Tăng tốc: code khung tất định, 2 làn subagent backend/frontend song song.

## 17/11/2026
- Chốt khóa stack và danh mục 6 tổ hợp stack (nay rút về 1 stack theo góp ý ngày 23/11).

## Trước đó (chưa ghi ngày cụ thể – bổ sung nếu nhớ)
- Build thật đề 9 chức năng bằng Claude Code: 15/15 task, 57/57 test pass, ~30 phút, 1 agent tuần tự.
- **Đổi vai Phát và Khả (27/11):** Phát (TV02) chuyển sang P4 Build Agent, vẫn giữ Scrum Master; Khả (TV06) chuyển sang P1 Spec Agent và prompt. Toàn bộ việc làm chính và hỗ trợ của hai người đổi chỗ cho nhau trong kế hoạch và sheet. Bỏ chữ "Phó nhóm" khỏi vai trò.
- **Bỏ cách ghi "đề N chức năng" (27/11, theo mentor):** kế hoạch, sheet, SRS và Gantt dùng "đề mẫu cơ bản" (chạy lặp kiểm độ ổn định cấp 4), "đề mẫu chuẩn" (Quán Cà Phê Online, đo chỉ tiêu chính), "đề quy mô lớn" (thử mở rộng); bỏ ngưỡng "từ 100 chức năng", "50–100 chức năng". SRS sửa tuần đo theo lịch mới.
- **Khả lên TV02 (27/11):** Nguyễn Trần Duy Khả là TV02, thành viên quan trọng thứ hai: hỗ trợ nhóm trưởng điều phối, Scrum Master, Spec Agent và prompt; hỗ trợ thêm S3-00 và S4-01. Nguyễn Thành Phát là TV06, Build Agent.
- **Bỏ chọn cấp 1–4 (27/11, tối):** mentor thấy "chọn cấp" nghe như bị giới hạn. AIPSO luôn chạy trọn 4 bước (phân tích yêu cầu, kiến trúc, dựng khung, build website), tạm dừng và chạy tiếp từ bước đã xong; "4 mốc chức năng" là lộ trình nhóm làm dần (kế hoạch mục 3.1). SRS sửa UC-01, 03, 04, 06, 08, 09, 12, 14–19, FR-05, 08, 13, 30, 41, NFR-02, 07, 13, 14, bảng 1.2, mục 2.3, thuật ngữ; sơ đồ Agent và use case vẽ lại; kế hoạch, sheet, Gantt cập nhật.
- **Vẽ lại bộ giao diện extension (27/11, chờ duyệt):** `docs/mockups/extension/` M0–M9 và M3-dark, theo đúng cách thể hiện của bộ web đã duyệt (khung bên như thanh bên web, avatar Agent, nút cam, ô bên phải); không còn màn chọn cấp. Ảnh SRS Hình 3–11 lấy từ bộ mới.
- **M4 chỉ hiện link website (27/11):** bỏ khung xem trước; link `localhost:3000` và nút "Mở website" mở bằng trình duyệt mặc định, thêm "Chép link". Quy tắc tab: khung bên + một tab chính dùng chung, riêng Đội Agent và Dashboard mở tab riêng (ghi ở `docs/design/UI-AIPSO.md`). SRS UC-08 và Hình M4 cập nhật.
- **Chốt bố trí giao diện extension (27/11):** theo cách chuẩn của các extension có webview phổ biến: khung bên điều hướng, một tab chính dùng chung (M0, M1, M2, M4, M5, M6, M7, M9), tab riêng cho M3 Đội Agent và M8 Dashboard. SRS mục 6.1, UC-03, bảng màn hình; việc S2-01, S2-17, S3-08 trong kế hoạch và sheet; `docs/design/UI-AIPSO.md` đã ghi theo.
- **Chốt đội Agent (29/11):** Spec Agent hỏi 3 câu định hướng (ai dùng, quy mô, điểm khác biệt) trước khi đề xuất chức năng. Không có bước duyệt kiến trúc bắt buộc; người dùng chọn cách chạy ở M1: "Agent tự quyết" (làm lại đến khi đạt với cách mạnh dần, chỉ tạm dừng khi chạm ngân sách) hoặc "Có điểm duyệt" (trao đổi như với trợ lý, đưa 2–3 lựa chọn kèm đề xuất). Thêm CONSTITUTION.md cho project sinh ra, G3 kiểm file được bảo vệ. SRS thêm FR-42, FR-43, sửa UC-04, 05, 07, 14–19; kế hoạch và sheet thêm S3-17 (nhóm trưởng), S3-18 (Khanh); mockup thêm M2a, M3d.
- **SRS bỏ nhãn phiên bản (29/11):** file đổi tên thành `docs/SRS-AIPSO.docx` và `.pdf`, bìa ghi ngày cập nhật thay cho số phiên bản. Mục 2.4 dòng CI đổi thành CI/CD (Dockerfile production, docker-compose.prod.yml, workflow phát hành khi gắn tag); thêm việc S2-23 cho Minh Huy.
- **Scaffolding là sản phẩm chính (29/11):** đúng tên đề tài, mỗi lần chạy mặc định dừng ở khung project chạy được (qua G3); bước build đủ chức năng chạy khi người dùng bấm "Build đủ chức năng" ở M4 hoặc bật tùy chọn build luôn ở M1. SRS sửa mục 1.1, 1.2, 2.3, UC-04, 08, 14, 19, FR-05, 42, NFR-02, 13, thuật ngữ; sơ đồ Agent và use case ghi bước 4 "khi người dùng yêu cầu"; kế hoạch, sheet sửa S2-07, S2-22, S3-00, S3-14, S3-15; mockup M1, M4 vẽ lại.
- **Đào sâu phân tích yêu cầu và quy tắc đội Agent (30/11):** bám bản chất đề tài (AI đọc SRS, PRD, user stories rồi sinh khung may đo). Bước phân tích gồm 5 Agent: Trích xuất, Spec (nhóm trưởng), Mô hình nghiệp vụ (Khanh), Tiêu chí chấp nhận (Quốc Anh), Phản biện và chấm chất lượng theo ISO/IEC/IEEE 29148 (Khả). Hai đầu vào: tài liệu yêu cầu hoặc bộ tri thức theo loại hệ thống (người dùng tự thêm). Khung may đo theo requirement (SRS mục 2.4), Agent sửa khung (Phát). Quy tắc phối hợp đội Agent: kho dữ liệu chung, ma trận sở hữu, mã chuẩn, mã băm và phụ thuộc, cổng sau mỗi Agent, sửa tại nguồn. SRS thêm UC-20 đến UC-25, FR-44 đến FR-59; kế hoạch thêm 11 việc (77 việc) và 4 rủi ro; sơ đồ Agent và use case vẽ lại; mockup M1, M2a cập nhật.
- **Định nghĩa scaffolding đầy đủ (30/11):** SRS mục 1.1 ghi định nghĩa project scaffolding (chọn và cấu hình bộ công nghệ FE, BE, DB; cấu trúc thư mục theo kiến trúc chuẩn; thư viện; lớp API gồm routing và API client; lược đồ dữ liệu; boilerplate; Docker, CI/CD; quy chuẩn chất lượng mã). Không dùng Clean Architecture: khung AIPSO là kiến trúc theo module, mỗi module chia lớp controller, service, truy cập dữ liệu, FE và BE chung một repo. Thêm FR-60 (Should) chọn thư viện bổ sung theo yêu cầu từ danh mục đã kiểm; mục 2.4 thêm API client và quy chuẩn chất lượng mã (Prettier, EditorConfig, hook commit); việc S3-23 cho Khải.
- **Đồng bộ giao diện extension với đội Agent mới (30/11):** thêm avatar cho Trích xuất, Mô hình nghiệp vụ, Tiêu chí chấp nhận, Phản biện, Sửa khung; M1 có bảng model đủ 11 Agent; thêm M3a (Đội Agent ở bước phân tích: 5 Agent, điểm chất lượng 29148, phiếu phản biện, trích ma trận vai trò) và M10 (Bộ tri thức); Usage, Dashboard thống kê theo Agent mới; khung bên có mục Bộ tri thức. SRS bảng màn hình thêm M10, thêm 2 hình (41 trang).
- **Tối ưu tiến độ và phạm vi (30/11):** SRS ghi rõ mục tiêu nghiệm thu chính là khung project qua G3, build đủ chức năng là phép thử giá trị gia tăng (vẫn giữ cam kết độ ổn định NFR-13). Thêm quy tắc thực thi gộp (Spec, Mô hình nghiệp vụ, Tiêu chí chấp nhận chạy trong 1–2 lời gọi nhưng vẫn tách 3 artifact), mục triển khai theo giai đoạn (2.9), mức ưu tiên màn hình với trục cốt lõi M1, M2, M3, M4 (6.1), M1 cảnh báo thiếu công cụ ngay trên màn. Xếp lại ưu tiên: PDF (FR-62), tự sửa bộ tri thức (FR-61), phản biện vòng hai (FR-63), kiểm sức chịu kiến trúc (FR-55) là Should. Kế hoạch thêm 3 rủi ro tiến độ và việc S3-24 (đo gộp hay tách); sheet 79 việc.
- **Rà và bỏ các câu làm yếu sản phẩm (30/11):** bỏ khỏi kế hoạch hai rủi ro "quá tải giao diện", "build lỗi khi demo", đoạn "nếu M2 trễ thì bỏ…", các ghi chú "chỉ làm khi…", rủi ro "thiếu thời gian", "khối lượng Agent", "lời gọi LLM quá lâu"; SRS bỏ đoạn triển khai theo giai đoạn (chuyển vào mục Thứ tự ưu tiên của kế hoạch), đổi lời bảng ưu tiên màn hình, bỏ "chưa bật"/"nếu kịp"; Test Agent chỉ còn là FR-22 mức Could và mục Hướng phát triển; sơ đồ đội Agent bỏ ô Test Agent; mockup M1 bỏ dòng QA, M4 bỏ câu "không bắt buộc…", M8 bỏ chỉ số trống và lần chạy lỗi. S3-10 chuyển sang "Chưa làm".
- **Giữ nguyên stack, nâng kiểm sức chịu kiến trúc (30/11):** định nghĩa ở mục 1.1 bỏ ý "chọn bộ công nghệ", ghi stack React, NestJS, Prisma, PostgreSQL, Docker thống nhất cho mọi dự án; bỏ yêu cầu chọn thư viện bổ sung (FR-60 cũ), các FR sau đánh lại số (tự sửa bộ tri thức FR-60, đọc PDF FR-61, phản biện vòng hai FR-62). FR-55 kiểm sức chịu kiến trúc lên Must (trụ cột "kiến trúc cho 50–100 tính năng"); kế hoạch tách S3-21 (FR-55, Must) và S3-25 (FR-54, Should); S3-23 chỉ còn quy chuẩn chất lượng mã (Must). Sheet 80 việc.
