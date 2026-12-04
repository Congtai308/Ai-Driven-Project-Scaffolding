# Agent UX/UI và màn M11 (đợt E1)

Trạng thái: chờ Tech Lead duyệt (04/12/2026). Đã vẽ thử A và B cùng đề (mục 13); Tech Lead chốt A kèm bộ quy tắc thiết kế (mục 4b). Bám SRS mục 2.6, UC "Duyệt giao diện" (M11), FR-68, FR-69, FR-70, NFR-16; mockup đã duyệt `docs/mockups/extension/M11.png`.

## 1. Ý định

Tech Lead muốn Agent UX/UI vẽ giao diện **đẹp ngang mức khi chính anh dùng Claude Code với các skill quen thuộc** (brainstorming, design-taste-frontend, ui-ux-pro-max, frontend-design), rồi đưa cho người dùng xem và duyệt trước khi dựng khung, có link mở bằng trình duyệt. Giao diện là phần người dùng quan tâm nhất (SRS: bước duyệt dừng ở cả hai cách chạy).

Cách làm đã chọn: **A – AIPSO tự đọc skill** (không cho Claude Code chạy agent có công cụ). Điều kiện kèm theo: chất lượng không được thua cách B.

## 2. Vì sao cách B đẹp, và A lấy lại từng điểm thế nào

| Điểm làm B đẹp | A làm thế nào |
|---|---|
| Model đọc **trọn** SKILL.md và các file tham chiếu, không bản tóm tắt | Đóng gói nguyên văn các file skill (giấy phép MIT/Apache, giữ tên tác giả trong THIRD_PARTY_NOTICES). Mỗi lượt gọi đưa vào system prompt đúng các file tham chiếu bước đó cần (ví dụ bước vẽ màn ứng dụng: `SKILL.md` + `references/app-screens.md`; bước tự rà: `references/critique.md` + `references/tells.md`) |
| Script của taste **chia 3 hướng có nghiên cứu** thay vì để model chọn mặc định | Chạy chính `scripts/draw.mjs` (và `lib/app-draw.mjs` cho màn ứng dụng) của taste, đóng gói nguyên văn, chạy trong tiến trình runner (Node 22, không mạng). 3 hướng nó chia = 3 hướng phong cách ở M11 |
| **Đo trong trình duyệt thật** bằng `inspect.mjs` (luật house style, tương phản, tràn ngang) | Chạy chính `scripts/inspect.mjs` + `lib/cdp.mjs` của taste: điều khiển Edge/Chrome có sẵn qua WebSocket có sẵn của Node, không cần playwright, không tải trình duyệt. Thêm kiểm của AIPSO: tương phản WCAG 2.2 AA, vùng bấm ≥ 44 px, thứ tự Tab, tràn ngang ở 390/768/1440 px |
| Model **nhìn ảnh chụp** rồi sửa (look-and-fix) | Mở rộng cầu nối AI cho phép gửi ảnh: gói Claude qua `claude -p --input-format stream-json` (khối ảnh base64), API key qua khối `image` của Anthropic/OpenAI. Mỗi vòng sửa gửi ảnh 390 và 1440 px + báo cáo đo của code |
| Tra cứu bảng màu, font, quy tắc UX theo loại sản phẩm (ui-ux-pro-max) | Chuyển phần tra cứu (CSV + BM25) sang TypeScript trong package mới `packages/design-kb`, kiểm bằng ca kiểm của skill gốc phải cho cùng thứ hạng (FR-70). Kết quả tra cứu đưa vào prompt cùng hướng taste |
| Trao đổi với người dùng ở bước duyệt (brainstorming) | M11: người dùng chọn hướng hoặc gõ yêu cầu sửa bằng lời; Agent hỏi lại tối đa 1 câu khi yêu cầu mơ hồ (cách hỏi theo brainstorming: 1 câu, có đề xuất kèm lý do) rồi vẽ lại |

## 3. Mục tiêu, không làm, không được xảy ra

