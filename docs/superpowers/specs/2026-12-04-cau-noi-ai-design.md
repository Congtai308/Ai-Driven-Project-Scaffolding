# Cầu nối AI cho đội Agent (S2-03)

Trạng thái: đã duyệt hướng (04/12/2026). Bám SRS-AIPSO: FR-26, FR-43, NFR-03, NFR-04, NFR-05, NFR-06, UC-02, mục 2.2 và mục 7.

## Vì sao

Agent tổng (S2-02) đưa cho mỗi Agent hàm `ctx.call()` nhưng bộ chạy chưa nối nó với AI thật. Mọi Agent thật làm sau theo sheet đều gọi AI qua đây, nên đây là phần chung phải có trước.

## Làm

1. **Bảng năng lực model `LLM_MODELS`** (`packages/contracts/src/extension/models.ts`): ID chính xác, cấp mạnh, context, output tối đa, giá. Ba gói nhanh `saving | balanced | strongest` (FR-26). `resolveModels(preset, ghiĐè)`: model người dùng tự đặt trong Settings thắng gói nhanh. `checkModels()`: model không có trong bảng là lỗi, khóa chạy, không tự đổi model (UC-02 5a). Phản biện trùng model với Spec chỉ cảnh báo (SRS 2.2: "khác model Agent viết"). `strongerModel()`: model cấp kế tiếp, dùng cho nấc `stronger-model` của FR-43.
2. **`packages/llm`**: lỗi có kiểu `LlmRateLimitError(retryAfterMs)` và `LlmUnavailableError` (chưa đăng nhập, sai key, không có quyền model, model không tồn tại, bị từ chối). AnthropicProvider: đọc `retry-after`, prompt caching cho system prompt (NFR-03), không gửi `temperature` (model 5.x trả 400). ClaudeCodeProvider: nhận ra chưa cài CLI, chưa đăng nhập, hết hạn mức.
3. **`packages/core/src/team/llm-bridge.ts`**: `createTeamLlm()` chọn model theo Agent và nấc làm lại, cache theo mã băm (provider, model, phiên bản prompt, system, user) (NFR-03), output bị cắt thì coi như trượt lần thử để leo nấc chia nhỏ (NFR-05), ghi bản ghi mỗi lời gọi gồm model, phiên bản prompt, token, cache (NFR-04, không ghi nội dung prompt).
4. **Agent tổng**: lỗi AI không sửa được bằng làm lại (`AiUnavailableError`) thì tạm dừng ngay với lý do `ai` và lời nhắn cần làm gì, không làm lại liên tục. 429 giữ như S2-02.
5. **Extension**: đọc `aipso.ai.mode`, key từ SecretStorage (chỉ khi chế độ `apiKey`), model theo gói và Settings; chuyển sang tiến trình con qua IPC, không ghi file. Cache ở `globalStorage/llm-cache`. Mỗi lời gọi ghi một dòng vào `.aipso/runs/<id>/calls.jsonl`. Lệnh "AIPSO: Thử kết nối AI" gọi 1 lượt ngắn bằng model của Agent Trích xuất.

## Không làm

Prompt của từng Agent thật; chạy dự án thật từ M1; hiện kết quả kiểm model trên M9; hạn mức tháng (UC Usage).

## Lệch với SRS (báo người dùng)

- NFR-03 ghi ngân sách mặc định 800.000 token; người dùng đã quyết bỏ ngân sách mặc định (03/12). Giữ quyết định người dùng.
- Mục 2.1 ghi "nhiệt độ thấp"; các model 5.x không nhận `temperature` (lỗi 400). Tính tất định dựa vào cache và phiên bản prompt.
- Không bật "fallback khi model từ chối" của API vì UC-02 5a cấm tự đổi sang model khác; bị từ chối thì tạm dừng và báo.
