# rules/general.md – Quy tắc chung (luôn áp dụng)

1. **TypeScript strict** ở cả FE và BE; không dùng `any` (dùng `unknown` + thu hẹp kiểu).
2. Tên: biến/hàm `camelCase`, class/component/type `PascalCase`, hằng `UPPER_SNAKE_CASE`, file BE `kebab-case.ts`, component FE `PascalCase.tsx`.
3. Không để code chết, `console.log` gỡ lỗi, TODO; chỉ log có chủ đích qua Logger.
4. Hàm ≤ 40 dòng, file ≤ 300 dòng; dài hơn thì tách.
5. Không lặp logic: thứ dùng ≥ 2 lần đưa vào `common/` (BE) hoặc `lib/`, `components/ui` (FE).
6. Mọi chuỗi hiển thị cho người dùng lấy **nguyên văn** từ `docs/FRONTEND.md` / `docs/API.md`.
7. Không thêm thư viện ngoài `docs/STACK.md`; bắt buộc phải thêm → ghi DECISIONS.md.
8. Biến môi trường chỉ đọc qua 1 chỗ (`config` BE, `import.meta.env` gói trong `lib/env.ts` FE); thiếu biến → báo lỗi rõ khi khởi động.
9. Commit sau mỗi task: `T<số>: <tên task> (<R..>)`.
10. Không sửa: `acceptance/`, `docs/`, `rules/`, `.claude/skills/`, `PROMPT.md`, `PROCESS.md`.
