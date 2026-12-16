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

## L-13 · Đầu ra bị cắt vì chạm trần token: Trích xuất và Spec làm lại nhiều lần (14/12/2026)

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

## L-14 · Tải lại cửa sổ giữa lúc chạy: "Chạy tiếp" chạy nhầm dự án thử, dự án thật kẹt "Đang chạy" (14/12/2026)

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

## L-15 · Cổng 4000 bận hiện thành "Chờ bạn duyệt": bấm "Duyệt và chạy tiếp" lặp lại mãi (16/12/2026)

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

## L-16 · Build báo "Ổ đĩa còn 1.2 GB" dù ổ chứa dự án còn 40 GB: không build được (16/12/2026)

**Triệu chứng.** Đề tin tức qua G3, bấm "Build đủ chức năng" ở M4 hoặc "Chạy tiếp" ở M3: dừng ngay ở "Kiểm trước khi build"
với "Chờ bạn xác nhận: Ổ đĩa còn 1.2 GB, cần ít nhất 3 GB để build". Dự án nằm ở `D:\duan\tintuc`, ổ D còn 40 GB; ổ C còn 1,2 GB.

**Nguyên nhân gốc.** `build-agent.ts` đo dung lượng trống bằng `statfsSync(process.cwd())`: thư mục làm việc của bộ chạy
(tiến trình con của editor, nằm ở ổ C), không phải ổ chứa khung. Lỗi máy lại được báo bằng `AwaitUserError` nên hiện
"Chờ bạn xác nhận" (cùng kiểu L-15).

**Cách sửa.** Đo ổ của thư mục khung (`sys.freeDiskGb(khung)`). Ổ đĩa, RAM, Docker chưa đạt ở bước kiểm trước khi build
ném `EnvBlockedError` (lý do "Máy chưa sẵn sàng"), câu báo nêu ổ đang đo.

**Test.** `build-agent.test.ts`: bước kiểm đo đúng thư mục khung; ổ đó dưới 3 GB thì dừng "env", không phải chờ duyệt.

**Cùng kiểu, cần để ý.** Đừng dùng `process.cwd()` để nói về dự án: bộ chạy chạy từ thư mục của editor. Luôn đo, đọc, ghi
theo đường dẫn dự án hoặc khung.

## L-17 · Build dừng "T02 chưa xong sau 2 vòng" dù T02 đã xong; M3 báo "Chờ bạn duyệt" mà không có gì để duyệt (16/12/2026)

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
