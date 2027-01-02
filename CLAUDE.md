# AI-Driven Project Scaffolding from Software Requirements (AIPSO) – Tổng hợp dự án

> **AIPSO – AI-driven Project Scaffolding Orchestrator**, sản phẩm của đề tài *AI-Driven Project Scaffolding from Software Requirements*. Ý nghĩa tên: **AI** (AI-driven) · **P** (Project) · **S** (Scaffolding) · **O** (Orchestrator – Agent tổng điều hành đội Agent).
> **Đổi tên 23/11/2026:** tên cũ là AIPCO (AI Project Context Orchestrator). Mới đổi trong tài liệu; mã nguồn vẫn giữ định danh `aipco` (tên package `@aipco/*`); trong khung sinh ra đã đổi hết (04/12/2026: `.metrics/`, `npm run metrics:report`, không còn chữ "aipco"). Chữ "AIPCO" còn lại trong file này nghĩa là AIPSO. File này là bản tóm tắt làm việc hằng ngày; đặc tả đầy đủ (FR/NFR/UC, kiến trúc, đánh giá) ở `docs/PROJECT_SPEC.md`. Claude Code tự đọc file này khi mở repo.
> Cập nhật: 23/11/2026.
>
> **Hướng mới từ 27/11/2026 (theo mentor, đã duyệt): AIPSO là extension VS Code / Antigravity**, không còn là web nhiều người dùng. Chuẩn mới nằm ở `docs/SRS-AIPSO.docx` và `docs/superpowers/specs/2026-11-27-aipso-extension-design.md`. Khi khác với phần dưới đây thì theo hai tài liệu đó. Tóm tắt:
> - Chỉ hỗ trợ Windows 10/11 (macOS, Linux là hướng phát triển). Cài bằng file `.vsix`, khai báo `engines.vscode ^1.107.0`. Antigravity 2.6 dựa trên VS Code OSS 1.107.0.
> - **Đội Agent (30/11):** phân tích yêu cầu là trọng tâm, gồm 5 Agent: Trích xuất (đọc SRS/PRD/user stories), Spec (hỏi thích ứng, chức năng, lộ trình, requirements, phi chức năng; TV01 phụ trách), Mô hình nghiệp vụ (vai trò–quyền, từ điển dữ liệu, quy tắc, trạng thái, mã chuẩn ROLE-/ENT-/BR-/ST-), Tiêu chí chấp nhận (GWT đủ ca, luồng màn hình), Phản biện (chấm ISO/IEC/IEEE 29148 bằng code + tìm lỗ hổng; Khả làm). Hai đầu vào: tài liệu yêu cầu hoặc bộ tri thức (người dùng tự thêm được). Khung may đo theo requirement (SRS mục 2.4), Agent sửa khung khi G3 chưa đạt. Quy tắc phối hợp (SRS mục 2.2): kho dữ liệu chung `.aipso/`, mỗi loại dữ liệu một Agent sở hữu, tham chiếu bằng mã chuẩn, mã băm và phụ thuộc, cổng sau mỗi Agent, sửa tại nguồn bằng phiếu. FR-44 đến FR-62.
> - **Kiến trúc theo requirement và giao diện (03/12):** Agent Kiến trúc (Design Core) chọn mẫu kiến trúc theo quy mô, người sử dụng, tính chất nghiệp vụ (MVC phân lớp, modular monolith, mở rộng ngang, tách khu khách/quản trị, sự kiện, máy trạng thái; Should: multi-tenant, CQRS gọn, Hexagonal), code chấm điểm, ADR. Agent thiết kế chuyên biệt (Design Module) nạp bộ ngữ cảnh theo kiểu bài toán. Agent UX/UI vẽ mockup, người dùng duyệt ở M11. Gói skill thiết kế đóng gói sẵn, không Python, không mạng (SRS mục 2.5, 2.6; FR-63 đến FR-70).
> - **Scaffolding là sản phẩm chính (29/11):** không có chọn cấp. Mỗi lần chạy qua phân tích yêu cầu, thiết kế kiến trúc, dựng khung và **dừng ở khung project chạy được** (đã qua G3). Bước build đủ chức năng chỉ chạy khi người dùng bấm "Build đủ chức năng" ở M4 hoặc bật "Xong khung thì build luôn" ở M1. Hai cách chạy: "Agent tự quyết" (làm lại đến khi đạt) và "Có điểm duyệt". Tạm dừng và chạy tiếp từ bước đã xong. "4 mốc chức năng" chỉ là lộ trình nhóm làm dần. Tài liệu không ghi "đề N chức năng" mà ghi đề mẫu cơ bản / đề mẫu chuẩn / đề quy mô lớn. Spec Agent đề xuất bộ chức năng, người dùng sửa. **Không giới hạn số chức năng**; từ 100 chức năng trở lên thì cảnh báo thời gian.
> - Dữ liệu nằm trong `.aipso/` của dự án (input, spec, design, modules, issues, requests, runs, metrics), **không dùng Postgres/Redis cho AIPSO**. Sao lưu vào globalStorage. Không có bí mật trong `.aipso/`.
> - AI: `aipso.ai.mode` = `subscription` (gói Claude trên máy) hoặc `apiKey` (SecretStorage). GitHub dùng đăng nhập có sẵn của VS Code, không cần PAT.
> - Kiểm tra môi trường lúc mở extension, có nút "Cài giúp tôi" cho Claude Code, Git, Node. Docker chỉ kiểm tra và báo.
> - Dùng lại nguyên `packages/core`, `blueprint`, `llm`, `contracts`, `stack-packs`. Bản web (`apps/api`, `apps/worker`, `apps/web`, `packages/db`, docker-compose) **đã xóa 04/12/2026**; mã cũ còn trong lịch sử git (Build Agent bản web: `git show bccc7c0:apps/worker/src/build/run-build.ts`).
> - Build website phải đạt 5/5 lần với đề mẫu cơ bản và 3/3 lần với đề mẫu chuẩn (NFR-13). Mockup extension mới (giống bộ web đã duyệt): `docs/mockups/extension/`.

