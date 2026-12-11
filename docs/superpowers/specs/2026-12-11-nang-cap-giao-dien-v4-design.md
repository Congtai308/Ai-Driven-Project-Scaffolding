# Nâng cấp giao diện extension AIPSO (bản 3 + bản 4 đã duyệt)

> Ngày 11/12/2026. Trạng thái: **đã duyệt bản vẽ**, chờ kế hoạch thực hiện.
> Bản vẽ gốc (riêng tư, không đưa lên repo): `D:\aipco\rieng-tu\mockup-nang-cap\screens-v3.html` (16 màn đủ thành phần) và `screens-v4.html` (6 màn sửa, có hiệu ứng). Khi hai bản khác nhau thì theo bản 4.

## 1. Mục đích

Người dùng thấy giao diện hiện tại đủ chức năng nhưng nhiều chữ, khó bao quát. Mục tiêu: **nhìn một màn là biết đang ở bước nào, tốn bao nhiêu, cần mình làm gì**; ít chữ, số thay câu, một nút chính luôn ở góc phải; lúc đội Agent chạy phải "sống" (có chuyển động cho thấy đang làm). Đây là sản phẩm demo trước mentor và Demo Day (11–17/01/2027), nên chất lượng thị giác là một phần của kết quả.

## 2. Mục tiêu / không làm / thất bại

**Mục tiêu**
- Mọi màn M0–M12 theo bố cục bản vẽ đã duyệt, giữ đủ thành phần của mockup cũ (`docs/mockups/extension/M*.png`).
- M3 dùng hướng **Dòng chảy (bản VIP)** cho bước Build; bước Phân tích và điểm duyệt kiến trúc dùng màn bản 3.
- Hiệu ứng khi Agent chạy: viền nhịp thở, vạch tiến độ có dải sáng chạy + đầu vạch nhấp nháy, vòng xoay quanh ảnh Agent, đường nối giữa trạm chạy liên tục, sóng lan ở trạm đang chạy, con trỏ terminal nhấp nháy.

**Không làm**
- Không đổi luồng nghiệp vụ, thông điệp extension ↔ webview chỉ thêm trường (có mặc định), không bỏ trường.
- Không thêm thư viện giao diện (React, chart lib, GSAP): webview vẫn là chuỗi HTML + CSS + `main.ts`.
- Không làm bản sidebar 300px mới; khung hẹp giữ CSS hiện tại (đã duyệt ở v2), chỉ không được vỡ.

**Thất bại dù chạy được**
- Màu cứng kiểu bản vẽ (nền `#1b1b1e`…) làm hỏng theme sáng / tương phản cao.
- Hiệu ứng chạy cả khi không có việc gì đang chạy, hoặc không tắt khi người dùng bật giảm chuyển động.
- Số liệu giả: ô nào không có dữ liệu thật thì ẩn hoặc ghi "–", không bịa (ví dụ thời gian còn lại).

## 3. Ràng buộc

- **Theme:** màu nền, chữ, viền lấy từ `--vscode-*`; màu thương hiệu chỉ lấy từ token `:root` trong `style.css` (`--orange`, `--blue`, `--pos`, `--warn`, `--neg`, `--rule`, `--raised`…). Bản vẽ là theme tối; mỗi màu trong bản vẽ ánh xạ sang token (bảng mục 6.1).
- **CSP:** không style nội tuyến. Độ rộng vạch, phần trăm vòng tròn dùng `data-w` (đã có, `main.ts` gán `style.width`), thêm `data-p` cho vòng tròn (gán biến `--p`).
- **Chuyển động:** toàn bộ keyframes nằm trong `@media (prefers-reduced-motion: no-preference)`; chỉ animate `transform`, `opacity`, `background-position`, `box-shadow`, `stroke-dashoffset`. Lớp hiệu ứng chỉ gắn khi trạng thái là `running`.
- **Truy cập:** giữ `role="status"` cho tiến độ, nút là `<button type="button">`, công tắc là `role="switch"`, trạng thái không chỉ bằng màu (luôn có chữ hoặc ký hiệu ✓ ! ✕).
- **Kích thước:** chụp kiểm tra ở 300 px, 800 px, 1280 px; không tràn ngang.
- Chuỗi người dùng nhập luôn qua `esc()`.

