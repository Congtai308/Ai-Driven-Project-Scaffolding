# Yêu cầu bổ sung sau khi xong 4 bước (thiết kế)

> 17/12/2026 · Người dùng duyệt hướng B (đủ cả chức năng mới, bảng, trường, module mới, sửa giao diện) và cách 1 (luồng riêng, không dựng lại khung). Phần cách làm do Claude quyết theo lời người dùng "cứ làm cho chuẩn chỉnh, tối ưu".

## 1. Mục đích

Dự án đã xong (phân tích, kiến trúc, dựng khung, build). Người dùng gõ một yêu cầu bằng lời ("thêm chức năng bình luận có duyệt", "đơn hàng thêm trường ghi chú", "trang chủ đổi bố cục thẻ tin lớn hơn"). AIPSO chỉ làm phần liên quan rồi ra web mới chạy được, không làm lại cả bài, để đỡ tốn token và thời gian.

Hiện tại sửa ở M2 sau khi build: Spec viết lại toàn bộ, kéo cả đội chạy lại, dựng khung đòi xác nhận và ghi đè code đã build; phần build cũ vẫn bị coi là xong (commit còn trong lịch sử) dù code đã bị ghi đè.

## 2. Mục tiêu, không làm, không chấp nhận

**Mục tiêu**
- Một yêu cầu bổ sung (gọi là **CR**, mã `CR-01`, `CR-02`…) đi qua đủ đội Agent nhưng mỗi Agent chỉ làm **phần chênh**: Spec thêm hoặc sửa đúng requirement liên quan, Nghiệp vụ vá đúng mã, Tiêu chí và Phản biện chỉ chạy requirement đổi, Thiết kế vá đúng module, UX/UI chỉ vẽ trang mới hoặc đổi, khung chỉ ghi file chung bị đổi, build chỉ chạy module bị ảnh hưởng.
- Hỗ trợ: chức năng mới, bảng hoặc trường mới, module mới, sửa hành vi chức năng có sẵn, sửa giao diện.
- Kết thúc: G3 và G4 đạt, web chạy, tài liệu khung (REQUIREMENTS, API, DATABASE, FRONTEND, TASKS) khớp code.
- Sau CR, bấm "Chạy tiếp" ở luồng chính thì mọi việc là "đã có, bỏ qua" (không chạy lại cả đội).

**Không làm (lần này)**
- Xóa cả một module đã build (chỉ cho bỏ requirement, code module giữ; ghi rõ ở báo cáo CR).
- Đổi stack, đổi mẫu kiến trúc, đổi tên đề tài (vẫn là "tạo dự án mới").
- Nhiều CR chạy song song: một CR một lúc; gửi thêm khi đang chạy thì xếp hàng.

**Không chấp nhận (dù chạy được vẫn là hỏng)**
- Ghi đè code đã build của module không liên quan.
- Luồng chính chạy lại cả đội sau một CR.
- Dự án cũ (chưa từng có CR) đổi hành vi khi nâng cấp AIPSO.
- Tài liệu khung lệch code sau CR.

## 3. Ràng buộc tìm thấy trong code

- **Checkpoint** (`engine.ts`): việc được bỏ qua khi `meta.inputs` (mã băm đầu vào, `@version`, `@input`) khớp. Ai ghi artifact khác cách engine thì luồng chính coi là lệch và chạy lại.
- **Mã task theo vị trí** (`assemble/modules.ts` `tid(4 + i)`): thêm module vào giữa làm lệch mã các module sau, rối TASKS.md và `progress.json`.
- **Vùng sở hữu** (`runtime/zones.ts`): build module không được sửa file chung (`schema.prisma`, docs/…); có cơ chế "file chung" (`needShared` / `onShared`).
- **Bỏ qua phần build** theo `stillValid` = commit còn là tổ tiên của HEAD.
- **Giao diện M11 áp lúc bắt đầu build** (`applyApprovedTheme` ở `build-preflight`); vẽ lại sau khi build không đến được trang đã build.
- **Dùng lại được**: vá Spec, vá Nghiệp vụ (L-21), chia lô Tiêu chí (L-18), Phản biện chỉ hỏi lại lô có lỗi, `drawPage` sửa trên HTML cũ (M11), G3 bỏ qua cài khi thư viện không đổi (L-22), G4 sau mỗi phần.

## 4. Các cách đã cân nhắc