---

## 1. Đề tài trong 1 phút

- **Tên đề tài:** AI-Driven Project Scaffolding from Software Requirements — nền tảng đa tác tử AI dựng khung dự án từ yêu cầu người dùng và ghép thành một prompt duy nhất để AI Coding Agent hoàn thiện website.
- **Ý tưởng:** người dùng nhập **tên đề tài + danh sách chức năng** (stack cố định React · NestJS · Prisma · PostgreSQL · Docker – thu hẹp 25/11/2026 theo v9; S2–S6 là hướng phát triển) → các Agent phân tích, hỏi lại vài điểm quan trọng → AIPCO sinh **gói ngữ cảnh hoàn chỉnh** (code khung, tài liệu FE/BE/DB, rules, skills, bộ test nghiệm thu, `PROMPT.md`) → mở gói bằng Claude Code, chạy **1 prompt** là ra website hoàn chỉnh, **không hỏi lại, không dừng giữa chừng**.
- **Ranh giới:** AIPCO **không viết code nghiệp vụ** của web đích, **không đổi stack** sau khi tạo, **không tự sinh stack lạ**. AIPCO chuẩn bị ngữ cảnh + prompt + test; Coding Agent viết code và phải làm test pass.
- **Ba trụ cột "1 prompt xong web":**
  1. **Prompt Assembly** – PROMPT.md/TASKS.md ghép từ blueprint, khớp 100% tài liệu.
  2. **Zero-Question Spec** – mọi thứ đủ cụ thể (thông báo nguyên văn, testid, seed, mặc định) để agent không phải hỏi.
  3. **Acceptance Tests sinh trước code** – Definition of Done khách quan; agent không được sửa test (checksum `.lock`).
- **Chứng minh bằng số liệu:** Dashboard đo thời gian, token, tỉ lệ test pass, số lần can thiệp của cả 2 chặng (AIPCO sinh gói → Claude Code build).

---

## 2. Luồng hoạt động

```
① Form       tên · FE (React|Vue) · BE (NestJS|Spring|ASP.NET) · chức năng (≤ 60) · style preset
② Phân tích  Requirement Agent → R01..Rn + câu hỏi làm rõ (có mặc định)
③ Khóa stack người dùng tick "không thể đổi stack" → stackLocked = true (R-LOCK)
④ Thiết kế   Data Agent → API Agent → UI Agent → Test Agent (song song theo lô 4 yêu cầu + lô SEC)
             → Blueprint trung lập (zod) → tự sửa test tối đa 2 vòng
⑤ Sinh gói   (không LLM, tất định) Stack Pack + Renderer + Scaffold + Test Compiler + Prompt Assembler + Validator → ZIP
⑥ Build Agent (extension, bấm M4) nền tảng T01–T03 → từng module (BE + FE trong vùng sở hữu, G4 + commit) → tích hợp + HDSD;
             lần lượt (mặc định) hoặc song song bằng git worktree (một hàng ghép, G4 sau mỗi lần ghép)
             → AIPSO tự chạy nghiệm thu + metrics:report → bật web :3000 → link trên trang dự án (hàng đợi aipco-build, 1 build/lúc)
             (vẫn dùng tay được: setup.ps1 / setup.sh → claude → "Đọc PROMPT.md và thực hiện")
⑦ Đo         npm run metrics:report -- --checks → .metrics/build-report.json
```

Đổi yêu cầu → **sinh lại toàn bộ gói** (cùng stack). Muốn stack khác → tạo dự án mới.

---

## 3. Chạy AIPSO

**Cần:** Node 22. Thư mục làm việc phải ghi được (máy Windows của tác giả: dùng `D:\projects`, ổ D đã cấp quyền Modify).

