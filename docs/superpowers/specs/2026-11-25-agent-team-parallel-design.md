# Thiết kế: Đội Agent v9 chạy song song theo module (AIPSO)

> Ngày 25/11/2026 · Trạng thái: **chờ duyệt** · Hướng đã chọn: **A – chia theo module, chạy song song**.
> Nguồn ý tưởng: `docs/MO-TA-DE-TAI-NHOM4-v9.docx`. Liên quan: `docs/SRS-AIPSO-v1.0.docx` (FR-06, FR-14), `docs/superpowers/specs/2026-11-24-build-agent-design.md`.

## 1. Mục đích

v9 hứa "1 Agent tổng điều phối nhiều Agent chạy song song, bám đúng requirements, ra website chạy được ngay". Hiện tại các bước gần như nối tiếp (Spec → Dữ liệu → API → Giao diện → Build); Build có 1 phiên Claude Code với 2 subagent BE/FE. Đề 20 chức năng sẽ chậm và một lô hỏng kéo cả lần chạy.

Mục tiêu: chia đề thành **module**, cho các Agent thiết kế và build **song song theo module**, trong khi Agent tổng giữ **một hợp đồng chung bất biến** để các phần ghép lại **không xung đột** và kết quả giống như làm tuần tự.

## 2. Mục tiêu / Không làm / Thất bại nếu

**Mục tiêu**
- Đề 20 chức năng: thời gian từ bấm Tạo đến web chạy ≤ 60 phút (chỉ tiêu v9), nhanh hơn chạy tuần tự ≥ 2 lần.
- **0 xung đột git** khi ghép module – đảm bảo bằng thiết kế (sở hữu file), không bằng may mắn.
- Module hỏng chỉ làm lại module đó; các module khác giữ kết quả.
- Người dùng thấy và điều khiển được: từng Agent đang làm gì, tạm dừng / chạy lại một module, chọn model, đặt giới hạn song song.

**Không làm (giai đoạn này)**
- Test Agent (đang tắt – `TEST_AGENT_ENABLED=false`); khi bật lại sẽ chạy theo module cùng cơ chế.
- Hàng đợi việc tự do kiểu "swarm" (hướng C) và build nhiều dự án cùng lúc.
- Triển khai cloud.

**Thất bại nếu** (dù chạy được)
- Hai worker sửa cùng một file, hoặc ghép xong phải sửa tay.
- Chạy song song nhưng tổng token tăng > 30% so với tuần tự.
- Máy 16 GB bị treo vì quá nhiều tiến trình.
- Kết quả không tất định ở phần không dùng LLM (vi phạm R-GEN).

## 3. Ràng buộc
- Một stack: React + NestJS + Prisma + PostgreSQL + Docker (S1). Một máy Windows 16 GB; gói Claude có hạn mức theo giờ.
- Gói sinh ra vẫn tất định, qua Validator 0 lỗi; đổi prompt → tăng `PROMPT_VERSIONS`.
- Agent build không chạy `db:reset`, không sửa `docs/`, `rules/`, `acceptance/`.
- Giữ được chế độ cũ (1 phiên, 2 làn) làm phương án dự phòng: `PARALLEL_MODE=module|lanes`.

## 4. Các cách đã cân nhắc
| Cách | Ý | Đánh đổi | Kết luận |
|---|---|---|---|
| **A. Theo module, song song** | Chốt hợp đồng lõi → mỗi module thiết kế & build riêng, song song, ghép theo thứ tự phụ thuộc | Nhanh nhất (ước 2–3×); phải thiết kế kỹ quyền sở hữu file và khâu ghép | **Người dùng chọn 25/11** |
| B. Gối đầu theo pha | Giữ cấu trúc, bước sau bắt đầu khi phần đầu bước trước xong | An toàn, ~1,5× | Giữ làm chế độ dự phòng `lanes` |
| C. Hàng đợi tự do | Mọi việc vào hàng đợi, Agent rảnh nhận việc | Linh hoạt nhất; khó gỡ lỗi, không kịp Sprint 2 | Hướng phát triển |

## 5. Thiết kế

