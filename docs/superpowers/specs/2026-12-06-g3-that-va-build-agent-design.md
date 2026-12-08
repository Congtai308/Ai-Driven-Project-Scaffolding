# G3 chạy thật, Agent sửa khung (A) và Build Agent (B)

> Ngày 06/12/2026 · Tech Lead đã chốt: Docker chưa bật thì dừng và báo; health check kiểm cả PostgreSQL; B làm theo B3
> (lần lượt từng module), có thêm chế độ song song bằng worktree để người dùng tùy chọn; PROMPT.md của khung đi đúng
> luồng B3. Chuẩn: SRS-AIPSO (UC-18, UC-19, UC-24; FR-13, FR-17, FR-20, FR-30, FR-41, FR-43, FR-57; NFR-13).

## 1. Vì sao làm

Mục tiêu nghiệm thu chính của AIPSO là **khung project chạy được, đã qua G3**. Hiện G3 chỉ kiểm tĩnh (Validator đọc
file), nên câu "chạy được" chưa được AIPSO tự chứng minh: lần thử tay ngày 06/12 trên đề Cà Phê Mộc mới lộ lỗi thiếu
`.env` (L-09). Bước 4 "Build đủ chức năng" mới là nút báo "chưa có trong bản POC". A làm G3 thành kiểm thật và có Agent
tự sửa; B làm bước 4 thành luồng tự động, chạy tiếp được, không xung đột.

## 2. Mục tiêu, không làm, không chấp nhận

**Mục tiêu**
- A: sau khi dựng khung, AIPSO tự chạy install, lint, typecheck, build, test, health (có PostgreSQL); lỗi thì Agent sửa
  khung sửa tối đa 2 vòng; kết quả ở M3, M4 và `BAO-CAO-KHUNG.md`.
- B: bấm "Build đủ chức năng" (M4) hoặc bật "Xong khung thì build luôn" (M1) thì Build Agent làm nền tảng → từng module →
  tích hợp + HDSD; mỗi module xong có G4 và commit; dừng giữa chừng thì chạy tiếp từ module đang dở.
- B có hai cách chạy: lần lượt (mặc định) và song song bằng git worktree (người dùng chọn).
- `PROMPT.md` + `docs/TASKS.md` của khung đi đúng luồng B3, để chạy tay `claude` cũng ra cùng thứ tự.

**Không làm lần này**: Test Agent (F, mentor tạm tắt), ảnh màn hình tự động trong HDSD (HDSD có mục, ảnh để Build Agent
chụp nếu làm được), đẩy GitHub tự động sau build, macOS/Linux.

**Không chấp nhận**
- Hai thứ cùng ghi một thư mục cùng lúc (dựng khung lại khi đang build, hai worker cùng sửa một file).
- Agent sửa `docs/`, `acceptance/`, `CONSTITUTION.md`, `backend/prisma/schema.prisma` hay `.aipso/`.
- G3 "đạt" khi chưa chạy đủ 6 bước; G4 "đạt" khi thiếu HDSD.
- Vòng lặp trong đồ thị việc của Agent tổng; sửa vòng vòng không dừng.

## 3. Ràng buộc

- Windows 10/11, PowerShell 5.1, thư mục người dùng có dấu; npm cache có thể phải trỏ sang ổ khác (máy tác giả).
- Docker chỉ kiểm, không tự cài (SRS). Cổng cố định FE 3000, BE 4000, DB 5432.
- Agent tổng là đồ thị việc không vòng, bỏ qua việc khi đầu vào không đổi (mã băm), phiếu sửa tại nguồn, tạm dừng/chạy
  tiếp từ `.aipso/`. Mọi lệnh dài chạy trong tiến trình con của runner (VS Code không đơ).
- AI: `subscription` (gói Claude đang đăng nhập) hoặc `apiKey`. Build và sửa khung cần Claude Code **có công cụ**
  (sửa file, chạy lệnh), khác các Agent phân tích chỉ gọi `claude -p` không công cụ.
