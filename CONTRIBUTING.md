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

## CI/CD
| Workflow | Khi nào chạy | Làm gì |
|---|---|---|
| `CI` (`.github/workflows/ci.yml`) | Mọi Pull Request vào develop/main, mọi lần cập nhật develop/main, và 02:00 hằng đêm | Job `kiem-tra`: quét bí mật, `npm audit` (không high/critical), ESLint, build, typecheck, test kèm độ phủ (ngưỡng sàn trong `vitest.config.ts`, chỉ được nâng), golden chạy 2 lần phải giống hệt nhau, đóng gói `.vsix` (lưu 14 ngày ở tab Actions). Job `windows`: chạy test trên Windows trong thư mục có dấu tiếng Việt. Job `workflow`: actionlint kiểm chính các file workflow. Job `ten-pull-request`: kiểm tên nhánh và tên PR. |
| `Release` (`release.yml`) | Gắn tag `vX.Y.Z` trên main | Kiểm lại toàn bộ, kiểm phiên bản extension khớp tag, đóng gói `aipso-X.Y.Z.vsix`, danh mục thư viện SBOM (CycloneDX), `SHA256SUMS.txt`, tạo GitHub Release với ghi chú lấy từ commit. |
| `CD develop` (`cd-develop.yml`) | Sau mỗi lần CI xanh trên develop | Tự đóng gói `.vsix` và cập nhật bản thử nghiệm `develop-moi-nhat` ở trang Releases (đánh dấu pre-release) để cả nhóm và mentor tải bản mới nhất. |
| `CD develop` (`cd-develop.yml`) | Sau mỗi lần CI xanh trên develop | Tự đóng gói `.vsix` và cập nhật bản thử nghiệm `develop-moi-nhat` ở trang Releases (pre-release) để cả nhóm và mentor tải bản mới nhất. Chưa có `apps/extension` thì bỏ qua. |
| `Guard` (`guard.yml`) | Mỗi lần main/develop thay đổi | Commit không đi qua Pull Request hoặc bị force push thì báo đỏ và mở issue cho nhóm trưởng. |
| Dependabot | Thứ Hai hằng tuần | Đề xuất bản vá thư viện vào develop; không tự nâng major (R-VER). |

Phát hành một bản: merge develop vào main ở buổi review thứ Bảy, sửa `version` trong `apps/extension/package.json`, rồi
```bash
git checkout main && git pull
git tag v0.2.0 && git push origin v0.2.0
```

Mọi GitHub Action được ghim theo mã commit (kèm chú thích phiên bản); Dependabot đề xuất cập nhật hằng tháng.

Trước khi mở Pull Request, chạy trên máy:
```bash
npm run lint && npm run build:packages && npm run typecheck && npm run test:coverage && npm run golden
```

## Hook trên máy (bật tự động khi `npm install`)
- `commit-msg`: chặn commit sai mẫu.
- `pre-push`: chặn đẩy thẳng lên `main`/`develop` và chạy quét bí mật.
- Nếu hook chưa bật: `node scripts/install-hooks.mjs`. Nhóm trưởng cần đẩy thẳng trong trường hợp đặc biệt thì đặt `AIPSO_ALLOW_PROTECTED_PUSH=1` cho riêng lần đó và ghi lý do vào HISTORY.md.

## Bảo vệ nhánh khi không có GitHub Pro
Repo riêng tư gói Free không bật được quy tắc bảo vệ nhánh của GitHub. Nhóm dùng ba lớp thay thế: hook `pre-push` trên máy, workflow `Guard` báo đỏ và mở issue, và quy ước duyệt Pull Request. Nếu sau này có GitHub Pro (sinh viên nhận miễn phí qua GitHub Student Developer Pack), nhóm trưởng bật quy tắc thật bằng:
```bash
gh api -X POST repos/Congtai308/ai-driven-project-scaffolding/rulesets --input .github/rulesets/main.json
gh api -X POST repos/Congtai308/ai-driven-project-scaffolding/rulesets --input .github/rulesets/develop.json
```
