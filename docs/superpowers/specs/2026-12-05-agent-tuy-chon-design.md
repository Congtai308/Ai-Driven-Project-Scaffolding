# Agent bắt buộc / tick thêm, Phản biện nhẹ tay, chạy tiếp mượt khi hết hạn mức

Ngày: 05/12/2026 · Nhánh dự kiến: `feat/S2-10-agent-tuy-chon`

## Vì sao

Lần chạy thật ngày 05/12 (SRS Cà Phê Mộc) tốn khoảng 650k token mà chưa ra khung. Nguyên nhân là Phản biện bắt sửa nhiều vòng, phiếu kéo cả phân tích lẫn UX chạy lại, và khi hết hạn mức hay mất mạng thì tiến trình bị kẹt. Bản POC cần một đội Agent tối thiểu, chạy chắc, ít token. Người dùng tick thêm Agent thì kết quả chỉ được tốt hơn, không được rơi vào vòng lặp.

## Mục tiêu

- 4 Agent bắt buộc: Trích xuất (khi đầu vào là tài liệu), Spec, Mô hình nghiệp vụ, Kiến trúc. Agent tổng, Scaffold và Validator chạy bằng code, luôn bật.
- 3 Agent tick thêm ở M1: Tiêu chí chấp nhận, Phản biện, UX/UI. Mặc định cả ba **bật**, giữ hành vi hiện tại.
- Agent tổng tự xử lý mọi tổ hợp bật/tắt bằng một cơ chế chung là đầu vào không bắt buộc. Sau này thêm Agent mới không phải sửa Agent tổng.
- Phản biện chỉ bắt sửa lỗi nặng, đúng 1 vòng.
- Hết hạn mức gói Claude hoặc mất mạng: tạm dừng sạch, không tốn lần thử. Chạy tiếp thì đi tiếp từ chỗ dừng. Biết giờ mở lại thì tự chạy tiếp.

## Không làm

- Không thêm Agent mới, không đổi stack, không đổi cách sinh khung tất định.
- Không khôi phục bản trước khi vòng sửa làm điểm tụt.
- Không tick Agent theo từng bước giữa chừng một lần chạy: chỉ chọn ở M1, đổi ở lần chạy sau.

## Chống mục tiêu (dù chạy được vẫn là hỏng)

- Tắt một Agent mà khung trượt Validator hoặc G1 chấm 0 điểm vì thiếu dữ liệu của Agent đó.
- Bật Phản biện mà token tăng vượt 1 vòng sửa.
- Chạy tiếp sau khi hết hạn mức mà làm lại việc đã xong hoặc mở thêm vòng phiếu.

## Các cách đã cân nhắc

1. **Dựng kế hoạch theo lựa chọn** (đã chọn): Agent không tick thì không có trong kế hoạch, tốn 0 token. Việc phía sau khai báo `optionalInputs`; producer không có trong kế hoạch thì đầu vào là `undefined`.
2. **Giữ đủ Agent, Agent tắt trả kết quả rỗng**: nối dây ít hơn. Nhưng dữ liệu rỗng làm G1 chấm 0 điểm, màn hình vẫn hiện "Xong", và vẫn phải viết code ngoại lệ. Loại.

## Thiết kế

### A. Agent tổng: đầu vào không bắt buộc (chung cho mọi Agent)

- `TeamTask.optionalInputs?: string[]`:
  - Có producer trong kế hoạch: chờ như đầu vào thường và đưa hash vào checkpoint.
  - Không có producer: bỏ qua, `ctx.inputs[k]` là `undefined`.
- `validatePlan` chỉ bắt buộc `inputs` phải có producer. `downstreamOf` và `criticalOrder` tính cả `optionalInputs` có mặt.
- Checkpoint so thêm `promptVersion` của việc (lỗ hổng 4):
  - `TeamTask.version?: string`; `llmTask` tự gán từ `promptVersion`.
  - Engine ghi `meta.inputs['@version']`. Version khác thì chạy lại việc đó.
  - Dự án cũ chưa có khóa này thì việc AI chạy lại một lần. Cache LLM theo hash prompt nên nếu prompt không đổi thì trúng cache.

- Quy tắc chung mới cho cổng trượt:
  - Việc trượt cổng mà trong lượt đó đã mở phiếu thì **không tự làm lại**. Nó chờ Agent sở hữu sửa xong, rồi chạy lại theo dạng việc phía sau.
  - Phiếu đó hết vòng thì xử lý như phiếu hết vòng: critical thì dừng chờ người dùng (Có điểm duyệt) hoặc ghi nhận (Agent tự quyết).
  - Việc trượt cổng mà không mở phiếu vẫn làm lại theo nấc FR-43 như cũ.
  - Quy tắc này xử lý G1 dưới ngưỡng (việc code không thể tự sửa) và mọi Agent sau này, không cần ngoại lệ.

### B. Chọn Agent (M1 → `input/run-options.json`)

- `RunOptions.agents`: `{ accept: boolean, critic: boolean, ux: boolean }`, `.default` cả ba `true` để dự án cũ vẫn đọc được.
- `aipsoTasks` chỉ đưa việc của Agent được bật vào kế hoạch:
  - Tắt Tiêu chí chấp nhận: bỏ `accept`.
  - Tắt Phản biện: bỏ `critic` và `arch-review`.
  - Tắt UX/UI: bỏ 5 việc UX. Điều kiện cũ (`cmd.skillsDir`) vẫn giữ.