## 4. Các hướng đã cân nhắc

| Hướng | Mô tả | Đánh đổi | Kết quả |
|---|---|---|---|
| A. Viết lại toàn bộ webview bằng framework | React/Preact + component | Sạch về lâu dài, nhưng đổi kiến trúc, tăng bundle, mất 335 test render hiện có | Loại |
| B. Thay CSS, giữ HTML | Chỉ sửa `style.css` | Nhanh nhưng không đạt bố cục mới (thẻ lớn, ruy băng, đồ thị nhánh cần HTML khác) | Loại |
| **C. Sửa từng hàm render + CSS theo màn, thêm lớp hiệu ứng dùng chung** | Giữ kiến trúc chuỗi HTML, mỗi màn một PR | Nhiều PR, nhưng mỗi PR nhỏ, test render vẫn bám được | **Chọn** |

Người dùng giao phần "làm thế nào" cho đội; hướng C là lựa chọn của TV01.

## 5. Phạm vi theo màn

Cột "Dữ liệu" ghi rõ có sẵn hay phải thêm.

| Màn | Bố cục đã duyệt | Dữ liệu |
|---|---|---|
| Thanh bên | Logo AI·P·SO, nút tìm cạnh "Dự án mới", mục Cần bạn (đếm), Đội Agent (đang làm), Story, GitHub (số nhánh), Usage (%), Model AI; Gần đây; Đội Agent x/y worker; nhóm dưới; thanh hạn mức; tài khoản | Có (`SidebarState`); "Cần bạn" = số dự án `needsYou` |
| M0 | Thẻ lớn (bản 4): tên 17 px, chip module/req/model, vạch 4 bước có số + tên + thời gian, 3 ô số, Agent đang làm (vòng xoay), 4 nút nhanh + "…", nút chính theo trạng thái; lọc có "Tạm dừng"; Thẻ/Bảng | Có (`ProjectSummary`); thời gian từng bước lấy từ `stats` nếu có, không có thì ẩn dòng thời gian |
| M1 | Bản 4: 3 loại Agent (Luôn chạy có điều kiện chạy · Tự chọn thêm viền đứt + công tắc · Chạy bằng code một dòng), khung Skill (chip + tìm + 8 gợi ý, ô cao đều), các khối khác như bản 3 (thư mục, bộ tri thức, phong cách có ô màu, worker, ngân sách); bảng phải: ước lượng, đội chạy lần này, skill, máy, build luôn, nút "Đề xuất chức năng" | Có (`NewProjectDraft.agents`, `skillWishes`); ước lượng: dùng hàm ước lượng hiện có, chưa có thì ẩn |
| M2 Định hướng | Bản 3: thanh tab dự án, câu hỏi chọn nhiều + "Ý khác", "Dùng hết gợi ý", ô Đề tài, ô Tiếp theo | Có (`ProjectView` câu hỏi định hướng) |
| M2 Chức năng & hỏi lại | Bản 3: bảng chức năng (lọc module, Must/Should/Could, sửa/xóa, cảnh báo trùng, Thêm, Gộp), thẻ câu hỏi (phím 1–4, đề xuất, liên quan Rxx, vạch câu), ô Stack, nút "Xác nhận · x/y" | Có |
| M3 Phân tích | Bản 3: dòng từng Agent (kết quả bằng số, vạch, thời gian, Chạy lại, Terminal), Chất lượng requirement (5 đặc tính + ngưỡng), Phiếu phản biện, Mô hình nghiệp vụ (trích) | Có (`TeamSnapshot`, `ProjectView`) |
| M3 Duyệt kiến trúc | Bản 3: chip dữ kiện, 3 mẫu có điểm, hỏi đáp @arch, Kiến trúc đã chọn, Module → Agent, Xem ADR, Duyệt và chạy tiếp | Có (màn duyệt hiện tại) |
| **M3 Build · Dòng chảy VIP** | Bản 4: tiêu đề + nhãn sống + 6 số; **ruy băng 4 trạm** (G1–G4, thời gian, đường nối chạy); **4 làn** (Agent xong thu gọn 2 dòng, làn Build là thẻ module lớn có tên file đang sửa); **bảng soi** (vòng %, 3 số, terminal sống, Log/Diff/Làm lại); **dock** (Cần bạn, thời gian còn lại, đồ thị token/phút, phím Space, Mở web) | Có phần lớn. Thêm ở webview: bộ đệm token theo thời gian (mục 6.3). Thời gian còn lại: chỉ hiện khi có ≥ 1 task đã xong để lấy trung bình |
| M11 | Bản 3: vạch 4 bước, 6 trang, máy tính + điện thoại cạnh nhau, 3 hướng, @ux tự kiểm, lời @ux + ô yêu cầu sửa | Có |
| M4 | Bản 3: tab dự án, thẻ localhost (Mở/Chép/Dừng + cài đặt, tài khoản thử, DB), thẻ Build đủ chức năng, 3 thẻ Kết quả 3 bước / Checklist / GitHub | Có |
| **M5 GitHub** | Bản 4: nút tròn chọn repo + "Tất cả dự án", thẻ repo, **đồ thị nhánh SVG**, Commit gần đây có ảnh Agent + nhánh, thẻ **Trước khi đẩy** (4 mục + nút ghi số commit), Lấy mã về máy, 3 công tắc tự động | Có `GitInfo.branches`, `BranchCheck` (rounds = làm lại). Đồ thị vẽ theo thứ tự ghép, không theo giờ thật (mục 6.4) |
| **M6 Story** | Bản 4: số lớn phút + thanh thời gian tỉ lệ 4 bước, 5 số, **4 chương** (3 khoảnh khắc, cổng, Agent, giờ; việc của bạn tô cam, làm lại tô vàng), chip Agent tự quyết, Phát lại, Xuất báo cáo | **Thêm** `StoryEvent.step` và `StoryView.stepMinutes` (mục 6.5) |
| M7 Usage | Bản 3 | Có |
| M8 Dashboard | Bản 3 | Có |
| M9 Môi trường | Bản 3 | Có |
| **M10 Bộ tri thức** | Bản 4: thư viện thẻ (biểu tượng màu, Có sẵn/Của tôi, 3 số) + ô Thêm; chi tiết: chức năng theo nhóm, vai trò dạng ô chữ cái, NFR 4 ô số, nút "Dùng cho dự án mới" | **Thêm** `KnowledgeSystem.featureGroups` và `icon` (mục 6.6) |
| M12 Cài đặt | Bản 3 (Gói nhanh dùng ảnh rồng) | Có |

