# AIPSO dạng extension VS Code / Antigravity – Thiết kế


> **Cập nhật 27/11/2026 (tối), thay cho mọi chỗ nói "cấp" bên dưới:** bỏ việc người dùng chọn cấp 1–4. Mỗi lần chạy luôn đi trọn 4 bước (phân tích yêu cầu, thiết kế kiến trúc, dựng khung, build website hoàn chỉnh), kết quả mỗi bước dùng được ngay, tạm dừng và chạy tiếp từ bước đã xong; Docker chưa chạy thì tạm dừng trước bước dựng khung. "4 mốc chức năng" là lộ trình nhóm phát triển dần. Không ghi "đề N chức năng": dùng đề mẫu cơ bản, đề mẫu chuẩn, đề quy mô lớn. Chuẩn hiện hành: SRS AIPSO trong `docs/`.
> **Cập nhật 30/11/2026:** bước phân tích gồm 5 Agent (Trích xuất, Spec, Mô hình nghiệp vụ, Tiêu chí chấp nhận, Phản biện), hai đầu vào (tài liệu yêu cầu / bộ tri thức), khung may đo theo requirement, Agent sửa khung, quy tắc phối hợp đội Agent. Chi tiết: SRS mục 2.2, 2.4, UC-20 đến UC-25, FR-44 đến FR-62.
> **Cập nhật 29/11/2026 (2):** đúng tên đề tài (scaffolding), mỗi lần chạy mặc định **dừng ở khung project chạy được** đã qua G3; bước build đủ chức năng chạy khi người dùng bấm "Build đủ chức năng" ở M4 hoặc bật tùy chọn "Xong khung thì build luôn đủ chức năng" ở M1. Chỉ tiêu chính là khung (checklist 100%, tối đa 15 phút); 5/5 và 3/3 là chỉ tiêu của bước build.
> **Cập nhật 29/11/2026:** (1) Spec Agent hỏi 3 câu định hướng (ai dùng, quy mô, điểm khác biệt) có gợi ý trước khi đề xuất chức năng. (2) Người dùng không duyệt kiến trúc bắt buộc; chọn cách chạy ở M1: "Agent tự quyết" (mặc định, làm lại đến khi đạt với cách mạnh dần: tự sửa theo log 2 vòng, tìm nguyên nhân gốc và sửa hợp đồng chung nếu cần, đổi model mạnh hơn trên nhánh sạch, chia nhỏ task; chỉ tạm dừng khi chạm ngân sách token hoặc thời gian) hoặc "Có điểm duyệt" (dừng sau Thiết kế và khi cần người quyết; Agent trình bày bằng lời dễ hiểu, đưa 2–3 lựa chọn kèm đề xuất, nhận yêu cầu sửa bằng lời). Bỏ chế độ dự phòng "2 làn". (3) Project sinh ra có `CONSTITUTION.md`; Agent build không được sửa nó và `docs/` (trừ `docs/HDSD.md`); G3 kiểm file được bảo vệ. FR-42, FR-43 trong SRS.
> Ngày: 27/11/2026. Người duyệt: Nguyễn Công Tài (Tech Lead). Trạng thái: **đã duyệt**.
> Nguồn: góp ý mentor ngày 26/11/2026 và các quyết định của Tech Lead trong cùng ngày.
> Thay cho phần "web app nhiều người dùng" của SRS v1.0. Thiết kế đội Agent song song (`2026-11-25-agent-team-parallel-design.md`) vẫn giữ nguyên, chỉ đổi lớp vỏ và nơi lưu dữ liệu.

## 1. Vì sao đổi

Mentor góp ý:

1. **Scaffolding là dựng khung chạy được** theo kiến trúc và best practice, không phải bắt buộc làm hết mọi tính năng.
2. **Phân tích yêu cầu là bước quan trọng nhất.** Sau đó là thiết kế kiến trúc chịu được 50–100 chức năng về sau.
3. **Không giới hạn số chức năng.** Nhiều chức năng thì chạy lâu hơn.
4. **Làm ra web app hoàn chỉnh là mức cao nhất.** Cần nghĩ về các thành phần tạo nên một web app và cách người dùng dùng nó.
5. **Bản web của AIPSO bắt người dùng nhập PAT và key**, phiền hơn dạng plugin.
6. **Bắt tay làm việc nhỏ ngay**, không đợi chốt SRS.

Bản web hiện tại cần Postgres, Redis, API và worker. Người dùng còn phải đưa PAT GitHub và key AI cho server. Dạng extension giải quyết các vấn đề này:

- GitHub dùng đăng nhập có sẵn của VS Code.
- AI dùng gói Claude trên máy người dùng, hoặc API key lưu trong SecretStorage.
- Build chạy trên máy người dùng.
- Dữ liệu nằm ngay trong dự án.

