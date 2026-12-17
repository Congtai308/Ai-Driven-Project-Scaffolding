# S2-83 Agent Test hoàn chỉnh (test nghiệm thu sinh trước code) – kế hoạch, chờ duyệt

**Mục tiêu:** web build ra được kiểm "dùng được thật" bằng bộ test nghiệm thu khách quan (Definition of Done), sinh từ đặc
tả trước khi có code, Build Agent phải làm test đạt và không được sửa test.

**Hiện trạng:** hạ tầng có từ bản CLI: DSL `TestPlan` (blueprint), `testAgent()` (lô 4 requirement + lô SEC), `compileTests`
ra Playwright (`acceptance/api|e2e|security`), `.lock` checksum, `npm run acceptance` trong khung. Extension tắt Test Agent từ
25/11 (theo mentor); G4 không chạy test nghiệm thu; Agent Tiêu chí chấp nhận chỉ viết GWT bằng chữ.

## Việc

| # | Việc | Ghi chú |
|---|---|---|
| 1 | Việc `test-plan` trong đội Agent (agent `test`): sau khi thiết kế được duyệt, mỗi lô 4 requirement + lô SEC chạy song song; đầu vào là spec, domain, data, iface, tiêu chí GWT của Agent Tiêu chí chấp nhận (để test khớp kịch bản người dùng đã thấy) | Dùng lại prompt CLI, tăng phiên bản; dữ liệu theo mã chuẩn R-/ENT-/BR- |
| 2 | Cổng bằng code: testid và route có trong thiết kế, endpoint có thật, mỗi requirement có ≥ 1 happy + ≥ 1 negative, id không trùng, giá trị kỳ vọng khớp seed khi kiểm được | Trượt thì chỉ làm lại lô lỗi, tối đa 2 vòng (R-LLM-SCALE) |
| 3 | Dựng khung kèm test: blueprint có `tests` → `acceptance/` + `.lock`; dự án cũ không có test thì như cũ (compat) | Khung đã qua G3 vẫn chạy được: test chưa chạy ở G3 (chưa có code) |
| 4 | G4 của phần tích hợp chạy `npm run acceptance` (DB reset, web chạy), báo test trượt kèm id và lỗi; Build sửa code tối đa 2 vòng | Module chỉ chạy test API của module đó (nhanh) |
| 5 | Tranh chấp "test sai": Build ghi `testDisputes` (id, lý do, căn cứ trong tài liệu); AIPSO mở phiếu cho Agent Test xét lại bằng AI; đúng là test sai thì Agent Test sửa test, AIPSO cập nhật `.lock`; Build không bao giờ sửa `acceptance/` | Ghi vào DECISIONS.md và báo cáo |
| 6 | M1: công tắc "Agent Test" trong ô chọn Agent (mặc định theo bạn chốt); M4/Dashboard: tỉ lệ test đạt, id test trượt | Chỉ số chính của luận văn (% test pass) |
| 7 | Playwright: G3 kiểm trình duyệt của Playwright đã cài (`npx playwright install chromium`, ~150 MB lần đầu) | Không cài được thì dùng Edge có sẵn (channel msedge) |

## Chi phí ước tính (trả lời câu hỏi "test nghiệm thu có tốn nhiều token không")

- **Sinh test:** đề 41 requirement (ShopVN) khoảng 11 lô + 1 lô SEC; mỗi lô khoảng 15–25k token vào, 6–10k token ra. Tổng
  khoảng 0,3M token vào và 0,1M token ra, cỡ 1,5–2 USD với Sonnet. Đề 9–20 chức năng khoảng 0,5–1 USD.
- **Phần tốn thật là làm test đạt lúc build:** mỗi vòng sửa test trượt là một lượt Claude Code có công cụ. Ước thêm 30–60%
  token của bước build (lần chạy Cà Phê Mộc: build khoảng 4,1M token vào → thêm khoảng 1,2–2,5M). Đổi lại có số liệu khách
  quan "x/y test đạt" và web đúng đặc tả hơn.

## Cần bạn chốt

1. Agent Test bật mặc định hay tắt mặc định (mentor từng yêu cầu tắt ngày 25/11)?
2. Test trượt sau 2 vòng sửa: dừng chờ bạn (Có điểm duyệt) hay ghi nhận và cho build xong (Agent tự quyết)? Đề xuất: theo cách chạy đã chọn ở M1.
