---
name: accessibility-review
description: Áp dụng khi tạo/sửa form, dialog, bảng, điều hướng hoặc component tương tác trong apps/web. Kiểm tra semantic, bàn phím, focus, contrast.
---

> Spec liên quan: `spec/05-ui-quality-and-testing.md` (mục Accessibility)
# Accessibility review

## Checklist
- [ ] Semantic HTML (nút là `<button type="button">` khi không submit, link là `<a>`, heading đúng cấp).
- [ ] Mọi control có tên; input có `<label>` gắn đúng; lỗi gắn `aria-describedby` + `aria-invalid`.
- [ ] Nhóm toggle: `aria-pressed` hoặc radio group; nhóm có nhãn (`fieldset`/`legend` hoặc `aria-labelledby`).
- [ ] Làm được mọi thao tác bằng bàn phím; thứ tự tab hợp lý.
- [ ] Focus hiển thị rõ.
- [ ] Dialog: giữ focus bên trong, Esc đóng, trả focus về nút mở.
- [ ] Bảng: `<th scope>`, caption hoặc `aria-label`.
- [ ] Contrast WCAG AA; trạng thái không chỉ bằng màu.
- [ ] Tiến độ run / toast dùng live region (`aria-live="polite"`).
- [ ] Zoom 200% / rộng 320px không mất nội dung.

## Xác minh
Chạy axe với Playwright nếu đã cài, VÀ kiểm bàn phím thủ công. Ghi rõ: scanner tự động không phải bằng chứng đầy đủ.