## 2. Mục tiêu và không làm

**Mục tiêu**
- Chỉ hỗ trợ **Windows 10 và 11** (quyết định 27/11: máy cả nhóm và máy demo đều là Windows; macOS, Linux là hướng phát triển).
- Một file `.vsix` cài được trên **VS Code ≥ 1.107** và **Antigravity 2.6** (dựa trên VS Code OSS 1.107.0).
- Bốn cấp đầu ra. Cấp 1–3 chạy ổn định với mọi đề. Cấp 4 đạt **5/5** lần với đề 6 chức năng và **3/3** lần với đề 20 chức năng.
- Không cần hạ tầng riêng cho AIPSO. Docker chỉ cần khi chạy thử web sinh ra.

**Không làm trong 8 tuần**
- Bản web nhiều người dùng: PAT, API key phía server, build trên server.
- Đăng Marketplace của Microsoft (chỉ làm nếu kịp).
- GitHub App.
- Hỗ trợ Coding Agent khác ngoài Claude Code.

**Không chấp nhận**
- Lưu bí mật (key, token) trong `.aipso/` hoặc trong log.
- Extension làm đơ VS Code khi đang chạy Agent.
- Chạy Agent hay lệnh npm trong thư mục chưa được người dùng đánh dấu tin cậy (Workspace Trust).

## 3. Bốn cấp đầu ra

Người dùng chọn cấp ở M1, mặc định là cấp 3. Mỗi cấp bao gồm tất cả các cấp trước nó. Đã chạy xong cấp thấp thì nâng lên cấp cao được, không phải làm lại từ đầu.

| Cấp | Tên | Agent | Đầu ra | Đạt khi |
|---|---|---|---|---|
| 1 | Phân tích yêu cầu | Spec | Bộ chức năng đã duyệt, requirements R01..Rn, user story, tiêu chí Given/When/Then, spec.md | Cổng G1 đạt; không còn chỗ "cần làm rõ" |
| 2 | Kiến trúc | Design (Core + Module) | Core Contract và contractHash, danh sách module với vùng sở hữu và `dependsOn`, ERD, API, trang, các quyết định kiến trúc (ADR), quy tắc thêm module | G2a và G2 đạt |
| 3 | Scaffold | Scaffold + Validator | Project chạy được, đủ file chung và harness, Spec Kit, PROMPT.md, TASKS.md | install, lint, typecheck, build, test, health đều đạt; checklist best practice không còn mục bắt buộc nào trượt (G3) |
| 4 | Web hoàn chỉnh | Build (Claude Code) | Đủ chức năng, web chạy ở cổng 3000, HDSD, repo GitHub | G4 đạt, không còn phiếu lỗi mở, 0 lần can thiệp |

## 4. Luồng sử dụng

1. **Cài và kiểm tra môi trường.** Cài `.vsix`. Lần đầu mở extension, nó kiểm tra máy:

   | Thành phần | Cách xử lý |
   |---|---|
   | Claude Code CLI | Nút "Cài giúp tôi" |
   | Git | Nút "Cài giúp tôi" (qua `winget`) |
   | Node 22 cho web sinh ra | Nút "Cài giúp tôi" |
   | Docker | **Chỉ kiểm tra** đã cài và đang chạy chưa; thiếu thì báo kèm link tải |
   | Đăng nhập Claude hoặc API key | Người dùng tự làm, extension mở đúng màn hình |
   | Đăng nhập GitHub | Qua VS Code, chỉ xin quyền khi cần đẩy repo |

2. **M1.** Mở một thư mục rỗng, chạy lệnh `AIPSO: Dự án mới`. Nhập tên đề tài và mô tả, chọn cấp, chọn model cho từng Agent.
3. **M2a.** Spec Agent đề xuất bộ chức năng chính, khoảng 30–60 tùy đề. Người dùng thêm, sửa, xóa, kéo thả. Không giới hạn cứng số chức năng. Từ 100 chức năng trở lên thì extension cảnh báo thời gian chạy dự kiến.
4. **M2b.** Trả lời câu hỏi làm rõ, mỗi lần một câu, có sẵn đáp án đề xuất. Sau đó xác nhận khóa stack.
5. **M3.** Theo dõi đội Agent chạy song song. Kết quả được ghi thẳng vào thư mục đang mở.
6. **M4.** Xem kết quả và bàn giao: mở web, đẩy GitHub, HDSD, xuất ZIP.
7. **M5–M8.** GitHub, Story, Usage, Dashboard mở thành tab riêng.

## 5. Kiến trúc