- Extension: `npm ci` → `npm run package:ext` tạo `apps/extension/dist/aipso.vsix`; chạy thử `npm run dev:ext` rồi F5; test `npm test -w aipso`. Kiến trúc: `docs/architecture/EXTENSION-ARCHITECTURE.md`.
- CLI không cần AI: `npm run build:packages && npm run golden` (sinh gói mẫu vào `.golden/ecommerce` + `.zip`). Biến môi trường của CLI: `.env.example`.
- Agent tổng (đội Agent): `packages/core/src/team/` (export `@aipco/core/team`). Cách từng Agent hoạt động: `docs/agents/`, sinh từ `packages/core/src/team/profiles.ts` bằng `npm run agents:doc` (sửa hồ sơ hoặc hằng số điều phối thì chạy lại, test kiểm khớp). Agent thật dùng AI viết bằng `llmTask()` (`packages/core/src/team/llm-task.ts`): chỉ cần `system`, `promptVersion`, `schema`, `pick`. Đội Agent thật bản POC theo SRS (S2-05): `packages/core/src/team/agents/` (`aipsoTasks()`, kiểu dữ liệu ở `packages/contracts/src/extension/artifacts.ts`); người làm Agent theo sheet thay phần ruột của việc mình, giữ kiểu dữ liệu và mã chuẩn.
- **Nhật ký sửa lỗi:** `docs/NHAT-KY-SUA-LOI.md` (mã L-xx, nguyên nhân gốc, chỗ cùng kiểu cần để ý). Đọc trước khi sửa luồng Agent; sửa lỗi xong thì thêm một mục. Việc mới mà `run()` đọc dữ liệu ngoài `ctx.inputs` phải khai `userInput` (L-01).
- **Nhật ký đo mỗi lần chạy (S2-97):** `.aipso/runs/<id>/` có `log.jsonl` (lời gọi AI lỗi hoặc bị cắt, từng phiên Claude Code, từng lệnh G3/G4, lỗi bộ chạy; đã che bí mật, không có nội dung prompt), cuối lần chạy tự ghi `report.md` + `report.json` (phát hiện lỗi, thời gian, lần thử, token từng việc). Xem cả dự án: `npm run run:report -- <thư mục dự án>` (`--run <id>`, `--strict` thoát mã 1 khi còn lỗi). Code: `packages/core/src/team/run-report.ts`, `runtime/logged.ts`.
- **Chi phí cả dự án (L-50):** `packages/core/src/team/project-cost.ts` tính tổng = một lần chạy không lỗi + phần tốn thêm do lỗi, từ `calls.jsonl` (chi phí và hạn mức gói Claude báo theo từng lời gọi), `events.jsonl`, `log.jsonl`. Hiện ở M3, Dashboard, báo cáo dự án, `run:report`. Prompt chỉ để sửa hoặc kiểm lại phải đặt tên có `-fix` hoặc `-verify` để không bị tính vào phần chạy không lỗi. Việc chia lô chỉ gửi tài liệu liên quan qua `agents/relevant.ts`.
- **Viết hoặc sửa SRS đưa vào AIPSO:** đọc `docs/QUY-TAC-VIET-SRS.md` trước (26 quy tắc rút từ lỗi thật, L-49), chạy hết mục kiểm ở cuối file rồi mới giao.
- **SRS mẫu để chạy thật:** `examples/srs/SRS-PHIM-SO.md` (web bán key, tool: 39 chức năng); `sources/srs-mau.test.ts` kiểm SRS khớp luật của đội Agent.
- **Agent Test (S2-83, 18/12/2026):** công tắc ở M1 mặc định tắt (theo mentor 25/11); từ S2-136 tắt là tắt hẳn (`RunOptions.acceptance = false`: không sinh, không chạy, kể cả khi build), bật lại ở tab Cấu hình; dự án tạo trước đó không có trường này nên vẫn tự bật khi build. `test-plan` sinh test theo lô (Validator làm cổng, test vẫn sai thì bỏ), `test-files` ghi `acceptance/` + `.lock` vào khung; G4 module chạy test của module (lần lượt), G4 tích hợp chạy cả bộ; hết vòng mà còn trượt thì Agent Test xét lại (test sai đặc tả thì sửa test, commit riêng; test đúng thì Build nhận id + lý do + lỗi, sửa code tới khi đạt, từ lượt 3 dùng model mạnh hơn, tối đa `TEST_REVIEW_CYCLES`); bản sửa test chỉ được nhận khi qua chốt chặn bằng code (chỉ đổi kỳ vọng, giá trị mới có trong câu trích nguyên văn từ đặc tả/seed, trần 20% số test; `agents/test-guard.ts`, S2-94); cổng sinh test có máy tính seed (`tests/seed-oracle.ts`); G4 module chạy thêm bộ hồi quy của module đã xong, test trượt được chạy lại một lần (đạt lần 2 = chập chờn); chỉ dừng khi 2 lượt liền không giảm test trượt: thông báo VS Code báo lỗi nào + nút "Sửa lỗi" (Build nhận lại lý do) (`packages/core/src/team/agents/test.ts`, `runtime/acceptance.ts`). Test NFR phân trang sinh bằng code (`tests/nfr-tests.ts`, S2-95). CLI/golden vẫn chạy Test Agent như cũ.
- **Xuất SRS nộp (S2-137):** nút ở M4 sau khi build. Bật web (hoặc dùng web đang chạy), đăng nhập tài khoản mẫu, chụp mọi trang, ghép vào SRS người dùng đã đưa (.md, .txt; Word, PDF hoặc bộ tri thức thì dựng từ dữ liệu đã chốt), bỏ hình minh họa cũ, ghi `docs/SRS-NOP.docx` trong khung. Bằng code, không gọi AI (`team/agents/srs-export.ts`, `runtime/site-shots.ts`).
- **Deploy (S2-145):** sau khi build, M4 có khối "Bản đang làm" (**Chạy thử**, trước là Mở website) và khối "Đưa cho người khác dùng" (S2-147: link hiện ngay trên màn hình kèm Sao chép, Mở) với Tổng quan một cột (S2-148): giao diện đã duyệt ảnh lớn + thu nhỏ, gợi ý nâng cấp hai cột, rồi Yêu cầu bổ sung; build xong thì ẩn ô Build đủ chức năng. Có **Deploy** (Docker Compose: nginx + backend + PostgreSQL riêng ở `localhost:8080`, dữ liệu mẫu nạp lần đầu), **Deploy online** (link công khai tạm qua Cloudflare, hỏi trước), **Dừng deploy**; đưa lên máy chủ thật: Coming soon. Tệp sinh vào `.aipso/deploy/`, không đụng mã web. Tên thư mục có dấu thì đóng gói qua junction (Docker Compose lỗi). Code: `team/runtime/deploy.ts`, `apps/extension/src/projects/deploy-action.ts`.
- **Bàn giao và kiểm thử (S2-150):** tab **Kiểm thử** (tiêu chí, dựa vào đâu, ngưỡng, nút Chạy kiểm thử = lint, typecheck, build, test) và khối "Tài liệu bàn giao" ghi ba file HTML vào `docs/` của khung (hướng dẫn sử dụng kèm ảnh mockup, hướng dẫn deploy, báo cáo kiểm thử), commit riêng; không gọi AI. Lỗi của đội Agent hiện thành lỗi gì, ảnh hưởng, cách sửa. Code: `webview/criteria.ts`, `explain.ts`, `next-step.ts`, `projects/handover*.ts`.
- **Giao diện và VPS (S2-151):** nút **Deploy lên VPS** sinh `dua-len-mang/` (cau-hinh.env, cai-dat.sh, tự git-ignore) và mở terminal để người dùng tự gõ IP, tên miền, mật khẩu; AIPSO không lưu mật khẩu (`team/runtime/vps.ts`, chưa thử trên VPS thật). Hướng dẫn sử dụng theo vai trò, khoanh chỗ bấm từ ảnh chụp web đang chạy (`projects/guide-data.ts`, `marks` ở `runtime/site-shots.ts`). "Lỗi AI tìm ra" là một bảng, sửa được từng lỗi; chọn một lỗi thì lượt đó không tự gửi phiếu cho lỗi còn lại (`Ticket.only`, `webview/issues-view.ts`).
- **SEO (S2-155):** khung có sẵn `backend/src/common/seo.middleware.ts` (tiêu đề, mô tả, ảnh từng trang, `robots.txt`, `sitemap.xml`; trang chi tiết lấy qua API công khai) và `config/seo-pages.ts` sinh từ blueprint (chỉ trang `public` cho Google lưu); `frontend/src/lib/seo.ts` đổi tiêu đề khi đổi trang. nginx lúc Deploy hỏi `/api/seo/page`, lỗi hoặc web cũ thì trả `index.html`. Báo cáo kiểm thử có câu "Web có dễ tìm trên Google không?" (`projects/seo-check.ts`). Không dùng AI. Dự án đã dựng khung trước đó không tự có.
- **Quy tắc chất lượng (S2-157):** Agent thiết kế nhận thêm `DESIGN_QUALITY` (`team/design/by-module.ts`) lúc gọi AI, không nằm trong mã băm nên dự án cũ không thiết kế lại; khung có quy tắc bảo mật, dễ dùng trong `rules/` và hàm `common/upload.ts`. Deploy giới hạn log; VPS tự sao lưu database vào `/root/aipso/sao-luu` (cùng máy chủ), giữ 7 ngày.
- **Story và Trợ giúp (S2-160):** M6 là thành phố sáng đèn: mỗi nhóm build một tòa, mỗi story một ô (hiện 6, còn lại gập); một con số phút AI làm = gộp các khoảng `task.done` trong `events.jsonl` (không tính lúc chờ; bản clone không còn nhật ký thì ghi "–"; việc bị dừng giữa chừng không tính); chi tiết lần chạy và việc AI tự quyết gập sẵn; đã bỏ Xuất báo cáo, Phát lại, lọc, tìm. Nút Trợ giúp mở màn M13 (cài đặt 5 bước, cách dùng, phím tắt, gặp lỗi). Code: `projects/story.ts`, `webview/story-view.ts`, `help-view.ts`.
- **Nhiều web cùng lúc (S2-145):** Mở website và Xuất SRS nộp mặc định 3000/4000/5432; web dự án khác đang giữ thì lấy cổng kế, web đang chạy của đúng dự án thì dùng lại (so tên ở title). G3/G4 của đội Agent vẫn cần 4000/5432 trống. Code: `apps/extension/src/projects/web-ports.ts`.
- **Mockup mẫu (S2-139):** ở M1 chọn `index.html` của bản thiết kế (không bắt buộc). Thư mục đó được chép vào `.aipso/input/mockup/`; lúc vẽ, code mở bằng Edge/Chrome, đi theo liên kết và bảng route trong mã, chụp từng trang (`team/ux/sample.ts`, không gọi AI), một lượt AI ghép trang cần vẽ với trang mẫu, Agent UX/UI nhận ảnh + HTML (CSS chỉ ở trang đại diện). Có mẫu thì phong cách web khác không dùng (riêng "Theo SRS" lấy màu SRS). Không có mẫu thì khóa và cách vẽ y như cũ. Chưa thêm được cho dự án đã tạo.
- **Tiến độ chức năng (S2-86, 18/12/2026):** M3 thay "Chi tiết từng việc" bằng bảng theo requirement: 5 ô thống kê, lọc module + tìm, 3 cột Việc chờ / đang làm / đã xong; bấm thẻ xem mô tả, 7 bước, log. Màu trạng thái chung cả màn Đội Agent: đang làm xanh dương, sửa lỗi đỏ, chờ tím, xong xanh lá (`--st-*` trong `.team.flow`). Dữ liệu: `ProjectView.reqs` (`projects/reqs.ts`), trạng thái tính ở `webview/feature-progress.ts`. Bỏ bảng việc cũ của từng Agent; Chạy thử (Agent giả) dùng chức năng mẫu `DEMO_REQS`. Ô "Token · chi phí" quy đổi VNĐ lần chạy theo model của từng Agent (`ProjectView.pricing`, `projects/pricing.ts`, S2-88). Chế độ nào hiện tiền chế độ đó: dùng gói Claude (`aipso.ai.mode = subscription`) thì **chỉ** hiện tiền theo gói (M3, Dashboard: ô, chip, từng dự án; Usage M7: ô "Chi phí gói" và bảng theo model), dùng API key thì chỉ giá API. Gói: Settings `aipso.cost.planUsdPerMonth` (mặc định 20 USD), sức chứa ước tính `aipso.cost.planTokensPerMonth` (mặc định 400 triệu token chưa cache/tháng, đo thật khoảng 95 triệu/tuần, L-51; đo được hạn mức tuần thì tiền tính theo số đo); Dashboard thêm ô "Gói Claude" (phần gói đã dùng trong tháng). (S2-89).
- **Báo cáo dự án (S2-91, 20/12/2026):** khung có `docs/BAO-CAO-DU-AN.md` (tóm tắt, đầu vào SRS, làm rõ, phân tích, thiết kế và khung gồm nội dung BAO-CAO-KHUNG cũ + G3, build, nghiệm thu và tồn đọng, chi phí theo chế độ AI, yêu cầu bổ sung, ma trận truy vết SRS → F → R → module → API/trang → test → commit) và `docs/input/` (SRS gốc, bản văn bản có số dòng, danh sách nguồn; Settings `aipso.report.copyInputs`). Không dùng AI, tất định; ghi sau G3 và sau mỗi lần chạy (`runner/project-report.ts`, commit riêng `docs(report)`); Build Agent bị chặn sửa. `BAO-CAO-KHUNG.md` ở gốc chỉ trỏ sang. Code: `packages/core/src/team/agents/project-report.ts`. Kế hoạch: `docs/superpowers/plans/2026-12-20-bao-cao-du-an.md`.
- Tài liệu nộp mentor (25/11/2026): `docs/SRS-AIPSO-v1.0.docx`, `docs/KE-HOACH-THUC-HIEN-AIPSO.docx`, `docs/PHAN-CONG-AIPSO.xlsx`; mockup chờ duyệt ở `docs/mockups/`. Nguồn ý tưởng chuẩn: `docs/MO-TA-DE-TAI-NHOM4-v9.docx`.
- AI thật, **không cần API key**: `aipso.ai.mode = subscription` (extension) hoặc `LLM_PROVIDER=claude-code` (CLI) gọi `claude -p` một lượt, không công cụ, không nạp cấu hình người dùng; dùng gói Claude đang đăng nhập. AI qua API: `aipso.ai.mode = apiKey` (key trong SecretStorage) hoặc `LLM_PROVIDER=anthropic|openai` + `LLM_MODEL` + API key (CLI). Ví dụ đề 20 chức năng: `examples/cafe-20.json`.

