# rules/testing.md – Kiểm thử

## Test nghiệm thu (`acceptance/`) – KHÔNG ĐƯỢC SỬA
- Không sửa, xóa, đổi tên, thêm `skip`/`only`/`fixme`, đổi timeout, đổi `playwright.config.ts` phần liên quan test.
- Test fail nghĩa là **code sai** so với tài liệu → sửa code.
- Tin rằng test sai → ghi DECISIONS.md mục "Test nghi sai", không sửa, làm tiếp.
- Checksum `acceptance/.lock` được kiểm trước mỗi lần chạy; sai → toàn bộ kết quả bị hủy (`TAMPERED`).

## Unit test (L2) – Coding Agent viết
- Jest, đặt tại `backend/test/<module>/*.spec.ts`.
- Tối thiểu theo `docs/TESTING.md#4-unit-test-tối-thiểu`.
- Mock `PrismaService` bằng object giả; không cần DB thật.
- Mỗi test 1 hành vi; tên mô tả hành vi bằng tiếng Việt: `it('trả 400 khi vượt tồn kho')`.

## Thứ tự chạy khi làm task
1. `npm run typecheck`
2. Unit test của module vừa làm
3. Acceptance theo tag của task (`--grep "@R05"`)
4. Mốc lớn và cuối cùng: theo `PROCESS.md`

## Đọc kết quả fail
- Báo cáo: `acceptance-report/` (trace, ảnh chụp khi lỗi).
- So sánh kỳ vọng trong `docs/TESTING.md` với thực tế; kiểm tra lần lượt: testid, route, nguyên văn thông báo, mã HTTP, hình dạng JSON, dữ liệu seed.