### 5.1 Nguyên tắc chống xung đột (cốt lõi)
1. **Hợp đồng lõi bất biến.** Trước khi tách song song, Agent tổng chốt *Core Contract*: vai trò, enum, **toàn bộ entity và quan hệ**, quy ước API, hợp đồng đăng nhập, danh sách module (mỗi module: entity sở hữu, tiền tố endpoint, nhóm trang, `dependsOn`). Lưu kèm `contractHash`; mọi phần việc sau mang hash này, sai hash → loại.
2. **Sở hữu độc quyền.** Mỗi entity, tiền tố endpoint (`/api/<module>/…`), nhóm trang, file và testid (`<module>-…`) thuộc **đúng một** module. Module chỉ **ghi** entity của mình; **đọc** entity module khác qua Prisma (chỉ đọc). Không gọi service chéo module → không phụ thuộc thời điểm code của nhau.
3. **File chung do Scaffold sinh sẵn, worker không được sửa.** `app.module.ts` đã import đủ module (module rỗng), `router.tsx` đã có đủ route trỏ tới file trang, `schema.prisma` + seed đủ toàn bộ entity, component UI dùng chung, client API gốc. Worker chỉ điền vào thư mục của mình.
4. **Đăng nhập thuộc nền tảng.** Module `auth` (entity `User`, đăng ký/đăng nhập, Guard) làm ở bước Foundation trước khi tách song song, vì mọi module đều cần.
5. **Cần đổi file chung → xin, không sửa.** Worker ghi yêu cầu vào `.aipso/requests/<module>.md`; Agent tổng gom và chạy một task nền tảng tuần tự, rồi các worker rebase.
6. **Thấy lỗi ở module khác → báo, không tự vá** (người dùng chốt 25/11). Worker chỉ đọc dữ liệu module khác; khi phát hiện dữ liệu/endpoint của module khác sai hợp đồng (thiếu trường, sai trạng thái, sai thông báo), worker **không làm đường vòng** trong code của mình mà ghi phiếu lỗi `.aipso/issues/<từ>-<đến>-<n>.md` theo mẫu: module gặp lỗi, module sở hữu, requirement liên quan (R..), hợp đồng nói gì, thực tế ra sao, bước tái hiện. Agent tổng:
   - chuyển phiếu cho worker của module sở hữu (đang chạy thì xếp vào việc kế tiếp; đã ghép thì mở lại module đó trên nhánh mới), sửa xong ghép lại và chạy G4;
   - nếu lỗi nằm ở **hợp đồng chung** (thiết kế thiếu/sai) thì sửa Core Contract một lần, tăng `contractHash`, chạy lại Design của các module bị ảnh hưởng – không vá riêng lẻ;
   - phiếu chưa đóng thì không cho qua bước Tích hợp; mọi phiếu hiện trên giao diện (Story, Đội Agent) và ghi vào `HISTORY.md` của dự án để thống kê.

### 5.2 Đồ thị chạy (Agent tổng điều phối bằng code)
```
Spec ─G1─▶ Core Contract ─G2a─▶ ┌ Design[m1] ┐            ┌ Build[m1] ┐
                                 ├ Design[m2] ┤─G2─▶ Scaffold ─▶ Foundation ─▶ ├ Build[m2] ┤─▶ Ghép theo dependsOn ─G4─▶ Tích hợp ─▶ Chạy web ─▶ GitHub
                                 └ Design[mN] ┘   (tất định)   (tuần tự)        └ Build[mN] ┘   (mỗi lần ghép: lint·typecheck·build·test)
```
- **Agent tổng** là bộ lập lịch tất định (mở rộng `runDag`), không phải LLM: giữ đồ thị, giới hạn song song, ngân sách, cổng G1–G4, quyết định trả về làm lại.
- **Ưu tiên đường găng**: module có nhiều module phụ thuộc hoặc nhiều task chạy trước.
- **Giới hạn song song**: `DESIGN_CONCURRENCY` (mặc định 4 lời gọi LLM) và `BUILD_WORKERS` (mặc định 3 phiên Claude Code). Người dùng chỉnh trên giao diện; Agent tổng tự hạ khi RAM trống < 2 GB hoặc gặp lỗi hạn mức (429) – chờ rồi chạy tiếp, không hỏng run.