**Mục tiêu E1**
- Agent UX/UI chạy sau G1, song song với Agent Kiến trúc; ghi `.aipso/design/ui/`.
- M11 đúng mockup đã duyệt: tab trang, ảnh 1440 + 390 px, 3 hướng phong cách kèm hướng đề xuất, khối "tự kiểm", ô yêu cầu sửa, nút "Duyệt giao diện", "Mở bằng trình duyệt".
- Bật "Tự dùng giao diện đề xuất" ở M1 thì không dừng, mockup vẫn xem được ở M4.

**Không làm trong E1 (để E2)**
- Đưa hệ thiết kế đã duyệt vào code khung (design tokens, component, layout theo vai trò) và Validator kiểm giao diện theo checklist.
- CI quét mạng trong thư mục skill của `.vsix`, workflow hằng tháng so bộ quy tắc web-design-guidelines.

**Không được xảy ra**
- Giao diện trông "AI làm" (căn giữa, thẻ icon, gradient mềm) – chính là thứ taste chống.
- AIPSO tự gọi mạng (tải font, ảnh, quy tắc). Mockup được phép *tham chiếu* Google Fonts và ảnh picsum như taste làm; khi không có mạng trình duyệt dùng font dự phòng trong `font-family`, ảnh rơi về khối màu – vẫn chụp được.
- Đóng gói script gọi API ngoài (`assets.mjs` của taste, script logo/nền của ui-ux-pro-max).
- Kẹt chạy khi máy không có Edge/Chrome.

## 4. Luồng

Agent tổng tách Agent UX/UI thành nhiều việc nhỏ để không vẽ lại khi không cần (cách 1 + 2 + 3 + 4, Tech Lead chọn):

- **ui-brief (code):** rút từ spec, domain, acceptance đúng phần giao diện cần (vai trò, luồng màn hình, tên trường, trạng thái, tên dự án). Phản biện sửa câu chữ requirement thì ui-brief không đổi → Agent tổng bỏ qua các việc UX/UI (cơ chế bỏ qua theo mã băm đầu vào đã có).
- **ux-direction:** chia hướng và vẽ trang đại diện; chỉ đọc đề tài, loại hệ thống, `uiStyle` và ui-brief, gần như không chạy lại.
- **ux-page-<trang>:** mỗi trang một việc (như Agent Trích xuất chia phần); đổi luồng của trang nào thì chỉ trang đó vẽ lại.
- **Chờ phân tích ổn định:** UX/UI chỉ bắt đầu khi G1 đạt và không còn phiếu mở cho spec, domain, acceptance (chậm hơn vài phút, không vẽ đi vẽ lại theo vòng phiếu).
- **Sửa theo phần đổi:** trang phải vẽ lại (yêu cầu sửa ở M11 hoặc luồng đổi) gửi AI HTML cũ + danh sách thay đổi, không vẽ từ đầu.
- **Giữ hướng đã duyệt:** đổi yêu cầu không xóa hướng đã chọn (màu, font, bố cục); chỉ hỏi duyệt lại khi có trang thêm mới hoặc trang đổi.

```
G1 đạt ──► Agent UX/UI ──────────────────────────────────────────► dừng ở M11 (hoặc tự duyệt)
           │ 1. Chọn trang chính (code)                                   │
           │ 2. Chia 3 hướng: taste draw.mjs + design-kb (code)            │ người dùng chọn hướng / gõ sửa
           │ 3. Vẽ trang đầu ở 3 hướng (3 lượt AI song song)               ▼
           │ 4. Chụp + đo, tự sửa ≤ 2 vòng mỗi hướng (AI nhìn ảnh)     vẽ các trang còn lại
           │                                                           theo hướng đã chọn, chụp, sửa ≤ 2 vòng
           └─ Kiến trúc chạy song song                                  ▼
                                                                    người dùng bấm "Duyệt giao diện" → design/ui/approved.json
```

