# Build Agent (`build`)

> File sinh tự động từ `packages/core/src/team/profiles.ts` (`npm run agents:doc`). Không sửa tay.

## Vai trò

Nền tảng, các worker module song song trên worktree, tích hợp; viết HDSD.

## Chạy bằng

Claude Code

## Đọc

`g3`, `scaffold`, `module:*`

## Ghi (chỉ Agent này được ghi)

`build`

## Luồng xử lý

1. Nền tảng: cấu hình, migrate, seed, đăng nhập, khung frontend.
2. Mỗi module một worker trên git worktree riêng, chỉ sửa vùng sở hữu.
3. Agent tổng kiểm diff nằm trong vùng sở hữu, ghép theo thứ tự phụ thuộc, chạy G4 sau mỗi lần ghép.
4. Tích hợp: chạy web, kiểm luồng chính, viết docs/HDSD.md.

## Cổng kiểm

- G4 sau mỗi lần ghép: lint, typecheck, build, test, HDSD; không còn phiếu lỗi mở.

## Khi trượt

- G4 trượt thì hoàn tác lần ghép, gửi log cho worker tự sửa tối đa 2 vòng, rồi làm lại theo FR-43.

## Phiếu

- Thấy module khác sai hợp đồng thì ghi phiếu vào .aipso/issues/, không tự vá; cần đổi file chung thì ghi yêu cầu vào .aipso/requests/.

## Song song

Mặc định 3 worker, tự giảm khi thiếu RAM hoặc gặp 429.

## Mục SRS

FR-17, FR-27, FR-28, FR-29, FR-30, FR-41
