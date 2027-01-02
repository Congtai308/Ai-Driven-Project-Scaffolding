# Nhật ký sửa lỗi AIPSO

Mỗi lỗi một mục: triệu chứng người dùng thấy, bằng chứng trong `.aipso/`, nguyên nhân gốc, cách sửa, test chứng minh,
và **chỗ cùng kiểu cần để ý** khi nâng cấp. Mã lỗi `L-xx` được nhắc trong chú thích mã nguồn để lần theo.

Cách dò lỗi luồng Agent nhanh nhất (rút ra từ các lỗi dưới đây):

1. Mở `.aipso/` của dự án: `input/` (người dùng nhập gì, lúc nào), `issues/T-*.json` (phiếu, vòng, resolution),
   artifact cần xem (`meta.inputs`, `meta.runId`, `meta.producedAt`) và `runs/<runId>/` (sự kiện, lời gọi AI).
2. So **thời điểm người dùng nhập** (file trong `input/`) với **`producedAt` của artifact**: nhập sau mà artifact
   không đổi nghĩa là việc bị "Đã có, bỏ qua" (xem L-01).
3. Phiếu cùng `title` + `detail` lặp lại qua nhiều lần chạy nghĩa là Agent nhận phiếu không sửa được (xem L-03, L-04).

---

## L-01 · Dữ liệu người dùng đổi nhưng việc vẫn "Đã có, bỏ qua" (05/12/2026)

**Triệu chứng.** Ở M11 bấm "Chọn hướng này" sang hướng khác hoặc gửi "Yêu cầu sửa giao diện" thì không có gì đổi,
cảm giác bị đơ, không chọn qua lại được.

**Bằng chứng (`D:\cafe\.aipso`).** `input/ui-choice.json` = `accent-ladder` (15:01) nhưng `design/ui/approval.json`
vẫn `framed-sheet`, `requests: 0`; `input/ui-requests.jsonl` có "thêm size XL" (15:52) mà không lần vẽ nào dùng.
Bảng Đội Agent: `approve-ui`, `ux-pages` đều "Đã có, bỏ qua".

**Nguyên nhân gốc.** Checkpoint của Agent tổng (`packages/core/src/team/engine.ts`, `runOne`) chỉ băm artifact
đầu vào + `version`. Việc nào đọc thẳng `TeamInput`/`approvals` trong `run()` (lựa chọn M11, yêu cầu sửa, câu trả
lời M2, cách chạy, tên đề tài, nội dung tài liệu) thì dữ liệu đó không nằm trong checkpoint → đổi mà vẫn bỏ qua.

**Cách sửa.** Thêm `TeamTask.userInput` (`packages/core/src/team/types.ts`); engine băm vào `meta.inputs['@input']`.
Khai báo cho: `extract-*` (nội dung phần tài liệu), `extract`, `propose`, `confirm` (M2 + cách chạy), `spec`,
`domain`, `design`, `approve-design` (cách chạy), `ui-brief`, `approve-ui` (hướng, yêu cầu sửa, autoUi),
`ux-pages` (yêu cầu sửa), `approve-ui-final` (autoUi), `scaffold` (tên đề tài, thư mục).

**Test.** `engine.test.ts` "userInput … đổi thì việc và phần phía sau chạy lại";
`agents/user-input.test.ts` đổi từng loại dữ liệu và kiểm đúng việc thấy khác, việc không liên quan giữ cache.

**Cùng kiểu, cần để ý.** Thêm việc mới mà `run()` đọc bất cứ gì ngoài `ctx.inputs` → **phải** khai `userInput`
và thêm một ca vào `user-input.test.ts`. Đừng đưa cả `TeamInput` vào `userInput` (đổi một chỗ là chạy lại hết,
mất cache, tốn token); chỉ đưa đúng trường việc đó đọc.

---

## L-02 · M11 chọn hướng phải chạy cả đội Agent, bấm khi đang chạy thì mất lựa chọn (05/12/2026)

**Triệu chứng.** Muốn xem hướng khác phải bấm "Chọn", mà "Chọn" thì chạy đội Agent và nhảy sang tab Đội Agent;
bấm lúc đang vẽ thì báo "Đội Agent đang chạy" và lựa chọn bị bỏ.

**Nguyên nhân gốc.** `renderM11` chỉ hiện hướng `ui.chosen ?? recommended`; không có xem thử tại chỗ. Handler `ui`
trong `apps/extension/src/extension.ts` gọi `runProject` (mở M3) và `RunnerHost.start` từ chối khi đang chạy.

**Cách sửa.**
- Nút "Xem" mỗi hướng đổi ảnh ngay trong webview (`m11Preview` ở `webview/main.ts`), không chạy Agent.
- `ProjectView.uiChoice` (đọc `input/ui-choice.json`): thẻ "Đã chọn" theo lựa chọn mới nhất; khác bản đã vẽ thì
  hiện "Đang vẽ theo hướng đã chọn" và ẩn "Duyệt giao diện" (không duyệt nhầm bản cũ).
- Bấm "Chọn" cập nhật màn ngay (lạc quan) rồi mới gửi; gửi yêu cầu sửa thì báo "Đã gửi" ngay.
- Ở lại M11 (`runProject(dir, { stay: true })`); đang chạy thì tạm dừng và tự chạy lại khi dừng xong (`restartAfter`).
- CSS: M11 ở 390 px không tràn ngang, ảnh điện thoại tối đa 220 px.

**Test.** `webview/m11-view.test.ts` (xem thử, đang vẽ lại), `projects/view.test.ts` (uiChoice).

---

## L-03 · G3 trượt vì mẫu PROCESS.md tham chiếu `docs/API.md#auth` (05/12/2026)

**Triệu chứng.** Đề quán cà phê (không đăng nhập) dừng ở "Dựng khung project", G3 trượt.

**Bằng chứng.** `issues/T-001..T-004.json`: cùng `[prompt-anchor] PROCESS.md tham chiếu docs/API.md#auth – không có
tiêu đề tương ứng`.

**Nguyên nhân gốc.** `stack-packs/core/files/PROCESS.md.eta` có ví dụ cố định `` `docs/API.md#auth` ``. API.md chỉ có
mục `## <module>` của đề; đề không có module `auth` thì Validator báo lỗi. Đây là lỗi mẫu của AIPSO, Agent không sửa được.
Golden ShopVN có module `auth` nên không lộ.

**Cách sửa.** Bỏ anchor cố định trong ví dụ (ghi dạng chữ `docs/API.md#<module>`, không trong backtick).

**Test.** `generate.test.ts` "đề không có module auth … không tham chiếu anchor không tồn tại".

**Cùng kiểu, cần để ý.** Mẫu trong `stack-packs/**` chỉ được trỏ anchor tới tiêu đề **luôn có** (do renderer viết
cố định, vd. `docs/TESTING.md#4-unit-test-tối-thiểu`). Không trỏ tới tiêu đề sinh từ dữ liệu đề (module, entity, trang).
Thử nhanh: đổi tên một module trong fixture rồi sinh gói.

---

## L-04 · Bấm "Chạy tiếp" sau khi G3 trượt thì lại dừng, lặp mãi (05/12/2026)

**Triệu chứng.** Thông báo "Còn phiếu nghiêm trọng … bấm Chạy tiếp để chấp nhận phần còn lại và đi tiếp", bấm thì
chạy một lúc rồi dừng y như cũ.

**Bằng chứng.** T-003 `resolution: accepted` (người dùng chấp nhận), ngay sau đó T-004 mở lại cùng nội dung.

**Nguyên nhân gốc.** Chấp nhận chỉ đóng phiếu cũ; khung dựng lại gặp đúng lỗi đó và mở phiếu mới, mà vòng sửa đã hết
→ dừng lại. Thêm nữa khung chỉ ghi ra đĩa khi G3 đạt, nên dù đi tiếp cũng không có khung để mở.

**Cách sửa.**
- `engine.ts`: phiếu mới trùng `artifact` + `title` + `detail` với phiếu đã `accepted` (từ lần chốt M2,
  `ticketsSince`) thì ghi nhận luôn, không chặn.
- `agents/build.ts` (scaffold): luôn ghi khung; `BAO-CAO-KHUNG.md` ghi số lỗi Validator; G3 vẫn báo trượt đúng sự thật.

**Test.** `engine.test.ts` "Chạy tiếp sau khi chấp nhận phiếu: … không dừng lặp" (trượt khi bỏ phần sửa).

**Đã xử lý tiếp ở L-07:** lỗi Validator do mẫu (L-03) không còn bị gửi cho Thiết kế module.

**Bổ sung (dự án cũ).** Artifact ghi trước bản này chưa có `@input` nên mọi việc khai `userInput` sẽ lệch checkpoint.
Việc dùng AI (có `version`) được giữ kết quả khi artifact chưa có `@input`, không gọi AI lại cả đội khi cập nhật
AIPSO; việc chạy bằng code (duyệt, chốt, dựng khung) vẫn kiểm lại vì rẻ. Kiểm bằng mô phỏng trên bản sao
`D:\cafe\.aipso` với AI giả: chỉ `confirm`, `approve-*`, `ui-brief`, `extract` (gộp, code) chạy lại; `ux-pages` vẽ lại
theo `accent-ladder` + "thêm size XL". Test: `engine.test.ts` "dự án cũ (artifact chưa có @input)…".

---

## L-05 · Cổng đã đạt lại hiện "chưa" sau khi chạy tiếp (05/12/2026)

**Triệu chứng.** Ảnh M3: G1 chưa, G2a chưa nhưng G2 đạt, dù phân tích đã qua G1 từ trước.

**Nguyên nhân gốc.** Việc được bỏ qua (checkpoint khớp) không phát sự kiện `gate`; snapshot của lần chạy mới bắt đầu rỗng.

**Cách sửa.** `engine.ts`, nhánh bỏ qua: việc có `gateId` thì tính lại `gate(prev.data)` và phát kết quả. Bản được
ghi nhờ chấp nhận phiếu (G3 còn lỗi) vẫn báo trượt, không báo đạt sai.

**Test.** `engine.test.ts` "việc có cổng được bỏ qua…", "bỏ qua bản được ghi nhờ chấp nhận phiếu…".

---

## L-06 · Phiếu "Đã sửa" mà không sửa gì, tốn thêm vòng (05/12/2026)

**Triệu chứng.** Phiếu T-001 hiện "Đã sửa" nhưng G3 trượt y như cũ, rồi T-002, T-003 lặp lại.

**Nguyên nhân gốc.** Agent nhận phiếu chạy lại xong là engine đóng phiếu `fixed`, không xét kết quả có đổi không.
Thiết kế module chạy bằng code nên ra y hệt; lỗi nằm ở mẫu (L-03), Agent không sửa được.

**Cách sửa.** Chạy lại theo phiếu (`round > 0`) mà mã băm kết quả không đổi thì xử lý như phiếu hết vòng
(`settleExhausted`): "Có điểm duyệt" dừng hỏi ngay sau 1 vòng thay vì 2, "Agent tự quyết" ghi nhận và đi tiếp.

**Test.** `engine.test.ts` "Agent nhận phiếu chạy lại mà kết quả y hệt…".

**Cùng kiểu, cần để ý.** Việc mở phiếu phải gửi đúng Agent sửa được lỗi đó. Lỗi do mẫu của AIPSO (`stack-packs`)
không Agent nào sửa được; từ L-07 không mở phiếu cho loại lỗi này nữa.

---

## L-07 · Lỗi do mẫu của AIPSO bị gửi phiếu cho Thiết kế module (05/12/2026)

**Triệu chứng.** G3 trượt vì lỗi của chính AIPSO (vd. L-03), phiếu gửi Thiết kế module; Agent chạy lại không đổi gì,
tốn vòng rồi dừng chờ người dùng.

**Nguyên nhân gốc.** `scaffoldTask` (`packages/core/src/team/agents/build.ts`) gửi mọi lỗi Validator (trừ chữ mơ hồ
của REQUIREMENTS.md) cho Thiết kế module, kể cả lỗi tham chiếu/anchor giữa các tài liệu khung do mẫu stack-pack và bộ
ghép PROMPT/TASKS sinh ra, thứ không Agent nào sửa được.

**Cách sửa.** `isAipsoTemplateError` (check `prompt`, `prompt-anchor`, `prompt-tham-chiếu`): không mở phiếu, không tính
vào lỗi G3, ghi thành cảnh báo có nhãn `[lỗi mẫu AIPSO]` trong `design/scaffold.json` (M4 "ghi chú của Validator") và
khối cảnh báo đầu `BAO-CAO-KHUNG.md` để người dùng báo nhóm phát triển. CLI/golden (`validatePackage`) vẫn coi là lỗi,
nên lỗi mẫu vẫn bị chặn ở `npm run golden` và test khi phát triển.

**Test.** `agents/team.test.ts` "lỗi do mẫu của AIPSO…": chép stack-packs ra thư mục tạm, chèn anchor sai vào
PROCESS.md.eta; kiểm không có phiếu từ Dựng khung, G3 đạt, cảnh báo và báo cáo có nhãn.

**Cùng kiểu, cần để ý.** Thêm loại kiểm mới trong `validate.ts` thì quyết định ngay: Agent nào sửa được (gửi phiếu
đúng Agent sở hữu) hay lỗi của AIPSO (thêm vào `isAipsoTemplateError`). Đừng để rơi vào nhánh mặc định "gửi Thiết kế module".

---

## L-08 · Khung lệch từ điển dữ liệu của SRS; yêu cầu đổi nghiệp vụ ở M11 không tới khung (06/12/2026)

**Triệu chứng.** Đề Cà Phê Mộc (`D:\caphe\quancafe`): Spec và Mô hình nghiệp vụ đúng SRS nhưng `schema.prisma` sai:
enum size `CHAR, CHI_NHAN_S, M, L` (mặc định `CHAR`), enum `CHI_NHAN_ROLE_STAFF`, `ma_mon`/`ma_don` VARCHAR(255) thay vì
VARCHAR(20), có cả bảng `User` lẫn `AdminAccount`, bảng/cột tên tiếng Anh (`menu_items`) khác SRS (`ma_mon`, `gia_S`).
Có thêm trang `/quan-tri/nhan-vien/moi` dù đã chốt "tài khoản tạo sẵn bằng seed". Mockup có id `ang-nhap-…` (mất "Đ").
Gõ "thêm size XL" ở M11 thì mockup có XL nhưng CSDL, API vẫn S/M/L.

**Nguyên nhân gốc.**
- `domainToData` (`packages/core/src/team/agents/data.ts`) đọc giá trị enum bằng cách cắt chữ trước dấu `;` của rule, không
  hiểu "CHAR(1), chỉ nhận S, M, L"; chỉ đọc độ dài dạng "tối đa n ký tự", bỏ qua `VARCHAR(n)`; chỉ nhận entity tài khoản
  khi mã là ENT-USER/ACCOUNT nên thêm User thứ hai; bảng đặt theo tên tiếng Anh, không có tên cột.
- Prompt `interface-api.v3` bắt buộc `POST /auth/register` và Validator cũng bắt buộc, nên AI bịa trang tạo tài khoản.
- `pageId` (`ux-brief.ts`) chỉ thay `đ` thường; `Đ` không tách được bằng NFD nên bị xóa.
- Yêu cầu M11 chỉ là dữ liệu của Agent UX/UI; không có đường về chủ dữ liệu (Spec, Mô hình nghiệp vụ).

**Cách sửa.**
- `data.ts`: enum hiểu "chỉ nhận/chỉ gồm", bỏ kiểu SQL; không tự đặt mặc định khi đề không nêu; độ dài từ `VARCHAR(n)`,
  giờ `HH:mm` dài 5; entity có trường mật khẩu là entity đăng nhập (tenDangNhap → email, matKhauHash → passwordHash,
  vaiTro → role, cột giữ tên của đề); bảng theo tên thực thể của đề (`don_hang`), cột snake_case (`EntityField.column`,
  Prisma `@map`); khóa ngoại theo mã khi trường ref trùng tên trường duy nhất của entity đích (`ref.key`, `ma_don`).
- `validate.ts`: chỉ đòi endpoint đăng ký khi có vai trò `customer` (hoặc test cần tài khoản mới). Prompt lên
  `interface-api.v4`/`interface-ui.v4`: không thêm endpoint, trang cho chức năng đề không nêu.
- `pageId`, `knowledge/store.ts`: thay `đ` cả hoa lẫn thường.
- M11: extension nhận ra yêu cầu đổi nghiệp vụ (`businessChangeHint`, `@aipco/contracts`), hỏi lại; người dùng xác nhận thì
  mở 2 phiếu (Spec, Mô hình nghiệp vụ) trong `.aipso/issues/`, Chạy tiếp thì hai Agent làm lại theo phiếu và phần sau làm lại.

**Test.** `data.test.ts` "đúng từ điển dữ liệu SRS…", `scaffold/s1.test.ts`, `generate.test.ts` "đăng ký tài khoản chỉ bắt
buộc…", `ux-brief.test.ts` "giữ chữ Đ", `change-request.test.ts`, `view.test.ts` "yêu cầu đổi nghiệp vụ…", `m11-view.test.ts`.

