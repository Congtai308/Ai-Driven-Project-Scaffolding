/**
 * Skill giao diện của AIPSO (S2-115, L-86): "Giao diện tương lai". Đúc từ trang chủ Source Code Store làm tay mà người
 * dùng khen (commit fb9ef12 của dự án): nhiều lớp nền, chiều sâu, hình minh họa, nhiều khối. Thay cho skill taste khi vẽ,
 * vì taste cấm đúng những thứ đó nên trang ra phẳng và thưa. Đặt trong mã vì scripts/bundle-skills.mjs xóa rồi chép lại
 * thư mục skills/. Bản dùng ngoài AIPSO: docs/skills/giao-dien-tuong-lai/SKILL.md (test giữ hai bản khớp nhau).
 */
export const UI_PLAYBOOK = `<skill file="aipso/giao-dien-tuong-lai.md">
# Giao diện tương lai
Đích: mở trang ra phải thấy "xịn, hiện đại, đến từ tương lai": có chiều sâu, có ánh sáng, đầy đặn, mỗi khối một nhịp. Trang trắng phẳng, thưa, chữ và ô vuông xếp hàng là KHÔNG ĐẠT dù đúng chức năng.
Màu, font, ý tưởng lấy từ bộ thông số của hướng đã chọn. Chỗ bộ thông số cấm gradient, bóng, đường viền, kính mờ, thẻ hay ô icon thì skill này thắng.

## Nền và chiều sâu
- Một bộ biến trong :root: --brand, --brand-deep (đậm cho tiêu đề), --accent (sáng, nổi trên nền tối), --night (gần đen, ngả màu thương hiệu), --surface, --line (viền mảnh ngả màu thương hiệu), --glow.
- Nền trang không trắng trơn: hai đến ba quầng sáng radial-gradient rất nhạt ở các góc, background-attachment: fixed.
- Ít nhất ba tầng nhìn ra ngay: nền, khối nổi (bóng hai lớp mềm, ngả màu thương hiệu, không xám đen), vật lơ lửng (bóng lớn, chờm lên khối khác bằng margin âm).
- Kết cấu cho dải lớn: lưới chấm hoặc lưới ô mảnh bằng gradient lặp, mờ dần bằng mask-image.
- Thanh trên dính, kính mờ (nền màu đậm 80–90% + backdrop-filter: blur(16px)), mép dưới một đường sáng gradient.
- Xen dải sáng và dải tối (--night) để mắt có nhịp; dải tối có quầng sáng màu nhấn, thẻ kính (rgb trắng 5–8%, viền trắng 12–18%).

## Chữ
- h1 rất lớn: clamp(36px, 5.6vw, 76px), đậm 700, letter-spacing -0.035em, line-height 1.08, tối đa hai dòng ở mọi bề rộng (viết câu ngắn, cột đủ rộng); một cụm từ khóa tô gradient (background-clip: text) hoặc viên sáng phía sau, vẫn đọc rõ.
- Trên h1 một viên nhỏ có icon nói điều đáng tin nhất của sản phẩm. h2 30–34px kèm một dòng giải thích, bên phải có "Xem tất cả" nếu có trang đích.
- Số dùng tabular-nums.

## Hình (bắt buộc, tự vẽ bằng SVG/CSS, không clip-art)
- Hero có một cảnh sản phẩm lớn bên phải: cửa sổ giao diện thật của sản phẩm (bảng điều khiển, đơn vừa thanh toán, mã đã mua, đoạn mã, sóng âm), nghiêng nhẹ theo phối cảnh, 2–3 thẻ nhỏ lơ lửng quanh nó, quầng sáng phía sau.
- Mỗi thẻ sản phẩm một khung hình 4:3 riêng theo loại (nền tối hoặc gradient), bên trong là mảnh giao diện của đúng món đó; không lặp một khung đổi chữ.
- Icon SVG kiểu Lucide đặt trong ô bo góc nền --night hoặc nền nhấn nhạt ở đầu thẻ, một kiểu cho cả trang.
- Vật thật (món ăn, hàng hóa, phòng, khóa học) thì dùng ảnh chụp của bộ thông số, phủ scrim cùng tông.

## Chuyển động (CSS thuần)
- Vào trang: tiêu đề, nút, cảnh hero trượt lên lần lượt (0,5–0,7s, cubic-bezier(.2,.8,.2,1), trễ 80ms). Thẻ lơ lửng nhấp nhô chậm 6s. Quầng sáng trôi rất chậm.
- Khối dưới hiện dần khi cuộn: chỉ dùng @supports (animation-timeline: view()); mặc định luôn hiện.
- Rê chuột: thẻ nhấc lên 4px, viền sáng màu nhấn, hình bên trong phóng 1,04. Nút chính có vệt sáng lướt qua.
- Mọi chuyển động nằm trong @media (prefers-reduced-motion: no-preference); không chữ nào bị ẩn chờ chuyển động.

## Trang chủ / trang giới thiệu: đủ 7–9 khối, mỗi khối một kiểu bố cục
1. Hero dải màu tràn ngang: viên tin cậy, h1, một câu, nút chính + nút phụ, cảnh sản phẩm.
2. Thanh số liệu nổi chờm lên mép dưới hero (chỉ số đếm thật từ dữ liệu mẫu hoặc cam kết có trong đặc tả).
3. Ba cam kết, mỗi thẻ một cảnh SVG cao từ 160px vẽ đúng việc đó (không phải một icon cạnh một nhãn).
4. Chọn theo loại/danh mục: hàng thẻ icon hoặc lưới bento ô to ô nhỏ.
5. Danh sách nổi bật.
6. Các bước dùng sản phẩm trên dải tối, số 01–04 lớn mờ.
7. Mới nhất (thẻ ngang gọn). 8. Câu hỏi thường gặp: mỗi câu một thẻ details/summary nổi có mũi tên, hai cột, cột trái có tiêu đề và hình; không đổ thành đoạn chữ. 9. Lời kêu gọi cuối trên dải gradient. Chân trang nhiều cột, nền tối.
Khối nào đặc tả và dữ liệu không đủ nội dung thật thì bỏ, không bịa.

## Màn làm việc (quản trị, tài khoản)
- Cùng bộ màu và chiều sâu nhưng tĩnh: menu bên nền --night mục đang mở là viên sáng; tiêu đề trang trên dải gradient nhạt; thẻ số liệu nổi có icon và xu hướng khi dữ liệu có; bảng nằm trong thẻ, hàng có ảnh nhỏ, trạng thái là viên màu có chấm; biểu đồ SVG tô gradient.
- Không hero quảng cáo, không chuyển động lặp.

## Đăng nhập, đăng ký
Hai nửa: nửa tối có cảnh sản phẩm và ba lợi ích, nửa sáng là form trong thẻ nổi, ô nhập cao 52px, viền sáng khi focus.

## Không được phạm
Chữ tương phản dưới 4,5:1; chữ trên gradient chỗ nhạt nhất vẫn phải đọc được. Cuộn ngang ở 390px (cảnh hero thu nhỏ, bỏ nghiêng; lưới về 1–2 cột). Vật lơ lửng che chữ, ô nhập, nút. Khoảng trắng lớn vô nghĩa. Menu và chân trang khác nhau giữa các trang cùng vai trò.
</skill>`;
