/**
 * Skill giao diện của AIPSO (S2-115, L-86): "Giao diện tương lai". Đúc từ trang chủ Source Code Store làm tay mà người
 * dùng khen (commit fb9ef12 của dự án): nhiều lớp nền, chiều sâu, hình minh họa, nhiều khối. Thay cho skill taste khi vẽ,
 * vì taste cấm đúng những thứ đó nên trang ra phẳng và thưa. Đặt trong mã vì scripts/bundle-skills.mjs xóa rồi chép lại
 * thư mục skills/. Bản dùng ngoài AIPSO: docs/skills/giao-dien-tuong-lai/SKILL.md (test giữ hai bản khớp nhau).
 */
export const UI_PLAYBOOK = `<skill file="aipso/giao-dien-tuong-lai.md">
# Giao diện tương lai
Skill dùng cho mọi ngành. Trước khi vẽ, suy ra từ đề tài và dữ liệu mẫu: người dùng đến để làm gì, "món" chính là gì (sản phẩm, món ăn, dịch vụ, lịch hẹn, phòng, khóa học, vé, công việc), hành động chính (mua, đặt, đăng ký, tạo), điều họ lo. Mọi ví dụ dưới đây phải đổi theo đề tài: không đưa key, mã giảm giá, bảo hành hay chuyển khoản vào đề không có.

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
- h1 là thứ mạnh nhất trang: 76–84px ở 1440px, khoảng 44px ở 390px, đậm 700, letter-spacing -0.035em, line-height 1.08, tối đa 6 từ và hai dòng ở mọi bề rộng, cột chữ đủ rộng; một cụm từ khóa tô gradient (background-clip: text) hoặc viên sáng phía sau, vẫn đọc rõ.
- Trên h1 một viên nhỏ có icon nói điều đáng tin nhất của sản phẩm. h2 30–34px kèm một dòng giải thích, bên phải có "Xem tất cả" nếu có trang đích.
- Số dùng tabular-nums.

## Hình (bắt buộc, tự vẽ bằng SVG/CSS, không clip-art)
- Hero có một cảnh sản phẩm lớn bên phải: khung cửa sổ trình duyệt (ba chấm, thanh địa chỉ) chứa giao diện thật của sản phẩm vẽ đầy đủ, không để trống, phía sau có một lớp thẻ lệch nhẹ và quầng sáng màu nhấn. Nhãn nổi chỉ một đến hai cái và phải kể bước tiếp theo (việc sắp xảy ra sau hành động chính), không lặp chữ đã có trong cửa sổ, không che chữ.
- Mỗi thẻ sản phẩm một ảnh bìa 16:10 dựng như banner: nền gradient theo loại, hình minh họa lớn của đúng loại món (data-art hoặc ảnh), không in lại tên món đã có ở dưới, nhãn loại và trạng thái ở góc, không đè lên hình; không lặp một khung trắng đổi chữ.
- Dưới ảnh bìa: loại chữ nhỏ in hoa màu nhấn, tên đậm hai dòng, mô tả hai dòng xám, đường ngăn mảnh, giá lớn bên trái (giá cũ gạch ngang chỉ khi dữ liệu có), bên phải nút xem nhanh và nút "Chi tiết" đậm.
- Icon SVG kiểu Lucide đặt trong ô bo góc nền --night hoặc nền nhấn nhạt ở đầu thẻ, một kiểu cho cả trang.
- Vật thật (món ăn, hàng hóa, phòng) mà bộ thông số có ảnh chụp đúng loại thì dùng ảnh, phủ scrim cùng tông; không có ảnh đúng loại thì dùng hình data-art.

## Chuyển động (CSS thuần)
- Vào trang: tiêu đề, nút, cảnh hero trượt lên lần lượt (0,5–0,7s, cubic-bezier(.2,.8,.2,1), trễ 80ms). Thẻ lơ lửng nhấp nhô chậm 6s. Quầng sáng trôi rất chậm.
- Khối dưới hiện dần khi cuộn: chỉ dùng @supports (animation-timeline: view()); mặc định luôn hiện.
- Rê chuột: thẻ nhấc lên 4px, viền sáng màu nhấn, hình bên trong phóng 1,04. Nút chính có vệt sáng lướt qua.
- Mọi chuyển động nằm trong @media (prefers-reduced-motion: no-preference); không chữ nào bị ẩn chờ chuyển động.

## Đầu khối
Nhãn viên nhỏ in hoa giãn chữ màu nhấn, dưới là h2 32–38px đậm, dưới nữa một đến hai dòng giải thích. Xen khối canh giữa và khối canh trái có nút "Xem tất cả".

## Trang chủ / trang giới thiệu: đủ 8–11 khối, mỗi khối một kiểu bố cục
1. Hero dải màu tràn ngang: viên tin cậy, h1, một câu, nút chính + nút phụ, cảnh sản phẩm.
2. Hero nói rõ giá trị của nơi này và lợi ích lớn nhất. Thanh số liệu bốn ô kính ở đáy hero hoặc chờm lên mép dưới (chỉ số đếm thật từ dữ liệu mẫu hoặc cam kết có trong đặc tả); hero chỉ có một tầng chữ nhỏ: nhãn trên, h1, một câu, hai nút (không thêm danh sách tích hay hàng ô loại hàng).
3. Ba cam kết thành một dải quy trình liền mạch có đường nối, mỗi bước kèm một mảnh giao diện thật của đề tài (mã đơn, giờ hẹn, số ngày bảo hành); không làm ba thẻ giống hệt nhau. Khối nằm trọn trong một dải nền, không để ranh giới tối/sáng cắt ngang thẻ.
4. Chọn theo loại, hoặc "vì sao chọn chúng tôi": lưới bento cạnh một cột tiêu đề có nút, hai ba ô nền đậm xen ô sáng để tạo nhịp.
5. Các món nổi bật, rồi ưu đãi, mới nhất, đánh giá khách (khi đặc tả nêu) và hàng cam kết.
6. Bốn bước trên dải tối có lưới mảnh: thẻ kính có icon và số, mũi tên nối giữa các thẻ. Có thể thêm khối hai cột: chữ + nhãn chip + ba dòng tích bên trái, cửa sổ mô phỏng quy trình có tab bên phải.
7. Mới nhất (thẻ ngang gọn). 8. Câu hỏi thường gặp: mỗi câu một thẻ details/summary nổi có mũi tên, hai cột, cột trái có tiêu đề và hình; không đổ thành đoạn chữ. 9. Lời kêu gọi cuối trong thẻ lớn nền tối bo tròn, hai nút và ba dòng tích. Chân trang bốn cột nền tối: logo + mô tả, rồi các cột link.
Khối cần dữ liệu (ưu đãi, món mới, đánh giá khách) BẮT BUỘC vẽ khi đặc tả trang nêu, và KHÔNG vẽ khi đặc tả trang không nêu (web làm ra sẽ không có chức năng đó); khối tĩnh (cam kết, các bước, hỏi đáp) thêm được. Lưới bento lấp kín, không để ô trống.

## Màn làm việc (quản trị, tài khoản)
- Cùng bộ màu và chiều sâu nhưng tĩnh: menu bên nền --night, mục đang mở là viên sáng; h1 36–40px đặt thẳng trên nền trang (không bọc hộp rỗng).
- Một điểm nhìn chính: thẻ số quan trọng nhất rộng gấp đôi, nền --night, số 44–48px màu nhấn kèm đường xu hướng từ dữ liệu; các thẻ còn lại gọn, nền trắng.
- Biểu đồ: cột phẳng bo góc trên 8px tô chuyển sắc, một đường đáy ngay chân cột, số trên đỉnh, hôm nay đậm nhất có nhãn "Hôm nay"; cao khoảng 220px, không cột khối 3D giả.
- Bố cục 1440×900: biểu đồ khoảng 2/3 cạnh khối việc cần xử lý 1/3 (ô gấp nhất nổi nhất, hai ô kia trắng có viền và màu trạng thái riêng); ngay màn đầu thấy ít nhất 3 dòng của bảng chính.
- Bảng nằm trong thẻ, hàng có ảnh nhỏ, trạng thái là viên màu có chấm.
- Ở 390px thẻ số cao khoảng 96px, icon cùng hàng hoặc trên nhãn, nhãn không bị bóp xuống 3 dòng, các số thẳng hàng.
- Không hero quảng cáo, không chuyển động lặp.

## Thanh trên khu khách (mọi trang cùng một khung)
Luôn hai tầng trở lên, kể cả đề ít chức năng; một thanh mỏng có logo và hai link là KHÔNG ĐẠT.
- Tầng 1, dải tiện ích mảnh nền đậm: hai đến bốn cam kết, giờ làm việc, hotline hoặc link tra cứu có thật trong đặc tả.
- Tầng 2, thanh chính nền màu thương hiệu: logo chữ kèm biểu tượng, nút "Danh mục" (đề có loại, dịch vụ hay chuyên mục), ô tìm nhanh MÀU TRẮNG rộng ở giữa (chỉ khi đặc tả có tìm kiếm), các nút dạng viên có icon và chữ (giỏ hoặc lịch của tôi có số, thông báo, tài khoản), nút hành động chính của đề nổi màu nhấn.
- Tầng 3 (khi đề đủ lớn): menu chuyên mục mảnh. Dính khi cuộn; ở 390px còn logo, nút chính hoặc ô tìm, và nút menu.
Chức năng đặc tả không có thì không vẽ nút.

## Màn đầu trang chủ kiểu sàn (đề bán hàng, đặt chỗ, dịch vụ, nội dung)
Dùng khi có từ bốn loại món trở lên: ba cột, trái là danh mục có icon, giữa là banner chính (thêm dải bốn lợi ích ngay dưới), phải là thẻ chào mừng (đăng nhập, đăng ký hoặc việc của tôi). Ngay dưới là ba thẻ khuyến mãi hoặc lối tắt, mỗi thẻ một màu, có nhãn, tên, một câu. Khối món nổi bật có thể thêm tab ở mép trên. Đề ít loại (một đến ba) thì bỏ cột trái, banner rộng cạnh thẻ việc chính; không bịa danh mục để lấp chỗ.

## Thẻ sản phẩm (dùng chung mọi trang)
Ảnh bìa, nhãn loại, tên hai dòng, rồi các thông tin người xem cần để chọn mà dữ liệu có (đánh giá sao + số lượt, đã bán hoặc đã đặt, thời lượng, sức chứa, bảo hành, còn hay hết), giá hoặc trạng thái thật lớn, nút hành động chính của đề tài và xem chi tiết. Giá gạch và nhãn giảm giá chỉ khi dữ liệu có giá gốc. Thẻ hết hàng mờ ảnh, nút đổi thành "Hết hàng". Trường nào dữ liệu không có thì không hiện.

## Danh mục
Mỗi ô: icon hoặc hình riêng, tên, một câu mô tả, số sản phẩm đếm từ dữ liệu mẫu (khớp với danh sách). Một ô lớn làm điểm nhìn.

## Ưu đãi và độ tin cậy (trang chủ, trang chi tiết)
Dải ưu đãi có mã, mức giảm, hạn, nút sao chép (chỉ khi đặc tả có). Khối đánh giá khách: ba thẻ có sao, lời, tên rút gọn, món đã dùng, lấy từ dữ liệu đánh giá. Hàng ba đến bốn cam kết trả lời đúng điều người dùng lo ở đề tài này, mỗi cái một câu đúng với đặc tả.

## Trang danh sách, tìm và lọc
Đầu trang dải màu có h1 và ô tìm lớn; dưới là hàng chip danh mục kèm số lượng. Cột lọc trái trong thẻ dính (danh mục, loại, khoảng giá có nút chọn nhanh, còn hàng, nút xóa lọc); bên phải là số kết quả, sắp xếp, chip các bộ lọc đang bật bỏ được từng cái, lưới 3 cột, phân trang. Trạng thái trống có hình và nút xóa lọc. Ở 390px cột lọc thành nút "Bộ lọc" mở tấm trượt.

## Trang chi tiết
Đường dẫn; hai cột: ảnh bìa lớn và ảnh nhỏ bên trái, bên phải tên, sao, đã bán, chọn gói, cỡ hoặc khung giờ dạng thẻ bấm được, số lượng, giá tổng, nút hành động chính và phụ của đề tài, hàng cam kết. Dưới là tab mô tả, hướng dẫn, chính sách, đánh giá có biểu đồ sao; rồi sản phẩm liên quan. Ở 390px có thanh hành động dính đáy.

## Giỏ hàng, thanh toán
Thanh bước 1–2–3 ở đầu. Danh sách món trong thẻ bên trái, tóm tắt đơn dính bên phải (mã giảm giá, tiền giảm, tổng, nút chính lớn, dòng an toàn). Trang thanh toán: mã QR lớn, số tiền và nội dung có nút sao chép, đồng hồ hạn, trạng thái đang chờ.

## Khu tài khoản (đơn hàng, đã mua, thông báo, hỗ trợ, hồ sơ)
Menu tài khoản bên trái có icon, đầu trang có vài số tóm tắt. Đơn là thẻ có mã, ngày, món, tổng, viên trạng thái, thanh tiến trình; thứ đã mua hoặc đã đặt có thông tin nhận (key che, vé, mã lịch hẹn) và nút hỗ trợ. Hỗ trợ là khung hội thoại. Trạng thái trống có hình và nút hành động.

## Đăng nhập, đăng ký
Hai nửa: nửa tối có cảnh sản phẩm và ba lợi ích, nửa sáng là form trong thẻ nổi, ô nhập cao 52px, viền sáng khi focus, hiện/ẩn mật khẩu, lỗi ngay dưới ô.

## Trang quản trị dạng danh sách và form
Đầu trang h1 và nút thêm mới; hàng thẻ số tóm tắt của đúng danh sách; thanh tìm, chip lọc; bảng trong thẻ có ảnh nhỏ, trạng thái màu, nút thao tác, phân trang. Form chia thẻ theo nhóm, cột phải xem trước, thanh Lưu dính.

## Chân trang
Nền tối, bốn đến năm cột: logo + mô tả + liên hệ, dịch vụ chính, chính sách, tài khoản, liên hệ và giờ làm việc; hàng cuối bản quyền. Chỉ link route đã có; mục chưa có trang thì viết thành chữ.

## Tương tác
Nút và thẻ có hover, active, focus rõ; thêm vào giỏ làm số giỏ nảy và hiện thông báo; sao chép đổi chữ "Đã chép"; đang tải có khung xám.

## Ba bề rộng
390px một cột; 768px hai cột, lọc và menu gập; 1440px đủ cột. Không cuộn ngang ở bề rộng nào.

## Điện thoại 390px
Thanh trên giữ biểu tượng logo và tách rõ khỏi hero. Nút phụ ở hero là link chữ. Cảnh sản phẩm nằm ngay dưới câu phụ và hiện được phần chính trên thanh nút dính đáy.

## Tự chấm trước khi trả (lỗi thật người chấm đã trừ điểm)
- Mỗi ý chỉ nói một lần: không để hero, danh sách tích và khối cam kết lặp nhau.
- Mọi vật nổi đều gắn với sản phẩm và thêm thông tin; không khối, vòng, hạt trang trí rơi vãi.
- Không hàng thẻ nào giống hệt nhau mà thiếu một thẻ làm điểm nhìn.
- Mỗi requirement có phần tử gắn data-req; mỗi màn có đúng một h1.
- Chữ không bao giờ opacity: 0 ngoài @media (prefers-reduced-motion: no-preference).

## Không được phạm
Chữ tương phản dưới 4,5:1; chữ trên gradient chỗ nhạt nhất vẫn phải đọc được. Cuộn ngang ở 390px (cảnh hero thu nhỏ, bỏ nghiêng; lưới về 1–2 cột). Vật lơ lửng che chữ, ô nhập, nút. Khoảng trắng lớn vô nghĩa. Menu và chân trang khác nhau giữa các trang cùng vai trò.
</skill>`;