**Danh mục test và tiêu chí đạt:** `docs/KIEM-THU-VA-TIEU-CHI.md` (A mã nguồn AIPSO, B cổng đội Agent G1/G2a/G2/G3, C test nghiệm thu của Agent Test, D cổng build G4, E thực nghiệm); đổi ngưỡng trong code thì sửa file này.

**Test chập chờn khi máy bận:** test core và extension có giới hạn 20 giây; đặt `AIPSO_TEST_TMP` (ví dụ `D:/aipso-test-tmp`) để thư mục tạm của test nằm ngoài ổ hệ thống (`vitest.setup.ts`).

**Kiểm tra trước khi giao:** `npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage && npm run golden` (golden phải: Validator 0 lỗi, 0 cảnh báo).

---

## 4. Cấu trúc mã nguồn

```
aipco-app/
├── apps/
│   └── extension/  Extension VS Code/Antigravity (esbuild 1 file CJS): khung bên aipso.sidebar, tab chính dùng chung + tab riêng M3/M8,
│                   store/ (.aipso/ ghi an toàn, run.lock), env/ (kiểm tra môi trường), panels/ (router thông điệp kiểm zod),
│                   runner/ (RunnerHost fork dist/runner.cjs chạy Agent tổng ở tiến trình con)
├── packages/
│   ├── blueprint/  zod schema Blueprint + partials (ProjectInput, RequirementAnalysis, DataDesign, InterfaceApi/Ui, TestPlan)
│   │               catalog S1–S6, assembleBlueprint (khóa stack), testBatches, fixtures/ecommerce (mẫu 41 chức năng)
│   ├── contracts/  kiểu dữ liệu dùng chung (extension/: thông điệp webview, artifact .aipso/, cài đặt)
│   ├── llm/        Provider Anthropic (streaming) / OpenAI / Mock, structured() (zod + retry + dừng khi bị cắt), cache, TokenMeter
│   └── core/       agents.ts (prompt có phiên bản *.v2), pipeline.ts (analyze/design/build), generate.ts (sinh gói tất định),
│                   render/ (docs, design, project files), scaffold/s1.ts (code khung), tests/ (Test Compiler + runtime),
│                   assemble/ (modules.ts chia nền tảng/module/tích hợp + vùng sở hữu, tasks, PROMPT.md), validate.ts, package.ts (zip), cli.ts
├── stack-packs/    core · fe-react · be-nestjs · db-postgres-prisma · combos/react-nestjs-postgres (S1)
│                   pack.json = phiên bản chốt, quyền Claude Code, forbidden-patterns, lưu ý phiên bản, lệnh chuẩn
│                   files/ = file copy/eta template vào gói (scripts/, .claude/agents|skills, rules/, frontend/, backend/, .devcontainer/)
└── examples/       đầu vào mẫu cho luồng AI thật
```