- Sinh khung tất định (R-GEN): cùng phiên bản AIPSO sinh nhiều lần ra giống nhau từng byte. Đổi bố cục task là đổi
  phiên bản; golden ShopVN cập nhật kỳ vọng một lần.

## 4. Các cách đã cân nhắc

**A.** (1) Một việc G3 tự chứa vòng "kiểm → sửa → kiểm lại" (chọn). (2) Tách thành việc G3 và việc Sửa khung gửi phiếu
qua lại: tạo vòng trong đồ thị, cơ chế bỏ qua theo mã băm sẽ chạy lại sai. Bỏ.

**B.** B1 một phiên Claude chạy PROMPT.md: ít rủi ro nhưng không theo module, không chạy tiếp theo module. B2 đúng SRS:
worktree mỗi module, 3 worker song song, ghép và G4 sau mỗi lần ghép: nhanh với đề lớn nhưng dễ chạm hạn mức gói và có
rủi ro ghép. B3 ba bước như SRS nhưng lần lượt trên một thư mục: không thể xung đột, có G4 + commit theo module.
**Tech Lead chọn B3 làm mặc định và có thêm B2 làm tùy chọn.**

## 5. Thiết kế A: G3 chạy thật và Agent sửa khung

### 5.1 Health check có PostgreSQL (stack pack S1)
`HealthController` gọi `PrismaService.$queryRaw\`SELECT 1\``: được thì `200 {"status":"ok","db":"ok"}`, lỗi thì
`503 {"status":"error","db":"down"}`. Unit test health dùng PrismaService giả (đạt và lỗi). Golden đổi theo (mẫu chung).

### 5.2 Việc `g3` (Validator, bước dựng khung)
- Đầu vào `scaffold`; đầu ra artifact `design/g3.json`:
  `{ status: 'passed'|'failed', rounds, steps: [{ id, ok, ms, tail }], fixes: [{ round, files, summary }], designIssue? }`.
- Thứ tự: kiểm Docker (`docker info`) → kiểm cổng 4000, 5432 → `npm install` (có `package-lock.json` thì `npm ci`) →
  `npm run lint` → `npm run typecheck` → `npm run build` → `npm test` → `npm run db:up` → chạy `node backend/dist/main.js`
  → chờ `GET /api/health` trả `db: ok` (tối đa 60 giây) → tắt tiến trình (cả cây con).
- Docker chưa chạy: dừng (`AwaitUserError` M3) "Bật Docker Desktop rồi bấm Chạy tiếp", ở cả hai cách chạy. Cổng bận:
  dừng "Cổng 4000 đang bận (tiến trình …). Tắt rồi bấm Chạy tiếp".
- Lệnh chạy qua giao diện `Shell` tiêm vào (test dùng bản giả); mỗi bước có giới hạn thời gian (install 15 phút, còn lại
  5 phút); log đầy đủ ghi `.aipso/runs/<id>/g3/<bước>.log`, artifact chỉ giữ 40 dòng cuối.
- Bỏ qua khi `scaffold` không đổi và lần trước đã đạt (cơ chế mã băm sẵn có).
- Đạt thì ghi mục "Chạy thử khung (G3)" vào `BAO-CAO-KHUNG.md` (giữa hai dấu mốc, ghi lại được) và commit
  `chore: khung qua G3` nếu khung là repo git.

### 5.3 Agent sửa khung (trong việc `g3`)
- Bước lỗi thì gọi Claude Code có công cụ trong thư mục khung, prompt gồm bước lỗi + 80 dòng log cuối + phạm vi quyền.
- Quyền: được `Read`, `Glob`, `Grep`, `Edit` trong khung; `Bash` chỉ `npm run lint|typecheck|build`, `npm test`.
  Cấm sửa `docs/**`, `acceptance/**`, `CONSTITUTION.md`, `backend/prisma/schema.prisma`, `.aipso/**`, `PROMPT.md`.
  Cấm `npm install <gói>` (không đổi phiên bản), `--force`, `db:reset`.
- Kết thúc bằng một dòng JSON `{"fixed":[…file],"designIssue":null|"mô tả"}`. Có `designIssue` thì mở phiếu cho
  Thiết kế module (sửa tại nguồn), không sửa tiếp.
