# S2-81 Gói giao diện cho web build ra – kế hoạch (duyệt 18/12/2026)

**Mục tiêu:** web Build Agent làm ra giống mockup M11 và đẹp đều ở mọi đề: bộ component chuẩn, font tiếng Việt đóng gói
sẵn, icon thật, ảnh thật cho dữ liệu mẫu, so ảnh web với mockup sau build.

## Phiên bản (kiểm `npm view … time` ngày 18/12/2026, R-VER: major ≥ 3 tháng)

| Gói | Bản | Major có từ |
|---|---|---|
| lucide-react | 1.94.0 | 03/2026 |
| radix-ui | 1.9.0 | 12/2022 |
| class-variance-authority | 0.7.1 | 01/2022 |
| clsx | 2.1.1 | 07/2023 |
| tailwind-merge | 3.7.3 | 01/2025 |
| sonner (thông báo) | 2.0.8 | 02/2025 |
| @fontsource/<font> | 5.x | 05/2023 |

## Việc

1. **Component kiểu shadcn/ui trong khung** (`frontend/src/components/ui/`): button, input, textarea, select, checkbox,
   card, badge, table, dialog, dropdown-menu, tabs, skeleton, empty-state, toaster (sonner), `lib/cn.ts`. Code chép vào
   khung (cách shadcn), dùng biến CSS của `index.css` nên đổi giao diện M11 là đổi theo. Rules frontend: dùng component này,
   không tự viết nút/ô nhập mới.
2. **Font tiếng Việt đóng gói**: `applyApprovedTheme` thêm `@fontsource/<font>` đúng font đã duyệt (chỉ font trong
   `VI_FONTS`, bản chốt trong pack) vào `package.json` khung và import ở `main.tsx`; không gọi Google Fonts lúc chạy.
3. **Icon**: `lucide-react`; rules ghi "icon từ lucide-react, không vẽ SVG tay".
4. **Ảnh dữ liệu mẫu (bạn chốt: tải về khung)**: lúc build, ảnh trong bộ ảnh taste đã chia cho hướng được tải về
   `frontend/public/images/<entity>/<n>.jpg` (cỡ 1600 px và 600 px, kèm `images/CREDITS.md` ghi tác giả, giấy phép
   Unsplash); seed trỏ tới `/images/...`, web chạy offline. Mockup dùng cùng bộ ảnh đó.
5. **So ảnh sau build (bạn chốt: tùy chọn ở M1, mặc định bật)**: ô "So web với mockup sau build" ở M1; bước tích hợp chụp
   các route có mockup (Edge/Chrome có sẵn, cdp.mjs của taste) ở 1440 và 390, AI so với ảnh mockup và nêu chỗ lệch;
   lệch nặng thì Build sửa một vòng.
6. Golden + chạy thử khung (`npm install && lint && typecheck && build && test` trong `.golden/ecommerce`).
