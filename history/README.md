# history/ – Lịch sử từng dự án do AIPSO sinh ra

Mỗi web do Build Agent sinh ra có **một thư mục riêng**, tên trùng tên repo GitHub (`<slug>-aipso`), để dễ tìm.

```
history/
└── <slug>-aipso/
    ├── HISTORY.md          nhật ký theo ngày (mới nhất ở trên)
    └── build-report.json   báo cáo build gần nhất (thời gian, token, chi phí, task, nghiệm thu)
```

Mẫu một mục trong `HISTORY.md` của dự án:

```markdown
## 24/11/2026 – run a1b2c3d4
- Sinh gói: 20 chức năng · 74 test · Validator 0 lỗi
- Build: 42 phút · 3,1 triệu token · ≈ 6,2 USD · task 18/18 · nghiệm thu 72/74
- GitHub: https://github.com/<chủ>/quan-ca-phe-online-aipso (private) · commit 1a2b3c4
- Ghi chú: 2 test e2e trượt ở trang thống kê (đã ghi DECISIONS.md)
```

Quy tắc đặt tên, description và quét bí mật trước khi đẩy: xem skill `.claude/skills/git-push-safety/SKILL.md`.
Chỉ mục tất cả dự án: bảng "Dự án sinh ra" trong `HISTORY.md` ở gốc repo.