- **Kiểm diff bằng code** sau mỗi vòng (không chỉ tin quyền của Claude Code): diff chạm file cấm hoặc đổi phiên bản
  thư viện trong `package.json` thì hoàn tác cả vòng, ghi lý do, coi như vòng đó chưa sửa được.
- **Phân loại theo nguồn file**: file chép nguyên từ stack pack → nhãn `[lỗi mẫu AIPSO]` (nhóm phát triển sửa mẫu);
  file sinh từ thiết kế (router, schema, trang, module, tài liệu) → vẫn sửa để khung chạy được và mở phiếu cho Thiết kế
  module sửa tại nguồn.
- **Lưu bản vá**: mỗi vòng sửa ghi `.aipso/design/g3-fixes/<scaffoldHash8>-<vòng>.patch`. Lần G3 sau (dựng khung
  lại) áp trước các bản vá còn áp được (`git apply --check`), chỉ gọi AI khi vẫn lỗi.
- Sau mỗi vòng chạy lại G3 từ bước lint. Tối đa 2 vòng; vẫn lỗi thì G3 trượt: "Có điểm duyệt" dừng hỏi, "Agent tự quyết"
  leo thang theo FR-43 (vòng 3 dùng model mạnh hơn), vẫn lỗi thì dừng kèm log.
- File Agent sửa ghi vào `g3.json` và báo cáo khung kèm nhãn theo nguồn. Dựng khung lại ghi đè các sửa này; G3 áp lại
  bản vá đã lưu trước khi gọi AI.

## 6. Thiết kế B: Build Agent

### 6.1 TASKS.md và PROMPT.md theo module (khung của extension)
- Một bố cục duy nhất theo module cho mọi khung (đội Agent và CLI/golden); bỏ bố cục 2 làn, sửa R-SPEED trong
  `CLAUDE.md` cho khớp:
  - **Nền tảng**: T01 cài + kiểm khung; T02 migration đầu tiên + seed (có dữ liệu mẫu, vd. ~10 món); T03 đăng nhập
    (auth) + khung frontend (layout, Guard, component chung).
  - **Module** (theo thứ tự phụ thuộc kiến trúc): mỗi module một task làm cả BE và FE của module đó: endpoint, trang,
    unit test; kiểm `lint`, `typecheck`, `test`. Ghi rõ vùng sở hữu: `backend/src/modules/<m>/`,
    `frontend/src/features/<m>/`.
  - **Tích hợp**: chạy web, kiểm luồng chính theo FRONTEND.md, cập nhật PROCESS.md, HISTORY.md, DECISIONS.md, viết
    `docs/HDSD.md` (cài đặt, tài khoản dùng thử, từng chức năng, câu hỏi thường gặp).
- `PROMPT.md`: làm lần lượt theo `docs/TASKS.md`, commit sau mỗi task, không hỏi lại; bỏ phần 2 làn subagent.
  `.claude/agents/` thay `backend-dev`/`frontend-dev` bằng `module-dev` (làm một module trong vùng sở hữu).

### 6.2 Các việc của bước build (Agent tổng)
- Chỉ có trong kế hoạch khi người dùng yêu cầu (`buildRequested` lưu ở `input/build.json`, ghi khi bấm M4 hoặc khi bật
  tùy chọn M1). Đầu vào: `g3` đã đạt.
- `build-preflight` (code): RAM trống, ổ đĩa ≥ 3 GB, Docker chạy, Claude đăng nhập/key có, khung là repo git (chưa thì
  `git init` + commit khung). Thiếu thì dừng kèm cách sửa (FR-41).
- `build-foundation` → `build-module:<id>` (phụ thuộc theo `dependsOn` của kiến trúc) → `build-integration`.
- Mỗi việc: một phiên Claude Code có công cụ, prompt "Làm task <Txx> trong docs/TASKS.md theo PROCESS.md", quyền lấy từ
  `.claude/settings.json` của khung (truyền lại qua `--allowedTools`/`--disallowedTools`, như Build Agent bản web).
  Đọc `stream-json` để hiện tiến độ M3 và đếm token.