**Stack của AIPSO:** TypeScript monorepo npm workspaces · VS Code extension API (esbuild) · zod 4.6 (locale vi) · tsup 8.5 (ESM+CJS) · vitest 5 · eta 4.6 · yazl 3.3 · @anthropic-ai/sdk · openai.

---

## 5. Gói sinh ra cho người dùng (stack S1)

**Stack S1:** React 19.2.8 + Vite 8.3.8 + Tailwind 4.3 + TanStack Query + react-router 7 · NestJS 11.2.11 (CJS) · Prisma 7.10.1 (generator `prisma-client`, `moduleFormat="cjs"`, adapter-pg) · PostgreSQL 16.4 · Jest 30 · Playwright 1.62 · ESLint 10.

```
<slug>/
├── PROMPT.md  CLAUDE.md  PROCESS.md  DECISIONS.md  README.md  blueprint.json
├── docs/  REQUIREMENTS · ARCHITECTURE · STRUCTURE · STACK · DATABASE · API · FRONTEND · DESIGN · TESTING · TASKS
├── rules/  general · security · testing · frontend · backend · database
├── .claude/  settings.json (quyền + hook đo chỉ số) · agents/module-dev.md · skills/*
├── scripts/  setup.ps1 · setup.sh · doctor.mjs (--fix) · db-up.mjs · forbidden.mjs · aipco-hook.mjs · aipco-report.mjs
├── .devcontainer/   mở bằng VS Code "Reopen in Container"
├── frontend/  CODE KHUNG có sẵn: package.json, vite/eslint/tsconfig, main.tsx, router.tsx (đủ route, lazy), trang rỗng, lib/{api,format,query,env}, auth/Guard
├── backend/   CODE KHUNG có sẵn: package.json, nest/eslint/tsconfig, prisma.config.ts, prisma/schema.prisma (từ entity), prisma/seed-data.ts,
│              main.ts (prefix, CORS, ValidationPipe, filter lỗi), PrismaService, health
└── acceptance/  test nghiệm thu Playwright + .lock (KHÔNG SỬA)
```

