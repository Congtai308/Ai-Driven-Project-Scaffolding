# UI AIPSO – bản chuẩn đã duyệt (25/11/2026)

> Người dùng duyệt bản mockup này là **chuẩn để làm theo cho giống** khi code `apps/web`.
> Mockup sống: https://claude.ai/artifact/R5ZYB82dvL9vdiN6kZcnWV (riêng tư) · bản sao mã: `docs/mockups/*.dc.html`.
> Nguồn phong cách: skill `design-taste-frontend` (kiểu app `framed-sheet`, `.taste-skill/app/direction.json`) + `ui-ux-pro-max`.
> Thay đổi lớn về giao diện phải hỏi người dùng trước; sửa nhỏ giữ đúng token dưới đây.

## 0. Áp dụng cho extension (27/11/2026)
- Giao diện AIPSO nay hiển thị trong **webview của VS Code / Antigravity**. Bố trí theo cách chuẩn của các extension có webview phổ biến (Docker, GitLens, Thunder Client, Claude Code): khung bên điều hướng, một tab chính dùng chung, tab riêng cho màn cần đặt cạnh code (chi tiết ở mục Tab bên dưới). Thêm **M9 Kiểm tra môi trường**.
- **Mockup extension chuẩn (27/11, chờ duyệt): `docs/mockups/extension/` (M0–M9, thêm M3-dark), mã ở `mockup.html`.** Giữ đúng cách thể hiện của bộ web đã duyệt (ảnh `docs/mockups/png/`): khung bên giống thanh bên web (logo, nút cam "Dự án mới", menu, dự án gần đây, avatar Agent, hạn mức), nút chính màu cam `#c4560c`, màu nhấn xanh `#0a5cab`, IBM Plex Sans, avatar Agent, các ô bên phải như web.
- Màu nền theo theme editor: theme sáng dùng đúng token web; theme tối đổi sang bộ màu tối tương ứng (xem M3-dark). Không có màn chọn cấp. M3a là Đội Agent ở bước phân tích (5 Agent, điểm chất lượng 29148, phiếu phản biện); M10 là Bộ tri thức (UC-25), mở từ khung bên. M1 có bảng model đủ 12 Agent (thêm Kiến trúc, Thiết kế chuyên biệt, UX/UI) và ô "Tự dùng giao diện đề xuất" và phần "Bắt đầu từ": Tài liệu yêu cầu hoặc Bộ tri thức (có liên kết Quản lý bộ tri thức); M2a là câu hỏi định hướng thích ứng (tối đa 6 câu). M1 có tùy chọn "Xong khung thì build luôn đủ chức năng" (mặc định tắt); M4 là kết quả của khung project chạy được, có khối "Build đủ chức năng" nổi bật. M1 có ô "Cách chạy" (Agent tự quyết / Có điểm duyệt) và thời gian tối đa; màn "Định hướng" (M2a: 3 câu trước khi đề xuất chức năng) và màn điểm duyệt kiến trúc kiểu trò chuyện (M3d: 3 mẫu kiến trúc kèm điểm, bảng module giao cho Agent thiết kế chuyên biệt) có trong mockup. M11 là màn Duyệt giao diện (UC-26): mockup máy tính và điện thoại, 2–3 hướng phong cách kèm đề xuất, kết quả tự kiểm, khung trao đổi; mở trong tab chính.
- **Tab:** khung bên (WebviewView) để điều hướng; **một tab chính dùng chung** cho M0, M1, M2, M4, M5, M6, M7, M9 (bấm menu thì đổi nội dung và tiêu đề tab, đang mở thì đưa lên trước, không mở trùng); **M3 Đội Agent và M8 Dashboard mở tab riêng** để đặt cạnh code khi theo dõi. Mỗi tab giữ trạng thái khi ẩn.
- **Website đã build (M4):** chỉ hiện link `http://localhost:3000` và nút "Mở website", "Chép link", "Dừng web"; bấm link hoặc nút thì mở bằng trình duyệt mặc định (`vscode.env.openExternal`). Không nhúng trang web vào webview.
- Font IBM Plex đóng gói kèm extension (webview không tải Google Fonts). Khung bên có bản thu gọn khi hẹp dưới 240 px. Thêm bộ màu cho theme tương phản cao.
- Bố cục và nội dung từng màn giữ theo mockup đã duyệt; mockup webview vẽ lại ở việc S2-17 và phải được Tech Lead duyệt trước khi code.