**Cùng kiểu, cần để ý.** Rule của Mô hình nghiệp vụ là văn tự do của AI: đọc thêm mẫu câu thì thêm test bằng rule thật.
Mọi chỗ bỏ dấu tiếng Việt phải thay `đ` bằng cờ `i` (`/đ/gi`). Yêu cầu người dùng gõ ở màn sau (M11, M4) có thể chạm
nghiệp vụ: phải có đường về chủ dữ liệu bằng phiếu, không để Agent phía sau tự sửa phần của mình.

---

## L-10 · Unit test backend của khung không import được PrismaService (06/12/2026)

**Triệu chứng.** Thêm test cho health check (dùng `PrismaService`) thì Jest báo
`Cannot find module './internal/class.js' from 'src/generated/prisma/client.ts'`. Mọi unit test service có dùng Prisma
(Build Agent sẽ viết) đều hỏng như vậy; test cũ chỉ đạt vì không import Prisma.

**Nguyên nhân gốc.** Prisma 7 (generator `prisma-client`) sinh client import bằng đuôi `.js`; cấu hình Jest do
`renderScaffoldS1` (`packages/core/src/scaffold/s1.ts`) sinh không có `moduleNameMapper`, nên ts-jest tìm file `.js`
không tồn tại.

**Cách sửa.** `jest.moduleNameMapper: { '^(\.{1,2}/.*)\.js$': '$1' }` trong `backend/package.json` của khung. Cùng đợt:
health check tách `HealthService.dbOk()` (`SELECT 1`), controller trả 503 khi DB lỗi (quy tắc cấm Prisma trong controller).

**Test.** `generate.test.ts` "Jest của backend hiểu import đuôi .js…", "health kiểm PostgreSQL…". Chạy thật trên khung Cà Phê
Mộc: jest health 2/2; `/api/health` 200 `{"status":"ok","db":"ok"}`, tắt DB thì 503; G3 chạy thật 6/6 bước đạt.

**Cùng kiểu, cần để ý.** Nâng phiên bản thư viện có đổi kiểu module (ESM, đuôi `.js`) thì chạy thử `npm test` của khung
với một test import mã sinh ra, không chỉ test có sẵn.

## L-11 · Web build xong nhưng frontend không gọi được API: Vite không đọc .env gốc (06/12/2026)

**Triệu chứng.** Chạy thật Build Agent trên đề Cà Phê Mộc: mọi phần qua G4 (lint, typecheck, build, test, health có
PostgreSQL), API `/api/menu` trả đúng dữ liệu seed, nhưng mở `/menu` thì trang lỗi `menu.map is not a function`.

**Nguyên nhân gốc.** `.env` của khung nằm ở gốc (dùng chung backend, frontend), nhưng `frontend/vite.config.ts` do stack
pack sinh không đặt `envDir`, nên Vite chỉ tìm `.env` trong `frontend/`. `VITE_API_URL` rỗng, axios gọi `/menu` vào
chính Vite, nhận về `index.html` (chuỗi) thay vì mảng món. Lỗi mẫu của AIPSO, mọi khung đều dính; G4 không bắt được
vì không mở trang trên trình duyệt (Test Agent đang tắt nên không có e2e).

**Cách sửa.** `envDir: '..'` trong `stack-packs/combos/react-nestjs-postgres/files/frontend/vite.config.ts.eta`.
Cùng đợt: "Mở website" ở M4 mở `/` nếu đề có, không thì trang công khai đầu tiên (đề Cà Phê Mộc không có `/`).

**Test.** `generate.test.ts` "frontend đọc .env ở gốc khung…"; `build-actions.test.ts` "Mở website mở trang đầu tiên…".
Vá vào bản chép đã build: `/menu` hiện 5 món từ seed, có giá theo size.

**Cùng kiểu, cần để ý.** G4 đạt không có nghĩa là trang chạy được: biến môi trường của frontend, proxy, đường dẫn API chỉ
lộ ra khi mở trang. Khi bật lại Test Agent (e2e) thì task tích hợp phải chạy e2e; trước đó, chạy thật nhớ mở từng trang.

## L-12 · Cổng 5432 bị dự án khác giữ: khung dựng lại 3 lần, màn duyệt kiến trúc hiện lại (07/12/2026)

**Triệu chứng.** Chạy thật đề Quán Cà Phê Online (chế độ Có điểm duyệt): sau khi duyệt giao diện, G3 chạy, rồi M3 lại
hiện "Chờ bạn duyệt" kiến trúc; duyệt xong lại dựng khung, G3, lại bắt duyệt. Ba vòng, mỗi vòng khoảng 8 phút và
70–90 nghìn token của Agent Thiết kế.

**Nguyên nhân gốc.** Container PostgreSQL của dự án cũ (`D:\caphe\quancafe`, compose project `quancafe`) đang giữ cổng
5432. G3 chỉ kiểm cổng 4000, nên bước Health lỗi. Agent sửa khung "chữa" bằng cách đổi cổng DB sang 5433 trong
`docker-compose.yml` và `scripts/doctor.config.json`. Hai file này không có trong danh sách file của stack pack, nên bị
xếp là "sinh từ thiết kế" và mở phiếu cho Agent Thiết kế. Thiết kế làm lại (AI ra bản khác) làm mã băm thiết kế đổi,
nên điểm duyệt cũ mất hiệu lực và khung dựng lại; G3 lại lỗi cùng cổng. Lỗi môi trường bị coi là lỗi khung.

**Cách sửa.** G3 kiểm cổng 5432 trước khi chạy: container của chính khung thì chạy tiếp; container dự án khác thì dừng,
nêu tên container và thư mục; chương trình ngoài Docker thì dừng báo tắt (`runtime/g3-checks.ts`, đọc
`docker ps --filter publish=5432 --format json`). Agent sửa khung không được sửa `docker-compose.yml`,
`scripts/doctor.config.json` (cổng cố định R-CFG, `runtime/fix-guard.ts`). File môi trường (`docker-compose.yml`,
`doctor.config.json`, `.env*`) xếp là file stack pack, không mở phiếu cho Thiết kế (`agents/g3.ts`).

**Test.** `g3-checks.test.ts`: cổng 5432 bị dự án khác giữ (dừng, nêu container và thư mục), là DB của chính khung (chạy
tiếp), bận ngoài Docker (dừng).

**Cùng kiểu, cần để ý.** Lỗi do máy (cổng, Docker, ổ đĩa, mạng) phải dừng báo người dùng, không đưa cho Agent sửa: Agent sẽ
"sửa" bằng cách đổi cấu hình, rồi lỗi lan sang thiết kế. Phiếu gửi Thiết kế chỉ nên mở khi file thật sự sinh từ thiết kế.

## L-13 · Build xong 9/9 phần nhưng danh sách dự án báo "Tạm dừng ở bước 4" (16/12/2026)

**Triệu chứng.** Đề WEB Tin Tức: trang dự án hiện Xong, Build G4 đạt, 39/39 task; thẻ "Đang nghỉ" và danh sách dự án lại
ghi "Tạm dừng (bạn tạm dừng)", "Tạm dừng ở bước 4", vạch thứ tư màu vàng, nút "Chạy tiếp" vẫn hiện.

**Nguyên nhân gốc.** Người dùng bấm Tạm dừng khi phần cuối (`build-integration`) đang chạy. Agent tổng không giao việc
mới nhưng để việc đang chạy làm xong; việc đó qua G4 và commit, bước build thành `done`. Hết vòng lặp, Agent tổng chỉ
xem cờ tạm dừng (`stop = 'user'`) mà không xem còn việc nào chưa xong, nên trả `paused` và ghi `run.json` là
`paused/user`. Danh sách dự án đọc trạng thái từ lần chạy cuối, nên báo tạm dừng dù không còn gì để chạy tiếp.

**Cách sửa.** `engine.ts`: trước khi trả `paused`, nếu mọi việc trong phạm vi lần chạy đã `done` thì bỏ lý do dừng,
lần chạy là `done` (áp cho cả tạm dừng của người dùng lẫn chạm ngân sách đúng lúc việc cuối xong).

**Test.** `engine.test.ts`: "bấm Tạm dừng khi việc cuối đang chạy, việc đó vẫn xong: lần chạy là done". Test cũ
"control.paused giữa chừng → paused user" vẫn giữ (còn việc chưa chạy thì vẫn là tạm dừng).

**Cùng kiểu, cần để ý.** Trạng thái hiển thị phải suy từ việc còn lại, không chỉ từ cờ điều khiển. Dữ liệu đã ghi sai
trước bản sửa được sửa tự động khi mở danh sách dự án hoặc dashboard (`projects/repair.ts`): `modules/_integration/module.json`
do chính lần chạy đó ghi và G4 đạt thì lần chạy thành `done`, bước build thành `done` (chỉ khi đó là lần chạy cuối,
không có `run.lock`). Test: `repair.test.ts`, `registry.test.ts`.

## L-14 · Nâng cấp cách đọc tài liệu (S2-68) làm dự án cũ trích xuất lại và cả đội chạy lại (17/12/2026)

**Triệu chứng (bắt được khi rà lại sau S2-68, chưa xảy ra với người dùng).** Dự án nhập "Từ tài liệu yêu cầu" đã qua M2,
đã dựng khung (vd. WEB Tin Tức). Sau khi cài bản có S2-68, bấm "Chạy tiếp" thì Agent Trích xuất chạy lại bằng AI.

**Nguyên nhân gốc.** Mỗi lượt trích một phần khai `userInput` là văn bản của phần đó, và có phiên bản prompt. S2-68 đổi
văn bản (bảng Markdown, đề mục PDF, bỏ mục thuật ngữ) và tăng `extract.v2`, nên checkpoint không khớp: AI trích lại, kết
quả khác (AI không tất định) nên mã băm `extracted` đổi, Spec, Nghiệp vụ, Tiêu chí, Phản biện, Kiến trúc, Thiết kế chạy
lại, câu trả lời đã chốt ở M2 và điểm duyệt mất hiệu lực, khung phải dựng lại.

**Cách sửa.** Extension xem kết quả trích xuất lần trước còn dùng được không (`keptExtraction` trong
`runner/team-input.ts`): đúng danh sách file tài liệu hiện tại và không file nào sửa sau `meta.producedAt`. Còn dùng được
thì `extractTasks(docs, keep)` chỉ có một việc bằng code trả lại đúng kết quả cũ, cùng mã băm nên các bước sau được bỏ
qua. File kết quả hỏng thì trích lại, không làm hỏng lần chạy. Người dùng sửa hoặc thêm tài liệu thì vẫn trích lại.

**Test.** `team-input.test.ts`: giữ khi tài liệu không đổi; trích lại khi sửa tài liệu, thêm file, file kết quả hỏng.
`extract.test.ts`: có kết quả cũ thì chỉ một việc, không có lượt AI.

**Cùng kiểu, cần để ý.** Sửa Agent phía trước (prompt, cách chuẩn bị đầu vào) là đổi mã băm của mọi bước phía sau. Trước
khi đổi `userInput` hay tăng phiên bản prompt của một Agent, hỏi: dự án đã qua bước này bấm "Chạy tiếp" thì có bị làm lại
cả đội không? Nếu có, giữ kết quả cũ khi dữ liệu người dùng không đổi (như ở đây) hoặc theo kiểu `legacy` của L-01.

## L-15 · Tăng phiên bản prompt làm mọi dự án cũ chạy lại Agent đó và cả đội phía sau (17/12/2026)

**Triệu chứng (bắt được khi rà, trước khi xảy ra).** Muốn sửa prompt Spec để phòng lỗ hổng (L-16) thì phải tăng
`spec-requirements.v3` lên v4 (R-LLM-2). Checkpoint so cả `@version`, nên mọi dự án đã qua phân tích bấm "Chạy tiếp" sẽ
gọi AI viết lại requirements, kéo Nghiệp vụ, Tiêu chí, Phản biện, Kiến trúc, Thiết kế, khung chạy lại như L-14.

**Nguyên nhân gốc.** "Đổi cách làm thì kết quả cũ không dùng được" đúng cho việc chưa ai dùng, sai cho kết quả mà người
dùng đã duyệt và các bước sau đã xây lên.

**Cách sửa.** `engine.ts`: khi chỉ `@version` khác (mọi đầu vào khác giữ nguyên, dữ liệu không bị sửa tay, không có phiếu
mở) và đã có việc phía sau ghi kết quả dựa trên đúng mã băm này (`consumed`), giữ kết quả cũ. Chưa việc nào dùng (ví dụ
dừng ngay sau việc đó) thì làm lại theo prompt mới. Cache LLM vẫn theo phiên bản prompt nên không trả kết quả cũ cho đầu
vào mới.

**Test.** `engine.test.ts`: giữ khi đã được dùng; làm lại khi chưa được dùng; test cũ "đổi version thì chạy lại" vẫn đạt.

**Cùng kiểu, cần để ý.** Muốn dự án cũ thật sự dùng prompt mới (sửa lỗi nặng của prompt) thì phải có thao tác người dùng
chủ động chạy lại bước đó, không dựa vào tăng phiên bản.

## L-16 · Phản biện tìm 9 lỗ hổng, vòng 2 đọc lại cả đặc tả chỉ để ghi lại (17/12/2026)

**Triệu chứng.** Đề WEB Tin Tức (66 requirement, Haiku qua gói Claude): Phản biện gọi 10 lượt (2 vòng × 5 lô, khoảng
55 nghìn token mỗi lượt), Tiêu chí sinh lại cả bộ kịch bản 3 lần (khoảng 180 nghìn token mỗi lần); M3 vẫn hiện 9 lỗ hổng
và 7 chỗ code chấm.

**Nguyên nhân gốc.** (1) Vòng 2 Phản biện (sau khi sửa theo phiếu) đọc lại mọi lô dù chỉ lô có lỗi nặng được sửa, và vòng
2 không mở phiếu nên chỉ để ghi lại. (2) 5/9 lỗ hổng cùng một kiểu: thao tác trên bản ghi có sẵn thiếu lỗi "không tồn
tại / sai trạng thái" (R50, R61, R62, R64, R65); prompt Spec không đòi, còn tự bảo "chọn mặc định hợp lý" (từ G1 chấm mơ
hồ). (3) Tiêu chí không được xem tên trường của entity nên tự đặt (`thoi_diem_xuất_ban`).

**Cách sửa.** `critic.ts`: vòng duyệt lại chỉ gọi AI cho lô từng có lỗi nặng, lô khác giữ kết quả vòng đầu (trong cùng lần
chạy). `analysis.ts`: Spec nhận danh sách từ G1 chấm mơ hồ (`agents/vague.ts`, dùng chung với Phản biện) và quy tắc lỗi
trạng thái, thao tác hàng loạt, dữ liệu hệ thống tự đặt (`spec-requirements.v4`); Tiêu chí nhận tên trường và vòng đời
(`acceptance.v4`); `fixFieldTypos` sửa bằng code tên trường gõ có dấu. Dự án cũ không chạy lại nhờ L-15.

**Test.** `critic.test.ts` (vòng 2 chỉ gọi lô có lỗi nặng), `analysis.test.ts` (prompt Spec, dữ liệu Tiêu chí, sửa tên
trường). Chưa chạy AI thật để đo số lỗ hổng sau sửa.

**Cùng kiểu, cần để ý.** Lỗi Phản biện bắt lặp lại theo kiểu thì đưa thành quy tắc cho Agent viết ra (phòng từ gốc) hoặc
kiểm bằng code; đừng để AI tìm rồi sửa vòng vòng.

## L-18 · Tiêu chí chấp nhận sinh lại cả bộ kịch bản mỗi khi có phiếu (17/12/2026)

**Triệu chứng.** WEB Tin Tức (66 requirement): Tiêu chí gọi 6 lượt, khoảng 510 nghìn token vào và 280 nghìn token ra.
Phiếu T-001 (Nghiệp vụ) và T-002 (Tiêu chí) mỗi phiếu chỉ nêu một kịch bản, nhưng mỗi lần làm lại AI viết lại toàn bộ
khoảng 200 kịch bản (khoảng 180 nghìn token mỗi lần).

**Nguyên nhân gốc.** Tiêu chí là một lượt AI cho cả đề; phản hồi của phiếu nằm trong prompt nên mọi lần làm lại là một
lượt mới, không trúng cache, không giữ được phần đúng.

**Cách sửa.** `agents/accept.ts` (tách khỏi `analysis.ts`): chia lô 15 requirement chạy song song, cộng một lượt nhỏ cho
luồng màn hình (`acceptance.v5`, `acceptance-flows.v1`). Mỗi lô chỉ mang quy tắc BR và vòng đời ST gắn với requirement
của lô. Phản hồi nêu mã (R20, AC-R20-2) chỉ gửi lô chứa requirement đó; dòng không nêu mã gửi mọi lô. Lô không có phản hồi
gửi y hệt lần trước (cùng system, nấc thường) nên trúng cache, 0 token. Lô thiếu happy/error/edge thì hỏi lại đúng lô đó
một lần ngay trong việc (G1 không phải ghi "thiếu kịch bản"). Dự án cũ không chạy lại nhờ L-15 (đã kiểm trên WEB Tin Tức:
spec, domain, acceptance, extracted đều đã được bước sau dùng đúng mã băm).