**Theo module:** T01–T03 nền tảng (cài, dữ liệu + seed, đăng nhập + khung frontend) → mỗi module một task làm cả BE và FE, chỉ sửa vùng sở hữu (`backend/src/modules/<m>/`, file trang của module, `frontend/src/features/_<m>/`) → task Tích hợp (chạy web, e2e, `docs/HDSD.md`, nghiệm thu cuối). Chạy song song: subagent `module-dev` cho các module đã đủ phụ thuộc, agent chính commit.

**Mẫu ShopVN hiện tại (fixture):** 41 chức năng · 23 bảng · 87 endpoint · 36 trang (16 trang admin) · 208 test · 39 task · vai trò GUEST/CUSTOMER/STAFF/ADMIN.
R01–R09 đăng ký, đăng nhập, xem/tìm/lọc, quản lý sản phẩm, giỏ, đặt hàng + thanh toán mock, đơn của tôi, quản lý đơn, hủy đơn ·
R10–R20 hồ sơ, sổ địa chỉ, danh mục, đánh giá, yêu thích, mã giảm giá, thống kê, khóa người dùng, lịch sử đơn, chi tiết đơn admin, mua lại ·
R21–R41 quên mật khẩu, hộp thư email mô phỏng, banner, nổi bật, liên quan, lọc giá, gợi ý tìm, đã xem gần đây, trang nội dung, liên hệ, nhận tin, thông báo, phí giao theo tỉnh, hóa đơn in, đổi trả, tồn kho, nhật ký, nhân viên STAFF, cài đặt, báo cáo doanh thu, kiểm duyệt đánh giá.

---

## 6. Quy tắc bắt buộc (tóm tắt – mã quy tắc dùng trong luận văn)

**Chọn stack & gói sinh ra**
- **R-LOCK** stack chọn 1 lần, khóa (API trả 409 "Stack đã khóa"); đổi yêu cầu = sinh lại toàn bộ.
- **R-CATALOG** chỉ 6 tổ hợp: S1 React·NestJS·Prisma·PostgreSQL (mặc định, duy nhất có pack ở giai đoạn 1) · S2 React·Spring·JPA·MySQL · S3 React·ASP.NET·EF·PostgreSQL · S4–S6 = Vue + BE của S1–S3. Đã loại: Next.js, Angular, Express, FastAPI, Django, Laravel, MongoDB, SQL Server.
- **R-STACK** một ngôn ngữ, kiểu tĩnh, framework có khuôn khổ, API ổn định, phổ biến, chạy nhẹ trên Docker.
- **R-VER** phiên bản "nhàm chán" (major ≥ 3 tháng), ghi chính xác `x.y.z`, commit lockfile, cấm `--force/--legacy-peer-deps`, `npm audit` không còn high/critical.
- **R-ENV-1…9** `.nvmrc` + engines, 1 package manager, image tag cố định, lệnh đa nền tảng, LF; **cài 1 lệnh** (setup.ps1/sh), doctor `--fix`, Dev Container, đường dẫn không dấu (junction `C:\tools\*-bin`), `.ps1` có UTF-8 BOM.
- **R-CFG** port cố định (FE 3000, BE 4000, DB 5432), tên biến env thống nhất, `npm run doctor -- --fix` trước khi làm, `db:up` chờ DB sẵn sàng, quyền Claude Code chỉ dùng `Edit(...)` (không `Write(...)`).
- **R-NOTE / forbidden-patterns** mỗi skill có "Lưu ý phiên bản" đúng/sai; lint quét cú pháp cũ.
- **R-SPEED** code khung tất định; build theo module (nền tảng → từng module BE + FE → tích hợp), mỗi trang thuộc đúng một module (module có nhiều endpoint nhất của trang); song song chỉ giữa các module đã đủ phụ thuộc, vùng sở hữu không chồng nhau; e2e ở task Tích hợp.
- Agent **không chạy `db:reset`** (Prisma chặn AI agent) – dùng `db:migrate` + `db:reseed`; được tick `docs/TASKS.md`, không sửa docs khác / acceptance / rules.

