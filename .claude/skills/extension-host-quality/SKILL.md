---
name: extension-host-quality
description: Áp dụng khi sửa phần chạy trong VS Code của extension AIPSO (apps/extension/src: extension.ts, panels/router, runner/, env/, projects/, update/) hoặc thêm thông điệp webview ↔ extension.
---

# Chất lượng phần extension (host, runner, router)

## Checklist
- [ ] Thông điệp webview ↔ extension khai báo bằng zod trong `packages/contracts/src/extension/messages.ts`; `panels/router.ts` kiểm schema trước khi xử lý, thông điệp lạ thì bỏ qua và ghi log.
- [ ] Hành động ghi file hoặc chạy lệnh (xác nhận M2, duyệt thiết kế, chạy đội Agent) cần Workspace Trust; mở xem kết quả thì không.
- [ ] Việc dài (đội Agent, gọi AI) chạy ở tiến trình con `dist/runner.cjs` (RunnerHost), không chạy trên luồng của editor.
- [ ] Đường dẫn ghi vào dự án qua `safeRel()`: chặn `..`, đường dẫn tuyệt đối, không ghi đè file người dùng.
- [ ] Bí mật (API key) chỉ ở SecretStorage; không ghi vào `.aipso/`, log hay thông báo lỗi.
- [ ] Lệnh ngoài (claude, git, node) chạy được trên Windows, đường dẫn có dấu và khoảng trắng (`C:\Users\NGUYỄN CÔNG TÀI`).
- [ ] Thông báo cho người dùng bằng tiếng Việt, nói rõ bước tiếp theo.
- [ ] Phần gắn với VS Code API giữ mỏng; logic tách ra hàm thuần để test bằng vitest.

## Xác minh
`npm test -w aipso`, `npm run typecheck`, `npm run package:ext` tạo được `apps/extension/dist/aipso.vsix`. Đổi luồng chạy thì thử bằng `npm run dev:ext` + F5 và ghi lại đã thử gì.
