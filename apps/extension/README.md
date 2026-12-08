# AIPSO – AI-driven Project Scaffolding Orchestrator

Extension cho VS Code và Antigravity. Từ yêu cầu phần mềm, đội Agent AI phân tích yêu cầu, chọn kiến trúc phù hợp, thiết kế giao diện và dựng khung project chạy được theo best practice.

## Yêu cầu

- Windows 10 hoặc 11 (64-bit).
- VS Code từ 1.107 hoặc Antigravity từ 2.6.
- Node.js 22, Git 2.40 trở lên, Claude Code (đã đăng nhập) hoặc API key Anthropic. Extension kiểm tra và hướng dẫn cài khi thiếu.
- Docker Desktop cho bước dựng khung và build; 16 GB RAM khi build với 3 worker.

## Cài đặt từ file .vsix

**VS Code:** mở khung Extensions, bấm `…` ở góc trên, chọn **Install from VSIX…** và chọn `aipso.vsix`. Hoặc chạy:

```powershell
code --install-extension aipso.vsix --force
```

**Antigravity:** Extensions, bấm `…`, chọn **Install from VSIX…** và chọn `aipso.vsix`.

Cài xong, biểu tượng AIPSO xuất hiện trên thanh hoạt động bên trái.

## Lệnh

| Lệnh | Việc |
|---|---|
| AIPSO: Dự án mới | Mở màn Dự án mới |
| AIPSO: Tất cả dự án | Mở danh sách dự án |
| AIPSO: Đội Agent | Mở tab Đội Agent |
| AIPSO: Dashboard | Mở tab Dashboard |
| AIPSO: Kiểm tra môi trường | Kiểm Git, Node, Claude Code, đăng nhập Claude hoặc API key, Docker, RAM, ổ đĩa, GitHub |
| AIPSO: Đặt API key | Lưu API key Anthropic vào SecretStorage của editor |
| AIPSO: Kiểm tra bản mới | Kiểm bản thử nghiệm mới nhất trên GitHub Releases, tải, kiểm checksum và cài |
| AIPSO: Usage & hạn mức | Mở M7: token theo ngày, model, Agent, dự án; chi phí ước tính khi dùng API key; đặt hạn mức tháng, ngưỡng cảnh báo, khi chạm hạn mức thì tạm dừng hay chỉ cảnh báo |
| AIPSO: Thử kết nối AI (1 lời gọi ngắn) | Gọi AI một lượt ngắn bằng model của Agent Trích xuất (theo `aipso.ai.mode`: gói Claude trên máy hoặc API key) để kiểm cầu nối AI; báo model, thời gian và token. Model sai hoặc thiếu key thì báo lỗi, không tự đổi model |
| AIPSO: Chạy thử đội Agent (Agent giả) | Mở M3 và chạy đội Agent bằng Agent giả (không gọi AI, không tốn token) để xem điều phối: cổng, làm lại, phiếu, tạm dừng và chạy tiếp. Dữ liệu chạy thử nằm trong globalStorage, không ghi vào workspace |

## Settings

| Khóa | Mặc định | Ý nghĩa |
|---|---|---|
| `aipso.ai.mode` | `subscription` | `subscription`: dùng gói Claude đang đăng nhập. `apiKey`: dùng API key |
| `aipso.models.preset` | `balanced` | Gói model nhanh: `saving`, `balanced`, `strongest` |
| `aipso.models.<agent>` | xem Settings | Model riêng cho từng Agent: extract, spec, domain, accept, critic, arch, design, ux, fix, build |
| `aipso.workers` | 3 | Số worker build song song (1–6) |
| `aipso.backup.maxRuns` | 20 | Số lần chạy giữ bản sao `.aipso/` |
| `aipso.backup.maxMB` | 500 | Dung lượng tối đa của bản sao (MB) |
| `aipso.update.check` | true | Tự kiểm bản mới khi mở editor |

## Dữ liệu

Dữ liệu của từng dự án nằm trong thư mục `.aipso/` của dự án đó. Không có bí mật trong `.aipso/`; API key nằm trong SecretStorage, quyền GitHub do editor giữ. Thư mục chưa được tin cậy (Workspace Trust) thì AIPSO chỉ cho xem, không chạy Agent.

## Tự cập nhật

Mỗi lần mã mới được merge vào develop, CI/CD tự đăng bản thử nghiệm `develop-moi-nhat` lên GitHub Releases. Khi mở editor, AIPSO kiểm bản này (dùng đăng nhập GitHub có sẵn trong editor). Có bản mới thì hiện thông báo **Cập nhật**: AIPSO tải file `.vsix`, kiểm SHA-256 với `SHA256SUMS.txt`, cài rồi nhắc tải lại cửa sổ. Có thể kiểm tay bằng lệnh **AIPSO: Kiểm tra bản mới**, hoặc tắt bằng `aipso.update.check`.

## Chạy từ mã nguồn khi phát triển (không cần cài lại .vsix)

```powershell
npm run dev:ext                    # mở đúng editor đang chứa terminal (VS Code hoặc Antigravity)
npm run dev:ext -- --antigravity   # ép mở Antigravity
npm run dev:ext -- --vscode        # ép mở VS Code
```

Lệnh build kiểu dữ liệu chung, build extension, theo dõi thay đổi và mở một cửa sổ editor riêng chạy AIPSO từ thư mục mã nguồn. Sửa mã xong, bấm **Ctrl+R** (Reload Window) trong cửa sổ đó để nạp bản mới. Không tìm thấy editor thì đặt biến `AIPSO_EDITOR_EXE` trỏ tới file `.exe` của editor.

## Đóng gói từ mã nguồn

```powershell
npm ci
npm run package:ext   # tạo apps/extension/dist/aipso.vsix
```
