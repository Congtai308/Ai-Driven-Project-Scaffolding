# Đội Agent AIPSO – cách từng Agent hoạt động

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay. Nguồn chuẩn: SRS-AIPSO mục 2.2.

Đội Agent làm việc theo mô hình kho dữ liệu chung `.aipso/`. Các Agent không gọi trực tiếp nhau: mỗi Agent đọc đầu vào từ kho, ghi kết quả thành một artifact có schema và mã băm, rồi trả quyền về Agent tổng. Mỗi loại dữ liệu chỉ một Agent được ghi; Agent khác thấy lỗi thì gửi phiếu cho Agent sở hữu sửa (sửa tại nguồn).

| Agent | Chạy bằng | Đọc | Ghi | Cổng |
|---|---|---|---|---|
| [Agent tổng](orchestrator.md) | Code (không dùng LLM) | – | – | Mọi cổng của các bước đã chạy đều đạt; không còn phiếu nghiêm trọng mở. |
| [Agent Trích xuất](extract.md) | LLM (model chọn riêng) | – | `extracted` | Đúng schema; vị trí của mỗi yêu cầu có trong phần đã đọc; câu trích có nguyên văn trong tài liệu (không bịa nguồn). |
| [Spec Agent](spec.md) | LLM (model chọn riêng) | `extracted` | `spec` | Đúng schema, mã liên tục, mọi mã tham chiếu hợp lệ. |
| [Mô hình nghiệp vụ](domain.md) | LLM (model chọn riêng) | `spec` | `domain` | Mọi mã tham chiếu tồn tại, vai trò nào cũng có quyền, trạng thái nào cũng có đường đi. |
| [Tiêu chí chấp nhận](accept.md) | LLM (model chọn riêng) | `spec`, `domain` | `acceptance` | Requirement nào cũng đủ ba loại kịch bản. |
| [Phản biện](critic.md) | LLM (model chọn riêng) | `spec`, `domain`, `review`, `acceptance`, `architecture` | `review`, `criticReview`, `archReview` | G1: điểm chất lượng (code chấm) đạt ngưỡng; còn phiếu nghiêm trọng sau vòng sửa thì Agent tổng tạm dừng cho người dùng quyết (Có điểm duyệt; bấm Chạy tiếp là chấp nhận) hoặc ghi nhận rồi đi tiếp (Agent tự quyết). |
| [Agent Kiến trúc (Design Core)](arch.md) | LLM (model chọn riêng) | `spec`, `domain`, `acceptance`, `review` | `architecture` | G2a: hợp đồng chung đủ và nhất quán, mẫu kiến trúc có ADR, đã tính contractHash. |
| [Agent thiết kế chuyên biệt (Design Module)](design.md) | LLM (model chọn riêng) | `architecture`, `domain`, `spec`, `acceptance` | `module:*` | G2: mỗi module chỉ dùng phần mình sở hữu, đúng quy tắc phụ thuộc của mẫu kiến trúc, mỗi bảng ứng với một entity của mô hình nghiệp vụ. |
| [Agent UX/UI](ux.md) | LLM (model chọn riêng) | `proposal`, `spec`, `domain`, `acceptance`, `review`, `uiBrief`, `uiApproval` | `uiBrief`, `uiDirection`, `ui` | inspect.mjs 0 FAIL ở 3 kích thước; đạt cổng AIPSO; Bộ nhận diện có shared.css và logo; người dùng đã duyệt (trừ khi bật "Tự dùng giao diện đề xuất"). |
| [Agent Test](test.md) | LLM (model chọn riêng) | `design`, `spec`, `domain`, `acceptance` | `tests`, `testFiles` | Validator 0 lỗi phần test (test-khớp-api, test-khớp-ui, đặt-tên, phủ-yêu-cầu). |
| [Scaffold](scaffold.md) | Code (không dùng LLM) | `module:*`, `architecture`, `ui`, `domain`, `spec`, `acceptance` | `scaffold` | Tất định từng byte; mọi file qua Validator. |
| [Validator](validator.md) | Code (không dùng LLM) | `scaffold`, `spec` | `g3` | G3: checklist không còn mục bắt buộc trượt, truy vết đủ. |
| [Agent sửa khung](fix.md) | Claude Code | `g3`, `scaffold` | `scaffold-fix` | G3 đạt sau khi sửa. |
| [Build Agent](build.md) | Claude Code | `g3`, `scaffold`, `buildPreflight`, `build:*`, `module:*` | `buildPreflight`, `build:*`, `build` | G4 sau mỗi phần: lint, typecheck, build, test; tích hợp thêm health có PostgreSQL và HDSD đủ 4 mục; Agent báo done=true. |