1. **Luồng CR riêng** (đã chọn): chuỗi việc riêng cho CR, mỗi việc chỉ làm phần chênh; khung vá file chung, không dựng lại; build chỉ module bị ảnh hưởng. Giữ 4 bước hiện tại gần như nguyên vẹn, tốn ít token nhất; nhiều code mới nhất.
2. Thêm "chế độ vá" vào từng Agent hiện có: ít code trùng nhưng sửa lõi cả 4 bước, rủi ro làm hỏng luồng chính cao.
3. Giao thẳng Build Agent sửa code: rẻ nhưng bỏ qua đặc tả, kiểm tra, tài liệu lệch dần.

Người dùng chọn 1 vì ưu tiên không làm hỏng luồng chung và không làm lại cả bài.

## 5. Thiết kế

### 5.1 Nguyên tắc then chốt: CR chạy bằng chính kế hoạch của luồng chính, chỉ thay phần ruột

`changeTasks(mainTasks, cr, prev)` dựng kế hoạch CR từ đúng danh sách việc của `aipsoTasks()`: **giữ nguyên** `id`, `inputs`, `optionalInputs`, `output`, `version`, `userInput`, `gate`; chỉ thay `run` của các việc dùng AI bằng **bản vá** (đọc artifact trước đó + nội dung CR, trả bản đầy đủ đã vá). Engine chạy kế hoạch này như thường, nên artifact được ghi với `meta.inputs` đúng như luồng chính sẽ tính. Sau CR, luồng chính chạy lại thấy mọi đầu vào khớp, bỏ qua hết.

Để `@input` khớp giữa hai luồng: danh sách CR đã áp (`input/changes.json`: id, nội dung, loại) là `userInput` của các việc liên quan **chỉ khi danh sách không rỗng** (dự án chưa có CR giữ nguyên mã băm). Dữ liệu gửi AI của luồng chính cũng mang các CR đã áp (khi không rỗng), để nếu sau này luồng chính phải viết lại đầy đủ (người dùng sửa M2) thì bản viết lại vẫn chứa các CR.

Bản vá nhận "artifact trước đó" do bộ dựng kế hoạch đọc sẵn từ đĩa và truyền vào (không đọc ngoài `ctx` lúc chạy).

### 5.2 Bản vá của từng việc

| Việc | Bản vá |
|---|---|
| `confirm` (code) | Chạy như thường; chức năng mới của CR do code thêm vào `input/features.json` (origin `cr`), câu trả lời giữ nguyên. |
| `spec` (AI) | Lượt "vá theo CR": trả requirement thêm (mã tiếp theo R(n+1)…), requirement sửa (theo mã), mã bỏ, chức năng mới, câu hỏi nếu CR mơ hồ, và **loại CR** (`feature`, `ui`, cả hai). Code ghép, kiểm schema và cổng như lượt thường; ghép hỏng thì hỏi lại một lần, vẫn hỏng thì dừng báo người dùng (không viết lại cả đặc tả). |
| `domain` (AI) | Dùng lại `patchDomain` (L-21) với phản hồi là danh sách requirement đổi. |
| `accept` (AI) | Giữ kịch bản của requirement không đổi; chỉ sinh lô cho requirement thêm hoặc sửa. |
| `quality` (code) | Chạy như thường. |
| `critic` (AI) | Chỉ hỏi lô chứa requirement đổi; lô khác lấy kết quả cũ. |
| `arch` (AI) | Giữ mẫu kiến trúc; module mới thì một lượt nhỏ xếp module vào kiến trúc; không có module mới thì trả bản cũ. |
| `arch-review` | Giữ bản cũ. |
| `design` (AI) | Lượt "vá thiết kế": chỉ thêm hoặc sửa bảng, trường, endpoint, trang của requirement đổi; module mới đặt tên và phụ thuộc. Code ghép, cổng G2 đầy đủ. |
| `approve-design` | Như thường (Có điểm duyệt: dừng M3, màn hiện phần thay đổi). |
| `ui-brief` (code) | Như thường. |
| `ux-direction` | Giữ bản cũ (hướng đã chọn). |
| `approve-ui` | Như thường. |
| `ux-pages` (AI) | Chỉ vẽ trang mới; trang khác giữ. Trang có requirement đổi hoặc CR loại `ui` nêu: **sửa theo khối** (5.3a) khi yêu cầu chỉ chạm một vài thành phần; chỉ khi yêu cầu đổi cả trang (bố cục tổng) mới sửa cả trang trên HTML cũ (`drawPage` với `prior`). |
| `approve-ui-final` | Như thường (Có điểm duyệt: dừng M11). |
| `scaffold` | **Vá khung** (5.3), không dựng lại, không hỏi "Dựng lại khung". |
| `g3` | Như thường (cài thư viện bỏ qua nếu không đổi). |

