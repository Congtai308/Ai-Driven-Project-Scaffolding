# Kế hoạch sửa một đợt: rò token và lỗi còn lại (28/12/2026)

Trạng thái: **chờ duyệt**. Đã sửa trước kế hoạch: L-61 đến L-64.

## 1. Số đo (Source Code Store, `calls.jsonl` của mọi lần chạy)

601 lời gọi, 31,5 triệu token vào, 6,2 triệu token ra. Phiên viết code (Build, G3) không nằm trong số này. Tiền USD chỉ được ghi từ L-50 nên
không cộng được cho cả dự án; so theo token.

| Agent | Lời gọi | Token vào | Token ra | Ghi chú |
|---|---|---|---|---|
| UX/UI | 112 | 10,5 tr | 0,66 tr | vẽ 118k/lời gọi, tự sửa 98k; 65 lượt sửa cho 37 lượt vẽ |
| Phản biện | 38 | 6,5 tr | 0,13 tr | 189k/lời gọi trước L-50 |
| Spec | 35 | 4,9 tr | 1,37 tr | trả ở 4 lần chạy |
| Agent Test | 169 | 3,3 tr | 1,92 tr | 146 lượt trong ngày 24/12 qua 3 đợt sinh (71, 23, 52); đề chỉ cần 55 lô |
| Thiết kế | 155 | 3,2 tr | 0,76 tr | 4 lần chạy; khoảng 31 lượt là đủ một lần |
| Nghiệp vụ | 22 | 2,4 tr | 0,18 tr | trả ở 3 lần chạy |
| Tiêu chí | 45 | 0,65 tr | 1,04 tr | |
| Trích xuất | 22 | 0,12 tr | 0,19 tr | ổn |

Phần lớn số của Spec, Phản biện, Nghiệp vụ là trước L-49, L-50, chưa đo lại sau sửa.

## 2. Chỗ rò còn lại trong code

| # | Chỗ rò | Bằng chứng | Mức |
|---|---|---|---|
| R1 | Một lô lỗi thì **trả tiền lại mọi lô** ở Agent Test và Phản biện: Agent tổng đưa lỗi vào `ctx.feedback` và đổi nấc, `askStructured` chèn cả hai vào prompt của mọi lô nên trượt cache | `llm-task.ts`, `engine.ts`; `test.ts` và `critic.ts` truyền thẳng `ctx`. Spec, Nghiệp vụ, Thiết kế, Tiêu chí đã lọc | Cao |
| R2 | Kết quả từng lô chỉ nằm trong cache theo prompt + model: leo nấc sang model mạnh, đổi phiên bản hay đổi lời nhắc là mất | `llm-bridge.ts`; `memo` của Thiết kế chỉ ở bộ nhớ | Cao |
| R3 | Đổi một đầu vào thì Agent Test, Thiết kế, Kiến trúc làm lại cả việc | chỉ Spec, Nghiệp vụ, Tiêu chí, Phản biện dùng `ctx.previous` | Cao |
| R4 | Agent Test sửa lỗi bằng cách sinh lại **cả lô** 4 requirement | `test.ts`: `byBatch[i] = await ask(b, …)` | Cao |
| R5 | UX tự sửa lỗi cổng gửi cả trang, bộ nhận diện, 4 file skill và 2 ảnh. Cổng mới của L-61 có thể làm thêm lượt | `ux.ts`, `ux/prompts.ts` | Cao |
| R6 | UX vẽ trang: skill khoảng 134 nghìn ký tự (riêng `app-screens.md` 85 nghìn) gửi lại cho từng trang | `ux/prompts.ts` | Vừa |
| R7 | Bản vá Spec hỏng hoặc đầu ra bị cắt thì viết lại cả bản | `analysis.ts` (`rewriteUnlessAi`, nhánh `OutputTruncatedError`) | Vừa |
| R8 | Tắt prompt cache cho mọi lời gọi, kể cả lời gọi lặp system giống hệt (UX, Test) | `claude-code.ts` | Vừa, phải đo trước |
| R9 | Không có chốt chặn: việc đắt chạy lại không hỏi, báo cáo không tách "trả lại lần hai" theo việc | | Vừa |

Chưa đào sâu: phiên viết code của G3 và Build (Nền tảng dùng 563 nghìn token mới, có 1 vòng sửa; các module 0 vòng).

## 3. Cách sửa, theo thứ tự làm

**Đợt A · Không trả tiền hai lần (R1, R2, R7)**
1. Hàm chung `lotContext(ctx, mã của lô)`: lô không liên quan tới lỗi thì không nhận phản hồi, giữ nấc thường. Dùng cho Test, Phản biện, bản vá phân tích.
2. Lưu kết quả từng lô đạt vào `.aipso/tmp/lots/<việc>/<mã băm dữ liệu>.json`. Khóa không gồm model, nấc. Chạy lại, leo nấc, tạm dừng đều đọc lại.
3. Viết lại cả bản thay cho bản vá: thử vá lại một lần với lô nhỏ hơn trước.
- Xong khi: test tiêm lỗi vào một lô, chạy lại chỉ gọi AI đúng lô đó, ở mọi Agent chia lô.