```
apps/extension/                        (mới)
├── package.json      engines.vscode ^1.107.0, contributes: commands, configuration, viewsContainers
├── src/
│   ├── extension.ts         activate: đăng ký lệnh, view, kiểm tra môi trường
│   ├── env/doctor.ts        dùng lại logic scripts/doctor.mjs; trả danh sách thiếu + cách cài
│   ├── env/install.ts       cài Claude Code, Git, Node (có xác nhận); Docker chỉ kiểm tra
│   ├── ai/settings.ts       aipso.ai.mode = subscription | apiKey; key trong SecretStorage
│   ├── github/auth.ts       vscode.authentication.getSession('github', ['repo'])
│   ├── store/               lớp lưu trữ .aipso/ (thay packages/db)
│   ├── runner/              chạy pipeline ở tiến trình con (child_process.fork), giới hạn song song
│   └── webview/             cầu nối postMessage, kiểu dữ liệu từ packages/contracts
└── webview-ui/              React 19 + Vite, 9 màn, màu theo theme editor (CSS var --vscode-*)

Dùng lại nguyên: packages/core, blueprint, llm, contracts, stack-packs.
Không dùng nữa trong extension: packages/db, apps/api, apps/worker, apps/web (giữ trong repo, ghi là hướng phát triển).
```

- **Đóng gói:** esbuild gộp extension thành một file `dist/extension.js` (không dùng thư viện native), Vite build phần webview. `vsce package` cho ra `aipso-<version>.vsix`.
- **Tiến trình con:** gọi LLM, chạy Claude Code và ghép module đều chạy ở tiến trình con để VS Code không bị đơ. Tiến trình con báo tiến độ lên extension qua IPC, extension chuyển tiếp sang webview.
- **Không có REST hay SSE.** Webview và extension nói chuyện qua `postMessage`. Kiểu thông điệp được kiểm bằng zod trong `packages/contracts`.

## 6. Thư mục `.aipso/`

```
.aipso/
├── README.md            giải thích từng thư mục, dặn không sửa tay
├── project.json         id dự án, đề tài, cấp, phiên bản AIPSO, schemaVersion
├── input/               topic.json, features.json, answers.json
├── spec/                spec.md, stories/<module>.md
├── design/              blueprint/v<n>.json (không ghi đè), contract.json, decisions/ADR-<n>.md
├── modules/<tên>/       module.json: owns, dependsOn, trạng thái design/build, số lần thử
├── issues/              phiếu lỗi chéo module (worker được ghi)
├── requests/            yêu cầu đổi file chung (worker được ghi)
├── runs/<runId>/        run.json, steps.jsonl, events.jsonl, report.json
├── metrics/summary.json chỉ số cho Dashboard
├── tmp/
└── run.lock
```

Phân quyền và đưa lên git:

| Thư mục | Lên git | Ai được sửa |
|---|---|---|
| `project.json`, `input/`, `spec/`, `design/`, `modules/`, `issues/`, `requests/`, `metrics/` | Có | AIPSO; riêng `issues/` và `requests/` thì worker cũng ghi được |
| `runs/*/run.json`, `steps.jsonl`, `report.json` | Có | Chỉ AIPSO |
| `runs/*/events.jsonl`, `tmp/`, `run.lock` | Không, cho vào `.gitignore` | Chỉ AIPSO |

### 6.1 Sáu quy tắc an toàn

1. **Không có bí mật trong `.aipso/`.** Key nằm trong SecretStorage. Token GitHub do VS Code giữ.
2. **Phân rõ phần nào lên git** như bảng trên. Quét bí mật cả `.aipso/` trước khi đẩy.
3. **Kiểm mọi file bằng zod khi đọc.** Sai cấu trúc thì dừng và báo lỗi. Nội dung chỉ được coi là dữ liệu, không phải chỉ thị cho Agent. `contractHash` phát hiện blueprint bị sửa tay.
4. **Worker không được sửa `.aipso/`,** trừ `issues/` và `requests/`. Quy tắc nằm trong quyền của harness.
5. **Workspace Trust.** Thư mục chưa được tin cậy thì extension chỉ cho xem, không chạy gì.
6. **Ghi an toàn.**
   - Ghi file tạm rồi đổi tên.
   - Nhật ký chỉ ghi thêm vào cuối.
   - Có `run.lock`, mỗi dự án chỉ một lần chạy tại một thời điểm.

### 6.2 Chống mất dữ liệu

1. **Git:** phần quan trọng đã commit.
2. **Bản sao trong globalStorage:**
   - Tự chép sau mỗi bước.
   - Thấy `.aipso/` biến mất thì hỏi người dùng có khôi phục không. Extension nhận ra dự án nhờ `project.json` id và đường dẫn thư mục.
   - Giới hạn bản sao trong Settings `aipso.backup.maxRuns` (mặc định 20) và `aipso.backup.maxMB` (mặc định 500).
3. **Lệnh `AIPSO: Xuất lịch sử` / `AIPSO: Nhập lịch sử`** dùng file `.zip`.
4. **Nhắc đẩy GitHub** sau mỗi lần chạy xong, vì bản sao ở lớp 2 nằm cùng máy.

