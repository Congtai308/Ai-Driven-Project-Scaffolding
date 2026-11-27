---
name: run-acceptance
description: Chạy bộ test nghiệm thu, đọc báo cáo, khoanh vùng và sửa lỗi trong code (không sửa test). Dùng ở mốc backend, mốc frontend và task nghiệm thu cuối.
---

# Skill: run-acceptance

## Chạy
```bash
npm run acceptance                         # toàn bộ L3–L5
npx playwright test --grep "@R06"          # theo yêu cầu
npx playwright test acceptance/api         # theo cấp
```
`global-setup` tự kiểm checksum và `db:reseed`. Server được Playwright tự bật bằng `npm run dev:all` nếu chưa chạy.

## Xử lý khi fail
1. Liệt kê test fail theo nhóm R.
2. Với từng test: mở `docs/TESTING.md` tìm ID → xem kỳ vọng → mở trace trong `acceptance-report/`.
3. Khoanh vùng theo thứ tự hay gặp:

| Triệu chứng | Kiểm tra |
|---|---|
| Không tìm thấy phần tử | Sai/thiếu `data-testid`, sai route |
| Text không khớp | Thông báo không nguyên văn, sai định dạng tiền |
| Sai mã HTTP | Thiếu guard, sai exception |
| Sai JSON | Mapper response thiếu/thừa trường |
| Dữ liệu sai | Seed lệch DATABASE.md, thiếu transaction |
| Lúc pass lúc fail | Thiếu chờ dữ liệu (dùng `invalidateQueries`), debounce |

4. Sửa **code**, chạy lại đúng test đó, rồi chạy lại cả nhóm.
5. Tối đa 3 vòng/test → ghi `BLOCKED` vào DECISIONS.md.

## Tuyệt đối không
- Sửa bất kỳ file nào trong `acceptance/` hay `playwright.config.ts`.
- Thêm điều kiện đặc biệt trong code chỉ để qua test (vd kiểm tra email `at_`).

## Kết thúc
In bảng: tổng test · pass · fail · danh sách fail còn lại kèm lý do.
