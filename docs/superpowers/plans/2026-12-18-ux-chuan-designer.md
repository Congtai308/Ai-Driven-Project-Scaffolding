# S2-80 Giao diện chuẩn designer (Agent UX/UI) – kế hoạch

Duyệt: 18/12/2026, theo đề xuất trong phiên (sau khi xem ảnh mockup Web Tin Tức).

**Mục tiêu:** mockup đẹp như designer làm, đúng loại sản phẩm, đủ mọi trang, các trang đồng bộ một bộ nhận diện.

**Nguyên nhân gốc đã kiểm (L-31):**
1. Code gán cứng `kind: 'app'` cho mọi trang. Chế độ trang web của taste (thư viện 202 site, hero, các khối trang, ảnh theo ngành, layout/type/colour/imagery/copy/motion) chưa bao giờ được dùng, dù tài liệu thiết kế 04/12 đã tính.
2. `drawKind()` không nhận ra tin tức, học tập, đặt lịch… nên rơi về `smb-admin`.
3. `recommend()` của ui-ux-pro-max bỏ qua loại hệ thống, nên mọi đề cùng phong cách nhận cùng bảng màu.
4. Chỉ vẽ 6 trang (`MAX_PAGES`, `UiBrief.pages.max(6)`), bỏ trang chủ `/` và trang đăng nhập.
5. Quy tắc 2 (hình nào cũng SVG tự vẽ) ra clip-art; quy tắc 4 (yếu tố riêng) khiến AI bịa bộ đếm, lưới trang trí.
6. Vòng tự sửa chỉ chạy khi trượt cổng kỹ thuật; không có bước chấm thẩm mỹ.

## Việc

| # | Việc | File |
|---|---|---|
| 1 | `productProfile(text)`: nhận loại sản phẩm từ tên đề, loại hệ thống, tên trang → ngành taste (`--sector`), các tone hợp, loại màn ứng dụng (`--kind`), từ khóa ui-ux-pro-max. `toneFor(profile, uiStyle)`: phong cách M1 chỉ dùng khi hợp với ngành. `drawKind` giữ làm vỏ. | `ux/profile.ts` |
| 2 | `recommend()` nhận từ khóa theo loại sản phẩm | `agents/ux.ts` |
| 3 | `UiBrief.pages`: bỏ trần 6, thêm `kind: 'page' \| 'app'` (mặc định `app` cho dữ liệu cũ). `pagesFromDesign`: vẽ mọi trang có requirement, gồm `/` và trang đăng nhập; trang quản trị/nhân viên là `app`, còn lại `page`; trang đại diện là trang chủ nếu có | contracts, `ux-brief.ts` |
| 4 | `deal()`: đề có trang `page` thì chia hướng bằng `draw.mjs --sector --tone` (chế độ trang web), lấy thêm bộ màn ứng dụng `--app --keep palette,type` cho trang quản trị; token màu và font lấy từ `direction.json` của hướng | `agents/ux.ts` |
| 5 | Prompt theo kiểu trang: `page` nạp `layout`, `type`, `colour`, `imagery`, `copy`, `motion`; `app` giữ `app-screens`. Sửa quy tắc 2 (ảnh nội dung là khung ảnh đúng tỉ lệ hoặc ảnh trong bộ ảnh đã chia; icon theo quy cách Lucide), quy tắc 4 (cấm bịa số, lưới trang trí), thêm quy tắc trạng thái (trống, lỗi, đang tải) và `shared.css`. Tăng phiên bản prompt | `ux/prompts.ts` |
| 6 | Bộ nhận diện: sau khi chọn hướng, vẽ `style-guide.html` (màu, thang chữ, nút, ô nhập, thẻ, bảng, badge, thanh trên, chân trang, logo chữ SVG) từ trang đại diện; code tách `shared.css`, `logo.svg`. Mọi trang sau link `shared.css`, chỉ viết phần riêng (ngắn hơn, đồng bộ). Cổng: trang phải link `shared.css` | `agents/ux.ts`, `ux-gates.ts` |
| 7 | Chấm thẩm mỹ: trang qua cổng kỹ thuật thì AI xem ảnh 1440 + 390 chấm theo `critique.md` + `tells.md` (0–10); dưới 7 thì sửa một vòng theo các lỗi nêu | `agents/ux.ts` |
| 8 | Prototype bấm được: chèn script nhỏ nối link route sang file mockup tương ứng | `agents/ux.ts` |
| 9 | Build: chép `shared.css`, `logo.svg` cùng mockup vào `docs/mockups/` | `runtime/build-context.ts` |
| 10 | M11: tab "Bộ nhận diện" đứng đầu (là một trang trong `ui.json`); bỏ câu "tối đa 6 trang" | extension |
| 11 | Nhật ký L-31, hồ sơ Agent, `agents:doc` | docs |

**Quyết định:** màu và font chốt theo bộ taste chia (thư viện nghiên cứu, khớp với hướng); ui-ux-pro-max cấp quy tắc UX và gợi ý theo loại sản phẩm, và là nguồn màu khi đề chỉ có màn ứng dụng. Trộn hai bảng màu sẽ phá hướng.

**Dự án cũ:** `ux-brief` không đổi phiên bản nên không chạy lại; các việc UX tăng phiên bản nhưng đã có kết quả được dùng ở bước sau thì giữ (L-15). Bấm Chạy tiếp không vẽ lại.

**Kiểm tra:** test từng phần (mock AI, draw.mjs thật), `npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage && npm run golden`.

**Để S2-81:** shadcn/ui, `@fontsource`, `lucide-react`, bộ ảnh mẫu CC0 cho seed, so ảnh sau build.