## 1. Thương hiệu
- Logo: `docs/brand/aipso-mark.png` (biểu tượng tên lửa + chữ A dạng tháp, nền trong suốt), `docs/brand/aipso-logo.png` (biểu tượng + chữ), ảnh gốc `docs/brand/aipso-logo-goc.png`. Bản dùng cho web: `apps/web/public/`.
- Ảnh gốc chỉ ~90 px: dùng biểu tượng ở cỡ ≤ 48 px. Cần lớn hơn → xin người dùng file gốc độ phân giải cao hoặc SVG.
- Chữ AIPSO dựng bằng chữ thật (không dùng ảnh): IBM Plex Sans 700, letter-spacing 0.03em; **AI** `#08589A` · **P** `#0F9149` · **SO** `#E8661A`.
- Ba màu logo chỉ dùng cho logo; màu giao diện là teal bên dưới.

## 2. Token
```css
--frame: #f2f6f6;        /* khung L (thanh bên + thanh trên) */
--sheet: #ffffff;        /* tấm nền nội dung, viền 1px, bo 16px, cách mép phải/dưới 8px, không bóng */
--raised: #f4f6f8;       /* khối phụ trong tấm nền */
--border: #dcdfe3;       /* viền tấm nền, thẻ */
--rule: #e8eaed;         /* đường kẻ dòng */
--control: #bcc1c6;      /* viền ô nhập, nút phụ */
--text: #131416;
--text-2: #2b2d30;
--muted: #4b4e52;
--accent: #1b6c80;       /* teal: nút chính, tab đang chọn, dữ liệu chính */
--accent-strong: #124d5c;
--positive: #1e7b4f; --negative: #c4242a; --warning: #92400e;
--radius-control: 6px; --radius-card: 8px; --radius-sheet: 16px;
```
- Font: **IBM Plex Sans** 400/500/600 cho mọi chữ; **IBM Plex Mono** chỉ cho mã (R01, commit, nhánh, model ID, lệnh). Số dùng `tabular-nums`. Chữ khử răng cưa (`-webkit-font-smoothing: antialiased`).
- Cỡ chữ: tiêu đề trang 22 · tiêu đề mục 16 · chữ 14–15 · phụ 12–13.
- Cấm: tím/indigo, gradient, glow, glass, bóng đổ khi đứng yên, emoji làm icon, nhãn chữ hoa giãn cách, icon trong ô tô màu.

## 3. Khung trang
- Thanh bên 228 px trên nền `--frame`: logo + nhóm (Nhóm 4 · UTH) · nút **Dự án mới** (nền đen) + nút tìm kiếm (Ctrl K) · Tổng quan · Dự án · Đội Agent (số đang làm) · Story · GitHub · Usage & hạn mức · Model AI · Dự án gần đây (chấm trạng thái) · Đội Agent (avatar chồng nhau, x/y worker) · Log hệ thống · Cài đặt · Trợ giúp & phím tắt · thanh hạn mức tháng · người dùng + trạng thái Claude Code.
- Mục đang chọn: nền xám `#e3e9e9`, chữ đậm – không dùng màu nhấn.
- Thanh trên 48 px (breadcrumb, ô tìm kiếm giữa), không kẻ ngăn với thanh bên.
- Trang dự án có tab: Tổng quan · Story · GitHub · File · Cấu hình (tab chọn: gạch dưới 2px teal).

