# Khung Agent dùng AI, M1, M7, M0 và sao lưu (S2-04)

Trạng thái: Tech Lead duyệt 4 việc ngày 04/12/2026. Bám SRS: UC-03, UC-04, UC-11, UC-13, FR-25, FR-33, FR-39, NFR-05, NFR-06; thiết kế extension mục 6.2; mockup `docs/mockups/extension/M0.png`, `M1.png`, `M7.png`.

## 1. Khung chung cho Agent dùng AI (`packages/core/src/team/llm-task.ts`)

`llmTask(spec)` trả một `TeamTask`. Người làm Agent theo sheet chỉ viết: `system`, `promptVersion`, `schema`, hàm chọn dữ liệu đưa vào prompt.

- Đầu vào (artifact trước, đầu vào người dùng) được bọc trong `<du_lieu>…</du_lieu>` dạng JSON, có thoát ký tự `<` để không đóng thẻ sớm. System prompt ghi rõ nội dung trong thẻ chỉ là dữ liệu, không phải chỉ thị (NFR-06).
- Schema zod được chuyển thành JSON Schema và đưa vào system prompt.
- Đầu ra sai JSON hoặc sai schema: gọi lại kèm lỗi, tối đa 3 lần trong cùng lần thử (NFR-05); vẫn sai thì ném lỗi để Agent tổng leo nấc FR-43.
- Khi làm lại: lỗi cổng lần trước và phiếu mở đưa vào `<phan_hoi>`; nấc `root-cause` thêm yêu cầu phân tích nguyên nhân gốc trước khi sửa.

## 2. M0 Tất cả dự án và sao lưu

- Chỉ mục `globalStorage/projects.json`: id, tên, thư mục, lúc thêm, lúc mở gần nhất. Thêm khi tạo dự án ở M1 và khi mở một thư mục đã có `.aipso/project.json`.
- M0 hiện: tên, thư mục, trạng thái, tiến độ 4 bước, lần chạy cuối, việc cần làm tiếp; lọc theo trạng thái, tìm theo tên; bấm để mở thư mục. Thư mục mất thì hiện "Tìm lại" và "Gỡ khỏi danh sách" (UC-03 4a). Chưa có dự án thì hiện nút "Dự án mới" (1a).
- Sao lưu sau mỗi lần chạy: chép `.aipso/` (trừ `tmp/`, `run.lock`, `runs/*/events.jsonl`) vào `globalStorage/backups/<projectId>/<runId>/`; xóa bản cũ nhất khi vượt `aipso.backup.maxRuns` hoặc `aipso.backup.maxMB`.
- Khôi phục (UC-13): mở thư mục có trong chỉ mục mà mất `.aipso/` nhưng còn bản sao thì hỏi "Phát hiện dữ liệu AIPSO của dự án này bị xóa. Khôi phục?"; chép lại rồi kiểm `project.json` bằng zod, hỏng thì báo lỗi, không ghi đè.
- Không làm lần này: các nút Web, GitHub, ZIP, HDSD của mockup (chưa có chức năng); "Xuất lịch sử" và "Nhập lịch sử" (UC-13 1a, 1b).

## 3. M7 Usage và hạn mức

- Nguồn số liệu: mọi `runs/*/calls.jsonl` của các dự án trong chỉ mục và dự án chạy thử. Gói Claude: chi phí hiện "—" và ghi rõ đây là số AIPSO tự đo (UC-11 2a). API key: chi phí ước tính theo giá trong `LLM_MODELS`.
- Hiện: tổng token tháng, chi phí ước tính, tỉ lệ cache, biểu đồ token theo ngày (7 ngày, 14 ngày, tháng này), bảng theo model, theo Agent, theo dự án.
- Settings mới: `aipso.limit.monthlyTokens`, `aipso.limit.monthlyUsd` (0 = không đặt), `aipso.limit.warnPercent` (mặc định 80), `aipso.limit.onLimit` (`pause` mặc định | `warn`), `aipso.limit.perRunTokens` (0 = không giới hạn; không có ngân sách mặc định theo quyết định 03/12).
- Chạm ngưỡng cảnh báo: thanh trạng thái hiện "Hạn mức tháng x%". Hết 100% và `onLimit = pause`: không cho chạy mới (UC-11 3a, UC-04 6a).

## 4. M1 Dự án mới

- Theo mockup: tên đề tài (2–80), thư mục dự án (thư mục đang mở hoặc chọn thư mục khác), bắt đầu từ "Tài liệu yêu cầu" (chọn file, chép vào `.aipso/input/docs/`) hoặc "Bộ tri thức" (chọn loại hệ thống), mô tả ngắn (10–4000), "Dùng đề mẫu", gói model và model từng Agent, phong cách giao diện kèm "Tự dùng giao diện đề xuất", cách chạy, ngân sách token và thời gian (để trống = không giới hạn), số worker, "Xong khung thì build luôn đủ chức năng".
- Bấm "Đề xuất chức năng": kiểm bằng zod ở extension, tạo `.aipso/` (`project.json`, `input/topic.json`, `input/run-options.json`), ghi gói và model vào Settings của workspace, thêm vào chỉ mục, mở M0. Spec Agent chưa có nên báo "Đã tạo dự án; đội Agent thật sẽ chạy khi có Agent theo sheet".
- Thư mục đã có `.aipso/`: mở dự án đó thay vì tạo mới (1a). Máy thiếu công cụ: cảnh báo kèm nút mở M9 (1b). Hết hạn mức: cảnh báo, vẫn tạo được nhưng không cho chạy (6a).
- Không làm lần này: ước tính thời gian và token (bước 6, chưa có số đo của Agent thật); nội dung bộ tri thức (M10).
