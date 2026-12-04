# POC đội Agent thật: từ đề tài đến khung project (S2-05)

Trạng thái: Tech Lead yêu cầu ngày 04/12/2026 (mentor cần POC trong tuần), chọn "đủ luồng + M2 + M4", bám SRS mới nhất chứ không chép nguyên luồng bản web. Bám SRS: UC-04 đến UC-08, UC-15, UC-16, UC-17, UC-23; FR-02, FR-03, FR-04, FR-06, FR-08, FR-12, FR-42, FR-46 đến FR-51, FR-58, FR-63; mục 2.2 (quy tắc phối hợp), 6.3 (cấu trúc `.aipso/`).

## 1. Mục tiêu và ranh giới

- Một lần chạy thật trong extension: M1 "Đề xuất chức năng" → đội Agent phân tích → (M2 xác nhận) → thiết kế → (duyệt thiết kế) → dựng khung vào thư mục dự án, qua cổng G1, G2a, G2, G3 (phần tĩnh).
- Agent nào cũng ghi một artifact có mã băm trong `.aipso/` và tham chiếu bằng mã chuẩn (F, R, NFR, ROLE-, ENT-, BR-, ST-, AC-), nên chạy tiếp được từ checkpoint và sửa tại nguồn bằng phiếu.
- Đây là bản POC chung để demo; người làm từng Agent theo sheet thay phần ruột (prompt, bảng tiêu chí) mà không đổi kiểu dữ liệu và cách cắm vào Agent tổng.

## 2. Các cách đã cân nhắc

| Cách | Được | Mất | Chọn |
|---|---|---|---|
| Chép nguyên luồng bản web (Requirement → Data → Interface → sinh gói) | Nhanh nhất, đã chạy thật | Không theo SRS: không có Spec hỏi thích ứng, Mô hình nghiệp vụ, Tiêu chí chấp nhận, Phản biện, Kiến trúc | Không (Tech Lead bác) |
| Viết mới cả 10 Agent theo SRS | Đúng SRS nhất | Không kịp POC trong tuần; Scaffold may đo theo mục 2.4 là việc cả tuần | Không |
| **Phân tích và kiến trúc viết mới theo SRS; thiết kế module và dựng khung dùng lại Agent dữ liệu, giao diện và bộ sinh khung tất định** | Đúng SRS ở phần trọng tâm (phân tích), demo chạy được tuần này, khung đã kiểm (install, lint, build, test) | Khung chưa may đo theo mẫu kiến trúc (mẫu được chọn và ghi ADR, cấu trúc thư mục vẫn theo bộ khung S1) | **Có** |

## 3. Luồng việc (`packages/core/src/team/agents/`)

| Việc | Agent | Đầu vào | Artifact | Cổng |
|---|---|---|---|---|
| `propose` | Spec (AI) | đề tài, tài liệu (.md/.txt) hoặc bộ tri thức | `spec/proposal.json`: chức năng F01…, lộ trình, tối đa 6 câu hỏi định hướng có đáp án đề xuất | schema |
| `confirm` | Agent tổng | proposal + `input/features.json`, `input/answers.json` | `spec/confirmed.json` | "Có điểm duyệt": chờ M2; "Agent tự quyết": dùng đề xuất |
| `spec` | Spec (AI) | proposal, confirmed | `spec/spec.json`: R01…, vai trò, story, điều kiện, luồng, kết quả, lỗi nguyên văn, ràng buộc, FE/BE/DB; NFR có số đo | schema |
| `domain` | Mô hình nghiệp vụ (AI) | confirmed, spec | `spec/domain.json`: ROLE- (xếp vào guest/customer/staff/admin), ENT- kèm trường, ma trận quyền, BR-, ST- | schema |
| `accept` | Tiêu chí chấp nhận (AI) | spec, domain | `spec/acceptance.json`: AC-Rxx-n thuận, lỗi, biên; luồng màn hình theo vai trò | schema |
| `critic` | Phản biện (code) | confirmed, spec, domain, acceptance | `spec/review.json`: điểm 29148 (đơn nghĩa, đơn nhất, kiểm chứng được, truy vết được, đầy đủ) | **G1** ≥ 85; dưới ngưỡng thì gửi phiếu nghiêm trọng cho Agent sở hữu, tối đa 2 vòng, rồi tạm dừng "tickets" |
| `arch` | Kiến trúc (code) | confirmed, spec, domain, review | `design/architecture.json`: module, phụ thuộc không vòng, điểm 6 mẫu, contractHash, ADR | **G2a** mọi R và ENT thuộc một module |
| `design` | Thiết kế module (AI) | proposal … architecture | `design/modules.json`: dữ liệu, API, trang (Agent dữ liệu và giao diện của bộ khung, nhận thêm mô hình nghiệp vụ, mẫu kiến trúc, luồng màn hình) | **G2** Validator Blueprint 0 lỗi |
| `approve-design` | Agent tổng | design | `design/approval.json` | "Có điểm duyệt": chờ "Duyệt thiết kế" ở M3 |
| `scaffold` | Scaffold (code) | confirmed, design, approval | khung ghi thẳng vào thư mục dự án; `design/scaffold.json` | **G3** Validator gói 0 lỗi; lỗi thì không ghi và gửi phiếu cho Thiết kế |