/** Chế độ 3D (S2-116): chỉ gửi khi người dùng tick "Hiệu ứng 3D" ở M1. CSS 3D thuần, không thư viện, để Build làm lại được. */
export const UI_3D = `<skill file="aipso/giao-dien-3d.md">
# Chế độ 3D (người dùng đã bật)
Đích: nhìn ra ngay có chiều sâu thật, vật thể nổi khối, phản ứng theo chuột. Dùng CSS 3D và một đoạn JS nhỏ; không thư viện ngoài, không ảnh tải từ mạng.

## Trang giới thiệu
- Hero là một sân khấu: perspective: 1400px; bên trong transform-style: preserve-3d. Cửa sổ có chữ chỉ quay rất nhẹ (rotateY -5deg, rotateX 2deg) để chữ không nhòe; chiều sâu lấy từ hai lớp thẻ xếp lệch phía sau và bóng đổ, các lớp ở translateZ khác nhau.
- Theo chuột: pointermove trên hero đặt biến --rx --ry (thêm tối đa 4deg), transform đọc biến, transition 0,2s; rời chuột thì về góc gốc.
- Chiều sâu đến từ chính sản phẩm: thẻ đơn, vé, hóa đơn, lịch hẹn có độ dày, xếp lớp ở độ sâu khác nhau, bóng đổ xuống sàn. Không thêm khối lập phương, vòng quỹ đạo hay vật không liên quan sản phẩm.
- Sàn lưới phối cảnh ở đáy hero (rotateX(62deg), lưới mảnh mờ dần).
- Thẻ sản phẩm và thẻ danh mục nghiêng theo vị trí chuột (tối đa 10deg), ảnh bìa translateZ(36px), vệt phản quang chạy theo.
- Các bước và cam kết: icon là khối đẳng cự; rê chuột thì thẻ lật nhẹ về phía người xem.

## Màn làm việc
3D tiết chế: thẻ số chính và thẻ biểu đồ nghiêng nhẹ theo chuột, lớp số liệu nổi ở translateZ. Biểu đồ, bảng, form, menu giữ phẳng. Không khối trang trí, không sàn lưới, không vật xoay lặp.

## Giữ dùng được
Chữ, nút, ô nhập không bị nghiêng khi người ta đang đọc hay bấm. Vật 3D không đè lên chữ hay nút. Dưới 720px: bỏ nghiêng và vật phụ, giữ cửa sổ phẳng. Mọi chuyển động và theo chuột nằm trong @media (prefers-reduced-motion: no-preference) và matchMedia tương ứng trong JS. Không để nội dung phụ thuộc JS mới hiện.
</skill>`;

