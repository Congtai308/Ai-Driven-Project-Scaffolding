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
