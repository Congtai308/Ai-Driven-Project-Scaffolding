# Quy ước làm việc của Nhóm 4

Chi tiết đầy đủ ở mục 6 của `docs/KE-HOACH-THUC-HIEN-AIPSO.docx` và tab "Quy ước" của sheet phân công.

## Nhánh
| Nhánh | Dùng để | Quy tắc |
|---|---|---|
| `main` | Bản ổn định, luôn cài và chạy được | Chỉ nhận merge từ `develop` qua Pull Request ở buổi review thứ Bảy cuối sprint (merge commit). Gắn tag `v0.2.0`, `v0.3.0`, `v1.0.0`. Không đẩy thẳng. |
| `develop` | Nhánh tích hợp, nhánh mặc định | Nhận Pull Request từ nhánh việc, CI đạt và có 1 người duyệt mới merge (squash). |
| `feat/<mã việc>-<mô-tả>` | Việc mới | Tạo từ `develop`. Viết thường, không dấu, nối gạch ngang. Ví dụ `feat/S2-04-kiem-tra-moi-truong`. |
| `fix/…`, `docs/…` | Sửa lỗi, tài liệu | Cùng mẫu. Lỗi không có mã việc: `fix/issue-12-…`. |
| `release/<phiên bản>` | Chuẩn bị phát hành | Chỉ sửa lỗi. |

Một nhánh làm một việc, sống tối đa 3 ngày, merge xong thì xóa (repo tự xóa).

## Commit
`<loại>(<phạm vi>): <mô tả> [<mã việc>]`, mô tả tiếng Việt có dấu, tối đa 72 ký tự.
- Loại: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `chore`.
- Phạm vi: `extension`, `agent-tong`, `spec`, `design`, `scaffold`, `validator`, `build`, `store`, `webview`, `contracts`, `stack-pack`, `docs`.
- Ví dụ: `feat(store): ghi file tạm rồi đổi tên khi lưu .aipso [S2-02]`.
- Không commit `.env`, khóa API, mật khẩu, `node_modules`, file `.vsix`. Chạy `node scripts/secret-scan.mjs .` trước khi đẩy.

## Pull Request
- Tên: `<mã việc> <tên việc>`, ví dụ `S2-04 Kiểm tra môi trường`. Điền đủ mẫu mô tả.
- Ít nhất 1 người ở pipeline khác duyệt. Thay đổi Agent tổng, Blueprint, Stack Pack, prompt của Agent thì nhóm trưởng duyệt.
- CI (`kiem-tra`) phải đạt: quét bí mật, build, typecheck, test, golden.

## Bật quy tắc bảo vệ nhánh
Repo riêng tư cần tài khoản GitHub Pro (sinh viên nhận miễn phí qua GitHub Student Developer Pack) mới bật được. Khi đã có, nhóm trưởng chạy:
```bash
gh api -X POST repos/Congtai308/ai-driven-project-scaffolding/rulesets --input .github/rulesets/main.json
gh api -X POST repos/Congtai308/ai-driven-project-scaffolding/rulesets --input .github/rulesets/develop.json
```
