# Giao diện bản 4 · Đợt 3 (M3 Dòng chảy VIP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** M3 thành "Dòng chảy": ruy băng 4 trạm có cổng và đường chảy, 4 làn Agent theo bước (làn Build là thẻ từng phần), bảng soi việc đang chạy, dock dưới cùng có đồ thị token/phút.

**Architecture:** Sửa `team-view.ts`: `ribbon(s)` thay `stepBar`, `lanes(s, usage)` thay `agentGroups` (giữ `readyRoster` khi chưa chạy), `inspector(s)` đầu cột phải, `dock(s, view, series)` cuối màn. `renderTeam(s, view, series: number[] = [])`. `main.ts` giữ bộ đệm tối đa 30 điểm token theo thời gian, truyền hiệu số vào `renderTeam`. Hiệu ứng dùng `fx.ts` (đợt 1). M3d (duyệt kiến trúc) giữ nguyên ở đợt này.

**Spec:** mục 5 dòng "M3 Build · Dòng chảy VIP", mục 6.2, 6.3.

## Global Constraints
Như đợt 1; commit `[S2-45]`. Không bịa số: thời gian còn lại chỉ hiện khi đã có ≥ 1 phần build xong; đồ thị chỉ hiện khi ≥ 3 điểm; nút chưa có hành vi thì `disabled` kèm `title` lý do (giữ như hiện tại).

## Review Focus
1. Chưa chạy lần nào (`tasks` rỗng): không có ruy băng chạy, hiện danh sách Agent sẵn sàng như cũ → test.
2. Tạm dừng: không có lớp `fx-` nào dù còn việc `running` trong snapshot → test.
3. Đang chạy nhưng không việc nào `running` (giữa hai việc): bảng soi hiện việc xong gần nhất, không lỗi → test.
4. Chuỗi do Agent ghi (`note`, `taskId`, tiêu đề phiếu) có HTML: thoát → test sẵn có + test cho bảng soi.
5. Màn hẹp: 4 làn xếp 2 cột (≤ 1100 px) rồi 1 cột (≤ 760 px), không tràn → ảnh chụp.

---

### Task 1: Ruy băng 4 trạm
- `ribbon(s)`: `<ol class="ribbon">` 4 `<li class="nd ${ok|run|wait|fail|pending}">`: ô tròn (✓ / số / !), tên bước (`STEP_NAMES`), chip cổng (`G1 đạt` / `G2 trượt` / `G3 chưa`), tổng thời gian việc của bước (`dur`). Đường nối: `<svg class="rib-ln">` đoạn đã xong màu `--pos`; khi đang chạy có đoạn nét đứt lớp `fx-flow`; trạm đang chạy có `fx-pulse` và vòng `fx-spark`. Vẫn giữ `<p class="gates">` 5 cổng.
- Test: chuỗi "G1 đạt", "G2 trượt", "G3 chưa" nằm trong `ribbon`; đang chạy có `fx-flow`; tạm dừng không có `fx-`.

### Task 2: Làn theo bước + thẻ phần build
- `lanes(s, usage)`: `<div class="lanes">` 4 `<section class="lane">` (tiêu đề bước, số Agent). Agent xong: thẻ gọn `li.agent.done` (ảnh, tên, chỉ số, ✓). Agent đang/chờ/lỗi: thẻ đầy đủ giữ nội dung `agentRow` (dòng trạng thái, `data-since`, nút tắt kèm lý do), vạch dùng `progressBar`, ảnh `ringAvatar`, thẻ `fx-breath` khi đang chạy. Làn Build: mỗi việc một thẻ `li.part` (tên phần từ taskId bỏ tiền tố `build-module:` / `build-`), vạch theo trạng thái, ghi chú (`note`).
- Test: `data-agent="extract"` gọn có ✓; `li class="agent live` có `fx-breath` và `fxbar`; làn Build có `class="part` với tên "orders" từ `build-module:orders`.

### Task 3: Bảng soi + dock + đồ thị
- `inspector(s)`: việc `running` đầu tiên, không có thì việc xong gần nhất; ảnh vòng xoay, tên Agent + taskId, vòng % (`data-p`, phần trăm việc xong của bước đó), 3 số (token, lần thử, thời gian), "terminal" là 5 dòng `recent` gần nhất + dòng `note` hiện tại có `fx-caret` khi chạy.
- `dock(s, view, series)`: trái: "Không có việc chờ bạn" hoặc lý do tạm dừng + nút mở màn duyệt; giữa: "xong sau ~m:ss" khi bước Build có ≥ 1 việc xong (trung bình `durationMs` × việc còn lại); đồ thị `sparkline(series)` (polyline SVG 110×26, ẩn khi < 3 điểm); phải: nút Mở web (bật khi `s.status==='done'` → `data-screen="M4"`, ngược lại `disabled`).
- `main.ts`: `tokSeries: number[]` (tối đa 30) thêm `tokensIn+tokensOut` mỗi lần nhận snapshot; đổi `runId` thì xóa; truyền hiệu số liên tiếp.
- Test: inspector thoát HTML trong `note`; không có việc chạy → việc xong gần nhất; sparkline < 3 điểm → rỗng, ≥ 3 → `<polyline`; ETA chỉ khi có phần build xong.

### Task 4: Ảnh + PR
- Chụp M3 đang build / đang phân tích / tạm dừng × sáng / tối / tương phản cao × 300 / 800 / 1280; không tràn; lint, typecheck, test; PR vào `develop`.
