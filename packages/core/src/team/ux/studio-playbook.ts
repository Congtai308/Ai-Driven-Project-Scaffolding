/**
 * Luật art direction khi người dùng đã chọn một phong cách web ở M1 (S2-131): thay cho "Giao diện tương lai" và bộ
 * class dựng sẵn, vì các công thức trang trí đó làm trang ra giống nhau và lộ dấu hiệu máy vẽ.
 */
export const STUDIO_PLAYBOOK = `<skill file="aipso/studio.md">
# Art direction của một studio thiết kế (thay mọi công thức trang trí mặc định)
Trang phải trông như do designer chuyên nghiệp làm cho đúng đề tài này, không phải mẫu do AI sinh.
## Cấm (dấu hiệu AI)
Viên nhãn nhỏ phía trên h1; chữ tô gradient; quầng sáng và đốm mờ trang trí; khung cửa sổ trình duyệt giả với ba chấm; nhãn nổi lơ lửng quanh hình; hàng bốn ô số liệu; ba thẻ giống hệt nhau; mọi khối đều là thẻ bo góc có bóng; hình mặt cười, sao lấp lánh, emoji; mỗi mục một icon trong ô vuông; tông tím indigo; câu sáo; mọi khối canh giữa theo cùng một công thức nhãn, tiêu đề, mô tả.
## Phải có
- Một ý tưởng chủ đạo cho cả trang, lặp nhất quán ở ít nhất ba chỗ.
- Lưới 12 cột rõ, mép thẳng hàng; bố cục bất đối xứng có chủ ý; khoảng trắng theo thang 8px, nhịp dày và thưa xen nhau.
- Thang chữ tối đa 7 cỡ, chênh nhau rõ; line-height tiêu đề tối thiểu 1.08 để không cắt dấu tiếng Việt; số dùng tabular-nums.
- Một màu thương hiệu và một màu nhấn dùng tiết kiệm; còn lại trung tính.
- Ảnh thật cắt cúp có chủ ý, chỉ dùng ảnh bạn chắc đúng nội dung; không chắc thì bỏ ảnh, dùng chữ, màu và đồ họa. Không tự vẽ cảnh hay người bằng SVG.
- Chữ cụ thể: giờ, giá, địa chỉ, việc sẽ xảy ra sau khi bấm.
- Trạng thái hover và focus rõ; chuyển động nằm trong prefers-reduced-motion.
## Công nghệ
Được dùng đồ họa 3D tự viết bằng canvas hoặc CSS 3D (không thư viện ngoài) và chuyển động theo cuộn khi phong cách yêu cầu. Mỗi trang một điểm nhấn lớn, làm thật kỹ. Nội dung đọc được ngay khi mở trang, không chờ hiệu ứng. JavaScript gọn, không lỗi.
## Chức năng
Màn đầu có lối làm hành động chính. Đủ mọi thành phần trong đặc tả trang, giữ data-req và testid. 390px một cột, không cuộn ngang, tiêu đề lớn tối đa 2 dòng ở 1440px và 3 dòng ở 390px. Cột lưới dùng minmax(0,1fr); hàng tab, bảng rộng tự cuộn trong khung của nó, nút bấm không bao giờ bị đẩy ra ngoài màn. Chữ thân tối thiểu 16px, tương phản đủ 4,5:1, chữ không bị phần tử khác đè. Thanh trên theo đúng phong cách, không bắt buộc là dải đậm.
</skill>`;