**Khi sửa mã nguồn AIPCO**
- **R-MONO** npm workspaces, 1 phiên bản mỗi thư viện dùng chung, `apps → packages` một chiều, package build ESM+CJS bằng tsup, không alias xuyên package.
- **R-DATA** blueprint snapshot bất biến theo run, optimistic locking, UTC.
- **R-JOB** job idempotent, lockDuration dài, ngân sách token (mặc định 800k) → `BUDGET_EXCEEDED`.
- **R-LLM** model ID chính xác; prompt có phiên bản (đổi prompt = tăng `*.vN` trong `PROMPT_VERSIONS`); output validate zod; cache theo hash(model+prompt version+input); input người dùng là dữ liệu, không phải chỉ thị; Anthropic gọi streaming; output bị cắt → dừng.
- **R-LLM-SCALE** Interface Agent tách API → UI; Test Agent chạy song song theo lô; tự sửa chỉ làm lại lô lỗi.
- **R-GEN** đầu ra **tất định từng byte** (key JSON sắp xếp, LF, không thời gian trong nội dung, zip mtime cố định); eta `autoEscape: false`; logic riêng stack chỉ nằm trong Stack Pack; mọi file qua Validator.
- **R-API** contract ở `packages/contracts`, lỗi `{ statusCode, message, errors? }`, SSE có heartbeat + Last-Event-ID.

---

## 7. Dashboard chỉ số

| Chặng | Chỉ số | Nguồn |
|---|---|---|
| 1. AIPCO sinh gói | số lần sinh, % thành công, thời gian TB, token vào/ra (theo lần, theo Agent), cache hit, số lần thử lại, validator sạch, chi phí ước tính | `runs`, `agent_steps`, `LLM_PRICES` |
| 2. Claude Code build | thời gian tổng / làm việc thực, token vào/ra/cache (agent chính + từng subagent + theo model), lần gọi công cụ, task xong, phút/task, test pass + id test fail, **số lần người nhắn thêm + agent hỏi lại (zero-question rate)**, lint/typecheck/build/test, commit & dòng code, phút và token / chức năng | `.metrics/build-report.json` ← `npm run metrics:report -- --checks` trong thư mục khung |

Hook trong gói (`SessionStart, UserPromptSubmit, SubagentStart, SubagentStop, Stop, SessionEnd`) chỉ ghi mốc thời gian + đường dẫn transcript, không lưu nội dung prompt.

**Thực nghiệm cho luận văn:** cùng đề, cùng bộ acceptance; so sánh A (prompt thường) · C (prompt + plan mode) · **B (AIPCO + 1 prompt)** · G (golden context); mỗi nhóm × đề chạy 3 lần. Chỉ số chính: thời gian, token/chức năng, chi phí, % test pass, % task xong, zero-question rate.

---

## 8. Trạng thái & việc còn mở

**Đã có (giai đoạn 1, chạy được):** form → phân tích → khóa stack → sinh gói (mock + Anthropic/OpenAI) · Stack S1 đầy đủ + code khung đã kiểm (install/lint/typecheck/build/test/health) · 208 test biên dịch + list được · cài 1 lệnh + doctor + Dev Container · build theo module · Dashboard 2 chặng · 22 unit test AIPCO pass · audit AIPCO chỉ còn 4 moderate (drizzle-kit, chỉ dev).

**G3 chạy thật (06/12/2026, S2-16):** sau dựng khung, việc `g3` (`packages/core/src/team/agents/g3.ts`) tự chạy install, lint, typecheck, build, test, health (bật DB, `/api/health` báo `db: ok`); Docker tắt hoặc cổng 4000 bận thì dừng báo người dùng. Lỗi thì Agent sửa khung (Claude Code có công cụ, `runtime/code-agent.ts`) sửa tối đa 2 vòng, Agent tổng kiểm diff bằng code (`runtime/fix-guard.ts`), lưu bản vá `.aipso/design/g3-fixes/`. Kết quả ở M4 và `BAO-CAO-KHUNG.md`. Đề Cà Phê Mộc: 6/6 bước đạt, 117 giây.

**Build Agent (S2-17, 06/12/2026):** bấm "Build đủ chức năng" ở M4 (hoặc "Xong khung thì build luôn" ở M1) thì runner chạy pha 2 tới bước build: `build-preflight` → `build-foundation` (T01–T03) → `build-module:<m>` → `build-integration` (`packages/core/src/team/agents/build-agent.ts`). Mỗi phần: Claude Code có công cụ nạp settings khung, Agent tổng kiểm diff theo vùng sở hữu (`runtime/zones.ts`), G4 (`runtime/g4.ts`), sửa tiếp đúng phiên tối đa 2 vòng, tự tick TASKS.md + ghi DECISIONS.md + commit (`runtime/build-session.ts`). Song song: worktree `.aipso/tmp/wt/<m>`, một hàng ghép, G4 sau mỗi lần ghép, trượt thì reset (`runtime/worktree.ts`). Chạy tiếp từ phần đang dở (`modules/<phần>/progress.json`); phần đã có commit trong lịch sử được bỏ qua. **Tối ưu (S2-19):** bước kiểm trước khi build ghi gói ngữ cảnh `docs/build/<phần>.md` (`runtime/build-context.ts`) và chép trang mẫu M11 vào `docs/mockups/`; quy tắc chung gửi qua `--append-system-prompt` (`BUILD_SYSTEM`); phiên mới chỉ mở ở ranh giới task (nền tảng: mỗi task T01, T02, T03 một phiên, xong task mới sang phiên mới; module và tích hợp vốn một task một phiên); task chưa xong hay G4 lỗi luôn `--resume` đúng phiên. Token cache lưu riêng (`cacheReadTokens`). Quy tắc BR-xx vào REQUIREMENTS.md (khung cũ: gói lấy từ `spec/domain.json`). Agent UX/UI chỉ vẽ; bước build áp giao diện M11 vào DESIGN.md và `index.css` (`applyApprovedTheme`), khung dựng theo preset nên không phải dựng lại. Dựng lại khung khi đã build phải xác nhận ở M4.
Chạy thật đề Cà Phê Mộc (06/12, 2 module): lần lượt 14 phút, song song 2 worker 14 phút (đề nhỏ, nền tảng chiếm phần lớn), ~4,1M token vào; web chạy, `/menu` đúng seed. Lần chạy này lộ L-11 (Vite thiếu `envDir`).