- Việc phía sau chuyển sang `optionalInputs`:
  - `ui-brief`: `acceptance`, `review`, `archReview`. Không có `acceptance` thì mỗi vai trò một trang, như nhánh dự phòng đang có.
  - `arch`: `review`.
  - `design`: `acceptance`, `archReview`. Không có kịch bản thì luồng màn hình rỗng.
  - `scaffold`: `acceptance`, `review`, `archReview`, `uiFinal`. Báo cáo khung ghi rõ "không bật Agent …".
- G1 không có Phản biện: cổng G1 chuyển sang việc chấm điểm bằng code, việc này luôn có và không gọi AI. Không có Tiêu chí chấp nhận thì tiêu chí "kiểm chứng được" là không áp dụng, điểm chia trên 4 tiêu chí.
  - Cụ thể: tách `scoreQuality` thành việc code `quality` (đầu ra `review`, `gateId: 'G1'`). Phản biện AI thành việc `critic` riêng, đầu ra `criticReview`, tick thêm.
  - Điểm G1 và báo cáo M4 đọc `review`, còn lỗ hổng AI đọc `criticReview` (nếu có). Lỗ hổng 2 hết luôn: G1 trượt không còn làm chạy lại AI.
- M1: thêm khối "Đội Agent" gồm 4 dòng bắt buộc (đã tick, khóa) và 3 ô tick thêm, mỗi ô một dòng nói nó thêm gì và tốn khoảng bao nhiêu.

### C. Phản biện nhẹ tay (lỗ hổng 1, 3)

- Prompt `critic-review.v4`:
  - Chỉ ghi lỗi critical: mâu thuẫn thật, trái tài liệu, thiếu dữ liệu bắt buộc để code.
  - Tối đa 5 mục mỗi lô; không có lỗi nặng thì trả rỗng.
- Phiếu:
  - Chỉ lỗ hổng critical mở phiếu, ở mọi lượt.
  - Phát hiện của code chấm (từ mơ hồ, gộp hành vi…) chỉ ghi vào báo cáo khi điểm đạt ngưỡng.
  - Dưới ngưỡng G1: việc `quality` mở 1 phiếu critical cho mỗi Agent sở hữu, kèm các phát hiện của Agent đó, tối đa 1 vòng (theo quy tắc chung ở mục A). Sửa xong vẫn dưới ngưỡng thì dừng chờ người dùng, hoặc ghi nhận ở chế độ Agent tự quyết.
- Vòng sửa: phiếu của Phản biện tối đa **1 vòng**. `MAX_TICKET_ROUNDS` vẫn là 2 cho phiếu từ Validator.
  - Cách làm: `TicketDraft.maxRounds?`; engine dùng `min` của phiếu và của việc.
- `arch-review`: chỉ ghi kết luận vào báo cáo, không gửi phiếu cho Mô hình nghiệp vụ.

### D. Hết hạn mức và mất mạng

- Mất mạng (`ENOTFOUND`, `ECONNRESET`, `ETIMEDOUT`, "Can't reach the API server") thành `LlmUnavailableError` với lời nhắn "Mất kết nối mạng…", nên dừng 'ai', không tính lần thử, không leo nấc (lỗ hổng 6).
- Hết hạn mức gói Claude ("resets 1:40pm", "resets Mon 9am"):
  - `LlmUnavailableError` mang `resumeAt` (ISO, giờ máy), có thể không có.
  - `AiUnavailableError.resumeAt` đi qua sự kiện `pause` (thêm trường `resumeAt`) lên extension.
- Extension có `resumeAt` thì:
  - M3 hiện "Tự chạy tiếp lúc 13:41" kèm nút Hủy tự chạy.
  - Hẹn giờ tới `resumeAt + 1 phút` thì tự gửi Chạy tiếp, chỉ khi cửa sổ còn mở, dự án đó còn là dự án đang mở và chưa có lần chạy khác.
  - Tắt cửa sổ thì mất hẹn; mở lại vẫn bấm Chạy tiếp tay được.
- Chạy tiếp đã đúng nhờ ba thứ:
  - Checkpoint bỏ qua việc đã xong.
  - Cache LLM giữ lời gọi đã trả.
  - Số vòng phiếu tính từ lần chốt M2 (PR #29).
- Việc đang chạy song song khi một việc gặp hết hạn mức: lời gọi của chúng cũng trả lỗi hạn mức, đều về `pending` không tính lần thử. Lời gọi đã xong nằm trong cache.

## Kiểm thử

- Engine:
  - `optionalInputs` có/không producer, hash checkpoint.
  - Đổi `version` thì chạy lại.
  - Phiếu `maxRounds: 1`.
  - Mất mạng thì pause 'ai', attempt không tăng.
- `aipsoTasks` với 8 tổ hợp bật/tắt: `validatePlan` qua, chạy bằng AI giả tới G3 Validator 0 lỗi (đề mẫu `team-fixture`).
- `classify`: chuỗi hết hạn mức có giờ ra đúng `resumeAt`; `ENOTFOUND` ra unavailable.
- Extension: hẹn giờ tự chạy tiếp (đồng hồ giả), hủy hẹn khi đổi dự án hoặc khi bấm Hủy.
- Chạy thật: người dùng test với gói Claude sau khi merge.

## Để người làm tự quyết

- Câu chữ mô tả 3 ô tick ở M1 và ước lượng token hiển thị.
- Định dạng giờ hiển thị và cách parse "resets …" theo các mẫu CLI đã thấy. Mẫu lạ thì không có `resumeAt`, người dùng bấm tay.