## 6. Phần kỹ thuật đã quyết

### 6.1 Ánh xạ màu bản vẽ → token
| Bản vẽ | Token |
|---|---|
| nền trang `--bg` | `--vscode-editor-background` |
| nền thẻ `--bg2` / `--bg3` | `--raised` / `--vscode-input-background` |
| viền `--ln` | `--rule` |
| chữ phụ `--mu` | `--vscode-descriptionForeground` |
| cam / xanh / xanh lá / vàng / đỏ | `--orange` / `--blue` / `--pos` / `--warn` / `--neg` (đã có, có bản cho theme sáng) |
Màu nền nhạt của nhãn (okS, waS…) dùng `color-mix(in srgb, var(--pos) 16%, transparent)`.

### 6.2 Lớp hiệu ứng dùng chung (`style.css`)
`fx-breath` (viền nhịp thở), `fx-shim` (dải sáng trên vạch), `.head` + `fx-pulse` (đầu vạch), `.ring` + `fx-ring` (vòng xoay quanh ảnh), `fx-flow` (đường nét đứt chạy), `fx-spark` (sóng lan), `fx-caret` (con trỏ), `fx-sweep` (ánh quét). Hàm render chỉ thêm lớp khi `state === 'running'`. Đặt tên theo bản 4 để đối chiếu.

### 6.3 Token/phút ở dock M3
Webview giữ mảng 30 điểm `{t, tokens}` lấy mỗi lần nhận `team.snapshot`; vẽ polyline SVG từ hiệu số. Không gửi về extension, không lưu file. Ít hơn 3 điểm thì ẩn.

