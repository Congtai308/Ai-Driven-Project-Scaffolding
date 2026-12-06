# Build Agent (`build`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Build khung thành web đủ chức năng: nền tảng → từng module (lần lượt, hoặc song song trên git worktree) → tích hợp; viết HDSD.

## Chạy bằng

Claude Code

## Đọc

`g3`, `scaffold`, `buildPreflight`, `build:*`, `module:*`

## Ghi (chỉ Agent này được ghi)

`buildPreflight`, `build:*`, `build`

## Luồng xử lý

1. Đọc docs/TASKS.md và blueprint.json của khung (cùng cách chia module, vùng sở hữu); ghi design/build-preflight.json, modules/<phần>/module.json, modules/<phần>/progress.json khi đang dở.
2. Chuẩn bị: ổ đĩa ≥ 3 GB, RAM trống, Docker chạy, khung là repo git (chưa thì git init + commit).
3. Nền tảng T01–T03 trên nhánh chính: cài, migration + seed, đăng nhập + khung frontend.
4. Từng module theo thứ tự phụ thuộc, mỗi module một task làm cả BE và FE trong vùng sở hữu; Lần lượt: trên nhánh chính. Song song: worktree mod/<module>, node_modules nối junction.
5. Mỗi phần: phiên Claude Code có công cụ (nạp settings khung) → Agent tổng kiểm diff theo vùng sở hữu bằng code, hoàn tác file vi phạm → G4 → đạt thì Agent tổng tick TASKS.md, ghi DECISIONS.md, commit.
6. Song song: một hàng ghép duy nhất ghép --no-ff vào nhánh chính theo thứ tự xong, G4 sau mỗi lần ghép, trượt thì reset về trước lần ghép.
7. Tích hợp: chạy web, e2e nếu có, viết docs/HDSD.md (Cài đặt, Tài khoản dùng thử, Chức năng, Câu hỏi thường gặp).

## Cổng kiểm

- G4 sau mỗi phần: lint, typecheck, build, test; tích hợp thêm health có PostgreSQL và HDSD đủ 4 mục; Agent báo done=true.

## Khi trượt

- G4 trượt hoặc file ngoài vùng: tiếp đúng phiên (--resume) kèm log, tối đa 2 vòng; Agent tự quyết thêm 1 vòng model mạnh hơn (FR-43), rồi dừng hỏi người dùng.
- Ghép trượt G4: hoàn tác lần ghép, gửi log cho worker; xung đột git: ghép nhánh chính vào worktree để worker giải.
- Tạm dừng, tắt VS Code: chạy tiếp từ phần đang dở đúng phiên; lần ghép dở bị hủy; phần đã có commit trong lịch sử được bỏ qua.

## Phiếu

- Cần sửa file chung ngoài vùng: ghi needShared ở dòng kết luận; Lần lượt thì được mở đúng file đó, Song song thì Agent tổng sửa trên nhánh chính rồi ghép vào worktree.

## Song song

Lần lượt (mặc định) hoặc Song song với số worker của M1; gặp 429 thì Agent tổng giảm số việc cùng lúc.

## Mục SRS

FR-17, FR-27, FR-28, FR-29, FR-30, FR-41