**Test.** `accept.test.ts`: chia lô và lọc dữ liệu theo lô; phiếu nêu R20 chỉ lô 2 nhận phản hồi, lô 1 và 3 gửi y hệt;
thiếu edge thì hỏi lại đúng lô; phản hồi chung gửi mọi lô. `team-fixture.ts` thêm lượt luồng màn hình.

**Cùng kiểu, cần để ý.** Nghiệp vụ sửa theo phiếu mà đổi quy tắc hay vòng đời dùng chung thì các lô dùng phần đó viết lại
(đúng, vì dữ liệu đổi). Spec vẫn là một lượt cho cả đề (khoảng 190 nghìn token, đầu ra 80 nghìn): chỗ tốn nhất còn lại.

## L-19 · Cổng bận, ổ đĩa đầy mà màn hình báo "Chờ bạn duyệt", bấm Chạy tiếp mãi vẫn dừng (17/12/2026)

**Triệu chứng.** WEB Tin Tức ngày 16/12: 3 lần chạy dừng sau 0,5 giây ở M3 (08:18), 3 lần dừng sau 0,3 giây ở M4
(08:35–08:38). Danh sách dự án và màn Đội Agent hiện "Chờ bạn xác nhận", có nút "Duyệt và chạy tiếp".

**Nguyên nhân gốc.** Chặn do máy (G3: Docker tắt, cổng 4000 bận; bước kiểm trước build: ổ đĩa dưới 3 GB, RAM thiếu) ném
`AwaitUserError('M3'|'M4')` nên Agent tổng dừng với lý do `review`. Lời nhắn thật ("Cổng 4000 đang bận…", "Ổ đĩa còn
1.2 GB…") chỉ nằm trong sự kiện, `run.json` không lưu, danh sách dự án và dashboard không thấy.

**Cách sửa.** `EnvBlockedError` (types.ts); Agent tổng dừng với lý do `env` kèm lời nhắn (engine.ts). G3, phiên build và
bước kiểm trước build dùng lỗi này. `PauseReason` thêm `env`; `run.json` lưu `pauseDetail`; danh sách dự án ghi "Máy chưa
sẵn sàng: <lời nhắn>", dashboard, Story, Đội Agent có nhãn; VS Code hiện thông báo lời nhắn ngay khi dừng.

**Test.** `engine.test.ts`, `g3.test.ts`, `build-agent.test.ts`, `review-fixes.test.ts`, `child.test.ts`,
`projects-view.test.ts`.

**Cùng kiểu, cần để ý.** `AwaitUserError` chỉ dùng khi người dùng phải quyết ở một màn (M2, M3, M11). Việc người dùng phải
làm ngoài AIPSO (tắt chương trình, bật Docker, dọn ổ đĩa) dùng `EnvBlockedError`.

## L-20 · Cổng F-SRS bắt AI viết lại cả đề xuất khi một FR bị tách đôi; đếm nhầm khi mô tả nhắc mã hai lần (17/12/2026)

**Triệu chứng.** WEB Tin Tức 14/12 07:59–08:00: lượt đề xuất 59 nghìn token rồi lượt làm lại 43 nghìn token.

**Nguyên nhân gốc.** FR tách thành nhiều chức năng thì cổng trượt và AI viết lại cả đề xuất, trong khi gộp là việc làm
được bằng code. Cổng đếm số lần nhắc mã chứ không đếm số chức năng, nên mô tả "(FR-01) … theo FR-01" bị coi là tách đôi.

**Cách sửa.** `asklevel.ts`: `mergeSplitFr` gộp về chức năng đầu (mô tả nối, ưu tiên cao nhất) trước khi chấm cổng;
`frGate` đếm theo chức năng. Thiếu FR vẫn để AI quyết (có thể thuộc lộ trình).

**Test.** `asklevel.test.ts`. Khoảng trống 4–19 phút sau lượt đề xuất ở các lần chạy 14/12 chưa rõ nguyên nhân (không có
nhật ký sự kiện của các lần đó); cần một lần chạy thật để quan sát.

## L-21 · Nghiệp vụ và Spec viết lại toàn bộ khi chỉ một mã bị phiếu nêu (17/12/2026)

**Triệu chứng.** WEB Tin Tức: Nghiệp vụ sửa theo phiếu 82 nghìn token (viết lại cả mô hình); Spec lượt làm lại 94 nghìn
vào, 63 nghìn ra.

**Nguyên nhân gốc.** Làm lại theo phiếu hay cổng là một lượt viết đầy đủ, dù phản hồi chỉ nêu một vài mã.

**Cách sửa.** `analysis.ts`: trong cùng lần chạy, khi có phản hồi và đã có bản trước, Nghiệp vụ trả chỉ phần thay đổi
(`domain-fix.v1`: mục theo mã ROLE/ENT/BR/ST, mã cần bỏ), Spec viết lại chỉ requirement được nêu (`spec-fix.v1`); code
ghép và kiểm schema. Ghép hỏng, phản hồi không nêu mã requirement (Spec) hoặc lần chạy mới chưa có bản trước thì viết lại
đầy đủ như cũ. Dự án cũ không chạy lại nhờ L-15.

**Test.** `domain.test.ts`.

**Cùng kiểu, cần để ý.** Lượt viết đầu của Spec vẫn là một lượt cho cả đề (189 nghìn vào, 80 nghìn ra): chia lô cần giữ
nhất quán mã vai trò, tên trạng thái giữa các lô; chỉ làm khi có chạy AI thật để đo chất lượng.

## L-22 · Chờ người dùng duyệt thì cả đội Agent đứng yên; G3 cài lại thư viện mỗi lần chạy tiếp (17/12/2026)

**Triệu chứng.** Chế độ "Có điểm duyệt": lúc chờ chọn hướng giao diện (M11), Agent Kiến trúc và thiết kế module không
chạy dù không cần lựa chọn đó; duyệt xong mới bắt đầu, nên người dùng chờ hai lần. G3 đề Tin Tức: cài thư viện 125 trên 187
giây, và bấm Chạy tiếp sau khi máy chưa sẵn sàng (L-19) hay dựng lại khung thì `npm ci` xóa `node_modules` cài lại từ đầu.

**Nguyên nhân gốc.** Engine gặp `AwaitUserError` là đặt `stop = 'review'` cho cả lần chạy. Bước cài của G3 không biết bộ
thư viện đã cài đúng.

**Cách sửa.** `engine.ts`: việc chờ duyệt ở phân tích, thiết kế đứng chờ (`parked`), việc phụ thuộc nó chưa sẵn sàng nên
cũng chờ; việc khác chạy tiếp; phát sự kiện `await` ngay để extension báo "Mở M11"; hết việc chạy được mới dừng `review`.
Dựng khung và build vẫn dừng ngay (dùng chung thư mục code). Phiếu kéo việc phía trước chạy lại thì việc chờ duyệt được hỏi
lại theo bản mới. Extension: duyệt M2, M3, M11 khi đội Agent còn chạy thì giữ lựa chọn và tự chạy tiếp lúc lần chạy dừng
(`choiceAction`); trước đây M2, M3 báo "đang chạy" và không chạy tiếp; M11 chỉ tạm dừng ngay khi Agent UX/UI đang vẽ theo hướng
cũ (L-02), không hủy G3 đang chạy. `g3-checks.ts`: cài bằng `--prefer-offline --no-audit --no-fund`; cài xong ghi dấu
`node_modules/.aipso-install` (băm package.json gốc, backend, frontend và lockfile), lần sau khớp thì bỏ qua cài.

**Test.** `engine.test.ts`, `host.test.ts`, `g3-checks.test.ts`. Đo 17/12 (bản sao manifest khung Tin Tức, `--ignore-scripts`,
cache ấm): `npm ci` 44, 49, 62 giây; có thêm cờ 58, 43, 61 giây, tức cờ không tăng tốc rõ. Phần tiết kiệm thật là bỏ qua cài
(0 giây thay vì cả lần cài, G3 thật 125 giây) khi Chạy tiếp hoặc dựng lại khung mà thư viện không đổi.

**Cùng kiểu, cần để ý.** Việc mới ném `AwaitUserError` ở phân tích, thiết kế mà có tác dụng phụ ngoài `.aipso/` (ghi thư mục
khung) phải đặt `step` là `scaffold` hoặc `build`, nếu không sẽ chạy song song với việc khác trong lúc chờ duyệt.

## L-23 · Tự dùng giao diện đề xuất vẫn vẽ cả 3 hướng; file upload kéo thêm vòng sửa build (17/12/2026)

**Triệu chứng.** WEB Tin Tức: Agent UX/UI 12 lượt hướng giao diện, 14 phút. Module `articles` 2 vòng sửa; Agent tổng hoàn
tác 3 file `backend/uploads/*.jpg` (ngoài vùng sở hữu), chính commit của module phải thêm `backend/uploads/` vào `.gitignore`.

**Nguyên nhân gốc.** `uxDirectionTask` luôn vẽ trang đại diện ở mọi hướng, kể cả khi bật "Tự dùng giao diện đề xuất" (không
ai xem các hướng kia). `.gitignore` của khung không chặn thư mục upload, nên ảnh do test hay server ghi ra thành file chưa
theo dõi ngoài vùng sở hữu: kiểm vùng hoàn tác và mở thêm một vòng sửa.

**Cách sửa.** `ux.ts`: bật tự dùng đề xuất thì chỉ vẽ hướng đề xuất (vẫn liệt kê đủ hướng; đổi hướng ở M11 thì `ux-pages`
vẽ đủ trang của hướng mới); `autoUi` là `userInput` của việc, dự án cũ giữ kết quả nhờ luật legacy. `render/project.ts`: thêm
`backend/uploads/` vào `.gitignore` của khung (chỉ khung dựng mới; dựng khung không gắn phiên bản mẫu nên dự án cũ không bị
dựng lại).

**Test.** `ux.test.ts`, `generate.test.ts`.

**Cùng kiểu, cần để ý.** 6,72 trên 6,89 triệu token vào của `articles` là đọc cache (phần mới khoảng 170 nghìn), nên số token
build lớn chủ yếu do `--resume` đọc lại phiên. Vòng sửa còn lại của `articles` không rõ nguyên nhân vì log G4 các vòng trước
bị ghi đè bởi lần đạt cuối; nên giữ log từng vòng (`g4/round-<n>/`) để lần sau phân tích được.

## L-24 · Đầu ra bị cắt vì chạm trần token: Trích xuất và Spec làm lại nhiều lần (14/12/2026)

**Triệu chứng.** Chạy thật SRS tin tức 10 chức năng với gói Tiết kiệm (Haiku): `extract-P04` báo "Đầu ra … bị cắt vì chạm
giới hạn token; cần chia nhỏ việc", làm lại mới qua; `propose` bị cắt lần 1, lần 3 báo "Claude Code lỗi: API Error:
Claude's response exceeded the 16000 output token maximum". Nhật ký `calls.jsonl`: `extract-P04` lần 1 đọc 46.881 token,
viết 35.252 token; `propose` đọc 58.990, viết 30.483 (trần 16.000).

**Nguyên nhân gốc.** Trần token đầu ra của Trích xuất và Spec đề xuất là 16 nghìn, trong khi tài liệu dày (mỗi dòng là một
yêu cầu, Trích xuất chép nguyên văn từng câu, tiếng Việt tốn token) cần nhiều hơn. Khi chạm trần, Claude Code CLI tự viết
tiếp sang lượt mới (gửi lại cả ngữ cảnh, nên token đọc vào tăng vọt) rồi bị coi là cắt; có lúc CLI báo lỗi chữ "exceeded
the N output token maximum" và bị xếp là lỗi lạ. Agent tổng làm lại y nguyên đầu vào và trần cũ nên dễ cắt tiếp.

**Cách sửa.** Cầu nối AI (`team/llm-bridge.ts`): bị cắt thì gọi lại ngay với trần gấp đôi, tới `MAX_OUTPUT_TOKENS` = 64
nghìn (model 5.5 cho tới 128 nghìn); chỉ khi vẫn cắt ở 64 nghìn mới trượt lần thử để leo nấc. Trần chỉ là mức chặn, model
viết đúng độ dài cần nên nới trần không tốn thêm token. Claude Code CLI (`llm/claude-code.ts`): câu "exceeded the N output
token maximum" được hiểu là bị cắt. Trần mặc định của Trích xuất và Spec đề xuất nâng lên 32 nghìn. Không đổi cách chia
tài liệu và phiên bản prompt, nên phần đã xong của lần chạy dở vẫn được bỏ qua khi Chạy tiếp.

**Test.** `llm-bridge.test.ts`: bị cắt ở 16 nghìn thì gọi lại 32 nghìn và xong, có lưu cache; vẫn cắt ở 64 nghìn thì trượt
lần thử; trần quá cao bị hạ về 64 nghìn. `claude-code.test.ts`: lỗi "exceeded … output token maximum" (JSON và stderr) là
bị cắt.

**Cùng kiểu, cần để ý.** Đừng đặt trần token thấp để "tiết kiệm": trần không làm model viết ngắn đi, chỉ làm bị cắt. Muốn ít
token thì sửa prompt (bớt chép nguyên văn, bớt trường thừa) hoặc chia việc nhỏ hơn.

## L-25 · Tải lại cửa sổ giữa lúc chạy: "Chạy tiếp" chạy nhầm dự án thử, dự án thật kẹt "Đang chạy" (14/12/2026)

**Triệu chứng.** Đang chạy đề tin tức thì bấm Ctrl+R (Reload Window). Sau đó Dashboard vẫn hiện "Đang chạy · Phân tích";
mở M3 bằng "Mở trạm theo dõi" rồi bấm "Chạy tiếp": M3 báo "Xong", 11/11 việc "Đã có, bỏ qua", 0 token; M4 lại nói
dự án chưa có khung. Thư mục dự án không có lần chạy mới; hai lần chạy mới nằm ở dự án thử trong globalStorage.

**Nguyên nhân gốc.** (1) Tải lại cửa sổ giết bộ chạy, nhưng `run.json` và bước trong `project.json` vẫn "running", nên
màn Dự án, Dashboard coi như đang chạy. (2) Extension quên dự án đang xem (`activeDir` chỉ nằm trong bộ nhớ); nút "Mở
trạm theo dõi" ở Dashboard mở M3 mà không chọn dự án. (3) "Chạy tiếp" khi chưa chọn dự án thì chạy dự án thử (Agent giả),
dự án thử đã xong nên mọi việc được bỏ qua và báo Xong.

**Cách sửa.** `store/stale.ts` `healStaleRun`: run.lock của tiến trình đã chết (hoặc không còn lock) mà `run.json`/bước còn
"running" thì đổi thành "Tạm dừng" (pauseReason `user`) và xóa lock; lock của tiến trình còn sống thì không đụng.
Gọi khi đọc danh sách dự án (`registry.ts`) và Dashboard (`dashboard.ts`). "Chạy tiếp" (`extension.ts` `resumeActive`):
chạy dự án đang xem; chưa chọn thì lấy dự án duy nhất đang dở, nhiều dự án dở thì mở màn Dự án để chọn; chỉ chạy lại dự
án thử khi lần chạy gần nhất là chạy thử. "Mở trạm theo dõi" ở Dashboard chọn đúng dự án đang chạy rồi mới mở M3.

**Test.** `stale.test.ts`: lock chết thì sửa thành Tạm dừng và xóa lock; lock còn sống thì để nguyên; không còn lock
cũng sửa; lần chạy đã xong để nguyên. `dashboard-view.test.ts`: nút "Mở trạm theo dõi" mang mã dự án.

**Cùng kiểu, cần để ý.** Trạng thái chỉ nằm trong bộ nhớ extension sẽ mất khi tải lại cửa sổ; nút nào cần "dự án đang
xem" phải tự tìm lại hoặc hỏi người dùng, không được rơi về mặc định khác (như dự án thử).

## L-26 · (Trùng L-19, sửa song song ở nhánh S2-67) Cổng 4000 bận hiện thành "Chờ bạn duyệt": bấm "Duyệt và chạy tiếp" lặp lại mãi (16/12/2026)

**Triệu chứng.** Đề tin tức tới bước Dựng khung: M3 hiện "Chờ bạn duyệt" kèm nút "Duyệt và chạy tiếp"; bấm thì chạy lại
và 0,5 giây sau lại dừng y như cũ (3 lần chạy liên tiếp lúc 15:18). Không thấy lý do nào trên màn hình.

**Nguyên nhân gốc.** Cổng 4000 đang bị web của dự án khác giữ (Quán Cà Phê Online bật bằng nút "Mở web", tab terminal
"AIPSO: website"). G3 báo `G3Blocked`, nhưng `g3.ts`/`build-session.ts` đổi nó thành `AwaitUserError('M3')`, tức lý do
"review" như lúc chờ duyệt thiết kế. M3 thấy "review + M3 + có kiến trúc" nên hiện nút duyệt thiết kế và giấu dòng lý do
thật (dòng lý do chỉ hiện khi không phải chờ duyệt thiết kế). Duyệt lại không làm cổng trống, nên lặp.

**Cách sửa.** Lý do tạm dừng mới `env` (Máy chưa sẵn sàng) trong `PauseReason`, `RunFile`, `ProjectSummary`; lỗi
`EnvBlockedError` (`team/types.ts`): Agent tổng dừng với lý do `env` kèm lời nhắn, không tính lần thử, không mở màn duyệt.
G3 và G4 bị chặn bởi máy (cổng bận, Docker tắt) ném lỗi này. M3 chỉ hiện "Duyệt và chạy tiếp" khi việc `approve-design`
chưa xong; các tạm dừng khác hiện lý do và nút Chạy tiếp. Câu báo cổng bận nói rõ thường do web của dự án khác (tab
"AIPSO: website").

**Test.** `engine.test.ts` (env: tạm dừng, có lời nhắn, không có màn, không tính lần thử, chạy tiếp được), `g3.test.ts`
(Docker tắt là env), `review-fixes.test.ts` (G4 bị chặn là env), `team-view.test.ts` (không nút duyệt, có lý do).

**Cùng kiểu, cần để ý.** "Chờ người dùng" có nhiều loại (duyệt, sửa máy, quyết phiếu); mỗi loại cần lý do riêng để màn
hình hiện đúng nút. Đừng dùng chung một loại chỉ vì cùng "dừng chờ".

## L-27 · Build báo "Ổ đĩa còn 1.2 GB" dù ổ chứa dự án còn 40 GB: không build được (16/12/2026)

**Triệu chứng.** Đề tin tức qua G3, bấm "Build đủ chức năng" ở M4 hoặc "Chạy tiếp" ở M3: dừng ngay ở "Kiểm trước khi build"
với "Chờ bạn xác nhận: Ổ đĩa còn 1.2 GB, cần ít nhất 3 GB để build". Dự án nằm ở `D:\duan\tintuc`, ổ D còn 40 GB; ổ C còn 1,2 GB.

**Nguyên nhân gốc.** `build-agent.ts` đo dung lượng trống bằng `statfsSync(process.cwd())`: thư mục làm việc của bộ chạy
(tiến trình con của editor, nằm ở ổ C), không phải ổ chứa khung. Lỗi máy lại được báo bằng `AwaitUserError` nên hiện
"Chờ bạn xác nhận" (cùng kiểu L-26).

**Cách sửa.** Đo ổ của thư mục khung (`sys.freeDiskGb(khung)`). Ổ đĩa, RAM, Docker chưa đạt ở bước kiểm trước khi build
ném `EnvBlockedError` (lý do "Máy chưa sẵn sàng"), câu báo nêu ổ đang đo.

**Test.** `build-agent.test.ts`: bước kiểm đo đúng thư mục khung; ổ đó dưới 3 GB thì dừng "env", không phải chờ duyệt.

**Cùng kiểu, cần để ý.** Đừng dùng `process.cwd()` để nói về dự án: bộ chạy chạy từ thư mục của editor. Luôn đo, đọc, ghi
theo đường dẫn dự án hoặc khung.

## L-28 · Build dừng "T02 chưa xong sau 2 vòng" dù T02 đã xong; M3 báo "Chờ bạn duyệt" mà không có gì để duyệt (16/12/2026)

**Triệu chứng.** Build đề tin tức: Nền tảng dừng với "T02 chưa xong sau 2 vòng", M3 vẫn hiện thẻ "Nền tảng" đang chạy (đồng hồ
tăng mãi) trong khi tiêu đề ghi "Tạm dừng"; thanh bên, màn Dự án ghi "Chờ bạn duyệt kiến trúc", dock "Chờ bạn duyệt · Mở".

**Nguyên nhân gốc.** (1) Phiên Claude Code của T02 làm xong (seed, reseed, migration, lệnh kiểm đều đạt), báo `done: true`
nhưng kèm đề nghị sửa `backend/prisma/schema.prisma` (thêm `@@unique` theo DATABASE.md). File này cấm sửa; build-session
coi đề nghị bị từ chối là "chưa đạt" (đưa vào `extra`), nên hỏi lại 2 vòng rồi dừng. (2) Dừng vì chưa xong sau các vòng
sửa (task build, G3, G4, ghép module) dùng `AwaitUserError('M3')`, tức lý do "review" như chờ duyệt kiến trúc. (3) Khi lần
chạy dừng, việc đang làm không có sự kiện kết thúc nên M3 giữ trạng thái "đang làm".

**Cách sửa.** Đề nghị sửa file cấm bị từ chối: ghi vào giả định ("Đề nghị sửa … | AIPSO không sửa (file cấm) | lý do"),
không chặn task. Lý do tạm dừng mới `fix` (Cần bạn xem lỗi) và `NeedsFixError` cho các chỗ dừng vì chưa xong sau vòng sửa
(`build-session.ts`, `g3.ts`, `worktree.ts`, `build-agent.ts`). `reduceTeam`: sự kiện `run.end` không phải `done` thì việc
đang làm, đang làm lại chuyển thành "chờ".

**Test.** `build-session.test.ts` (đề nghị sửa schema.prisma không chặn, sang T02→T03, có giả định), `team.test.ts` (tạm dừng thì
việc dở thành chờ), `g3.test.ts`, `build-session.test.ts` (hết vòng là NeedsFixError).

**Cùng kiểu, cần để ý.** Đề nghị của Agent (needShared) là thông tin, không phải lỗi: chỉ vi phạm thật (sửa file ngoài vùng)
mới chặn. Lỗ hổng gốc vẫn còn: schema.prisma thiếu `@@unique` mà DATABASE.md ghi – cần sửa ở Scaffold/thiết kế cho khớp.

## L-29 · Dự án đã xong cả 4 bước mở ra màn Đội Agent vẫn báo "Chưa chạy", 0% (17/12/2026)

**Triệu chứng.** WEB Tin Tức đã build xong (project.json 4 bước done) nhưng màn Đội Agent hiện "Chưa có lần chạy", cả 4
bước "chưa", nút "Chạy thử (Agent giả)".

**Nguyên nhân gốc.** Màn Đội Agent chỉ vẽ trạng thái trong bộ nhớ của bộ chạy (rỗng khi mở lại VS Code). Bản dựng lại từ
`events.jsonl` (L-25, nhánh S2-67) chỉ gắn ở nút "Duyệt…" của thẻ dự án ở M0 và chưa vào develop; trạng thái trong bộ nhớ cũng
không biết thuộc dự án nào nên mở dự án khác vẫn thấy số liệu của dự án vừa chạy. Lần chạy cuối chỉ là pha build thì các bước
trước hiện "chưa".

**Cách sửa.** Gộp develop vào nhánh S2-67 (L-24 đến L-28 là các mục của nhánh đó, đánh số lại). `RunnerHost` nhớ thư mục dự
án của trạng thái đang hiện (`isFor`); `postView` (mọi lối mở dự án đều qua) dựng lại lần chạy gần nhất từ đĩa khi không có
lần chạy nào đang chạy và trạng thái đang hiện là của dự án khác; chưa chạy lần nào thì để trống. `replaySnapshot` lấy bước
đã xong theo project.json khi lần chạy cuối chỉ có một phần.

**Test.** `replay.test.ts`, `host.test.ts`.

**Cùng kiểu, cần để ý.** Trạng thái hiển thị dựng từ bộ nhớ phải có nguồn trên đĩa và biết thuộc dự án nào. Nhánh mở lâu
không vào develop thì bản vsix đóng từ nhánh đó và từ develop khác nhau: đóng vsix chỉ từ develop.

## L-30 · Bắt duyệt kiến trúc hai lần; nút Chạy tiếp vẫn sáng khi đang chạy (17/12/2026)

**Triệu chứng.** Chế độ "Có điểm duyệt": đã duyệt kiến trúc (hoặc bấm "Chọn mẫu này") rồi mà đội Agent lại dừng ở M3 bắt
duyệt lần nữa. Ở màn Đội Agent, nút "Tạm dừng" và "Chạy tiếp" không theo trạng thái: xong cả 4 bước vẫn có "Chạy tiếp" màu
nhấn; chờ bạn ở M2/M11 thì "Chạy tiếp" chỉ dừng lại chỗ cũ; bấm Tạm dừng xong nút vẫn bấm lại được trong lúc việc dở chạy
nốt; M4 vẫn cho bấm "Build" khi đội Agent đang chạy; đội Agent chạy dự án khác thì màn dự án này vẫn có nút chạy.

**Nguyên nhân gốc.** Duyệt gắn với mã băm cả bản thiết kế (API, trang do AI viết). Thiết kế chạy lại vì phiếu G3, vì yêu cầu
đổi nghiệp vụ ở M11, hay vì "Chọn mẫu này" (kiến trúc và thiết kế làm lại) thì mã băm đổi, nên bị hỏi lại dù người dùng
duyệt kiến trúc chứ không duyệt từng dòng API. Nút chạy chỉ xét `status === 'running'`, không xét xong, chờ màn nào, đang dừng
hay đang chạy dự án nào.

**Cách sửa.** Duyệt ghi kèm mã băm kiến trúc (`approvals.design.arch`); `approve-design` cho qua khi mã băm thiết kế khớp,
hoặc kiến trúc khớp bản đã duyệt, hoặc mẫu kiến trúc đúng mẫu người dùng vừa chọn (`archChoice`, khai trong `userInput`).
Màn Đội Agent có một ô nút theo trạng thái (`runButton`): đang chạy chỉ có Tạm dừng; đã bấm Tạm dừng thì "Đang dừng…" tắt
(`TeamSnapshot.stopping`, `RunnerHost.pause` đặt, `run.end` xóa); chờ M2/M3/M11 là nút mở đúng màn; tạm dừng "Chạy tiếp",
lỗi "Chạy lại", chưa chạy "Bắt đầu chạy"; xong thì không còn nút chạy. `ProjectView.busy` (extension điền theo
`RunnerHost.runningDir`) cho M3 và M4 biết đội Agent đang chạy dự án này hay dự án khác: M4 tắt nút Build kèm lý do.

**Test.** `approve-design.test.ts`, `view.test.ts` (duyệt ghi mã băm kiến trúc), `team-view.test.ts` (nút theo từng trạng
thái), `m2-view.test.ts` (M4 tắt Build khi đang chạy), `host.test.ts` (đang dừng).

**Cùng kiểu, cần để ý.** Điểm duyệt phải gắn với đúng thứ người dùng nhìn thấy khi duyệt (mẫu và module), không gắn với dữ
liệu AI sinh lại được. Dự án cũ: duyệt chỉ có mã băm thiết kế vẫn khớp như trước; `approve-design` chạy lại một lần (không
gọi AI) vì `userInput` thêm `archChoice`.

## L-31 · Mockup của Agent UX/UI xấu: báo, shop vẽ như bảng quản trị, clip-art, chỉ 6 trang (18/12/2026)

**Triệu chứng.** Web Tin Tức: trang đọc bài nền xám xanh trong khung thẻ như phần mềm quản trị, ảnh bài viết là hình vẽ
phẳng (xe buýt, cây cầu), trang Đọc sau có lưới 100 ô "12/100 bài đã lưu", form Viết bài có 5 bộ đếm "0/150 Chưa đạt", nút
chính lúc xanh lúc đen. Chỉ có 6 trang được vẽ, không có trang chủ và trang đăng nhập.

**Nguyên nhân gốc.** Thiết kế 04/12 có hai chế độ của taste (trang web và màn ứng dụng) nhưng code gán cứng `kind: 'app'`
cho mọi trang: nhánh trang web (layout, type, colour, imagery, copy, thư viện 202 site, hero, bộ ảnh theo ngành) chưa bao
giờ chạy, test cũng chỉ kiểm đường `app`. `drawKind()` không biết "tin tức" nên rơi về `smb-admin`. `recommend()` của
ui-ux-pro-max bỏ qua loại hệ thống, mọi đề cùng phong cách nhận cùng bảng màu. Quy tắc 2 cũ bắt mọi đối tượng có hình SVG
tự vẽ (ra clip-art), quy tắc 4 cũ bắt có "yếu tố riêng" (AI bịa bộ đếm, lưới). `MAX_PAGES = 6`, `UiBrief.pages.max(6)` và
bộ lọc bỏ `/`, khu `auth`. Vòng tự sửa chỉ chạy khi trượt cổng kỹ thuật, không ai chấm đẹp xấu.

**Cách sửa (S2-80).** `ux/profile.ts` nhận loại sản phẩm (ngành, tone, loại màn ứng dụng, từ khóa tra cứu); phong cách M1
chỉ dùng khi hợp ngành. `UiBrief.pages[].kind` ('page' trang cho khách, 'app' màn quản trị), bỏ trần 6, vẽ cả trang chủ và
đăng nhập, trang chủ là trang đại diện. `deal()` chạy `draw.mjs --sector --tone` khi đề có trang cho khách, kèm bộ
`--app --keep palette,type` cho trang quản trị. Prompt theo kiểu trang; quy tắc 2 (ảnh chụp trong khung đúng tỉ lệ, icon kiểu
Lucide), 4 (cấm bịa số trang trí) viết lại, thêm 13–15 (bộ nhận diện chung, đủ trạng thái, kỷ luật thị giác). Sau khi chọn
hướng: Bộ nhận diện (`bo-nhan-dien.html` → `shared.css`, `logo.svg`), mọi trang link `shared.css` (cổng `sharedGates`).
Qua cổng thì AI chấm thẩm mỹ trên ảnh (`ux-critique.v1`), dưới 7/10 thì sửa theo lỗi nêu. `proto.js` nối link route thành
prototype. Build chép `shared.css`, `logo.svg` vào `docs/mockups/`.

**Test.** `profile.test.ts`, `ux-brief.test.ts`, `prompts.test.ts`, `ux-gates.test.ts`, `ux.test.ts` (đề tin tức chạy
draw.mjs thật ở chế độ trang web, chấm thấp thì sửa, prototype), `build-context.test.ts`, `llm-task.test.ts` (ảnh kèm
askStructured), `m11-view.test.ts` (điểm thẩm mỹ).

**Cùng kiểu, cần để ý.** Tham số có hai giá trị trong thiết kế mà code chỉ truyền một hằng (như `kind: 'app'`) là nhánh chết:
test phải chạy cả hai nhánh. Quy tắc viết để chữa một lỗi lần thử (hình cho món, yếu tố riêng) cần xem lại khi đổi loại đề,
vì có thể ép AI làm xấu ở đề khác. Dự án cũ: `ui-brief` không đổi phiên bản nên không chạy lại; các việc UX tăng phiên bản
nhưng đã có kết quả được dùng thì giữ (L-15).

## L-32 · Trang vẽ sau lệch trang đại diện đã duyệt; chạy lại vẽ lại cả bộ (18/12/2026)

**Triệu chứng.** Chưa ai thấy rõ trên màn hình. Mình phát hiện khi viết test "chạy lại không gọi AI" cho S2-80: chạy lại bước vẽ
trang thì cả Bộ nhận diện và mọi trang bị vẽ lại.

**Nguyên nhân gốc.** `ux-pages` gọi lại `draw.mjs` để chia lại hướng người dùng đã chọn. `draw.mjs` né các lựa chọn có trong
lịch sử của nó, nên chia lại cùng một hướng ra hero, font, bảng màu khác: các trang vẽ sau có thể không giống trang đại diện
người dùng đã duyệt ở M11. Bộ thông số còn chứa ngày chia ("drawn 2026-12-17") và đường dẫn máy, nên khóa dùng lại trang
trượt khi sang ngày khác. Bản sửa font đầu tiên của S2-80 (`--redraw type`) cũng chọn ngẫu nhiên, cùng kiểu lỗi.

**Cách sửa.** Hướng chia xong được lưu ở `work/<hướng>/dealt.json` (kèm mã băm tham số chia) và mọi bước sau đọc lại bản đó.
`cleanSheet` bỏ ngày chia và dòng "Saved to". Font thiếu tiếng Việt thay theo bảng cố định `VI_SUBSTITUTE`, không chia lại.

**Test.** `ux.test.ts`: trang của hướng đã chọn dùng đúng bộ thông số lúc chia; chạy lại `ux-pages` không gọi AI lần nào.

**Cùng kiểu, cần để ý.** Script bên ngoài có nhớ lịch sử hoặc dùng số ngẫu nhiên (draw.mjs, `--redraw`) thì chạy lại sẽ không
ra cùng kết quả: kết quả của nó phải được lưu lại, không gọi lại. Trước khi đưa nội dung vào khóa cache, bỏ hết ngày giờ và
đường dẫn máy (R-GEN).

## L-33 · Khung phải chờ duyệt giao diện; web build ra không giống mockup, gọi font và ảnh qua mạng (18/12/2026)

**Triệu chứng.** Dựng khung và G3 đứng chờ người dùng duyệt giao diện ở M11, dù khung không dùng giao diện. Web build ra tự
viết nút, ô nhập ở mỗi trang nên không đồng bộ; font tải từ Google, ảnh lấy link ngoài, máy không có mạng thì vỡ giao diện;
không có bước nào kiểm web có giống mockup đã duyệt không.

**Nguyên nhân gốc.** `uiFinal` là đầu vào của `scaffold` (thiết kế cũ khi khung còn dựng theo giao diện). Khung chỉ có token màu,
không có bộ component dùng chung; giao diện duyệt ở M11 chỉ áp màu và tên font, không đóng gói font; ảnh của mockup không
được tải về.

**Cách sửa (S2-80, S2-81).** `uiFinal` chuyển sang `build-preflight`, `TeamTask.compat` giữ kết quả dự án cũ. Khung có
`src/components/ui` kiểu shadcn/ui (radix-ui, cva, lucide-react, sonner), font tiếng Việt `@fontsource` chốt bản ở nhóm `Font`
của pack, `--color-on-primary`. Preflight đổi gói font theo giao diện M11 và tự `npm install` (Build bị cấm cài), tải ảnh mockup
về `frontend/public/images/` kèm README nguồn. Việc `build-visual` (tùy chọn ở M1/M4, mặc định bật với yêu cầu build mới) chụp
web, AI so với mockup, dưới 7/10 thì một phiên sửa giao diện có G4.

**Test.** `engine.test.ts` (compat), `team-ux.test.ts`, `generate.test.ts`, `build-context.test.ts`, `g3-checks.test.ts`,
`images.test.ts`, `visual.test.ts`, `build-agent.test.ts`, test M1/M4/router của extension.

**Cùng kiểu, cần để ý.** Thêm việc mới vào chuỗi build thì dự án đã build bấm Chạy tiếp sẽ chạy việc đó: tùy chọn mới đọc từ
yêu cầu build đã lưu phải mặc định tắt (build.json cũ không có `compareUi` = không so). Bundle chính của khung đang khoảng
314 kB, vượt mức 300 kB trong rules từ trước S2-81 (React, router, query, axios, zod).

## L-34 · Bundle chính của khung 314 kB, vượt mức 300 kB của rules (18/12/2026)

**Triệu chứng.** `vite build` của khung golden ra một file `index-*.js` 314 kB (gzip 98 kB). rules/frontend.md yêu cầu bundle
chính < 300 kB; Build Agent đọc rules có thể mất thời gian tìm cách giảm hoặc ghi giả định sai.

**Nguyên nhân gốc.** Trang đã `lazy()` nhưng React, react-dom và react-router (khoảng 280 kB) luôn nằm chung bundle chính với
code của app. Không gây lỗi chạy, chỉ là mỗi lần đổi code app thì người dùng tải lại cả phần thư viện không đổi.

**Cách sửa (S2-84).** `vite.config.ts` của khung tách `react` và `router` thành chunk riêng (`build.rolldownOptions.output.codeSplitting`
của Vite 8). Không gom mọi `node_modules` vào một chunk vendor, để thư viện chỉ dùng sau (sonner của thông báo) vẫn tải sau.
Golden sau sửa: bundle chính 36 kB, react 190 kB, router 91 kB, toaster vẫn tách riêng; tổng tải lần đầu không tăng.

**Test.** `generate.test.ts` (vite.config có nhóm react/router, không có nhóm vendor); golden: install, lint, typecheck, build.

**Cùng kiểu, cần để ý.** Thêm thư viện nặng dùng ở mọi trang (biểu đồ, editor) thì thêm nhóm riêng, không import thẳng ở main.tsx.

## L-35 · Web build ra không có test nghiệm thu; Agent Test tắt hẳn trong extension (18/12/2026)

**Triệu chứng.** Đội Agent của extension không sinh test nghiệm thu (tắt từ 25/11), G4 chỉ kiểm lint, typecheck, build, test đơn
vị, health. Web build xong không có số liệu "x/y test đạt"; chức năng sai đặc tả vẫn qua G4.

**Nguyên nhân gốc.** Hạ tầng test (DSL, Validator, compiler, `.lock`) chỉ nối vào CLI; team pipeline dựng blueprint với
`tests: []`, G4 không gọi Playwright.

**Cách sửa (S2-83).** Agent `test`: `test-plan` (lô 4 requirement + lô SEC, kèm GWT; cổng Validator; lô lỗi làm lại 2 vòng,
test vẫn sai thì bỏ), `test-files` (ghi test vào khung qua đúng bộ sinh gói, xóa spec cũ). Bật ở M1 hoặc tự bật khi có build;
`build-preflight` chờ `testFiles` (compat). G4 chạy `npx playwright test` (module: `--grep` requirement của module, chỉ khi lần
lượt vì worktree song song trùng cổng; tích hợp: cả bộ), Edge có sẵn qua `AIPSO_PW_CHANNEL`, không có thì cài chromium. Hết vòng
sửa mà chỉ còn test trượt: `AcceptanceFailedError` → Agent Test xét lại; test sai đặc tả và bản sửa qua Validator thì ghi vào
khung (commit riêng, dời mốc kiểm vùng để không bị coi là Build sửa acceptance/), Build chạy tiếp; test đúng thì dừng.

**Lỗi lộ ra khi viết test.** `testBatches` đã có lô SEC ở cuối; thêm lần nữa làm lô bảo mật chạy 2 lần và mọi test SEC bị bỏ vì trùng id.

**Test.** `test.test.ts`, `build-test-review.test.ts` (luồng xét lại test sai/đúng), `acceptance.test.ts`, `build-context.test.ts`,
`team.test.ts`, `team-input.test.ts` (prune, manifest), test M1/M4 của extension.

**Cùng kiểu, cần để ý.** Hai việc cùng ghi khung qua `ScaffoldWriter` thì manifest phải giữ file của cả hai (trước đây mỗi lần ghi
thay cả danh sách). File cấm của Build (acceptance/) mà AIPSO đổi giữa phiên thì phải commit và dời `base` của tiến độ phiên.

---

# Đợt dò luồng Agent trước lần chạy mẫu thật (23/12/2026, S2-97)

Dò bằng cách đọc code và đối chiếu `.aipso/runs` của các lần chạy thật (tin tức, cà phê). Các lỗi dưới đây tìm thấy khi đọc code và
tái hiện bằng test, trừ chỗ ghi rõ là thấy trong dữ liệu chạy thật.

## L-36 · Trượt cùng một lỗi thì nhận lại câu trả lời hỏng từ cache, lặp vô hạn (23/12/2026)

**Nguyên nhân gốc.** Phản hồi giống lần trước thì prompt giống hệt, khóa cache trùng nên trả lại đúng câu trả lời vừa trượt. Từ lần thử
thứ 6 nấc không đổi nữa (`split`) nên vòng lặp không bao giờ thoát; không tốn token nên ngân sách cũng không chặn. Đề từ 6 module
(Nghiệp vụ chia module) và trên 24 chức năng (Spec chia lô) dễ gặp hơn vì lượt chia lô không đưa phản hồi vào prompt.

**Cách sửa.** Trượt cùng lỗi từ hai lần liền thì `ctx.stuck`, lời gọi mang `fresh` bỏ qua cache (`engine.ts`, `llm-task.ts`, `ask-html.ts`,
`llm-bridge.ts`). Trượt y hệt `STUCK_LIMIT` (10) lần liền thì dừng lý do `fix` kèm lỗi. **Test.** `engine-stuck.test.ts`.

## L-37 · Lượt sửa Spec, Nghiệp vụ nuốt lỗi hết hạn mức (23/12/2026)

`patchSpec`/`patchDomain` bắt mọi lỗi rồi viết lại cả bản, kể cả 429, hết hạn mức, mất mạng. Nay hai loại lỗi đó được ném tiếp cho Agent
tổng. **Test.** `spec-batch.test.ts`. **Cùng kiểu.** Không viết `.catch(() => null)` quanh lời gọi AI.

## L-38 · Lời gọi `claude -p` bị cắt ở 10 phút dù sắp viết xong (23/12/2026)

Chạy thật đo được opus khoảng 114 token/giây: 64 nghìn token cần hơn 9 phút. Nay giới hạn tính theo trần token (`timeoutFor`, 50 token/giây
cộng 2 phút, tối thiểu 10 phút). **Test.** `claude-code.test.ts`.

## L-39 · Máy chủ Claude quá tải (529, 5xx) bị tính là Agent làm sai (23/12/2026)

Lỗi tạm thời làm leo nấc, đổi sang model đắt hơn. Nay chờ rồi gọi lại như 429 ở cả CLI và API. **Test.** `claude-code.test.ts`, `errors.test.ts`.

## L-40 · Thiếu token của lượt bị cắt và phiên bị dừng (23/12/2026)

Lượt chạm trần rồi gọi lại chỉ tính token lần cuối; phiên Claude Code hết giờ hoặc bị Tạm dừng không có dòng `result` nên tính 0. Nay cộng
đủ (theo mã message, không đếm trùng). **Test.** `llm-bridge.test.ts`, `code-agent.test.ts`.

## L-41 · Một lần ghi `.aipso/` hỏng làm bộ chạy chết, `run.json` kẹt "running" (23/12/2026)

Hàng đợi ghi không bắt lỗi (unhandledRejection), `rename` trên Windows không thử lại khi file bị giữ, lỗi ngoài Agent tổng không cập nhật
`run.json`, M3 nhận thông điệp `error` mà vẫn hiện đang chạy, stderr của tiến trình con không ai đọc. Đã sửa cả năm chỗ
(`child.ts`, `child-main.ts`, `host.ts`, `aipso-store.ts`, `extension.ts`). **Test.** `child.test.ts`, `host.test.ts`, `aipso-store.test.ts`.

## L-42 · Tạm dừng lúc đang chờ 429 không có tác dụng; việc bị hủy ghi thành "làm lại" (23/12/2026)

Nay chờ 429 dừng ngay khi bấm Tạm dừng; việc bị hủy không tính lần thử, không báo trượt cổng. **Test.** `engine-stuck.test.ts`.

## L-43 · Agent sửa khung coi 429 là hết hạn mức gói, mất giờ mở lại (23/12/2026)

Nay 429 thì chờ rồi làm lại, hết hạn mức thì giữ `resumeAt` để tự chạy tiếp, như Build Agent. **Test.** `g3.test.ts`.

## L-44 · SRS có giới hạn đăng nhập thì test nghiệm thu tự dính 429 (23/12/2026)

**Nguyên nhân gốc.** Mỗi test tự đăng nhập lại, backend đếm theo IP, cả bộ test chạy từ một máy. SRS ghi "tối đa 10 yêu cầu đăng nhập trong
1 phút" thì từ lần thứ 11 trong một phút mọi test trượt dù code đúng; Build và Agent Test sửa vòng vòng.

**Cách sửa.** `playwright.config.ts` bật backend với `AIPSO_ACCEPTANCE=1`, mỗi test gửi `x-aipso-test`, middleware đếm riêng theo test. Không có
hiệu lực khi chạy thường hay production; trong một test giới hạn vẫn đúng. **Test.** `rate-limit.test.ts`. Khung đã dựng trước đó phải
dựng lại mới có. Backend người dùng tự bật sẵn ở cổng 4000 không có biến này.

## L-45 · Bấm Tạm dừng rồi không có nút Chạy tiếp, bấm sớm thì bị bỏ qua (23/12/2026)

**Triệu chứng.** Chạy thật: sau khi bấm Tạm dừng, đội Agent làm nốt việc dở gần nửa phút, màn chỉ có "Đang dừng…" bị khóa.

**Nguyên nhân gốc.** (1) Không có trạng thái hẹn chạy tiếp. (2) `onDone` báo lúc tiến trình con chưa thoát: bấm Chạy tiếp hoặc tự chạy lại
trong khoảng đó bị từ chối "đang chạy" mà nút vẫn tắt, M4 kẹt "Đang chạy…". (3) Bộ chạy lỗi hoặc chết giữa chừng thì không vẽ lại dự án.
(4) Không chạy được vì hết hạn mức hay cấu hình AI lỗi thì nút vừa bấm kẹt ở trạng thái tắt. (5) Đã hẹn chạy lại sau khi duyệt mà bấm Tạm
dừng thì vẫn tự chạy lại.

**Cách sửa.** `RunnerHost`: `queueResume`, `ending`, `restartNow`; `onDone`/`onStop` chỉ báo khi tiến trình con đã thoát. Lúc đang dừng có nút
Chạy tiếp để hẹn, hẹn rồi có Tạm dừng để bỏ hẹn. **Test.** `host.test.ts`, `team-view.test.ts`. **Cùng kiểu.** Chỗ nào từ chối một lần bấm
thì phải gọi `postView()` để nút sáng lại; kiểm `runner.ending` trước khi báo "đang chạy".

## L-46 · Spec bị cắt ở trần token rồi làm lại y nguyên, lặp mãi (23/12/2026)

**Triệu chứng.** Chạy thật đề 40 chức năng bằng claude-haiku-5-5: "Đầu ra của model vẫn bị cắt ở 64000 token; cần chia nhỏ việc", lần thử 2 lại bị cắt
đúng chỗ đó, khoảng 500 nghìn token mà chưa có đặc tả.

**Nguyên nhân gốc.** Lỗi bảo chia nhỏ nhưng không nơi nào chia: lần thử nào cũng gửi đúng lô 24 chức năng đó. Trần 64 nghìn cũng thấp hơn mức
model cho phép (128 nghìn).

**Cách sửa.** `OutputTruncatedError` + `askSplit` (`team/split.ts`): lô bị cắt thì chia đôi ngay, tới một phần tử; lời gọi chia được đặt `split: true`
để cầu nối không nới trần trước khi chia. Spec: lô 12 chức năng thay vì 24; đề nhỏ một lượt mà bị cắt cũng chuyển sang chia lô. Áp dụng cho Tiêu chí
chấp nhận và Agent Test. Việc không chia được thì trần nới tới 128 nghìn. **Test.** `spec-batch.test.ts`, `llm-bridge.test.ts`. **Cùng kiểu.** Việc
mới nhận danh sách dài thì đi qua `askSplit`, không gọi thẳng `askStructured`.

## L-47 · Một dự án hiện thành hai, dừng một thì "cả hai" dừng, không có nút dừng (23/12/2026)

**Triệu chứng.** Khung bên có hai "Source Code Store" cùng "Đang chạy"; tạm dừng một thì cả hai dừng.

**Nguyên nhân gốc.** (1) Chỉ mục `projects.json` có hai mục cùng thư mục, khác id: tạo lại dự án trong thư mục đã xóa `.aipso/` thì sinh id mới mà
không bỏ mục cũ. Thực ra chỉ có một lần chạy. (2) Tạm dừng luôn tác động lần chạy đang có, kể cả khi đang xem dự án khác (phím Space). (3) Chạy dự
án thứ hai bị từ chối mà không nói đang chạy dự án nào; đã hẹn chạy dự án khác thì hẹn bị bỏ im lặng. (4) Chỉ có Tạm dừng, phải chờ lời gọi AI đang dở.

**Cách sửa.** Chỉ mục giữ một mục mỗi thư mục (`uniqueDirs`). Nút Dừng theo từng dự án ở khung bên và M0, chỉ dừng đúng dự án đó. "Dừng ngay" (lệnh
`stop`): hủy cả tiến trình `claude` đang chờ, bỏ kết quả dở, không tính lần thử; quá 20 giây chưa thoát thì tắt bộ chạy. Chạy dự án khác thì hỏi có
dừng dự án đang chạy không. **Test.** `registry.test.ts`, `host.test.ts`, `engine.test.ts`, `llm-bridge.test.ts`, `sidebar-view.test.ts`. **Cùng
kiểu.** Lệnh tác động lần chạy phải so `runner.runningDir` với dự án người dùng bấm.

## L-48 · Đề trên 99 requirement trượt G2 mãi; hết hạn mức xong tự chạy lại không hỏi (23/12/2026)

**Triệu chứng.** Chạy thật đề 40 chức năng ra 212 requirement: G2 trượt 4 lần liền vì mã R100, mỗi lần chạy đều trượt lại. Lần chạy đầu tự bắt đầu lúc 19:11,
ngay khi gói Claude mở lại, người dùng không bấm; tốn khoảng 2 triệu token.

**Nguyên nhân gốc.** (1) Khuôn cũ chỉ nhận `R\d{2}` và tối đa 10 câu làm rõ, câu nào cũng phải có từ 2 lựa chọn. (2) Khuôn này chỉ được kiểm sau khi AI
thiết kế xong cả đề, trong khi phần sai do code ghép từ bước trước nên AI làm lại không sửa được. (3) `AutoResume` mặc định tự chạy.

**Cách sửa.** Khuôn nhận R100 trở lên, bỏ trần câu làm rõ, câu nhập tự do không cần lựa chọn. Bước Thiết kế kiểm phần ghép bằng code trước khi gọi AI, sai thì
dừng ngay. So mã qua `mentionsId` (R10 không khớp R100). Cache nhận cả khuôn cũ. `aipso.autoResume` mặc định tắt: tới giờ chỉ hỏi. **Test.** `generate.test.ts`,
`team.test.ts`, `llm-bridge.test.ts`. **Cùng kiểu.** Lỗi do code ghép dữ liệu phải kiểm trước khi gọi AI; không đặt trần số lượng trong khuôn khi SRS không giới hạn.

## L-49 · Phản biện báo 50 lỗ hổng rồi đi tiếp, code chấm 39 chỗ bắt nhầm (23/12/2026)

**Triệu chứng.** Đề 212 requirement: M3 ghi 50 lỗ hổng (27 nghiêm trọng) và 39 chỗ code chấm, đội Agent vẫn sang Thiết kế.

**Nguyên nhân gốc.** (1) Mỗi lô chỉ báo tối đa 5 lỗi, phần còn lại bị che: sửa xong 45 lỗi nặng, lượt sau lòi lỗi khác (26/27 ở mã mới). (2) Chỉ sửa một vòng,
lượt sau chỉ ghi lại. (3) Phiếu cắt ở 20 dòng, phiếu Spec 23 lỗi rơi 3. (4) Lượt vá Spec không được thêm requirement nên lỗi "thiếu hẳn chức năng" (R166)
không sửa được. (5) Code chấm "khoảng trắng", "khoảng ngày", "Sửa họ tên và số điện thoại" là lỗi.

**Cách sửa.** Phản biện báo hết trong lượt đầu (trần 15 mỗi lô), sửa tối đa 2 vòng; lượt sau chỉ kiểm phần vừa đổi và lỗi cũ. Phiếu ghi đủ dòng, Spec vá theo
lô 8 requirement và thêm được requirement mới. Agent tổng đưa `ctx.previous` (bản trước, đầu vào cũ lấy từ `.aipso/history/`) nên Nghiệp vụ, Tiêu chí, Phản biện
chỉ làm phần đổi, kể cả sau khi bị ngắt. M3 có nút "Sửa N lỗ hổng" (`critic.fix`, phiếu `byUser`); bấm xong mà kiểm lại
còn lỗi nặng thì tự sửa thêm một vòng. Phần do SRS bỏ ngỏ: `docs/QUY-TAC-VIET-SRS.md`. Luật chấm xét ngữ cảnh. **Test.** `critic.test.ts`,
`team.test.ts`, `quality-words.test.ts`. **Cùng kiểu.** Cắt bớt danh sách lỗi phải báo rõ, không cắt im lặng; giới hạn số lỗi mỗi lượt làm lỗi lộ dần.

## L-50 · Chạy tốn gấp nhiều lần mức cần, bộ đo sai, sửa requirement mà quy tắc còn nguyên (24/12/2026)

**Triệu chứng.** Đề 216 requirement hết hạn mức 5 giờ hai lần mà chưa xong thiết kế: 218 lời gọi, 16,7 triệu token vào, khoảng 53 USD theo giá API. M3 chỉ hiện
token của lần chạy đang mở, về 0 mỗi lần bấm Chạy tiếp. Sau vòng sửa thứ hai còn 10 lỗ hổng, phần lớn là "requirement đã sửa, quy tắc BR chưa sửa".

**Nguyên nhân gốc.** (1) Claude Code mặc định ghi cache 1 giờ cho mọi lời gọi, token vào tính gấp đôi; prompt của các lời gọi khác nhau nên không đọc lại được
cache đó. (2) Mỗi lô của Spec, Nghiệp vụ, Phản biện đều nhận cả tài liệu và cả 322 quy tắc: Phản biện 190 nghìn token vào một lô, chiếm hơn nửa chi phí. (3) Bộ đo cộng
token vào, ra của mọi model như nhau, không biết chi phí thật, không tách phần do lỗi. (4) Mô hình theo module đánh lại mã BR mà không đổi mã được nhắc trong câu.
Lượt vá nghiệp vụ gửi cả mô hình trong một lời gọi, không chỉ ra quy tắc nào phải khớp; lỗi giao cho Spec mà có nhắc BR thì Agent Nghiệp vụ không nhận được.

**Cách sửa.** `DISABLE_PROMPT_CACHING` cho lời gọi một lượt. `agents/relevant.ts` chọn phần tài liệu và quy tắc liên quan tới lô: 80 nghìn ký tự vẫn chứa 103/105 đoạn mà các lỗ
hổng thật từng trích. Mỗi dòng `calls.jsonl` ghi `costUsd`, `quota` (hạn mức 5 giờ và tuần Claude báo), `bad`, `original`. `project-cost.ts` tính tổng cả dự án = một lần chạy
không lỗi + phần tốn thêm (bị cắt, trượt, sửa lại); hiện ở M3, Dashboard, `docs/BAO-CAO-DU-AN.md`, `npm run run:report`. `domain-fix.v2` vá theo lô 12 requirement, nêu đích danh quy
tắc phải khớp; Spec sửa lỗi có nhắc BR/ENT/ST thì gửi phiếu cho Nghiệp vụ. **Test.** `project-cost.test.ts`, `relevant.test.ts`, `claude-code.test.ts`. **Cùng kiểu.** Việc chia
lô không gửi nguyên cả tài liệu cho từng lô; đánh lại mã thì phải đổi mọi chỗ nhắc tới mã.

## L-51 · Chạy tiếp vẫn đốt token, G3 kẹt, tiền gói sai hàng chục lần (24/12/2026)

**Triệu chứng.** Đề 216 requirement: M3 báo 968.000 đ (hơn cả giá gói tháng) và "hạn mức tuần tăng 289%"; tạm dừng với lỗi G3 dù thật ra hết hạn mức;
trang quản trị nào cũng sửa đủ 2 vòng.

**Nguyên nhân gốc.** (1) Lời gọi song song trả số hạn mức lệch thứ tự, mỗi lần tụt bị coi là mở lại (thật: 13%). (2) `npm --prefer-offline` với cache
cũ báo ETARGET; G3 vẫn gọi AI sửa, mà Agent sửa khung bị cấm cài gói. (3) AIPSO thay font Jost bằng Lexend (tiếng Việt) rồi cổng taste lại đòi Jost;
luật ảnh lớn, hero của trang giới thiệu áp cho giỏ hàng, hồ sơ, form. (4) Lỗi G3 ghi trước che mất việc hết hạn mức nên không hẹn chạy tiếp.
(5) Phiên sửa khung mở Agent con và tra mạng.

**Cách sửa.** Chỉ tụt quá 10 điểm mới là mở lại; sức chứa mặc định 400 triệu/tháng. ETARGET thì cài lại với `--prefer-online`; cài vẫn lỗi thì dừng,
không gọi AI. Cổng bỏ lỗi font do AIPSO thay và luật trang giới thiệu ở trang khác; hết 2 vòng thì lỗi thẩm mỹ chỉ ghi nhận. Trang vẽ dở lưu
`<trang>.html.wip.json`, chạy lại làm tiếp. Hết hạn mức thì luôn báo giờ mở lại. Phiên có công cụ cấm Agent, WebFetch, WebSearch. Lỗ hổng nặng còn
lại được đưa vào gói ngữ cảnh build. **Test.** `project-cost.test.ts`, `g3.test.ts`, `g3-checks.test.ts`, `ux-gates.test.ts`, `ux.test.ts`. **Cùng
kiểu.** Cổng chỉ được đòi điều Agent sửa được; lỗi môi trường không gọi AI; số đo từ lời gọi song song không coi là đơn điệu.

**Bổ sung cùng ngày.** Bản sửa thẩm mỹ đã trả tiền bị vứt vì một góp ý đo nhỏ, và ảnh chụp vẫn là của bản bị vứt (7 trang giữ bản 4,5 đến 6/10). Nay chỉ bỏ khi phạm quy tắc bắt buộc, tương phản, tràn ngang hoặc ảnh hỏng; bỏ thì chụp lại.

### L-52. Mockup qua cổng nhưng người duyệt thấy chưa ổn (24/12/2026)

- **Thấy gì:** header và sidebar trắng lẫn vào nội dung; ảnh kiến trúc ở trang Đăng ký và Thông báo; tiêu đề cỡ quảng cáo ở trang chi tiết hỗ trợ; hai ký hiệu tiền (`đ`, `₫`); nhãn "Chờ thanh toán" hai màu; nút đáy trang Kho key che ô nhập.
- **Vì sao:** cổng giao diện đo từng trang riêng (tương phản, tràn, testid), không so giữa các trang và không xét ảnh có liên quan hay không; luật prompt UX cho dùng ảnh picsum.
- **Đã làm:** sửa tay mockup dự án; thêm quy tắc 27–34 vào `QUY-TAC-VIET-SRS.md`.
- **Còn lại:** đưa các quy tắc này vào prompt Agent UX và thêm cổng so giữa các trang. Chưa làm vì đổi prompt sẽ vẽ lại dự án đang chờ duyệt.

### L-53. Không vẽ trang đăng nhập (24/12/2026)

- **Thấy gì:** M11 có trang Đăng ký mà không có trang Đăng nhập.
- **Vì sao:** `pagesFromDesign` chỉ giữ trang có yêu cầu mã `R…`; trang `/login` trong thiết kế chỉ gắn `SEC` nên bị bỏ (L-31 đã sửa việc giới hạn số trang nhưng test dùng trang đăng nhập có mã R).
- **Đã sửa:** giữ cả trang gắn `SEC` có thành phần (testid). Test: `ux-brief.test.ts`.
- **Cùng kiểu cần để ý:** chỗ nào lọc requirement bằng `/^R\d+$/` sẽ bỏ sót phần chỉ có `SEC`.

### L-54. Sửa giao diện sau khi vẽ thì khung không nhận đủ (24/12/2026)

- **Thấy gì:** trước khi duyệt: bảng màu trong `ui.json` còn màu cũ (khung sẽ tô nút màu khác mockup), build chỉ chép `shared.css` và `logo.svg`.
- **Vì sao:** `applyApprovedTheme` lấy màu từ hướng trong `ui.json`, không đọc mockup; danh sách file chép cố định.
- **Đã sửa:** chép thêm `skin.css`, `skin.js`, `logo-dark.svg`, `art/*.svg`; gói ngữ cảnh nhắc Build dùng. Dự án Source Code Store cập nhật token tay.
- **Cùng kiểu cần để ý:** sửa mockup (Agent hoặc tay) đổi màu thì phải đổi cả token của hướng.
- **Sửa tay artifact trong `.aipso/`:** phải ghi lại `meta.hash = sha256(stableJson(data))`, nếu không engine coi là cũ và chạy lại việc tạo ra nó (vẽ lại cả giao diện). Thử trước trên bản sao với AI bị chặn.

## L-55 · Vẽ giao diện rút hạn mức nhanh

- **Triệu chứng:** dự án thật, Agent UX/UI chiếm 88% chi phí (31,22 USD quy đổi, 358 lời gọi); mỗi lượt vẽ, sửa trang 100–118k token vào.
- **Nguyên nhân:** mỗi lượt gửi cả bản tóm tắt giao diện, trong đó đặc tả của 32 trang chiếm 80k/86k ký tự.
- **Sửa:** `pageData` (agents/ux.ts) chỉ gửi đặc tả của trang đang vẽ, trang khác còn tên, route, vai trò. Đo trên dự án thật: prompt ngắn hơn 29% (vẽ) và 38% (sửa), chưa đo lại bằng AI thật. Không đổi phiên bản prompt để dự án cũ không phải vẽ lại.
- **Kèm:** skill giao diện `ux/ui-playbook.ts` gửi ở bước vẽ, bộ nhận diện, sửa.
- **Để ý cùng kiểu:** lời gọi lặp theo trang hay module chỉ gửi phần của nó. Còn lại: đang tắt prompt cache (L-50) dù system prompt giống nhau giữa các trang; muốn bật phải đo thật trước.

## L-56 · Chạm hạn mức giữa việc chia lô: bỏ rơi lời gọi đang chạy

- **Nguyên nhân:** Phản biện và Tiêu chí chấp nhận (cả bản vá yêu cầu bổ sung) dùng `Promise.all` không giới hạn: 15 lô chạy cùng lúc, một lô lỗi là việc báo lỗi ngay trong khi lô khác còn chạy, tiến trình kết thúc thì mất kết quả đã trả tiền.
- **Sửa:** dùng `mapLimit` với `BATCH_CONCURRENCY = 4`: chờ lô đang chạy xong (vào cache) rồi mới báo, không bắn thêm lô.
- **Để ý cùng kiểu:** việc gửi AI theo lô hay theo trang luôn dùng `mapLimit`, không `Promise.all` trên danh sách lô.

## L-57 · Build trượt G4 vì khung và test sai từ đầu, phiên build không được sửa

- **Triệu chứng:** module `catalog`, `settings` trượt sau 2 vòng; G3 vẫn đạt. Build Agent đã ghi nhận 5 enum sai từ T01 (D008) nhưng bị cấm sửa schema, nên viết ánh xạ đi đường vòng.
- **Nguyên nhân:** (1) trường danh sách có chữ "trạng thái" gần đó bị gắn nhầm vòng đời, enum khung lấy trạng thái thay vì giá trị của quy tắc; G3 chỉ kiểm khung chạy được, không kiểm dữ liệu khớp đặc tả. (2) Test e2e mở trang `/cart` (chỉ khách) khi đang là quản trị hoặc chưa đăng nhập. (3) File chung xin theo thư mục bị coi là ngoài vùng nên file mới bị hoàn tác; lượt xin file chung còn tính vào số vòng sửa.
- **Sửa:** chỉ gắn vòng đời cho trường tên trạng thái và không liệt kê giá trị riêng; cổng dữ liệu báo enum thiếu giá trị; cổng test báo test mở trang sai quyền (`guardIssues`); `inZone` tính cả file trong thư mục; xin file chung đạt thì không trừ vòng, tối đa 3 lượt; câu tiếp phiên bảo đọc lại `docs/build/<phần>.md`.
- **Để ý cùng kiểu:** cổng phải bắt lỗi đặc tả trước khi build, vì phiên build không được sửa schema và test. Phiên build ghi "đề nghị sửa file cấm" (DECISIONS.md) là tín hiệu lỗi của khung, đừng bỏ qua.
- **Bổ sung cùng ngày:** cổng mới soi cả bản đã có khi bỏ qua việc, nên sửa khung mà không sửa `design/modules.json` thì G2 đỏ. Thêm cổng mới thì phải sửa dữ liệu nguồn của dự án đang chạy (đổi `meta.hash` và `meta.inputs` phía sau) rồi chạy thử. So enum theo nhãn, không bắt đúng mã (API có thể đặt `KEY` thay vì `KEY_TRONG_KHO`).

## L-58 · Bước tích hợp kẹt: bộ test lớn quá giờ, Claude tự chạy lại cả bộ ở chế độ nền

- **Triệu chứng:** "Tích hợp + HDSD" chạy hơn một giờ ở "vòng sửa 1".
- **Nguyên nhân:** (1) G4 cho 25 phút cố định, 1310 test mới tới test 891 thì bị cắt, không có báo cáo, lỗi ghi là "chưa chạy được". (2) Phiên sửa tự chạy cả bộ ở chế độ nền rồi ngồi chờ; bấm Tạm dừng vẫn còn playwright và máy chủ web. (3) Test bị bỏ qua được đếm là đạt. (4) Gốc của phần lớn test trượt: seed không có bản ghi nào, test đòi dữ liệu có sẵn hoặc bịa biến (`webhookSignature`, `fx-*`).
- **Sửa:** giới hạn thời gian theo số test (`acceptanceTimeout`, kèm `--global-timeout` để vẫn có báo cáo); tắt lệnh nền của Claude (`CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`) và cấm chạy cả bộ; trượt quá 30 test và quá 10% thì dừng ngay kèm nhóm lỗi, không gọi AI; không đếm test bỏ qua là đạt; cổng test chặn biến không ai `save`.
- **Còn mở:** cổng test chưa bắt test đòi dữ liệu mẫu không có trong seed; bộ biên dịch test chưa hỗ trợ tải file và ký HMAC.

## L-59 · Test nghiệm thu mỗi lô một "thế giới dữ liệu": hơn 190 test trượt không gỡ được bằng seed

- **Triệu chứng:** tích hợp trượt hàng loạt 404 và sai số đếm; seed thiết kế chỉ có tài khoản.
- **Nguyên nhân:** Agent Test chia lô, mỗi lô tự giả định dữ liệu có sẵn (hoặc rỗng), bịa mã (`fx-*`, `DH-1001`), biến (`webhookSignature`), ghi "GIẢ ĐỊNH SEED" rồi vẫn nộp. Các giả định chọi nhau nên không seed nào làm cùng đạt.
- **Sửa:** skill `TEST_DATA_PLAYBOOK` (test tự tạo dữ liệu qua API, không giả định seed, không kiểm tổng số dùng chung); cổng sinh test `generationIssues` bỏ test tự khai thiếu dữ liệu; `varIssues` bỏ biến không ai `save`; quy tắc dữ liệu trong `QUY-TAC-VIET-SRS.md`.
- **Để ý cùng kiểu:** việc chia lô mà các lô cần cùng một giả định thì phải đưa giả định đó vào prompt của mọi lô. Test cũ của dự án đã sinh trước bản sửa này không tự đúng lại.

## L-60 · Bộ chạy test không thay biến trong header; test dựng sai kiểu lặp lại

- **Triệu chứng:** test gửi `Authorization: Bearer {{token}}` nhận 401; webhook luôn "Chữ ký không hợp lệ"; đơn hàng 400 vì thiếu đồng ý điều khoản; tạo sản phẩm 400 vì thiếu danh mục.
- **Nguyên nhân:** `ctx.api` không nội suy `call.headers`; không có ai tính chữ ký webhook; Agent Test bỏ sót trường bắt buộc.
- **Sửa:** nội suy header; `{{webhookSignature}}` được ký HMAC trên body với khóa thử (khung nạp `storeSetting` cùng khóa). Test cũ của dự án được vá trường thiếu bằng script, không đổi giá trị kỳ vọng.
- **Để ý cùng kiểu:** bộ chạy test (`tests/runtime.ts`) phải có test chạy thật với request có biến ở path, header, body. Trượt hàng loạt thì nghi bộ chạy trước khi nghi code web.

## L-61 · Cổng giao diện không bắt header lẫn nền, ảnh lạc đề, nút che ô nhập (28/12/2026)

- **Thấy gì:** L-52; skill `ui-playbook` chỉ là lời dặn, Agent làm trái vẫn qua cổng.
- **Nguyên nhân:** không cổng nào đo ba điều đó; quy tắc 2 của prompt UX còn bắt dùng ảnh picsum cho mọi "sản phẩm".
- **Sửa:** `browser.ts` đo `blends` (header, aside cùng màu nền) và `covered` (ô nhập, nút bị che ở 390 và 1440 px); `ux-gates.ts` báo lỗi `LOOK_FAIL`, sản phẩm số dùng ảnh ngẫu nhiên cũng lỗi; sửa quy tắc 2, thêm quy tắc 16; bước chấm thẩm mỹ tính ba lỗi này là nặng. Hết 2 vòng vẫn lỗi thì ghi "CÒN LỖI" vào ghi chú trang, không vẽ lại (tránh tốn token). Không đổi phiên bản prompt, trang đo bằng bản cũ không bị xét.
- **Test.** `l52.test.ts`, `browser.test.ts`. **Còn mở:** chưa so giữa các trang (menu, màu trạng thái); chưa chạy thật bằng AI.

## L-62 · Phiên tích hợp vẫn tự chạy cả bộ test (phần còn lại của L-58) (28/12/2026)

- **Nguyên nhân:** khung cho phép `npx playwright`, còn gói ngữ cảnh (`--grep "AT-"`), task Tích hợp và lời nhắc sửa đều bảo chạy.
- **Sửa:** phần tích hợp bị deny `playwright test`, `npm run acceptance`; gói ngữ cảnh, lời giao việc, lời nhắc sửa bảo không chạy, AIPSO chạy ở G4.
- **Test.** `l58.test.ts`. **Cùng kiểu.** Cấm trong system prompt mà chỗ khác bảo làm thì AI vẫn làm: cấm bằng deny và bỏ lời bảo làm.

- **Ghi bù:** bộ chạy test so `message`, `fieldError` sau khi thay `{{biến}}` (`tests/runtime.ts`, phần còn lại của L-60).


## L-63 · Trang đã vẽ bị vẽ lại cả trang dù người dùng không yêu cầu (28/12/2026)

- **Nguyên nhân:** (1) `drawPage` khóa theo đặc tả, dữ liệu mẫu, phong cách, bộ nhận diện, phiên bản prompt; khóa đổi là vẽ lại từ đầu. (2) Sửa theo yêu cầu ở M11 xóa khóa, lần chạy sau vẽ lại mọi trang. (3) Bộ nhận diện vẽ lại kéo theo mọi trang. (4) Lượt tự sửa, sửa theo yêu cầu được phép trả cả file.
- **Sửa:** trang đã có đi `keepPage`: đặc tả trang đổi thì sửa bằng khối vá, còn lại giữ nguyên, lỗi quy tắc bắt buộc thì vá. `askHtml` có `patchOnly`: từ chối cả file và khối vá ôm quá 60% trang, không được thì giữ trang (`PatchError`). Bộ nhận diện đã có không vẽ lại. Cả trang chỉ viết lại khi người dùng nói "vẽ lại cả/toàn trang" hoặc yêu cầu bổ sung có `wholePage`.
- **Test.** `ux.test.ts`, `ask-html.test.ts`.
- **Cùng kiểu.** Khóa dùng lại đổi không có nghĩa là làm lại từ đầu: có bản cũ thì sửa phần lệch. Trang vẽ trước bản này không lưu mã đặc tả nên đổi đặc tả chỉ được vá khi trượt cổng.

## L-64 · Nhắn sửa giao diện ở M11 gửi cả trang và trọn skill cho mọi trang (28/12/2026)

- **Sửa:** `applyRequests` (ux.ts): một lượt định vị (`ux-plan.v1`: yêu cầu, shared.css, dàn ý khối) quyết định CSS chung (ghi `skin.css` một lần, mọi trang link) hay khối của trang nào (`patchParts`, chỉ gửi khối đó). Chỉ áp yêu cầu mới (`mockups/<hướng>/requests.json`), hết hạn mức thì làm tiếp phần còn lại.
- **Test.** `ux.test.ts` (đổi màu chung đúng 1 lời gọi; sửa một trang 2 lời gọi). **Cùng kiểu.** Yêu cầu sửa thì định vị trước, không gửi mọi thứ cho mọi nơi.

## L-65 · Một lô lỗi, hết hạn mức hay tạm dừng thì trả tiền lại lô đã đạt (28/12/2026)

- **Triệu chứng.** Agent Test ở Source Code Store: 146 lời gọi trong một ngày cho đề cần khoảng 55 lô.
- **Nguyên nhân gốc.** Kết quả lô chỉ nằm trong cache theo cả prompt và model. Làm lại thì Agent tổng đưa lỗi vào `ctx.feedback`, leo nấc (đổi system, model) nên mọi lô trượt cache. Spec, Nghiệp vụ, Tiêu chí, Thiết kế đã tự lọc phản hồi; Test và Phản biện thì không.
- **Sửa.** Kho lô `.aipso/tmp/lots/<việc>/` (`team/lots.ts`): `askStructured` lưu câu trả lời đạt schema, khóa theo phiên bản prompt, system, schema, dữ liệu, ảnh, phiếu và phản hồi; Test và Phản biện đặt `independent` để bỏ phản hồi khỏi khóa. Việc chạy xong (dù cổng trượt) thì bỏ kho.
- **Test.** `engine-lots.test.ts`, `agents/test.test.ts`.
- **Cùng kiểu.** Agent chia lô mới: phản hồi có phải chỉ thị sửa không? Không thì đặt `independent`. UX (`askHtml`) không đi qua kho vì đã giữ trang trên đĩa.

## L-66 · Agent Test sinh lại cả lô 4 requirement để sửa một test (28/12/2026)

- **Sửa:** vòng sửa chỉ xin lại requirement có lỗi (`mergeFixed`): test đang đúng giữ bản cũ.
- **Test.** `agents/test.test.ts`.

## L-67 · Đổi một requirement thì sinh lại toàn bộ test (28/12/2026)

- **Sửa:** `TestsDoc.sources` lưu mã băm phần thiết kế + kịch bản của từng scope; scope không đổi giữ test. Đổi seed, testid chung hay prompt thì vẫn sinh lại hết. Bản test cũ chưa có `sources` nên lần đổi đầu tiên vẫn sinh lại hết.
- **Test.** `agents/test.test.ts`. **Cùng kiểu.** Thiết kế, Kiến trúc chưa làm phần chênh.

## L-68 · Báo cáo ghi "chưa chạy" dù đã chạy tay; DECISIONS.md ghi trùng (28/12/2026)

- **Sửa:** AIPSO chưa chạy bộ test thì báo cáo đọc `acceptance-report/results.json` của khung, ghi "(chạy tay)". `appendDecisions` bỏ giả định cùng vấn đề và quyết định đã ghi.
- **Test.** `agents/project-report.test.ts`, `runtime/zones.test.ts`.

## L-69 · Requirement bị bỏ hết test thì không có test nghiệm thu (28/12/2026)

- **Sửa:** sau khi bỏ test sai, requirement còn trống được sinh bù một lượt kèm lý do; chỉ nhận test qua cổng. Tốn thêm tối đa một lời gọi cho mỗi lô có requirement trống.
- **Test.** `agents/test.test.ts`.

## L-70 · Đặc tả đổi một chút thì thiết kế lại mọi module (28/12/2026)

- **Nguyên nhân gốc.** Kết quả từng module chỉ nhớ trong bộ nhớ của lượt chạy; lời gọi của module còn kèm API của module khác nên không so được.
- **Sửa:** `design.json` lưu `parts` (câu trả lời + mã băm dữ liệu riêng của lượt nền, API và trang từng module); lần sau phần không đổi giữ nguyên, trừ phần cổng G2 nêu lỗi. Mã băm không tính API, trang của module khác; lượt nền chỉ tính tên dự án, vai trò, tài khoản seed, danh sách module, câu trả lời. Đổi enum, quy ước chung thì vẫn thiết kế lại hết. Bản thiết kế cũ chưa có `parts` nên lần đổi đầu tiên vẫn làm lại hết.
- **Test.** `design/by-module.test.ts`. **Cùng kiểu.** Kiến trúc chưa làm phần chênh.

## L-71 · Module giữ nguyên lệch với API, bảng, object vừa đổi của module khác (28/12/2026)

- **Nguyên nhân gốc.** Phần được giữ không ghi nó dựa vào hợp đồng nào của module khác; lời gọi thiết kế trang chỉ thấy id và đường dẫn API module khác.
- **Sửa** (`design/drift.ts`): `parts.deps` là mã băm API module khác mà trang gọi (kèm object) và bảng có quan hệ mà API dùng. Lệch thì gọi AI sửa đúng chỗ kèm hợp đồng mới; code giữ route, id, testid, không nhận trang hay API thêm. Object bị module chủ bỏ mà còn dùng thì giữ định nghĩa cũ. Áp cả cho yêu cầu bổ sung (module được giữ).
- **Test.** `design/by-module.test.ts`. **Cùng kiểu.** Chỗ nào giữ kết quả cũ thì phải ghi cả cái nó dựa vào.

## L-72 · Nghiệp vụ đổi mà hợp đồng API y nguyên thì phần giữ lại sai, tới lúc build mới lộ (28/12/2026)

- **Sửa** (`design/impact.ts`): so requirement, quy tắc, trạng thái với bản đặc tả lúc thiết kế lần trước (lấy từ `history/`); code tìm module dính tới (chính nó, `dependsOn`, gọi API, bảng có quan hệ, nhắc tên dữ liệu); hỏi AI một lần (tối đa 16 phần mỗi lượt) phần giữ lại nào sẽ sai; chỉ sửa phần bị nêu, giữ route, id, testid. API module nào chỉ sửa một phần thì trang của nó cũng chỉ sửa theo. Không đổi nghiệp vụ hoặc không phần nào dính tới thì không gọi.
- **Test.** `design/impact.test.ts`, `design/by-module.test.ts`.
- **Còn hở.** AI có thể bỏ sót; liên hệ không để lại dấu vết nào thì không thấy; prompt viết SRS đã thêm quy tắc 40–42 (BR liệt kê đủ FR chịu ảnh hưởng). Yêu cầu bổ sung chỉ so được requirement, quy tắc khi còn bản domain cũ.

## L-73 · Dự án cũ vẫn thiết kế, sinh test lại toàn bộ một lần; yêu cầu bổ sung không so được quy tắc (28/12/2026)

- **Sửa.** Bản thiết kế chưa có `parts` thì dựng lại phần không đổi từ chính bản đó (`design/legacy.ts`: so phân tích, dữ liệu lưu sẵn trong bản). Bộ test chưa có `sources` thì tính từ thiết kế cũ trong `history/`. `patchDesignRun` nhận `prevDomain` từ kế hoạch, chỉ đổi quy tắc cũng được kiểm ảnh hưởng. API đăng nhập giữ ở lượt nền (trước đây mất khi module đăng nhập làm lại hoặc là module nội bộ).
- **Test.** `design/legacy.test.ts` (chạy trọn qua Agent tổng, lấy bản đặc tả cũ từ history), `change/patch-design.test.ts`, `agents/test.test.ts`.
- **Còn lại.** `design.json` bị sửa tay, hoặc đổi vai trò, tài khoản seed, danh sách module thì vẫn làm lại nhiều.

## L-74 · Rà lại L-65 đến L-73: sáu chỗ bản sửa tiết kiệm làm hở luồng (28/12/2026)

| Chỗ hở | Sửa |
|---|---|
| Kho lô trả lại đúng câu trả lời cũ sau khi dừng vì "chưa đạt" hoặc kẹt: Chạy tiếp, đổi model không có tác dụng | Dừng loại đó thì bỏ kho lô |
| Kẹt cùng một lỗi mà vẫn giữ phần cũ, có thể không bao giờ hết | `ctx.stuck` thì thiết kế lại hết |
| Lượt kiểm ảnh hưởng, lượt sinh bù trả sai định dạng làm trượt cả việc | Bỏ lượt đó và báo; hết hạn mức, mất mạng vẫn tạm dừng |
| Sửa lệch chỉ được thêm nút, không được bỏ; quyền API không đổi được khi quy tắc đổi | Sửa vì nghiệp vụ đổi (hoặc API bị bỏ) lấy đúng bản sửa; quyền đổi theo |
| Yêu cầu bổ sung làm mất API của module nội bộ | Giữ ở lượt nền |

Chạy tiếp trên bản sao dự án thật (chặn AI): cả 4 bước xong, 0 lời gọi AI, 0 lệnh. Chạy thử trên bản sao phải giữ đúng tên thư mục, vì tên là một phần đầu vào của việc dựng khung.

## L-75 · Việc đắt làm lại toàn bộ mà không hỏi; không thấy phần trả lại lần hai (28/12/2026)

- **Thêm.** Việc khai `redo` (Thiết kế, Agent Test) sắp làm lại toàn bộ thì lần chạy dừng hỏi; bấm Chạy tiếp với cùng đầu vào là đồng ý (`design/redo-asked.json`). Không hỏi ở lần chạy đầu, khi chỉ làm lại một phần, vòng sửa theo phiếu, yêu cầu bổ sung, chạy thử.
- **Báo cáo.** `run:report` có bảng "Trả lại lần hai" theo việc.
- **Rà lại.** Lời hỏi bị lý do dừng khác che thì không ghi là đã hỏi, và hơn cả điểm duyệt đang chờ; ước tính lỗi thì chạy như cũ.
- **Còn lại.** Agent Kiến trúc, UX chưa hỏi (ít lời gọi hơn).

## L-76 · Bộ test luôn sinh đủ mọi loại, không cho chọn (28/12/2026)

- **Thêm.** Mức test: luôn có API cơ bản (một ca thuận, một ca lỗi) và phi chức năng; chọn thêm bảo mật (mặc định bật), ca biên, giao diện ở M1 và tab Cấu hình. Bật thêm chỉ sinh phần mới; tắt bớt không gọi AI.
- **Dự án cũ.** Không có lựa chọn = đủ cả ba, prompt y như trước.
- **Rà lại.** Agent tổng bỏ qua lựa chọn mới với kết quả ghi từ trước (luật giữ dự án cũ) nên tắt bớt không có tác dụng: việc khai `strictInput`.
- **Còn lại.** Tắt "ca biên" không xóa ca biên đã sinh (không phân biệt được bằng code). Chưa có nút "Sinh thêm test" ở M4: lựa chọn áp dụng cho lần chạy sau. Số token tiết kiệm chưa đo.

## L-77 · Xét lại test trượt gửi thừa và áp bản sửa cũ lên test mới (28/12/2026)

| Lỗi | Sửa |
|---|---|
| Một test bảo mật trượt là gửi toàn bộ API (đo: 171 nghìn ký tự) | Chỉ gửi API mà test đó gọi |
| Test chạy trước gửi lặp cho từng test trượt; mọi test trượt dồn một lời gọi | Gửi một lần mỗi requirement; lô tối đa 12 test |
| Bản sửa áp theo mã số, đè lên test Agent Test đã viết lại | Chỉ áp khi test đúng là bản đã được xét |
| Phạm vi nằm trong lời hướng dẫn nên mỗi lô một system, chế độ API key không trúng cache | Phạm vi chuyển sang dữ liệu |

Gói Claude: cache prompt đang tắt (L-50) nên lời hướng dẫn vẫn tính đủ ở mỗi lô; phần lặp khoảng vài % chi phí sinh test.

## L-78 · Thêm test sau khi đã build thì build lại cả chuỗi; tắt ca biên không bỏ ca biên (28/12/2026)

| Lỗi | Sửa |
|---|---|
| Thêm một test là bước kiểm trước khi build chạy lại, số RAM và ổ đĩa mới làm nền tảng và mọi module build lại | Chỉ bộ test đổi thì giữ kết quả cũ của bước kiểm |
| Test sinh thêm không được chạy | Việc `build-verify` chạy riêng test mới bằng code; trượt mới gọi Agent Test và Build |
| Tắt "Ca biên" không bỏ ca biên đã sinh | Giữ test API happy và negative đầu tiên của mỗi requirement |
| Không có nút sinh thêm | M4 thẻ Cấu hình có nút "Sinh thêm test" |

Cùng kiểu cần để ý: kết quả chứa số đo máy (RAM, ổ đĩa, thời gian) làm việc phía sau tưởng đầu vào đã đổi.

## L-79 · Nút "Sinh thêm test" gây hiểu lầm, chữ "ca biên" khó hiểu (28/12/2026)

Bỏ nút. Đổi bộ test rồi lưu thì thông báo hỏi "Áp dụng ngay" (dự án đã xong không còn nút chạy khác). Giao diện gọi "ca biên" là "tình huống ngoại lệ"; lời hướng dẫn cho AI giữ nguyên để bộ test cũ không phải sinh lại.

## L-80 · Lỗi chất lượng chỉ lộ khi build hoặc khi dùng thử (28/12/2026)

Báo cáo dự án mục 7 có "Cảnh báo chất lượng", kiểm bằng code, không chặn: test dùng mã không có trong dữ liệu mẫu; API không trang nào gọi; menu khác nhau, ký hiệu tiền lẫn lộn, màu trạng thái khác nhau giữa các trang mẫu; màu sửa sau chưa có trong DESIGN.md.

## L-81 · Bộ chạy test không tải được file (28/12/2026)

Bước gọi API nhận `files` (gửi multipart), thêm bước giao diện `upload`. Cùng kiểu: mã runtime của test nằm trong chuỗi, phải biên dịch thử file sinh ra.

## L-82 · Bản vá đặc tả hỏng một lần là viết lại cả đặc tả (28/12/2026)

Lô sửa trả lời hỏng thì xin lại từng requirement trong lô đó (R7). Từng cái vẫn hỏng mới viết lại đầy đủ như cũ.

## L-83 · Agent giao diện tự sửa lỗi cổng vẫn gửi 4 file skill (28/12/2026)

Sửa lỗi cổng chỉ gửi quy tắc bắt buộc, không gửi file skill (R5); sửa theo điểm chấm thẩm mỹ giữ nguyên. Chưa so chất lượng bằng lần chạy thật.

## L-84 · Vẽ trang gửi cả các mục skill chỉ dùng được khi có công cụ (28/12/2026)

Lượt vẽ và bộ nhận diện bỏ các mục chạy script, đo, chụp, tra ảnh, video (bớt khoảng 23 nghìn ký tự); thêm quy tắc tiêu đề mạnh và hình minh họa sản phẩm sống động. So thử trang chủ thật: mockup ngang bản đầy đủ. Đổi file skill thì kiểm lại tên mục trong `TOOL_SECTIONS` (test bắt được).

## L-85 · Tắt bớt loại test mà vẫn gọi AI, có thể làm dừng lần chạy (28/12/2026)

Requirement vốn chưa có test bị xin AI viết bù mỗi lần việc viết test chạy lại. Chỉ tắt bớt mức thì để nguyên các requirement đó. Phát hiện khi chạy thử trọn luồng trên bản sao dự án thật: luồng mới phải chạy thử trọn một lần, không chỉ test từng việc.

## L-86 · Mockup phẳng, thưa dù đã có skill giao diện (28/12/2026)

Skill `taste` cấm gradient, bóng, đường viền, kính và cổng bắt sửa cho phẳng; skill AIPSO quá ngắn nên bị đè. Nay vẽ theo skill "Giao diện tương lai" (`ux/ui-playbook.ts`, bản dùng ngoài ở `docs/skills/`), không gửi `taste` khi vẽ, cổng bỏ luật trái kiểu (`STYLE_RULES`). Quy tắc trong skill phải khớp với cổng (ví dụ tiêu đề tối đa hai dòng). Trang đã vẽ không vẽ lại.

## L-87 · Tắt rồi bật lại một loại test thì tốn token viết lại (28/12/2026)

Test bị tắt được cất ở `tests.json` (`parked`), bật lại thì dùng tiếp nếu phần thiết kế không đổi.

## L-88 · Cổng báo che tiêu đề vì thanh nút dính đáy (29/12/2026)

Trên điện thoại, quy tắc bắt buộc thanh hành động dính đáy, còn `inspect.mjs` coi mọi chữ cuộn qua dưới nó là bị che. Nay `covered-text` chỉ giữ khi đưa chữ ra giữa màn hình vẫn bị che.

## L-89 · Đưa CSS dựng sẵn vào skill làm các bước khác tưởng cũng có (29/12/2026)

Skill được gửi cho cả bước dựng Bộ nhận diện và bước sửa. Mô tả CSS dựng sẵn để riêng (`UI_KIT_GUIDE`), chỉ gửi ở bước vẽ trang mới, là bước duy nhất chèn CSS. Cùng kiểu: thêm thứ code làm hộ AI thì chỉ nói với bước thật sự được làm hộ.

## L-90 · CSS dựng sẵn ép chữ trắng làm mất chữ (29/12/2026)

`.k-hero` mặc định nền đậm chữ trắng; AI đổi nền sáng nên viên chữ nền trắng thành trắng trên trắng, `inspect.mjs` không bắt. Nay hero mặc định sáng (`is-dark` mới đậm) và có cổng `faint-text` đo chữ gần trùng màu nền đặc. Cùng kiểu: CSS chèn sẵn không được đặt màu chữ trên khối mà trang hay đổi nền.

## L-91 – Agent Test sinh test thừa (S2-120, 29/12/2026)

- Hiện tượng: đề 213 requirement ra 980 test; "Thêm danh mục" 21 test, mỗi quy tắc nhập một test rồi lặp lại trên giao diện.
- Nguyên nhân: lời dặn "mỗi edge case 1 test" và không có trần nào bằng code.
- Sửa: dặn gộp lỗi nhập vào một test nhiều bước; `agents/test-cap.ts` cắt phần quá trần của test vừa sinh, giữ test gọi endpoint chưa ai gọi. Test đã có không bị đụng, mã băm nguồn không đổi nên dự án cũ không sinh lại.
- Cùng kiểu cần để ý: việc nào nhờ AI "viết đủ" mà không có trần bằng code đều dễ phình.

## L-92 – Màn M2 và tiến độ hiển thị sai (S2-121, 29/12/2026)

- "Dùng đề xuất cho tất cả" bấm không thấy gì: mọi câu đã điền sẵn đề xuất. Sửa: đánh dấu đã chọn và báo số câu.
- Ô Độ bao phủ dính chữ, lệch cao: CSS viết cho thẻ a trong khi mã dùng button; lớp `ask` trùng tên với khung nhập ở M3.
- Phần đang build hiện vạch đầy như đã xong; số test đạt cộng cả module lẫn Tích hợp.
- Cùng kiểu cần để ý: tên lớp CSS ngắn (ask, ok, live) dễ đụng nhau giữa các màn.
## L-93 – Tích hợp kẹt "chưa xong" dù G4 đạt (S2-122, 29/12/2026)

- Hiện tượng: dự án nha khoa mini dừng ở T06, 46/46 test đạt, bấm Sửa lỗi vẫn kẹt.
- Nguyên nhân: T06 đòi `npm run dev:all` và browser-check, còn BUILD_SYSTEM cấm chạy lệnh nền; Claude báo done=false mãi. Thông báo lại ghi "chưa đạt G4" nên dễ hiểu lầm là lỗi code.
- Sửa: BUILD_SYSTEM nói rõ AIPSO tự bật web và kiểm; tích hợp đã nhắc một lần mà G4 + test nghiệm thu đạt thì nhận, ghi giả định.
- Cùng kiểu cần để ý: tiêu chí "Đạt khi" trong TASKS.md viết cho người chạy tay, phải soát với luật cấm của Build Agent.

## L-94 – So mockup kẹt vì ảnh lấy từ mạng, báo sai lỗi (S2-122, 29/12/2026)

- Hiện tượng: web đạt G4 và 46/46 test nhưng dừng với "T06 chưa đạt G4".
- Nguyên nhân: mockup dùng ảnh Unsplash, Build Agent không có quyền tải nên báo thiếu mãi; bước làm đẹp được quyền chặn cả lần chạy; thông báo dùng một câu cho mọi lý do.
- Sửa: phiên so mockup là "làm đẹp" (G4 đạt thì nhận sau một lần nhắc, G4 trượt thì cất thay đổi và chạy tiếp, ghi lý do); thông báo dừng nêu đúng bước trượt hoặc phần Agent báo thiếu.
- Cùng kiểu cần để ý: bước tùy chọn không được ném NeedsFixError ra ngoài; mockup còn dùng ảnh từ mạng, web build ra dùng hình thay thế.

## L-96 – Web hiện hình vẽ thay cho ảnh chụp của mockup (S2-124, 29/12/2026)

- Mockup dùng URL images.unsplash.com nhưng AIPSO chỉ tải picsum; Build Agent không có quyền tải nên vẽ hình thay thế.
- Sửa: tải cả ảnh Unsplash về frontend/public/images, ghi nguồn trong README.
- Cùng kiểu cần để ý: nguồn ảnh UX được dùng phải trùng nguồn AIPSO biết tải.
## L-95 – So mockup vẫn chặn được luồng khi hỏng kiểu khác (S2-123, 29/12/2026)

- L-94 mới bắt lỗi của phiên sửa; trình duyệt hỏng hoặc AI trả sai định dạng vẫn dừng cả lần chạy.
- Sửa: bọc cả việc build-visual; chỉ hết hạn mức, mất AI, người dùng dừng là tạm dừng, còn lại ghi lý do rồi đi tiếp.
- Lượt sửa giao diện bị dừng giữa chừng mà lần so lại đạt: trước đây bỏ file sửa dở lơ lửng; giờ làm nốt qua G4 và commit.

## L-99 – SRS đòi chỉ mục mà web không có (S2-142, 01/01/2027)

- Thiết kế dữ liệu chỉ đánh chỉ mục cho khóa ngoại; skill postgres-performance bảo Build Agent thêm `@@index` trong khi Build bị cấm sửa schema.prisma.
- Sửa: đọc mục "Chỉ mục" của SRS bằng code (`design/indexes.ts`), ghi vào thiết kế (một cột và ghép); skill nói rõ schema bị khóa lúc build.
- Cùng kiểu cần để ý: skill, rules trong khung bảo làm việc mà cổng build cấm; chi tiết SRS mà khung sinh bằng code không có chỗ nhận.

## L-100 – Khung chỉ có chỉ mục khóa ngoại (S2-143, 01/01/2027)

- Danh sách lọc theo trạng thái, sắp theo ngày tạo, xem theo người dùng không có chỉ mục nếu SRS không ghi.
- Sửa: thiết kế tự thêm chỉ mục mặc định (`withDefaultIndexes`); rules/backend.md thêm luật truy vấn.
- Cùng kiểu cần để ý: thêm thuộc tính mới vào bảng của Blueprint thì `change/affected.ts` so sánh sẽ coi là đổi, dự án cũ build lại mọi module.

## L-101 – Khung thiếu phần nền để chạy thật (S2-144, 01/01/2027)

- Không nén dữ liệu trả về, không header bảo mật, mỗi lần chuyển trang gọi lại API, trang lỗi làm trắng màn hình.
- Sửa: thêm vào khung. Dự án cũ: G3 chạy lại khi khung đổi và cài theo mã băm package.json.

## L-102 – Deploy lỗi khi thư mục có dấu; rule nhắc hàm không tồn tại (S2-145, 01/01/2027)

- `docker compose build` lỗi "x-docker-expose-session-sharedkey ... non-printable ASCII" khi tên thư mục đóng gói có dấu; `docker build` thường thì không lỗi. Sửa: đóng gói qua junction tên không dấu.
- rules/backend.md và skill crud-module bảo dùng `paginate()`, `PaginationQueryDto` trong `common/` mà khung không có. Sửa: thêm `common/pagination.ts`.
- Cùng kiểu cần để ý: chạy công cụ ngoài phải thử với đường dẫn có dấu tiếng Việt; rule và skill nhắc tên hàm nào thì khung phải có.

## L-103 – Bật hai web cùng lúc thì web sau không chạy được (S2-145, 01/01/2027)

- "Mở website" và "Xuất SRS nộp" cố định cổng 3000, 4000, 5432. Web sau bị chiếm cổng; tệ hơn là trình duyệt mở nhầm web của dự án trước.
- Sửa: `apps/extension/src/projects/web-ports.ts` tìm web đang chạy của đúng dự án theo tên ở thẻ title; chưa chạy thì lấy cổng trống, truyền qua biến môi trường (database đổi cổng bằng file compose phụ trong `.aipso/dev/`).
- Cùng kiểu cần để ý: G3 và G4 của đội Agent vẫn cần cổng 4000, 5432 trống; tài nguyên dùng chung giữa các dự án phải chọn lúc chạy, kiểm lại sau mỗi lần chờ (tranh chấp).

## L-104 – Dải chuyển dự án ở M4 chữ chồng nhau; nút mất biểu tượng (S2-145, 01/01/2027)

- Chấm màu ở Dự án mới (S2-131) thêm quy tắc chung `.pp { width:14px; height:14px }`, trùng tên class nút chuyển dự án. Thêm quy tắc chung `nav { flex-direction: column }` ép dải thành cột. Nút "Xuất SRS nộp" gọi icon `doc` không có hình.
- Sửa: đổi class nút thành `.pjchip`, `.pswitch` đặt `flex-direction: row`, dùng icon `file`; test `webview/css-clash.test.ts`.
- Cùng kiểu cần để ý: class ngắn 2 ký tự phải đặt trong phạm vi màn; ảnh chụp kiểm tra phải có dữ liệu thật đầy đủ (ảnh trước không có "dự án khác" nên không lộ lỗi).

## L-105 – Deploy online không trả link (S2-146, 02/01/2027)

- Link đã tạo nhưng AIPSO báo không có: `Shell.run` chỉ giữ 40 dòng cuối, cloudflared in link ở đầu rồi in bảng "CONNECTIVITY PRE-CHECKS" hơn 20 dòng. Sửa: đọc toàn bộ nhật ký từ file.
- Cùng kiểu cần để ý: cần tìm gì trong đầu ra lệnh thì đọc file log, không dùng `tail`; bản giả trong test phải cắt 40 dòng như bản thật; công cụ ngoài phải chạy thật một lần trước khi báo xong.

## L-106 – Link deploy chỉ nằm trong thông báo; hai nút chính giống nhau (S2-147, 02/01/2027)

- Thông báo VS Code trôi là mất link. Sửa: lưu `.aipso/deploy/status.json`, M4 hiện link (chỉ khi web còn trả lời). "Mở website" đổi thành "Chạy thử", tách khối với Deploy.
- Cùng kiểu cần để ý: kết quả người dùng cần giữ (link, tệp) phải nằm trên màn hình; nút Dừng phải còn khi trạng thái không chắc chắn.

## L-107 – Tổng quan chỉ hiện ảnh trang đầu, các ảnh khác trống (S2-149, 02/01/2027)

- M4 xin ảnh từng trang nhưng khi ảnh về chỉ vẽ lại M11. Sửa: vẽ lại màn đang mở (M4 hoặc M11).
- Cùng kiểu cần để ý: dùng lại thông điệp của màn khác thì phải sửa cả chỗ nhận; ảnh chụp kiểm tra bơm sẵn dữ liệu nên không lộ lỗi xin dữ liệu.

## L-108 – Web build xong vẫn ghi "Build đủ chức năng" ở màn Dự án; tab bị xếp dọc; chữ trong "Chi tiết" bị bóp (S2-151, 02/01/2027)

- Nhãn bước tiếp theo lấy theo trạng thái khung, không xét đã build. Sửa: build xong thì ghi "Xem kết quả".
- Hai luật CSS rộng quá: `nav { flex-direction: column }` trúng thanh tab mới; `.acc-list summary` trúng mọi `details` lồng bên trong.
- Cùng kiểu cần để ý: luật theo thẻ hoặc con cháu phải giới hạn bằng `>` hay class; thêm thẻ `nav`, `details` mới thì chụp màn hình trong đúng khung chứa nó.

## L-109 – Hướng dẫn sử dụng chỉ có 2 chức năng, không có ảnh, không báo gì (S2-151, 02/01/2027)

- Chỉ nhận bước đánh số, trong khi `HDSD.md` do Agent viết phần lớn là gạch đầu dòng và đoạn văn. Sửa: nhận cả ba dạng.
- Web đang chạy nối nhầm database (cổng 5432 đã thuộc dự án khác) nên đăng nhập lỗi 500; trang không chụp được chỉ nằm trong `skipped`, không ai đọc. Sửa: báo tên trang, lý do, cách xử lý; thiếu ảnh trang nào thì dùng ảnh giao diện đã duyệt; chụp thêm trang danh sách để route có tham số có liên kết.
- Cùng kiểu cần để ý: đọc tài liệu do AI viết thì thử trên file thật của vài dự án, không chỉ mẫu tự soạn; kết quả "bỏ qua" phải hiện cho người dùng.

## L-110 – Web đang chạy nối nhầm database vẫn được dùng lại nên hướng dẫn không chụp được ảnh (S2-153, 02/01/2027)

- `findRunning` chỉ xét title và `/api/health`; health vẫn "ok" khi backend nối vào Postgres của dự án khác. Sửa: đăng nhập thử tài khoản mẫu, lỗi 5xx thì bỏ web đó và bật web mới ở cổng trống, database cổng trống. Áp cho Chạy thử, Xuất SRS nộp và hướng dẫn sử dụng.
- Cùng kiểu cần để ý: "đang chạy" khác "dùng được"; kiểm đúng thao tác mình sắp làm. Lỗi môi trường mà tool tự vượt được thì tự vượt, đừng bắt người dùng tắt tay.