Chưa có trong POC (người làm theo sheet bổ sung): Agent Trích xuất (Word, PDF), UX/UI và M11, phần AI của Phản biện (FR-52, FR-55), Agent sửa khung, G3 chạy install/lint/build/test, Build. Danh sách từ mơ hồ và thang điểm 29148 là bản đầu, cần đối chiếu người chấm trên mẫu khoảng 30 requirement.

## 4. Agent tổng

- `AwaitUserError(screen, message)`: việc cần người dùng quyết thì tạm dừng với lý do `review` và màn cần mở (`M2`, `M3`), không tính lần thử. Chạy tiếp thì các việc đã xong được bỏ qua theo mã băm, không gọi lại AI.
- Hết vòng sửa mà còn phiếu nghiêm trọng thì không nhận thêm việc (trước đây vẫn chạy tiếp các việc phía sau rồi mới dừng).
- Lần chạy thật đặt `maxAttemptsPerTask = 4` để không làm lại vô hạn; ngân sách token và phút lấy từ `input/run-options.json` (để trống = không giới hạn).

## 5. Extension

- M1 tạo dự án xong thì chạy luôn (UC-04 bước 7). M0 "Đề xuất chức năng", "Chạy tiếp", "Xem lỗi rồi chạy lại" chạy đội Agent thật trên thư mục dự án; "Build đủ chức năng" báo chưa có trong POC.
- M2: bảng chức năng đề xuất (bỏ tick để bỏ, thêm mỗi dòng một chức năng), lộ trình, câu hỏi định hướng có "Dùng hết đề xuất", ô "Khóa stack"; "Xác nhận và chạy tiếp" ghi `input/features.json`, `input/answers.json` (kèm mã băm đề xuất), xóa `spec/confirmed.json` rồi chạy tiếp.
- M3: dừng chờ M2 thì có nút mở M2; dừng chờ duyệt thiết kế thì hiện mẫu kiến trúc, điểm, bảng module và nút "Duyệt thiết kế và dựng khung"; luôn hiện điểm chất lượng requirement khi có.
- M4: số requirement, module, bảng, API, trang, file khung; kết quả Validator; điểm 29148; kiến trúc; "Mở PROMPT.md", "Mở thư mục dự án".
- Khung ghi vào thư mục dự án: không ghi ra ngoài thư mục, không ghi vào `.aipso/` hay `.git/`, không ghi đè file người dùng có sẵn (chỉ cập nhật file AIPSO ghi lần trước, danh sách ở `.aipso/design/scaffold-files.json`).
- `stack-packs/` được chép vào `dist/stack-packs` khi build và đóng gói kèm `.vsix`.

## 6. Kiểm tra

- Test tích hợp `team.test.ts`: dữ liệu SRS dựng ngược từ mẫu ShopVN (41 requirement), AI giả; "Agent tự quyết" ra khung Validator 0 lỗi; "Có điểm duyệt" dừng M2, dừng duyệt thiết kế, duyệt xong mới dựng khung và không gọi lại AI.
- Chạy thật qua `dist/runner.cjs` bằng gói Claude với một đề nhỏ.