/** Chỉ gửi ở bước vẽ trang mới: bước này code mới chèn CSS dựng sẵn (ui-kit.ts). */
export const UI_KIT_GUIDE = `## Bộ class dựng sẵn (đã có CSS, KHÔNG viết lại)
Trang được chèn sẵn CSS cho: k-wrap (khung giữa trang, mọi khối dùng nó); k-util (dải tiện ích, bên trong một k-wrap); k-top is-rich (thanh chính màu thương hiệu, ô tìm trắng), k-top, k-top-row, k-search, k-nav, k-actions, k-cat (nút Danh mục), k-pill (nút viên, <b> là số đếm, chữ đặt trong <span>); k-home (ba cột màn đầu: k-side danh mục, k-stage gồm k-hero is-dark và k-facts, thẻ thứ ba là k-box); k-promos, k-promo (ba thẻ khuyến mãi: small, strong, span); k-tabs (nút tab, is-on là tab đang chọn), k-deal (khối nền thương hiệu chứa k-grid thẻ sản phẩm); k-btn, is-main, is-dark; k-hero (thêm is-dark khi nền đậm), k-h1 (em là chữ nhấn); k-sec (is-soft, is-dark), k-sec-head; k-grid (cols-2, cols-3); k-box; k-card, k-cover, k-badge (is-right), k-body, k-name, k-meta, k-stars, k-price (thẻ sản phẩm); k-strip (dải cam kết 4 ô); k-coupon; k-foot. Dùng đúng các class này, chỉ viết CSS riêng cho phần đặc trưng (hero, hình bìa, khối riêng). Màu thương hiệu đặt trên body: --k-dark, --k-brand, --k-accent, --k-soft, --k-ink. Hình bìa có sẵn: viết <div class="k-cover" data-art="TÊN"> (bên trong chỉ đặt k-badge), code tự vẽ hình theo màu thương hiệu; KHÔNG tự vẽ hình bìa. TÊN chọn đúng loại món: key (bản quyền), code (mã nguồn), api, account (tài khoản), file, tool, food (món ăn), drink, fashion, device (máy, điện thoại), course (khóa học), book, calendar (lịch hẹn, đặt chỗ), house (phòng, nhà), health (khám, chăm sóc), ticket (vé, sự kiện), vehicle, box (khác). Ô danh mục dùng <span class="k-art" data-art="TÊN"></span> rộng 90–120px. Mỗi loại món một tên khác nhau. Thẻ dịch vụ, món, danh mục phải có data-art hoặc ảnh đúng loại, không lặp một icon. Đổi nền của khối dựng sẵn (k-top, k-foot, is-dark) thì đổi luôn color. Ảnh chụp chỉ dùng khi đúng nội dung khối; ảnh phong cảnh, đường sá không liên quan thì bỏ. Trang chủ đánh dấu khối bằng data-block="coupons", data-block="reviews", data-block="steps".`;