### 5.3 Các Agent
| Agent | Đầu vào → đầu ra | Song song | Cổng |
|---|---|---|---|
| Spec | đề tài → requirements R01..Rn + câu hỏi làm rõ | 1 lời gọi | G1: schema, mã liên tục, mỗi yêu cầu có tiêu chí |
| Design · Core | requirements + trả lời → Core Contract | 1 lời gọi | G2a: entity/quan hệ hợp lệ, mỗi requirement thuộc ≥ 1 module, sở hữu không chồng |
| Design · Module | Core Contract + requirement của module → endpoint, trang, seed của module | **N lời gọi song song** | G2: tham chiếu đúng, chỉ dùng tiền tố/entity của mình, testid đúng không gian tên |
| Scaffold | Blueprint ghép → khung, file chung, harness, `PROMPT.md`, `TASKS.md` theo module | tất định | G3: Validator 0 lỗi |
| Build · Foundation | task nền tảng (cấu hình, migrate, seed, auth, khung FE) | 1 phiên | lint·typecheck·build |
| Build · Module | task của 1 module (BE + FE của module) | **N phiên song song**, mỗi phiên 1 git worktree | G4 trên nhánh module |
| Build · Tích hợp | ghép, chạy web, kiểm tra luồng chính | 1 phiên | G4 toàn bộ + health |

Design · Module nhỏ hơn nhiều so với lời gọi Design hiện nay → hết lỗi output bị cắt, cache theo module (đổi 1 module không gọi lại các module khác).

### 5.4 Build song song không xung đột
- Mỗi worker: `git worktree add ../<slug>-wt-<module> -b mod/<module>` từ commit nền tảng.
- Quyền Claude Code cấp theo module: `Edit(backend/src/modules/<m>/**)`, `Edit(frontend/src/pages/<group>/**)`, `Edit(frontend/src/api/<m>.ts)`; chặn mọi đường dẫn khác.
- Sau khi worker xong, Agent tổng kiểm `git diff --name-only nền_tảng..mod/<m>` ⊆ vùng sở hữu; vượt vùng → loại phần vượt, trả về làm lại.
- Worker chỉ chạy lint/typecheck/unit test của mình (không bật server, không chiếm cổng); e2e và chạy web chỉ ở bước Tích hợp.
- **Ghép**: theo thứ tự `dependsOn`, mỗi module là một merge không đè file (vùng rời nhau ⇒ không thể xung đột); sau mỗi lần ghép chạy G4; hỏng → `git revert` merge đó, trả module về worker kèm log lỗi (tối đa 2 vòng), các module khác tiếp tục.

### 5.5 Chọn model AI trước khi chạy
- Ba gói cấu hình: **Tiết kiệm**, **Cân bằng** (mặc định), **Mạnh nhất**. Mỗi gói ánh xạ model ID chính xác cho từng Agent (danh sách lấy từ `.env`/`LLM_MODELS`, không ghi cứng); người dùng có thể đổi riêng từng Agent ở phần Nâng cao.
- Model lưu vào run (đã có cột `model`) và vào khóa cache (đã có) → đổi model không dùng nhầm cache.
- Màn xác nhận hiện **ước tính** token, thời gian, chi phí theo model đã chọn (FR-20 – làm ở Tuần 6; trước đó hiện "chưa có ước tính").

### 5.5b Model riêng cho từng Agent (người dùng chốt 25/11)
- Mỗi Agent có LLM (Spec, Design, Build; QA khi bật lại) chọn **model riêng**, không bắt buộc chung một model; gói Tiết kiệm/Cân bằng/Mạnh nhất chỉ để điền nhanh.
- Agent tổng kiểm **điều kiện** trước khi chạy, theo bảng năng lực model trong cấu hình (`LLM_MODELS`): Spec cần đầu ra JSON có cấu trúc; Design cần đầu ra đủ dài cho một module (ngưỡng theo `maxTokens` của Agent); Build cần chạy được trong Claude Code (dùng công cụ). Model chưa kết nối nhà cung cấp (thiếu key/đăng nhập) hiện nhưng khóa, kèm lý do. Không đủ điều kiện → không cho chạy, không âm thầm đổi model.
- Agent tổng và Scaffold chạy bằng code, không chọn model.

### 5.5c Bàn giao khi xong (người dùng chốt 25/11)
- Trang dự án và danh sách dự án có nút: Mở web (tên lửa), GitHub (link repo), Tải ZIP, Tải HDSD.
- Build Agent ở bước Hoàn thiện viết **`docs/HDSD.md`** cho người dùng cuối (cài đặt và chạy, tài khoản thử, từng chức năng theo requirement kèm ảnh màn hình chụp bằng Playwright, câu hỏi thường gặp); AIPSO xuất thêm bản PDF. HDSD là điều kiện của cổng G4 (thiếu → chưa xong).

