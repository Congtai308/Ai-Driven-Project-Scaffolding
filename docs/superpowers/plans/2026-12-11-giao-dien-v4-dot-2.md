# Giao diện bản 4 · Đợt 2 (M1: 3 loại Agent, bảng tóm tắt) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** M1 thể hiện rõ Agent luôn chạy (kèm điều kiện), tự chọn thêm, chạy bằng code; bảng phải tóm tắt đội chạy lần này và skill đã chọn.

**Architecture:** Sửa `new-project-view.ts` (GROUPS thêm điều kiện chạy, chú thích 3 loại, dòng Agent chạy bằng code, khối tóm tắt ở aside); `main.ts` cập nhật dòng skill của tóm tắt khi thêm/bỏ skill (khối skill vẽ lại riêng). CSS trong `style.css`.

**Spec:** `docs/superpowers/specs/2026-12-11-nang-cap-giao-dien-v4-design.md` mục 5 dòng M1. Bản vẽ: `screens-v4.html` mục M1.

## Global Constraints
Như đợt 1 (token màu, CSP, reduced-motion, `esc()`, commit `[S2-44]`, không tràn 300/800/1280).

## Review Focus
1. Tắt cả 3 Agent tự chọn: chú thích ghi "0/3 đang bật", tóm tắt "7 / 10 Agent AI", không vỡ bố cục → test Task 1.
2. Chưa chọn skill: tóm tắt ghi "Chưa chọn", không để trống → test Task 2.
3. Tên skill người dùng gõ có ký tự HTML: thoát trong tóm tắt → test Task 2.

---

### Task 1: 3 loại Agent
**Files:** `apps/extension/src/webview/new-project-view.ts`, `style.css`, test `new-project-view.test.ts`
- GROUPS: mỗi Agent luôn chạy có nhãn điều kiện: `extract` → "Khi có tài liệu", `fix` → "Khi G3 trượt", `build` → "Khi bạn bấm", còn lại "Luôn chạy". Chip `<span class="chip lk">${icon('lock')}${nhãn}</span>`.
- Agent tự chọn: `<li class="agent-card opt[ off]">`, thêm `<span class="opt-tag">Tự chọn</span>` cạnh tên, giữ công tắc.
- Trên lưới: `<div class="agent-legend">` 3 mục: "Luôn chạy 7", "Tự chọn thêm x/3 đang bật", "Chạy bằng code 3 · không tốn token".
- Dưới lưới: `<div class="code-agents">` ảnh `orchestrator`, `scaffold`, `validator` + "Agent tổng · Scaffold · Validator chạy bằng code, luôn chạy, không cần model".
- [ ] Test hỏng: `agent-legend` chứa "Tự chọn thêm <b>2/3</b>" khi tắt critic; `data-agent="extract"` chứa "Khi có tài liệu"; `data-agent="accept"` có lớp `opt`; có `code-agents` với 3 ảnh; tắt cả 3 → "0/3".
- [ ] Sửa code → test pass → commit `feat(m1): tách Agent luôn chạy, tự chọn thêm, chạy bằng code [S2-44]`.

### Task 2: Tóm tắt lần chạy
**Files:** `new-project-view.ts`, `main.ts` (hàm `skillEvents`), test.
- Đầu aside thêm `<div class="sum-team">`: ảnh các Agent AI đang bật (tối đa 8) + "`n` / 10 Agent AI" (10 = Agent dùng model, gồm cả extract); và `<div class="sum-skills" data-sum-skills>`: danh sách skill nối " · " hoặc "Chưa chọn".
- `main.ts`: sau mỗi lần thêm/bỏ skill, đặt `textContent` của `[data-sum-skills] .v` theo `wishList(draft)`.
- [ ] Test hỏng: tắt cả 3 → "7 / 10 Agent AI"; skill rỗng → "Chưa chọn"; skill `<b>x` → thoát `&lt;b&gt;x`.
- [ ] Sửa → pass → commit `feat(m1): tóm tắt đội chạy lần này và skill đã chọn [S2-44]`.

### Task 3: Ảnh chụp + PR
- [ ] Build, chụp M1 300/800/1280 × sáng/tối/tương phản cao, không tràn; so với bản vẽ; lint, typecheck, test toàn bộ; PR vào `develop`.
