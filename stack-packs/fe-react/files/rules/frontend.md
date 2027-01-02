# rules/frontend.md – React

## Tổ chức
- Mỗi nghiệp vụ trong `src/features/<x>/`: `api.ts` (hàm gọi API + hook TanStack Query), các `*Page.tsx`, `schemas.ts` (zod).
- Component dùng chung chỉ trong `src/components/ui` và `src/components/layout`; trang không tự định nghĩa lại Button/Input…

## Build
- `vite.config.ts` bắt buộc `resolve: { dedupe: ['react', 'react-dom'] }` – tránh 2 bản React trong monorepo (lỗi "Invalid hook call").
- Trang import bằng `lazy()` trong `router.tsx` (bọc `Suspense` ở layout) – bundle chính < 300 kB.
- Mọi layout kiểm ở 360px không tràn ngang (`min-w-0`, `truncate`, `flex-wrap`).

## Dữ liệu
- Mọi request qua `lib/api.ts` (axios instance, base `VITE_API_URL`, interceptor gắn token và refresh 1 lần khi 401).
- Dữ liệu server dùng TanStack Query; query key: `['products', params]`, `['product', code]`, `['cart']`, `['orders', params]`, `['order', id]`, `['admin', 'products', params]`, `['admin', 'orders', params]`.
- Sau mutation: `invalidateQueries` đúng key (thêm giỏ → `['cart']`; đặt hàng → `['cart']`, `['orders']`).
- Không lưu dữ liệu server vào state cục bộ để đồng bộ tay.
- Dữ liệu được nhớ 15 giây (`lib/query.ts`): đăng nhập, đăng xuất hoặc đổi tài khoản thì gọi `queryClient.clear()` để không hiện dữ liệu của người trước.

## Form
- react-hook-form + zod; thông báo zod trùng nguyên văn FRONTEND.md.
- Lỗi field từ server (`errors`) map vào `setError` của đúng field.
- Nút submit disabled khi đang gửi.

## Hợp đồng với test
- **Bắt buộc gắn `data-testid` đúng tên** cho mọi phần tử liệt kê trong FRONTEND.md; danh sách lặp gắn testid trên từng dòng/thẻ và kèm `data-code` / `data-id` khi được yêu cầu.
- Route đúng bảng route; query string đồng bộ với bộ lọc.
- Text hiển thị (nhãn trạng thái, thông báo, EmptyState) đúng nguyên văn.

## Giao diện
- Làm giống trang mẫu đã duyệt (`docs/mockups/`, Bộ nhận diện `docs/mockups/bo-nhan-dien.html` + `shared.css`).
- **Dùng component có sẵn trong `src/components/ui/`**: `Button` (primary/secondary/ghost/danger/link), `Input`, `Textarea`, `Select`, `Checkbox`, `Label`, `Field` (nhãn + lỗi), `Card`, `Badge` (tone theo trạng thái), `Table`, `Dialog`, `Tabs`, `DropdownMenu`, `Skeleton`, `EmptyState`, `Toaster`/`toast`. Thiếu biến thể thì thêm vào component đó, không viết nút/ô nhập mới trong trang.
- Icon từ `lucide-react` (`import { Search } from 'lucide-react'`), không vẽ SVG tay, không đặt icon trong ô màu.
- Thông báo thành công/lỗi bằng `toast.success(...)` / `toast.error(...)` (đã gắn `<Toaster />` ở `main.tsx`).
- Ảnh: dùng ảnh đã tải sẵn ở `public/images/` (`/images/...`, bảng đổi link trong `public/images/README.md`); khung ảnh giữ tỉ lệ (`aspect-ratio`, `object-fit: cover`), có `alt`; trường ảnh trong dữ liệu mẫu trỏ tới `/images/...`.
- Font đã đóng gói sẵn (`src/styles/fonts.ts`, `@fontsource`), không link Google Fonts. AIPSO đổi gói font theo giao diện duyệt và tự cài trước khi build.
- Chỉ dùng token DESIGN.md (class Tailwind ánh xạ từ CSS variables: `bg-primary`, `text-on-primary`, `bg-surface`, `border-border`, `text-muted`, `rounded-control`, `rounded-card`); không viết mã màu trực tiếp.
- Mỗi trang có đủ 4 trạng thái: Skeleton · EmptyState · lỗi (toast-error + "Thử lại") · dữ liệu.
- Tiền và ngày chỉ hiển thị qua `formatVND`, `formatDate`.
- Responsive theo breakpoint DESIGN.md; kiểm tra ở 360px không tràn ngang.
- SEO: mỗi trang có đúng một `<h1>`; mọi `<img>` có `alt` mô tả (ảnh trang trí để `alt=""`). Tiêu đề, mô tả trang do `src/lib/seo.ts` đặt, không tự đặt `document.title`.

## Dễ dùng cho mọi người
- Mỗi ô nhập có `Label` gắn đúng ô; lỗi hiện dưới ô và được trình đọc màn hình đọc (`Field` lo sẵn).
- Bấm được thì là `<button>` hoặc `<a>`, không gắn `onClick` lên `div`; nút chỉ có icon phải có `aria-label`.
- Dùng được bằng bàn phím: thấy rõ viền focus, hộp thoại đóng bằng Esc (`Dialog` lo sẵn).
- Không chỉ dùng màu để báo trạng thái: kèm chữ hoặc icon.