Việc không có trong bảng (trích xuất, đề xuất, bao phủ, hỏi thêm, skill): giữ nguyên, checkpoint tự bỏ qua vì đầu vào không đổi.

### 5.3a Sửa giao diện theo khối (theo yêu cầu người dùng 17/12)

Người dùng: "thành phần của trang được yêu cầu sửa thì chỉ vẽ lại thành phần đó, không vẽ lại cả trang".

- Mỗi trang mockup chia thành **khối** có mã ổn định `data-part` (header, banner, danh sách thẻ, form, footer…). Trang vẽ mới: prompt bắt AI gắn `data-part` cho các khối cấp đầu trong `<main>` và header, footer. Trang cũ chưa có mã: code tự gắn mã tất định cho các phần tử con cấp đầu (theo thứ tự và thẻ) trước khi sửa, ghi lại vào file.
- Lượt "sửa khối": AI nhận dàn ý trang (mã khối + một dòng mô tả mỗi khối) và **HTML đầy đủ của riêng các khối liên quan**, cùng yêu cầu; trả về `{ parts: [{ id, html }], note }` (chỉ khối cần đổi; có thể thêm khối mới với vị trí "sau khối X"). AI tự chọn khối nào liên quan từ dàn ý; nói rằng phải đổi cả trang thì code chuyển sang sửa cả trang.
- Code thay đúng các khối trong HTML, giữ nguyên phần còn lại byte theo byte; rồi chụp và đo cả trang, chạy cổng như thường; trượt cổng thì lượt sửa khối tiếp theo gửi ảnh và lỗi (tối đa 2 vòng như `drawPage`).
- Token ra chỉ cỡ khối (thường vài trăm đến vài nghìn), không cả trang.
- Lúc build: task CR của module ghi rõ "chỉ đổi thành phần tương ứng khối <mã> của trang <id>", kèm HTML khối mới; không sửa phần khác của trang.

### 5.3 Vá khung (thay dựng khung)

1. Sinh khung theo blueprint cũ (`blueprint.json` hiện có trong khung) và theo blueprint mới, đều trong bộ nhớ (`generatePackage`, tất định).
2. Với mỗi file khác nhau giữa hai bản sinh:
   - File chưa có trong khung (module mới, trang mới): tạo.
   - File trong khung y hệt bản sinh cũ (chưa ai sửa): ghi bản sinh mới.
   - File đã bị sửa (Build Agent viết code, file chung đã sửa qua `needShared`): ghép 3 bên bằng `git merge-file` (gốc = bản sinh cũ, của mình = file hiện tại, của họ = bản sinh mới). Ghép sạch thì ghi; xung đột thì để lại cho phiên "file chung" của CR (5.4) giải.
   - `docs/TASKS.md`: thêm mục CR (5.4), giữ dấu tick; `DECISIONS.md`: giữ nguyên.
3. Không xóa file nào (requirement bị bỏ: ghi vào báo cáo CR).
   Gốc của phép ghép là bản sinh cũ **bằng mẫu hiện tại** (không phải file của lần dựng khung đầu): hai bản sinh dùng cùng mẫu nên phần mẫu AIPSO thay đổi giữa các phiên bản tự triệt tiêu, chỉ còn phần chênh do CR.
4. Ghi `blueprint.json` mới, commit `chore(cr): vá khung CR-01`.

### 5.4 Build của CR