### 5.6 Điều khiển và quan sát
- Màn **Tất cả dự án**: tìm kiếm, lọc theo trạng thái, sắp xếp, chọn nhiều để build lại / tải ZIP / lưu trữ / xóa; mỗi dòng có lối tắt Mở web, GitHub, ZIP, HDSD; bấm tên để vào chi tiết.
- Trên trang dự án: tạm dừng / tiếp tục cả run; **chạy lại một module**; đổi `BUILD_WORKERS` khi đang chạy (áp dụng cho việc kế tiếp).
- **Story của dự án**: dòng thời gian từ `run_events` + `git log` (tạo dự án, trả lời câu hỏi, qua cổng, task xong, commit, trả về làm lại, chạy web, đẩy GitHub).
- **GitHub**: repo, nhánh `main` + `mod/*`, commit gần đây, trạng thái kiểm tra từng nhánh, nút đẩy, cấu hình (riêng tư, tên repo, tự đẩy sau build). Dữ liệu qua `git`/`gh` cục bộ; quét bí mật trước khi đẩy (skill `git-push-safety`).
- **Usage & hạn mức**: token theo ngày/model/Agent từ `agent_steps` + `build_reports`; hạn mức tháng do người dùng đặt (`USAGE_MONTHLY_TOKEN_CAP`) với cảnh báo 80%/100%. Hạn mức gói Claude không đọc được qua API công khai → hiển thị số AIPSO tự đo và ghi rõ nguồn, không bịa.

### 5.7 Dữ liệu
- Bảng mới `module_issues` (runId, fromModule, toModule, requirement, kind contract|module, status open|fixed, detail).
- Bảng mới `module_runs` (runId, module, phase design|build, status, worker, branch, attempts, tokens, startedAt, finishedAt) – migration Drizzle.
- Blueprint thêm `contract` (Core Contract + `contractHash`) và `modules[].owns` (entities, endpointPrefix, pageGroup, paths) – zod, tăng `schemaVersion`.

### 5.8 Kiểm thử
- Unit: lập lịch (đường găng, giới hạn song song, hạ khi 429), kiểm sở hữu (diff vượt vùng bị loại), ghép theo `dependsOn`, revert khi G4 hỏng, cache theo module, định tuyến phiếu lỗi chéo module (mở lại module sở hữu; lỗi hợp đồng → tăng `contractHash`), chặn Tích hợp khi còn phiếu mở.
- Golden: mẫu ShopVN sinh theo module vẫn Validator 0/0 và tất định.
- Tích hợp: Agent giả (`BUILD_AGENT_CMD`) với 3 worker trên 3 worktree → 0 xung đột, BUILT.
- Thực nghiệm: đề cà phê 20 chức năng, so `PARALLEL_MODE=lanes` với `module` (thời gian, token, số lần làm lại).

## 6. Người dùng đã quyết
- Hướng A (25/11/2026). Mỗi Agent một model tùy chọn khi đủ điều kiện. Có màn Tất cả dự án; bàn giao gồm ZIP, link GitHub, HDSD. Một stack S1. Test Agent tắt. Có chọn model trước khi chạy, có Story, GitHub, Usage trên giao diện.
- Module chỉ đọc dữ liệu module khác, không sửa; gặp lỗi chéo module phải báo bằng phiếu lỗi để module sở hữu sửa cho đồng nhất (25/11/2026).

## 7. Quyết định của Claude (có thể sửa khi duyệt)
- Agent tổng là code tất định, không phải LLM – để cổng kiểm duyệt đo được và không tốn token.
- Mặc định 3 worker build, 4 lời gọi thiết kế song song – vừa máy 16 GB và hạn mức gói Claude.
- Tối đa 2 vòng trả về làm lại mỗi module, sau đó dừng module đó và báo người dùng.
- Giữ chế độ `lanes` (hiện tại) làm dự phòng và làm nhóm đối chứng khi đo.

## 8. Để lại cho người làm
- Cách chia requirement → module khi một requirement chạm nhiều module (gợi ý: gán cho module sở hữu entity được ghi).
- Tên file/thư mục cụ thể trong stack pack cho module rỗng và route.
- Ngưỡng RAM cụ thể để hạ số worker.
