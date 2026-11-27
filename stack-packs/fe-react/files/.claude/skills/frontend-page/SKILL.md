---
name: frontend-page
description: Tạo một trang React theo docs/FRONTEND.md và docs/DESIGN.md – route, quyền, data-testid, 4 trạng thái, form, gọi API qua TanStack Query. Dùng cho mọi task frontend.
---

# Skill: frontend-page (React + TanStack Query + Tailwind)

## Đầu vào
- Mục của trang trong `docs/FRONTEND.md` (route, quyền, testid, thông báo)
- Wireframe trong `docs/DESIGN.md#4-wireframe-dạng-chữ`
- Endpoint liên quan trong `docs/API.md`

## Các bước
1. **Checklist testid**: chép toàn bộ testid của trang thành danh sách, đánh dấu khi đã gắn.
2. **API hook** trong `features/<x>/api.ts`: `useXxxQuery`, `useXxxMutation` với query key theo `rules/frontend.md`; mutation `onSuccess` invalidate đúng key; `onError` hiển thị `toast-error` với `error.response.data.message`.
3. **Route**: khai báo trong `App.tsx`, bọc `RequireAuth` / `RequireRole` theo cột quyền.
4. **Bố cục** theo wireframe, chỉ dùng component `ui/` và token.
5. **4 trạng thái**: `isLoading` → Skeleton · dữ liệu rỗng → EmptyState (nguyên văn) · `isError` → toast + nút "Thử lại" (`refetch`) · có dữ liệu.
6. **Form** (nếu có): schema zod nguyên văn thông báo; `setError` cho lỗi field từ server; disabled khi `isPending`.
7. **Điều hướng sau thao tác** đúng FRONTEND.md; toast-success nguyên văn.
8. **Responsive** kiểm 360px / 768px / 1280px.

## Mẫu
```tsx
export function CartPage() {
  const { data, isLoading, isError, refetch } = useCartQuery();
  if (isLoading) return <CartSkeleton />;
  if (isError) return <ErrorState onRetry={refetch} />;
  if (!data.items.length)
    return <EmptyState data-testid="empty-state" title="Giỏ hàng trống"
             action={<Button data-testid="empty-state-action" asChild><Link to="/">Tiếp tục mua sắm</Link></Button>} />;
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <ul className="lg:col-span-2">{data.items.map(i => <CartItemRow key={i.id} item={i} />)}</ul>
      <CartSummary subtotal={data.subtotal} />
    </div>
  );
}
```

## Tự kiểm trước khi xong
- [ ] Checklist testid đủ 100%
- [ ] Mọi text khớp nguyên văn FRONTEND.md
- [ ] Đủ 4 trạng thái
- [ ] Không có mã màu/cỡ chữ ngoài token
- [ ] Chạy lệnh "Kiểm tra" của task

## Lưu ý phiên bản
<!-- VERSION_NOTES -->
