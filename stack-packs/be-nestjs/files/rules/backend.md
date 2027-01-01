# rules/backend.md – NestJS

## Cấu trúc module
- Mỗi module: `<x>.module.ts`, `<x>.controller.ts`, `<x>.service.ts`, `dto/`.
- Controller: chỉ nhận request, gọi service, trả kết quả. **Không** gọi Prisma, **không** chứa nghiệp vụ.
- Service: nghiệp vụ + truy cập dữ liệu qua `PrismaService`.

## DTO và validate
- Mọi body/query có DTO dùng `class-validator`; thông báo lỗi đặt qua `message` đúng nguyên văn API.md.
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: false, transform: true })` → trường lạ (vd `role` khi đăng ký) bị bỏ qua.
- Lỗi validate trả 400 dạng `{ statusCode, message: "Dữ liệu không hợp lệ", errors: { field: "thông báo" } }` (custom `exceptionFactory`).
- **Phân biệt 2 dạng lỗi theo API.md:** lỗi ghi `errors.<field>` → kiểm bằng decorator trong DTO; lỗi ghi dạng `message` (vd "Số lượng phải lớn hơn 0") → DTO chỉ kiểm kiểu (`@IsInt()`), giá trị kiểm trong service và ném `BadRequestException(message)`.

## Response
- Trả đúng hình dạng đối tượng trong API.md; map entity → object trả về trong service (không trả thẳng bản ghi Prisma có `passwordHash`).
- Danh sách có phân trang: DTO kế thừa `PaginationQueryDto`, lấy `skip`/`take` bằng `pageArgs(query)` (`common/pagination.ts`); hình dạng response theo API.md.

## Lỗi
- Dùng `BadRequestException`, `UnauthorizedException`, `ForbiddenException`, `NotFoundException`, `ConflictException` với message nguyên văn.
- Global filter chuẩn hóa format; lỗi không lường trước → 500 `"Lỗi máy chủ"`, không lộ stack/SQL.

## Quyền
- Mặc định mọi route cần JWT (global guard); route công khai đánh dấu `@Public()`.
- Route theo role dùng `@Roles('ADMIN')` + `RolesGuard`.
- Lấy người dùng hiện tại bằng `@CurrentUser()`; truy vấn tài nguyên của khách **luôn lọc theo `userId`** (không tin id từ client).

## Truy vấn
- Chỉ lấy cột và quan hệ cần trả về (`select`); không kéo cả bản ghi rồi lọc trong code.
- Không truy vấn trong vòng lặp (N+1): lấy một lần bằng `include`/`select` lồng nhau hoặc `where: { id: { in: ids } }`.
- Lọc, sắp xếp, phân trang, đếm, cộng tổng làm trong cơ sở dữ liệu (`where`, `orderBy`, `skip`/`take`, `count`, `groupBy`).
- Danh sách sắp mới nhất trước thì `orderBy: { createdAt: 'desc' }` (cột đã có chỉ mục).

## Transaction
- Thao tác thay đổi nhiều bảng dùng `prisma.$transaction(async (tx) => { ... })`: đặt hàng, hủy đơn, đổi trạng thái kèm thanh toán.
- Kiểm tồn kho và trừ kho trong cùng transaction (`update ... where stock >= qty`), không đọc rồi ghi tách rời.

## Cấu hình
- Prefix `/api`; port từ `PORT`; CORS chỉ cho `CORS_ORIGIN`.
- `GET /api/health` → `{ status: "ok" }` (Public).