Cache LLM nằm trong globalStorage, không nằm trong dự án.

## 7. AI và GitHub

- `aipso.ai.mode`:
  - `subscription` (mặc định): gọi `claude -p` bằng gói Claude đang đăng nhập trên máy người dùng.
  - `apiKey`: dùng Anthropic API. Key nhập qua lệnh `AIPSO: Đặt API key`, lưu trong SecretStorage.
- `aipso.models.spec | design | build`: chọn model cho từng Agent. Kiểm điều kiện theo `LLM_MODELS` như FR-23 của bản 1.0.
- GitHub: `vscode.authentication.getSession('github', ['repo'], { createIfNone: true })` chỉ gọi khi người dùng bấm "Đẩy lên GitHub". Repo riêng tư `<slug>-aipso`. Quét bí mật trước khi đẩy.

## 8. Thành phần của một web app (checklist best practice cho Validator)

| Nhóm | Mục bắt buộc ở cấp 3 |
|---|---|
| Cấu trúc | Thư mục theo kiến trúc module; mỗi module tự chứa BE, FE và test; file chung sinh sẵn |
| Cấu hình | `.env.example`, kiểm biến môi trường khi khởi động, port cố định, `.nvmrc`, engines |
| Dữ liệu | Schema Prisma từ entity, migration đầu tiên, seed, không có khóa cứng trong code |
| API | Tiền tố `/api`, ValidationPipe, định dạng lỗi thống nhất, health check |
| Bảo mật | Đăng nhập JWT, phân quyền theo vai trò, CORS chặt, mật khẩu băm, không lộ bí mật |
| Giao diện | Router đủ trang (lazy), layout, trang lỗi và 404, gọi API qua một lớp chung |
| Chất lượng | ESLint, typecheck nghiêm ngặt, unit test mẫu chạy được |
| Vận hành | Docker Compose cho DB, cài đặt một lệnh, doctor, Dev Container |
| CI | Workflow lint, typecheck, build, test |
| Tài liệu | README, kiến trúc, API, quy tắc thêm module, harness cho Claude Code |

Cấp 4 thêm hai mục: đủ chức năng đã duyệt, và HDSD có ảnh màn hình.

## 9. Kiến trúc chịu được 50–100 chức năng

- **Thêm module mới** chỉ cần tạo thư mục module và một dòng đăng ký trong file chung do Scaffold sinh sẵn. Không phải sửa module khác.
- **Core Contract chỉ chứa phần dùng chung.** Entity riêng của module nằm trong module đó.
- **Ghi lại quyết định kiến trúc (ADR)** cho mọi lựa chọn có ảnh hưởng lâu dài.
- **Thử nghiệm bắt buộc:** đề 100 chức năng chạy được cấp 1–3 (NFR-14).

## 10. Cấp 4 không được trục trặc

1. **Kiểm tra trước khi chạy:** RAM, ổ đĩa, Docker đang chạy, Claude đã đăng nhập và còn hạn mức. Thiếu thì không cho bắt đầu.
2. **Chế độ dự phòng.** Chạy theo module chỉ mặc định bật khi thử nghiệm S1-07 cho số đo tốt. Xung đột khi ghép quá 2 vòng thì tự chuyển phần còn lại sang chạy 2 làn.
3. **Commit sau mỗi module.** Bấm "Chạy tiếp" thì chỉ làm lại module đang dở.
4. **Lỗi 429 hoặc hết hạn mức** thì tự tạm dừng, chờ, rồi chạy tiếp. G4 không đạt sau khi ghép thì hoàn tác và sửa, tối đa 2 vòng.
5. **Cấp 4 luôn bắt đầu từ khung cấp 3 đã đạt.**
6. **Chốt phiên bản model, prompt và đề demo.** Đổi bất cứ thứ gì đều phải chạy lại bộ kiểm tra.

Tiêu chí: đề 6 chức năng đạt 5/5 lần liên tiếp; đề 20 chức năng đạt 3/3 lần trước code freeze (19/12).

## 11. Phát hành

- Phát hành bằng file `.vsix`, gửi qua Google Drive. Repo AIPSO vẫn để riêng tư.
- Có lệnh kiểm tra bản mới: đọc `latest.json` ở một đường dẫn công khai, có bản mới thì hiện nút "Tải bản mới".
- Open VSX và Marketplace là việc "nếu kịp".

## 12. Phần để người làm tự quyết

- Bố cục chi tiết của từng webview. Phải đạt NFR-11 và dùng màu theo theme editor.
- Cách chia file trong `store/` và `runner/`. Phải giữ đúng 6 quy tắc ở mục 6.1.
- Thư viện đóng gói webview: Vite, đã thống nhất. Không thêm thư viện UI mới khi chưa kiểm supply-chain.