- Mã task ổn định: module có sẵn giữ mã cũ (đọc từ TASKS.md); module mới nhận mã tiếp theo sau mã lớn nhất; mỗi CR thêm task `CR01-S` (file chung) và `CR01-<module>` cho mỗi module bị ảnh hưởng, ghi vào TASKS.md mục "Yêu cầu bổ sung CR-01".
- **Module bị ảnh hưởng** = module có bảng, endpoint, trang thay đổi theo chênh lệch hai blueprint, cộng module sở hữu requirement đổi, cộng module sở hữu trang vẽ lại (CR giao diện).
- Thứ tự: `CR01-S` (vùng: `backend/prisma/**`, seed, router, file còn xung đột ở 5.3; tạo migration, sửa seed; G4) → module mới và module bị ảnh hưởng (lần lượt hoặc song song theo cài đặt như build thường; gói ngữ cảnh ghi rõ "chỉ làm phần CR-01: …", áp giao diện mới nếu trang vẽ lại) → tích hợp CR (e2e, cập nhật HDSD). Mỗi phần G4, commit, tiến độ, chạy tiếp như build thường.
- Phần build cũ không liên quan: không chạy.

### 5.5 Màn hình và luồng người dùng

- Dự án đã xong 4 bước: màn Đội Agent và M4 hiện **"Đã xong 4 bước"** cùng ô **"Yêu cầu bổ sung"** (gõ bằng lời, nút Gửi). M11 sau khi build: "yêu cầu sửa giao diện" thành CR loại `ui`.
- Gửi: ghi `requests/CR-01.json` (nội dung, lúc gửi, trạng thái), chạy CR. M3 hiện tiến trình như lần chạy thường, tiêu đề "Yêu cầu bổ sung CR-01".
- Theo cách chạy: "Có điểm duyệt" dừng ở (a) bản vá Spec (màn M2 ở chế độ CR: requirement thêm, sửa, câu hỏi nếu có), (b) thiết kế M3 (phần thay đổi), (c) giao diện M11 nếu có trang vẽ lại. "Agent tự quyết" chạy một mạch.
- Xong: báo cáo CR ở M4 (requirement thêm, sửa; module build lại; file khung đã vá; token, thời gian) và một dòng ở Story, Dashboard.
- Gửi CR khi đang chạy: xếp hàng, chạy sau khi lần hiện tại dừng.
- Còn CR dở (tạm dừng, lỗi): "Chạy tiếp" chạy tiếp CR đó, không chạy luồng chính. (Quyết định của Claude.)
- **Hủy yêu cầu**: trước khi chạy, CR lưu bản sao `.aipso/` (cơ chế sao lưu sẵn có) và HEAD của khung; nút "Hủy yêu cầu" (khi CR chưa xong hoặc vừa xong) khôi phục `.aipso/` và đưa khung về HEAD đó (giữ lịch sử bằng commit hoàn tác, không reset mất). (Quyết định của Claude.)

### 5.6 Dữ liệu

- `requests/CR-xx.json`: `{ id, text, kind, createdAt, status: queued|running|paused|done|failed, runId, summary }` (zod trong contracts, trường mới `.optional()`).
- `input/changes.json`: danh sách CR đã áp (id, text, kind), là `userInput` của `spec`, `design`, `ux-pages` khi không rỗng (các việc khác nhận thay đổi qua mã băm đầu vào). (Quyết định của Claude.)
- `runs/<id>/run.json` thêm `cr?: 'CR-01'`.

## 6. Tiêu chí xong

- Test cho từng bản vá (đúng phần được gửi AI, ghép đúng, hỏng thì dừng không viết lại cả bài).
- Test vá khung: file chưa sửa thì lấy bản mới, file đã sửa thì ghép 3 bên, xung đột thì đưa cho `CR01-S`, không xóa file, TASKS.md giữ tick.
- Test checkpoint: sau một CR, chạy luồng chính → mọi việc `task.skip`, 0 lời gọi AI.
- Test dự án cũ không có CR: mã băm mọi việc không đổi.
- Test mã task ổn định khi thêm module.
- Chạy giả bằng Agent giả: CR thêm một module có bảng mới đi hết tới G4.
- Test sửa khối: chỉ khối nêu được gửi AI và bị thay; phần còn lại của file giữ nguyên byte; trang cũ không có `data-part` được gắn mã tất định; yêu cầu cả trang chuyển sang sửa cả trang.
- Test hủy yêu cầu: `.aipso/` và khung về đúng trạng thái trước CR.
- Chạy thật một CR trên WEB Tin Tức (bản sao), đo token và thời gian so với chạy lại cả bài.

## 7. Để lại cho người làm

Lời prompt cụ thể của từng lượt vá (theo mẫu L-21), chi tiết giao diện ô "Yêu cầu bổ sung" theo phong cách R3, cách hiển thị phần thay đổi ở M2/M3 chế độ CR, tên trường cụ thể của các schema mới.
