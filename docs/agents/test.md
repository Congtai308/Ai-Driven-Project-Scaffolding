# Agent Test (`test`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Viết bộ test nghiệm thu (Definition of Done) từ đặc tả TRƯỚC khi có code: API, giao diện, bảo mật; Build Agent phải làm test đạt và không được sửa test. Công tắc ở M1, mặc định tắt: tắt thì không sinh và không chạy test nghiệm thu; dự án tạo trước S2-136 vẫn tự bật khi build.

## Chạy bằng

LLM (model chọn riêng)

## Đọc

`design`, `spec`, `domain`, `acceptance`

## Ghi (chỉ Agent này được ghi)

`tests`, `testFiles`

## Luồng xử lý

1. Chia requirement thành lô 4 cái + một lô bảo mật (SEC), các lô chạy song song; mỗi lô chỉ nhận endpoint, trang, testid, seed liên quan và kịch bản Given/When/Then của Agent Tiêu chí chấp nhận.
2. AI viết test bằng DSL bước (request, login, goto, fill, click, expect…): mỗi requirement ít nhất một luồng đúng, một luồng lỗi; số kỳ vọng tính từ seed.
3. Code kiểm bằng Validator: endpoint, testid, route có thật trong thiết kế; id không trùng, đúng scope; đủ luồng đúng/lỗi. Lô lỗi làm lại kèm danh sách lỗi; test vẫn sai sau 2 vòng thì bỏ (ghi lý do), không để test sai chắc chắn trượt vào khung.
4. Code biên dịch test ra Playwright trong khung (acceptance/, playwright.config.ts, docs/TESTING.md) và khóa checksum acceptance/.lock.
5. Lúc build: G4 mỗi module chạy test của module đó, G4 tích hợp chạy toàn bộ; trượt thì Build sửa đúng phiên. Hết vòng mà còn trượt: Agent Test xét lại từng test trượt với đặc tả; test sai thì sửa test, khóa lại checksum, Build chạy tiếp; test đúng thì dừng báo người dùng.

## Cổng kiểm

- Validator 0 lỗi phần test (test-khớp-api, test-khớp-ui, đặt-tên, phủ-yêu-cầu).
- Lúc build: test nghiệm thu đạt hết mới xong phần build.

## Khi trượt

- Cổng trượt thì Agent tổng giao làm lại theo nấc mạnh dần: tự sửa theo lỗi cổng (2 vòng), phân tích nguyên nhân gốc, model mạnh hơn, chia nhỏ việc (FR-43).
- Test trượt lúc build sau khi xét lại vẫn đúng đặc tả: dừng ở cả hai cách chạy, báo id test và lỗi.

## Phiếu

- Không mở phiếu: test sai đặc tả do chính Agent Test sửa khi xét lại.

## Song song

Các lô chạy song song; song song với dựng khung khi bật ở M1.

## Mục SRS