**Đợt B · Chỉ sửa đúng chỗ (R4, R5)**
1. Agent Test: vòng sửa chỉ xin lại test bị lỗi, ghép theo id.
2. UX tự sửa lỗi cổng và chấm thẩm mỹ: dùng `patchParts` (chỉ khối lỗi), không kèm skill, 1 ảnh.
- Xong khi: một lỗi cổng gửi dưới 20 nghìn token (đo bằng ước lượng ký tự trong test).

**Đợt C · Chỉ làm phần đổi (R3)**
1. Agent Test lưu mã băm lát đầu vào theo requirement; lát không đổi giữ test cũ.
2. Thiết kế lưu kết quả theo module ra đĩa; module có lát không đổi thì giữ. Kiến trúc giữ khi quy mô, vai trò không đổi.
- Xong khi: đổi một requirement không sinh lại test, thiết kế của phần khác.

**Đợt D · Chốt chặn và đo (R9)**
1. Việc đã tốn trên ngưỡng mà sắp làm lại toàn bộ thì M3 hỏi trước, kèm ước tính.
2. `run:report` thêm cột "trả lại lần hai" theo việc.

**Đợt E · Gọn đầu vào (R6, R8), cần chạy thật và được đồng ý**
1. Rút `app-screens.md` thành bản gọn theo kiểu màn (chỉ gửi mục của màn đang vẽ); so ảnh trước, sau trên 3 trang.
2. Đo 2 lời gọi xem prompt cache 5 phút có rẻ hơn không.

**Tiến độ 28/12:** Việc 0 đã mở PR #98. Đợt A xong R1, R2 (L-65). R7 chưa sửa: vá lại lần hai nhận lại câu trả lời trong cache nên không có tác dụng, cần cách khác. Đợt B, C: xong R4 (L-66) và phần Agent Test của R3 (L-67).

Còn lại: R3 cho Thiết kế và Kiến trúc; R5, R6, R8 (đổi prompt, cần chạy thật để so chất lượng mockup); R7; R9; bộ test chia mức; mục 5.

## 4. Bộ test chia mức (giảm token ra của Agent Test)

Đo ở Source Code Store: 980 test (466 API, 376 giao diện, 138 bảo mật) cho 216 requirement.

| Mức | Nội dung | Mặc định khi bật Agent Test |
|---|---|---|
| Cơ bản | API: mỗi requirement 1 ca thuận, 1 ca lỗi | Luôn có |
| Biên và lỗi | thêm ca theo edge case, kịch bản GWT | Tắt |
| Giao diện | e2e cho luồng chính | Tắt |
| Bảo mật | lô SEC | Bật |
| Phi chức năng | sinh bằng code, không tốn token | Bật |

M1 và Settings `aipso.tests.levels`; M4 có "Sinh thêm test" chỉ sinh phần mới (dựa trên Đợt C). Mức Cơ bản ước khoảng 430 test cho đề 216 requirement, chưa đo.

## 5. Lỗi khác (không phải token)

| # | Lỗi | Cách sửa | Ưu tiên |
|---|---|---|---|
| 1 | Cổng test chưa bắt test đòi dữ liệu không có trong seed | đối chiếu giá trị định danh với seed và bước tạo | Cao |
| 2 | Chưa so giữa các trang mockup (menu, màu trạng thái, ký hiệu tiền) | cổng code so các trang cùng hướng | Cao |
| 3 | Có API mà trang không có nút (thiếu xác nhận thanh toán thủ công, D134) | cổng G2: endpoint của requirement phải có trang gọi | Cao |
| 4 | Sửa chung sau khi đã duyệt giao diện có thể không hỏi duyệt lại (L-64) | đưa mã băm `skin.css` vào dữ liệu `ui` | Cao |
| 5 | Màu đổi qua `skin.css` không cập nhật `DESIGN.md` | ghi token khi áp yêu cầu | Vừa |
| 6 | Requirement thiếu test chỉ được ghi nhận (R78, R82, R126) | sinh bù một lượt | Vừa |
| 7 | Báo cáo ghi "chưa chạy" dù đã chạy tay | đọc `acceptance-report/results.json` | Vừa |
| 8 | `DECISIONS.md` ghi trùng | bỏ dòng đã có | Thấp |
| 9 | Bộ chạy test chưa tải được file | thêm bước `upload` | Thấp |

## 6. Cách giao

- Việc 0: quét bí mật, commit L-45 đến L-64 (hơn 130 file), PR vào `develop`.
- Mỗi đợt một nhánh, một PR, có test trước; A và B làm liền vì rẻ và lợi nhiều nhất.
- Không đổi phiên bản prompt trong đợt A đến D để dự án cũ không chạy lại (L-15).
- Đợt cuối: chạy thật một đề nhỏ (8–10 chức năng) để có số trước, sau.
