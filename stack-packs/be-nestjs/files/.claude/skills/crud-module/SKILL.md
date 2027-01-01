---
name: crud-module
description: Tạo hoặc mở rộng một module NestJS theo contract trong docs/API.md (controller, service, DTO, guard, phân trang, lỗi chuẩn). Dùng cho task backend có endpoint CRUD.
---

# Skill: crud-module (NestJS + Prisma)

## Đầu vào
- Mục tương ứng trong `docs/API.md` (endpoint, quyền, body, response, lỗi)
- Model trong `docs/DATABASE.md`

## Các bước
1. **Lập bảng endpoint** từ API.md: method · path · quyền · DTO vào · hình dạng ra · lỗi.
2. **DTO** trong `dto/`: `create-<x>.dto.ts`, `update-<x>.dto.ts` (`PartialType`), `query-<x>.dto.ts` (kế thừa `PaginationQueryDto` của `common/pagination.ts`). Message lỗi field nguyên văn API.md.
3. **Service**
   - Hàm mapper `toResponse(entity)` trả đúng hình dạng API.md (bỏ trường nội bộ).
   - Danh sách: `pageArgs(query)` → `findMany({ where, orderBy, skip, take })` + `count` → trả đúng dạng trong API.md.
   - Không tìm thấy → `NotFoundException('<nguyên văn>')`; trùng unique → bắt lỗi Prisma `P2002` → `ConflictException('<nguyên văn>')`; vi phạm FK Restrict `P2003` → `ConflictException` theo API.md.
   - Thao tác nhiều bảng → `$transaction`.
4. **Controller**: decorator `@Public()` / `@Roles()` đúng cột quyền; path param kiểu mã (`:code`) hoặc số (`ParseIntPipe` cho `:id`).
5. **Module đã có sẵn** ở `src/modules/<module>/<module>.module.ts` và đã đăng ký trong `app.module.ts`: chỉ thêm controller, service vào file module này. Module có vòng đời trạng thái thì dùng hàm `canTransition…` trong `*.lifecycle.ts` trước khi đổi trạng thái.
   Đọc cấu hình (phân trang, JWT, bcrypt) từ `src/config/app-config.ts`, không viết số cứng.
6. **Unit test** service: 1 happy + mỗi lỗi nghiệp vụ.

## Mẫu
```ts
@Controller('admin/products')
@Roles('ADMIN')
export class AdminProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get() list(@Query() q: QueryProductDto) { return this.products.list(q, { includeHidden: true }); }
  @Post() create(@Body() dto: CreateProductDto) { return this.products.create(dto); }
  @Put(':code') update(@Param('code') code: string, @Body() dto: UpdateProductDto) { return this.products.update(code, dto); }
  @Delete(':code') @HttpCode(204) remove(@Param('code') code: string) { return this.products.remove(code); }
}
```

## Tự kiểm trước khi xong
- [ ] Mọi endpoint của mục API.md đã có, đúng method/path
- [ ] Mọi lỗi trong bảng lỗi trả đúng mã + nguyên văn
- [ ] Không response nào chứa trường nội bộ (`passwordHash`, `userId` của người khác…)
- [ ] Chạy lệnh "Kiểm tra" của task

## Lưu ý phiên bản
<!-- VERSION_NOTES -->