1. **Chọn trang chính (code, tất định).** Từ luồng màn hình của Tiêu chí chấp nhận: mỗi vai trò lấy các bước đầu, bỏ trùng, tối đa **6 trang** (mockup M11 có 6 tab). Dữ liệu mẫu lấy từ entity và quy tắc của Mô hình nghiệp vụ (tên món, giá theo `money`, trạng thái theo ST-…).
2. **Chia 3 hướng (code).** `draw.mjs --app` (màn ứng dụng) hoặc `draw.mjs` (trang công khai) theo loại trang đầu; tham số `--brief` từ tên đề tài + loại hệ thống, gợi ý từ `uiStyle` ở M1 (`ban-hang`, `doanh-nghiep`, `am-cung`, `toi-gian`) và tra cứu design-kb. Đầu ra mỗi hướng: tên, ý tưởng, bảng màu, cặp font, bố cục mẫu.
3. **Vẽ trang đầu ở 3 hướng.** 3 lượt AI song song, mỗi lượt trả ghi chú trong `<notes>` rồi MỘT file HTML tự chứa trong khối ```html (không nhét HTML ~30.000 ký tự vào JSON; code tách khối và kiểm). Dữ liệu mẫu thật, không lorem. Hướng đề xuất do code chọn: điểm khớp cao nhất giữa design-kb và loại hệ thống; AI viết một câu lý do như khung chat trong M11.
4. **Chụp, đo, tự sửa.** Code chụp 390/768/1440 px bằng `cdp.mjs`, chạy `inspect.mjs` + kiểm AIPSO. Có lỗi đo hoặc AI tự chấm (theo `critique.md`) dưới ngưỡng → vòng sửa gửi ảnh + báo cáo; tối đa 2 vòng mỗi hướng, quá thì leo nấc FR-43.
5. **Dừng ở M11** (`AwaitUserError('M11', …)`) trừ khi `autoUi`. Người dùng chọn hướng hoặc gõ yêu cầu → Agent vẽ các trang còn lại (≤ 5) theo hướng đã chọn, cùng vòng chụp–sửa, rồi trình lại. Bấm "Duyệt giao diện" ghi mã băm vào `input/approvals.json` (`ui`), giống điểm duyệt thiết kế hiện có.

Vì sao vẽ 1 trang × 3 hướng trước rồi mới vẽ đủ trang (quyết định của Claude): vẽ đủ 6 trang × 3 hướng tốn gấp ~3 lần token mà người dùng chỉ giữ một hướng; một trang đại diện đủ để chọn phong cách. Mockup M11 cũng chỉ đặt 3 thẻ màu cạnh một bộ ảnh trang.

## 4b. Bộ quy tắc thiết kế thêm vào prompt (bài học lần vẽ thử 04/12)

Ngoài nguyên văn skill, mỗi lượt vẽ có khối "Quy tắc AIPSO" dưới đây. Mỗi quy tắc có lý do từ lần thử; quy tắc kiểm được bằng code thì thành cổng của việc (trượt thì làm lại theo FR-43), không chỉ nằm trong prompt.

| # | Quy tắc | Vì sao (lần thử) | Cổng bằng code |
|---|---|---|---|
| 1 | **Tên sản phẩm đúng tên dự án** ở thanh trên và `<title>`; không tự đặt tên khác | A tự đặt "Hẻm 24" thay "Quán Cà Phê Online" | Có: chuỗi tên dự án có trong header và title |
| 2 | **Mỗi đối tượng người ta nhận ra bằng mắt có hình** (món, sản phẩm, phòng, sách…): vẽ SVG nhỏ trong file từ chính đối tượng (hình dáng + màu của nó, cùng một ngôn ngữ hình phẳng theo bảng màu), không ảnh ngoài, không icon chung chung | B có ly vẽ theo màu từng món, Tech Lead chọn B vì có hình; A không tự nghĩ ra | Có: danh sách đối tượng có `<svg>` hoặc `<img>` mỗi dòng (inspect đếm) |
| 3 | **Việc chính một chạm, trong màn đầu:** nút chính (Đặt, Lưu, Gửi…) nằm trong 900 px đầu ở 1440 và trong thanh cố định đáy ở 390 | A đẩy nút "Đặt hàng" xuống dưới nếp gập | Có: đo vị trí nút chính ở 1440×900 |
| 4 | **Yếu tố riêng của sản phẩm** (signature element) đặt ở nơi đọc đầu tiên, mang màu nhấn duy nhất | B đưa dải giờ lấy lên đầu khung bên phải nên đọc ra ngay; A để dải đặc trưng dưới nếp gập | Không (AI tự chấm theo app-screens 2.7) |
| 5 | **Dòng finding dưới tiêu đề một dòng**, ≤ 90 ký tự ở 1440 | A viết 2 dòng dài | Có: số dòng của phần tử ngay dưới h1 |
| 6 | **Đủ chức năng của trang theo ui-brief:** mỗi requirement gắn trang có điều khiển thấy được (ví dụ chọn size **và topping**) | B thiếu topping; A có | Có: đối chiếu danh sách requirement của trang với nhãn `data-req` trong HTML |
| 7 | **Số liệu khớp nhau** (tổng từ các dòng, số đếm trên tab = số dòng hiện) và `console.assert` cho mọi tổng | B lần đầu ghi "9 món" mà hiện 6 | Có: lỗi console khi mở trang là trượt |
| 8 | **Không ghi đè `hidden`** bằng `display`; không `box-shadow` làm viền chọn | A lượt 1 hiện dòng 0đ đã ẩn; cả A và B dính cảnh báo shadow | Có: inspect/lint của taste |
| 9 | **Điện thoại là bố cục riêng:** chạm ≥ 44 px, không chữ nào cách mép < 16 px, mô tả không cắt cụt giữa chừng (ẩn phần phụ thay vì "...") | B cắt "6..."; A chạm mép phải | Có: inspect (edge-text, vùng bấm) |
| 10 | Tiếng Việt có dấu đầy đủ, đơn vị `đ` dấu chấm hàng nghìn, giờ 24h | — | Có: định dạng tiền và giờ trong text |

Vòng sửa có ảnh (đã chạy được) dùng bảng kiểm 7 câu của app-screens 2.7 cộng 10 quy tắc trên.

## 4c. Skill dùng ở từng bước (Tech Lead: "A kết hợp thêm skill")

Mỗi bước chỉ đưa skill bước đó cần; đưa mọi skill vào mọi lượt tốn thêm ~30k token mỗi lượt mà không đẹp hơn.

| Bước | Skill | Cách đưa vào | Token ước tính |
|---|---|---|---|
| 1. Chọn hướng | ui-ux-pro-max (phong cách, bảng màu, cặp font, quy tắc UX theo loại sản phẩm) | Code tra dữ liệu bằng `packages/design-kb`, chỉ đưa **kết quả tra** | ~2k |
| | taste `draw.mjs` | Code chạy, đưa bộ thông số | ~2k |
| 2. Vẽ trang | taste `SKILL.md` + `app-screens.md` (màn ứng dụng) hoặc `layout.md`, `type.md`, `colour.md` (trang công khai) | Nguyên văn | ~42k |
| | frontend-design `SKILL.md` | Nguyên văn | ~2,5k |
| | ui-ux-pro-max: quy tắc UX đúng loại trang | Code tra, chỉ đưa dòng khớp | ~1k |
| | Quy tắc AIPSO (mục 4b) | Nguyên văn | ~1k |
| 3. Tự rà và sửa (có ảnh) | taste `SKILL.md` + `critique.md` + `tells.md` | Nguyên văn (không gửi lại `app-screens.md`) | ~16k |
| | web-quality-skills `accessibility` + bộ quy tắc web-design-guidelines (đóng gói sẵn, khóa theo commit) | Nguyên văn | ~6k |
| | taste `inspect.mjs`, `lint.mjs` | Code chạy, đưa báo cáo | ~1k |
| 4. Trao đổi ở M11 | brainstorming | Rút thành quy tắc: hỏi tối đa 1 câu, luôn kèm đề xuất và lý do | ~0,5k |

Ước tính mỗi trang: lượt vẽ ~53k vào (lần thử 49k), lượt sửa ~35k vào (lần thử 68k) → ~90–100k vào mỗi trang, ít hơn lần thử dù dùng nhiều skill hơn. Các file skill thêm vào danh sách đóng gói (mục 6) và THIRD_PARTY_NOTICES.

## 5. Dữ liệu `.aipso/design/ui/`

| File | Nội dung | Ai ghi |
|---|---|---|
| `ui.json` (artifact `ui`) | 3 hướng (tên, ý tưởng, tokens: màu, font, bo góc, khoảng cách), hướng đề xuất + lý do, danh sách trang, kết quả đo từng trang/kích thước, số vòng sửa, hướng đã chọn | Agent UX/UI |
| `mockups/<hướng>/<trang>.html` | Mockup tự chứa | Agent UX/UI |
| `shots/<hướng>/<trang>-<390\|768\|1440>.png` | Ảnh chụp | Agent UX/UI (code) |
| `index.html` | Trang xem tổng: 3 hướng, mọi trang, link từng file – nút "Mở bằng trình duyệt" mở file này | Agent UX/UI (code) |
| `requests.jsonl` | Yêu cầu sửa bằng lời của người dùng ở M11 | Extension |

Kiểu dữ liệu ở `packages/contracts/src/extension/artifacts.ts` (theo skill `aipso-store-schema`). Không có bí mật trong `.aipso/`.

## 6. Những phần chạm vào

- `packages/design-kb` (mới): đọc CSV ui-ux-pro-max, BM25 bằng TS, test đối chiếu thứ hạng với ca kiểm gốc. Tuân R-MONO (tsup ESM+CJS).
- `apps/extension/skills/` (mới, đóng gói vào `.vsix`): file skill nguyên văn theo **danh sách cho phép**: taste (`SKILL.md`, `references/*`, `library/*`, `assets/{base,app}.css`, `assets/{base,charts}.js`, `scripts/{draw,inspect,lint}.mjs`, `scripts/lib/*`), frontend-design `SKILL.md`, ui-ux-pro-max `data/*.csv`, web-quality-skills `accessibility/SKILL.md`, bộ quy tắc web-design-guidelines (bản chụp khóa commit). Không đóng gói `assets.mjs`, script logo/nền. `THIRD_PARTY_NOTICES` cập nhật.
- `packages/llm`: `CompletionRequest.images?: { mediaType, base64 }[]`; ClaudeCode provider chuyển sang `--input-format stream-json` khi có ảnh; Anthropic/OpenAI thêm khối ảnh. Ảnh vào khóa cache (băm).
- `packages/core/src/team/agents/ux.ts` (mới): `uxTask`, các bước 1–5; prompt có phiên bản `ux-direction.v1`, `ux-page.v1`, `ux-fix.v1`, `ux-revise.v1`.
- `aipsoTasks`: thêm `uxTask` sau `critic`, song song `arch`; `scaffoldTask` chờ `ui` đã duyệt (để E2 dùng; E1 chưa đổi khung).
- Extension: màn M11 (webview), ảnh qua `asWebviewUri`, "Mở bằng trình duyệt" bằng `vscode.env.openExternal(Uri.file(index.html))`; thông điệp mới qua router kiểm zod; M4 thêm khối "Giao diện đã duyệt". M9 kiểm môi trường thêm dòng "Trình duyệt để chụp mockup".
- Đội Agent: hồ sơ `ux` trong `profiles.ts`, chạy `npm run agents:doc`.

## 7. Khi không có trình duyệt

Tìm Edge rồi Chrome/Chromium theo đường dẫn chuẩn Windows (như `cdp.mjs`). Không thấy: Agent vẫn vẽ, bỏ bước chụp và đo trong trình duyệt, chỉ còn kiểm bằng code (tương phản tính từ tokens, HTML có `meta viewport`, không chiều rộng cố định > 390 px); M11 hiện mockup bằng iframe `srcdoc` sandbox thay ảnh và một dòng vàng "Chưa chụp được: máy không có Edge/Chrome"; M9 báo cùng nội dung. Không chặn chạy.

## 8. Chi phí

**Đo thật (lần thử 04/12, Sonnet 5.5, gói Claude, 1 trang):** lượt vẽ 49.316 vào / 23.572 ra, 2,6 phút; lượt sửa có 2 ảnh 67.712 vào / 18.615 ra, 1,6 phút. Tổng 1 trang ≈ 117k vào, 42k ra, 4,2 phút (gói Claude quy ra ≈ $0,71). Token ra lớn hơn ước tính vì HTML ~30.000 ký tự.

**Ước tính ban đầu:**

Mỗi lượt vẽ: system ~20–30k token (skill nguyên văn, có cache prompt khi dùng API) + dữ liệu ~3k, ra ~8–15k (HTML+CSS). Vòng sửa có ảnh: thêm ~2–4k token mỗi ảnh. Đề quán cà phê (6 trang): 3 hướng × trang đại diện + 5 trang còn lại ≈ 8 trang × ~117k ≈ **0,9–1 triệu token vào, ~340k ra**, khoảng 15–20 phút nếu chạy tuần tự (song song 3 lượt thì ~8 phút). Cách giảm đã chốt: sửa theo phần đổi (mục 4), cache prompt phần skill khi dùng API key, cắt file tham chiếu không dùng ở bước đó. Báo trên M3 như các Agent khác. Đây là Agent tốn nhất đội; nếu đo thật vượt xa thì giảm file tham chiếu mỗi lượt trước khi giảm chất lượng.

## 9. Phương án đã cân nhắc

| Phương án | Được | Mất | Kết luận |
|---|---|---|---|
| **A. AIPSO tự đọc skill** (chọn) | Đúng SRS (không Python, không mạng, có kiểm bằng code), chạy cả gói Claude và API key, kiểm soát token và cổng | Phải tự dựng vòng nhìn–sửa và đóng gói skill | Tech Lead chọn, với điều kiện đẹp ngang B → mục 2 |
| B. Claude Code chạy agent có công cụ, nạp skill | Giống hệt cách Tech Lead dùng hằng ngày; tự lặp nhiều vòng | Khó đoán token và thời gian, cần thay script Python của ui-ux-pro-max, khó đưa vào cổng của Agent tổng | Vẽ thử cùng đề (mục 13): đẹp tương đương; ưu thế duy nhất Tech Lead thấy là hình minh họa → đưa vào A bằng quy tắc 2. Không chọn |
| A gọn: tóm tắt skill vào prompt, chỉ kiểm bằng code, không ảnh | Rẻ, nhanh | Mất đúng hai thứ làm B đẹp: đọc trọn skill và nhìn ảnh | Loại vì trái điều kiện "đẹp ngang B" |

## 10. Quyết định của Claude sau vòng kiểm của người dựng (Tech Lead xem lại)

1. **Một hướng, hai kiểu trang.** Đề có cả trang khách (trang công khai) và trang quản trị (màn ứng dụng). Hướng chia bằng `draw.mjs` theo trang đầu; kiểu trang còn lại lấy bằng `draw.mjs --app --keep palette,type` (hoặc ngược lại) để cùng màu và font. `ui.json` lưu cả hai bộ bố cục dưới một hướng. Không thêm lượt AI riêng.
2. **Phạm vi `packages/design-kb`.** Chuyển `search()` (CSV + BM25) và phần tra "sản phẩm → phong cách" dựa trên `products.csv` + `ui-reasoning.csv`. Ca kiểm FR-70: `tests/fixtures/relevance-cases.json` so với `relevance-baseline.json` (cùng thứ hạng). Không chuyển toàn bộ `design_system.py`. Truy vấn tiếng Anh: bảng ánh xạ cố định từ `uiStyle` + từ khóa loại hệ thống; Spec Agent đã có `systemType`, Agent UX/UI thêm 3–5 từ khóa tiếng Anh trong lượt chia hướng nếu bảng không khớp.
3. **Chọn trang chính.** Code ghép bước luồng có dạng đường dẫn (`/menu`, `/login`) hoặc tên màn; không đủ 3 trang thì lượt AI đầu (chia hướng) trả thêm danh sách trang (tối đa 6, mỗi trang: tên, vai trò, mục đích) dựa trên luồng và requirement. Không đợi thiết kế module (giữ song song với Kiến trúc).

## 11. Để người dựng quyết

Cấu trúc prompt chi tiết, cách cắt file tham chiếu theo bước, ngưỡng điểm tự chấm, cách bố trí test (AI giả trả HTML mẫu; test chụp thật chỉ chạy khi có Edge), tên thông điệp webview.

## 12. Rủi ro cần làm trước

1. ~~Gửi ảnh qua `claude -p`~~ **Đã gỡ (04/12):** `--input-format stream-json --output-format stream-json --verbose` với khối `image` base64 chạy được; AI chỉ ra lỗi chỉ thấy trên ảnh (nút bị cắt ở 390 px).
2. Script taste chạy trong runner đóng gói esbuild: kiểm đường dẫn `library/*.json` khi chạy từ `.vsix`.
3. Bộ quy tắc mục 4b chưa thử thật: việc đầu tiên của kế hoạch là chạy lại lần thử A với khối quy tắc (1 trang) và so với ảnh B.

## 13. Lần vẽ thử A và B (04/12)

Cùng đề `examples/cafe-20.json`, cùng hướng `achromatic-ledger` (seed 1834476619) do `draw.mjs --app --kind commerce --screens list` chia, màn "Đặt món" của khách.

| | A (claude -p không công cụ, Sonnet 5.5) | B (Claude Code có công cụ, Opus 5.5) |
|---|---|---|
| inspect.mjs --app | lượt 1: 2 FAIL, 5 WARN → sau vòng sửa có ảnh: 0/0 | 0/0 sau 2 vòng |
| Hơn | Chọn size và topping ngay trong dòng, mã giảm giá, điểm thành viên, dải hết hàng so với Chủ nhật trước | Hình ly cho từng món, dải giờ lấy đọc đầu tiên, nút chính trong màn đầu |
| Kém | Không hình, nút chính dưới nếp gập, tự đổi tên quán | Thiếu topping, lần đầu số đếm lệch |

Ảnh và file: `scratchpad/spike/compare.html` (máy tác giả, không đưa vào repo). Tech Lead chọn A kèm bộ quy tắc mục 4b.

### Lần thử lại sau khi thêm skill theo bước và 10 quy tắc (Task 2, 04/12) – Tech Lead: "đạt, design rất đẹp"

| | A mới (Sonnet 5.5) | B | A cũ |
|---|---|---|---|
| Hình riêng từng món | Có (ly vẽ theo màu nước, đá, topping) | Có | Không |
| Size và topping | Có | Thiếu topping | Có |
| Nút chính trong màn đầu 1440 px | Có | Có | Không |
| Yếu tố riêng (dải giờ lấy) ở chỗ đọc đầu | Có | Có | Không |
| Đúng tên dự án | Có | Có | Tự đặt "Hẻm 24" |
| inspect.mjs lượt 1 | 0 FAIL, 0 WARN | cần 2 vòng | 2 FAIL, 5 WARN |
| Token 1 trang | vẽ 53.281 vào / 27.541 ra (3,1 phút); sửa có ảnh 47.667 / 17.037 (1,5 phút); tổng ≈ 101k / 44,6k | ước 600–900k vào (không đo riêng) | 117k / 42k |

Bài học đã đưa vào code: (1) trần token ra 32k làm Claude CLI viết tiếp sang lượt mới và mất khối html → bước vẽ dùng 64k; (2) quy tắc đầy đủ khiến AI chép cả menu 30 món → quy tắc 7 giới hạn dữ liệu mẫu 8–12 dòng; (3) bước tự rà chỉ nạp skill rà soát (system 84k ký tự thay vì 146k) nên rẻ hơn 30% mà vẫn sửa đúng lỗi thấy trên ảnh.
