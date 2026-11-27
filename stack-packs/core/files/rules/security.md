# rules/security.md – Bảo mật

1. Mật khẩu băm bcrypt (10 rounds); **không bao giờ** trả `password`/`passwordHash` trong response, log hay lỗi.
2. JWT: secret từ env; access 15 phút, refresh 7 ngày, secret refresh riêng; token giả/hết hạn → 401.
3. Kiểm quyền ở **server** cho mọi route ghi; FE ẩn nút chỉ là trải nghiệm, không phải bảo mật.
4. Tài nguyên của khách (giỏ, đơn) luôn truy vấn theo `userId` của token; truy cập tài nguyên người khác trả 404 (không tiết lộ tồn tại).
5. Đăng ký bỏ qua mọi trường ngoài DTO (không cho tự đặt `role`).
6. Lỗi đăng nhập dùng một thông báo chung, không phân biệt sai email hay sai mật khẩu.
7. CORS chỉ `CORS_ORIGIN`; không dùng `*`.
8. Không ghép chuỗi SQL; dùng Prisma hoặc raw tham số hóa.
9. Lỗi 500 không lộ stack trace, câu SQL, đường dẫn file.
10. Không commit `.env`; chỉ `.env.example` với giá trị dev giả.
11. Input hiển thị lại trên UI để React tự escape; không dùng `dangerouslySetInnerHTML`.
