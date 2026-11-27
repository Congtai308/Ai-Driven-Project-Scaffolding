---
name: auth-jwt
description: Cài đặt xác thực JWT access + refresh, phân quyền theo role ở NestJS và luồng đăng nhập/refresh ở React. Dùng cho task auth (T04, T09).
---

# Skill: auth-jwt

## Backend
1. `AuthService`
   - `register`: chuẩn hóa email chữ thường → kiểm trùng (409) → bcrypt hash (10) → tạo user role `CUSTOMER` (bỏ qua `role` từ body) → phát token.
   - `login`: tìm user, `bcrypt.compare`; sai bất kỳ → `UnauthorizedException('Email hoặc mật khẩu không đúng')`.
   - `issueTokens(user)`: access `{ sub, role }` hạn 15m (`JWT_SECRET`); refresh `{ sub }` hạn 7d (`JWT_REFRESH_SECRET`).
   - `refresh(token)`: verify bằng refresh secret; lỗi → 401 `'Phiên đăng nhập hết hạn'`.
2. Guard toàn cục: `JwtAuthGuard` (bỏ qua route `@Public()`) → `RolesGuard` (đọc metadata `@Roles`).
3. `@CurrentUser()` trả `{ id, role }` từ `request.user`.
4. Mapper `toUserResponse` chỉ gồm `id, email, fullName, role`.

## Frontend
1. `lib/api.ts`: interceptor request gắn `Authorization`; interceptor response khi 401 (và chưa retry) → gọi `/auth/refresh` **một lần dùng chung** (khóa promise để nhiều request đồng thời không refresh nhiều lần) → lưu token mới → gửi lại; refresh fail → xóa token, chuyển `/login`.
2. `AuthProvider`: lưu `user` (từ `/auth/me` khi tải lại trang nếu có token), `login`, `logout`, `register`.
3. `RequireAuth`: chưa đăng nhập → `/login?redirect=<path>`.
   `RequireRole`: sai role → `/` + toast-error "Bạn không có quyền truy cập".
4. Sau login: ADMIN → `/admin/products`; khác → `redirect` hoặc `/`.

## Tự kiểm
- [ ] Không response nào có `passwordHash`
- [ ] Gửi `role: "ADMIN"` khi đăng ký vẫn ra CUSTOMER
- [ ] Token giả → 401; CUSTOMER vào API admin → 403
- [ ] `npx playwright test --grep "@R01|@R02|@SEC"`

## Lưu ý phiên bản
<!-- VERSION_NOTES -->