**Kết quả thật đã ghi nhận:** bản 9 chức năng → Claude Code làm xong 15/15 task, 57/57 test pass, ~30 phút, 1 agent tuần tự.

**Yêu cầu bổ sung (S2-75, 17/12/2026):** dự án đã xong 4 bước gõ thêm yêu cầu ở màn Đội Agent hoặc M4; đội Agent chỉ làm phần chênh (`packages/core/src/team/change/`): tiếp nhận (duyệt ở M2 khi Có điểm duyệt), vá đặc tả/nghiệp vụ/thiết kế, UX/UI sửa theo khối `data-part`, vá khung ghép 3 bên, build chỉ module bị ảnh hưởng; mã task module cũ được ghim (`Blueprint.layoutPin`). Kho: `.aipso/requests/CR-xx.json`, `input/changes.json`. Hủy yêu cầu = commit hoàn tác + khôi phục `.aipso/`. Chưa chạy thật.

**Còn mở:**
1. 151 test mới (R10–R41) **chưa chạy với reference app** → pack `verified: false`; khi build thật, test fail cần phân loại "code sai" hay "test sai" (số kỳ vọng tính tay từ seed).
2. Luồng AI thật (Anthropic/OpenAI) chưa chạy với API key thật trên đề lớn.
3. Đọc token từ transcript Claude Code mới thử bằng dữ liệu giả; cần 1 lần chạy thật để xác nhận.
4. Build song song theo module (worktree) mới thử giả lập; cần số liệu chạy thật so với lần lượt.
5. Giai đoạn 2–3: pack S2 (Spring + MySQL), S4/S5 (Vue), S3/S6 (ASP.NET); "tạo dự án mới từ yêu cầu này"; benchmark tự động bằng runner Docker.

---

## 9. Cách làm việc với Claude trên repo này

- Trả lời và viết tài liệu bằng **tiếng Việt**; tên kỹ thuật (field, testid, entity, endpoint id) bằng tiếng Anh.
- Sửa **fixture / stack pack / renderer** xong → luôn chạy: `npm run build:packages && npm test && npm run golden` (Validator 0 lỗi, 0 cảnh báo). Sửa code khung trong `stack-packs/combos/react-nestjs-postgres/files` → sinh golden rồi thử `npm install && npm run lint && npm run typecheck && npm run build && npm run test` trong `.golden/ecommerce`.
- Thêm/đổi phiên bản thư viện của gói → kiểm `npm view <pkg> time` (major ≥ 3 tháng), `npm audit` không high/critical, cập nhật `pack.json` (không sửa tay `package.json` sinh ra).
- Đổi prompt Agent → tăng phiên bản trong `PROMPT_VERSIONS` (`packages/core/src/agents.ts`).
- Thêm chức năng vào mẫu ShopVN → sửa `packages/blueprint/src/fixtures/ecommerce/` (R01–R20 ở analysis/data/interface/tests.ts, R21+ ở `ext.ts`); test trong cùng file spec (cùng scope + level) chạy tuần tự trên cùng DB, test sau phải tính thay đổi của test trước; seed id bắt đầu từ 1.
- Không đổi hành vi tất định (thứ tự key, LF, không timestamp trong nội dung gói).
- **Trước mọi `git push` / `gh repo create`:** theo skill `git-push-safety`. Tất cả repo private; tên `ai-driven-project-scaffolding` (mã đề tài) và `<slug>-aipso` (mỗi web sinh ra); `node scripts/secret-scan.mjs` phải thoát 0; lần đẩy đầu của mỗi repo phải hỏi người dùng; lịch sử mỗi web sinh ra ở `history/<slug>-aipso/`.
- Máy tác giả là Windows, thư mục người dùng có dấu (`C:\Users\NGUYỄN CÔNG TÀI`): lệnh hướng dẫn phải chạy được trên PowerShell 5.1, tránh đường dẫn có dấu, công cụ cài trong thư mục người dùng thì dùng junction không dấu (`C:\tools\claude-bin`, `C:\tools\docker-bin`).

## 10. Tài liệu thiết kế chi tiết (Project trên claude.ai "AI-Driven Project Scaffolding")
`TONG-HOP-DE-TAI` · `PROMPT-ASSEMBLY` · `ZERO-QUESTION-SPEC` · `ACCEPTANCE-TESTS` · `BO-SUNG-5-Y` · `MULTI-STACK` · `DANH-MUC-STACK` · `QUY-TAC-CHON-STACK` · `STACK-AIPCO` · `QUY-TAC-BUILD-AIPCO` · `BUILD-GIAI-DOAN-1` · `TANG-TOC-VA-MO-RONG` · `DASHBOARD-VA-41-CHUC-NANG`.