- **G4 bằng code** sau mỗi việc: `lint`, `typecheck`, `build`, `test`; việc tích hợp thêm health + `docs/HDSD.md` có đủ
  mục. Trượt: tiếp tục đúng phiên (`--resume <sessionId>`) kèm log, tối đa 2 vòng; vẫn trượt thì FR-43 rồi dừng.
- Đạt thì commit `feat(<module>): …` và ghi `.aipso/modules/<id>/module.json` (trạng thái, commit, số vòng, token).
  Chạy tiếp bỏ qua module đã `done` có commit còn trong lịch sử.
- 429/hết hạn mức: dùng cơ chế tạm dừng và tự chạy tiếp sẵn có.

### 6.3 Chế độ song song (tùy chọn, B2)
- Chọn ở M4 cạnh nút build (mặc định "Lần lượt"; "Song song" dùng số worker của M1, mặc định 3).
- Nền tảng luôn chạy trước trên nhánh chính. Module nào đã đủ phụ thuộc thì Agent tổng tạo
  `git worktree add <projectDir>/.aipso/tmp/wt/<m> -b mod/<m>`, nối `node_modules` bằng junction, chạy worker ở đó.
- Worker xong: Agent tổng kiểm diff chỉ nằm trong vùng sở hữu (ngoài vùng → bỏ phần vượt, trả worker làm lại; cần đổi
  file chung → worker ghi `.aipso/requests/`, Agent tổng chạy một task nền tảng ngắn), rồi ghép **lần lượt** theo thứ tự
  phụ thuộc vào nhánh chính (`git merge --no-ff`), chạy G4; trượt thì hoàn tác lần ghép và gửi log cho worker (≤ 2 vòng).
- Chỉ một tiến trình ghép tại một thời điểm; worktree xóa sau khi ghép. Gặp 429 thì giảm số worker (cơ chế sẵn có).

### 6.4 Màn hình
- M3: bước "Build đủ chức năng" có dòng từng việc/worker (module, nhánh, task, vòng sửa, token).
- M4: nút "Build đủ chức năng" + chọn Lần lượt/Song song; sau build có "Mở website" (bật DB, chạy web, chờ health) và
  kết quả G4 từng module.

## 7. Chống xung đột (yêu cầu của Tech Lead)

1. Một dự án một lần chạy (`run.lock` sẵn có); G3 và build chạy trong cùng runner, không song song với dựng khung.
2. Đã bắt đầu build thì dựng khung lại bị chặn: Agent tổng dừng, hỏi "Dựng lại khung sẽ ghi đè code đã build", chỉ chạy
   khi người dùng xác nhận.
3. Vùng sở hữu theo module (đã có trong kiến trúc modular monolith); file chung (schema, router, `app.module.ts`) do
   khung sinh sẵn đủ, module không phải sửa.
4. Ghép một luồng duy nhất, theo thứ tự phụ thuộc, G4 sau mỗi lần ghép, hoàn tác được.
5. Đồ thị không vòng: vòng sửa nằm trong một việc; lỗi thiết kế đi phiếu về nguồn.
6. Quyền Agent theo danh sách cho phép/cấm, truyền tường minh, không bao giờ bỏ kiểm quyền.

## 8. Kiểm thử

- Unit test: `Shell` giả cho G3 (đạt, Docker tắt, cổng bận, lỗi lint → sửa → đạt, 2 vòng vẫn lỗi, `designIssue` → phiếu);
  Claude Code giả cho build (đạt, G4 trượt → resume, chạy tiếp bỏ module đã xong, diff vượt vùng, ghép trượt → hoàn tác).
- Golden ShopVN chuyển sang bố cục theo module, Validator 0 lỗi, 0 cảnh báo; sinh 2 lần vẫn giống từng byte.
- Chạy thật trên đề Cà Phê Mộc: G3 đạt (có DB); build lần lượt ra web chạy; thử song song 2 module.

## 9. Để người làm tự quyết

Tên file/mô-đun cụ thể, cách đọc stream-json, cách nối junction, giới hạn RAM cụ thể, cách hiện log ở M3.