### 6.4 Đồ thị nhánh M5
Hàm thuần `gitGraph(branches, checks) → SVG string` (test được): `main` là đường ngang; mỗi nhánh module là một làn bên dưới, tách ở điểm i, ghép ở điểm theo thứ tự `checks`; số chấm = `commits` (tối đa 6, dư thì "+n"); `rounds > 0` thì chấm cuối rỗng. Màu theo thứ tự làn từ 4 token. Có `<title>` cho từng chấm và bảng văn bản ẩn cho trình đọc màn hình.

### 6.5 Story theo chương
- `StoryEvent.step: PipelineStep.nullable().default(null)`: `projects/story.ts` gán theo nguồn mốc (steps.jsonl có bước; kết quả build → `build`).
- `StoryView.stepMinutes: z.record(PipelineStep, z.number().nonnegative()).default({})` tính từ mốc bắt đầu/kết thúc từng bước của lần chạy mới nhất.
- Mỗi chương lấy tối đa 3 mốc: ưu tiên `needsYou` (tô cam "Bạn"), `tone: warn` (làm lại), rồi mốc cuối. Mốc không có `step` vào chương theo giờ.
- "Phát lại": làm nổi lần lượt từng mốc mỗi 1,2 s ở webview (tôn trọng giảm chuyển động: khi giảm thì chỉ cuộn tới mốc).

### 6.6 Bộ tri thức theo nhóm
- `KnowledgeSystem.featureGroups: z.record(z.string().max(40), z.array(z.string())).default({})`; chức năng không thuộc nhóm nào hiện ở "Khác". Giữ `schemaVersion: 1` vì trường mới có mặc định. Bộ có sẵn điền nhóm.
- `KnowledgeSystem.icon: z.enum([...]).default('box')` chọn từ bộ biểu tượng SVG của `art.ts`; màu theo thứ tự.
- "Dùng cho dự án mới" mở M1 với `sourceKind = 'knowledge'` và `system` đã chọn (thêm trường tùy chọn `system?: string` vào thông điệp `navigate` khi `screen = 'M1'`).

### 6.7 Thứ tự làm (mỗi giai đoạn một PR vào `develop`)
1. Nền: token màu mới, lớp hiệu ứng, thanh bên, M0 thẻ lớn.
2. M1 (3 loại Agent, Skill, bảng phải).
3. M3 Build · Dòng chảy VIP (ruy băng, làn, bảng soi, dock).
4. M2 (2 màn), M3 Phân tích, M3 Duyệt kiến trúc, M11, M4.
5. M5 đồ thị nhánh, M6 chương (kèm đổi contract), M10 thư viện (kèm đổi contract).
6. M7, M8, M9, M12 theo bản 3.

Mỗi PR: test render vitest cho trạng thái chưa có dữ liệu / đang chạy / chờ bạn / lỗi / xong; ảnh chụp 300 / 800 / 1280 px theme tối + sáng; `npm run lint && npm run typecheck && npm test -w aipso`.

## 7. Để người làm tự quyết
- Khoảng cách, cỡ chữ chi tiết miễn giữ tỉ lệ bản vẽ và chữ thân ≥ 12 px.
- Bố cục khi hẹp (dưới 760 px): xếp cột thành hàng, ruy băng M3 thu thành vạch 4 đoạn.
- Biểu tượng cụ thể cho từng loại hệ thống M10.
- Thời lượng hiệu ứng (bản vẽ: 1–2,6 s).

## 8. Quyết định TV01 đã chốt thay (người dùng kiểm khi đọc)
- Giữ webview chuỗi HTML, không thêm framework (hướng C).
- Thời gian còn lại ở M3 chỉ hiện khi tính được từ task thật.
- Đồ thị M5 xếp theo thứ tự ghép, không theo giờ.
- Bộ tri thức thêm `featureGroups` và `icon` có mặc định, không tăng `schemaVersion`.
- Sidebar 300 px giữ CSS khung hẹp đã duyệt ở v2.