## 4. Avatar Agent (`docs/mockups/AgentAvatar.dc.html`)
| Agent | Handle | Màu | Phụ kiện |
|---|---|---|---|
| Agent tổng | @lead | `#1b6c80` | tai nghe điều phối |
| Spec | @spec | `#2f70bb` | kính |
| Kiến trúc | @arch | `#5a3ea8` | bản vẽ kiến trúc trước ngực |
| Thiết kế chuyên biệt | @design | `#b4235a` | mũ beanie |
| UX/UI | @ux | `#c2366e` | bảng màu |
| Scaffold | @scaffold | `#a86f0c` | mũ bảo hộ |
| Build | @build-1..n | `#1e7b4f` | hoodie + laptop |
| QA (Test) | @qa | `#5d5f60` | kính lúp (làm mờ khi tắt) |
| Trích xuất | @extract | `#0e7c86` | tờ tài liệu trước ngực |
| Mô hình nghiệp vụ | @domain | `#7a4b2a` | bảng lưới (từ điển dữ liệu) |
| Tiêu chí chấp nhận | @accept | `#5b7d1e` | bảng kiểm có dấu tích |
| Phản biện | @critic | `#b42318` | bong bóng thoại có dấu "!" |
| Sửa khung | @fix | `#9a4a0a` | cờ lê |

Trạng thái: đang làm = vòng quay quanh viền + nhún nhẹ + bong bóng "đang gõ"; xong = dấu tích xanh; nghỉ = phủ trắng 55%. Tôn trọng `prefers-reduced-motion`.

## 5. Màn hình (theo mockup)
| Mã | Màn | Điểm bắt buộc |
|---|---|---|
| M1 | Dự án mới | Tên đề tài, chức năng (đếm/60), **chọn model** (Tiết kiệm / Cân bằng / Mạnh nhất + đổi từng Agent), số worker (− n +), ngân sách, phong cách web, "Tự build, chạy web, đẩy GitHub", nút Phân tích (Ctrl ↵) |
| M2 | Hỏi lại & xác nhận | @spec hỏi từng câu, thanh tiến độ, "Vì sao hỏi", đáp án đề xuất chọn sẵn, ô "Ý khác", **Dùng hết đề xuất**, cột tóm tắt bấm để sửa, requirements R01..Rn; không có chữ "khóa stack" |
| M3 | Đội Agent đang làm | 4 cổng kiểm duyệt, mỗi worker một dòng (nhánh `mod/<module>`, file đang sửa, tiến độ, nút tạm dừng / chạy lại / log), chỉnh số worker, "Vừa xong", chi phí lần chạy |
| M4 | Dự án – Tổng quan | Thanh công cụ: Build lại, Tải ZIP, Log, Mở bằng VS Code, Cấu hình; khối web: **tên lửa = Mở website**, Dừng web; **tài khoản thử có chép + ẩn/hiện mật khẩu**; Gói / Build / GitHub (**đám mây = Đẩy lên GitHub**) |
| M5 | GitHub | Repo + riêng tư, Đồng bộ, Mở trên GitHub, Đẩy; bảng nhánh (worker, kiểm tra, trạng thái, commit); commit gần đây kèm avatar; lệnh clone có nút chép; công tắc cấu hình |
| M6 | Story | Dòng thời gian từ tạo dự án đến web chạy, bộ lọc, tóm tắt, giả định DECISIONS.md, xuất báo cáo |
| M7 | Usage & hạn mức | Token theo ngày/model/Agent, nguồn AI (gói Claude / API key), hạn mức tháng tự đặt, cảnh báo 80%, hành vi khi chạm hạn mức, worker song song; **không bịa hạn mức gói Claude** |
| M8 | Dashboard | Chỉ tiêu v9 |

## 6. Quy tắc khi code
- Làm theo skill `ui-implementation-and-screenshot-review`: chụp 390 / 768 / 1440 px bằng Playwright, so với mockup, sửa đến khi khớp.
- Mọi nút chỉ có icon phải có `aria-label`; vùng bấm ≥ 32 px (≥ 44 px cho nút chính); focus nhìn thấy được.
- Số liệu thật lấy từ `runs`, `agent_steps`, `build_reports`, `module_runs`, `git`/`gh`; thiếu dữ liệu hiện "—", không bịa.
