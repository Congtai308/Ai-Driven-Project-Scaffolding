# Hoàn thiện Yêu cầu bổ sung và chạy nổi đề lớn – kế hoạch chờ duyệt

> Trạng thái: **chờ người dùng duyệt** (17/12/2026). Chưa sửa code. Duyệt xong mới tách task chi tiết và làm.

**Mục tiêu:** AIPSO làm được trọn một web dùng thật cho người dùng cuối, kể cả đề lớn (100 chức năng trở lên), và
sửa/thêm sau khi xong mà không làm lại cả bài.

**Ràng buộc chung (giữ như mọi lần):**
- Dự án cũ bấm Chạy tiếp không bị làm lại cả đội (L-13, L-14, L-15).
- Đổi prompt thì có phiên bản mới, không đổi phiên bản cũ.
- Mỗi phần có test viết trước.
- Chạy thật tốn token chỉ khi người dùng đồng ý.

---

## Phần A. Hoàn thiện Yêu cầu bổ sung (S2-77, nhỏ, làm trước)

| # | Việc | Cách làm | Test chốt |
|---|---|---|---|
| A1 | Ô sửa giao diện ở M11 sau khi build thành yêu cầu bổ sung | `done4` thì ô "Yêu cầu sửa" ở M11 gửi `change.submit`; câu chữ tự kèm trang đang xem ("Trang /menu: …") để tiếp nhận nhắm đúng trang | M11 có `done4` gửi `change.submit`, chưa build vẫn gửi `ui.request` như cũ |
| A2 | Story có mốc yêu cầu bổ sung | `projects/story.ts` đọc `requests/CR-xx.json` và lần chạy có `run.json.cr`. Mỗi CR một mốc gồm tóm tắt, trạng thái, token, thời gian | Story có mốc "Yêu cầu bổ sung CR-01: …" đúng token của lần chạy CR |
| A3 | `docs/TASKS.md` có mục "## Yêu cầu bổ sung CR-01" | Vá khung thêm mục liệt kê `CR01-S` (file chung), `CR01-<module>`. Phiên build tick khi đạt G4. Mục CR cũ giữ nguyên khi có CR mới | Sau CR có mục, tick đúng phần đã chạy; CR thứ 2 không xóa mục CR thứ 1 |
| A4 | Build trong CR chạy song song được | Xem lý do bên dưới | Hai module bị ảnh hưởng chạy cùng lúc trong worktree; hủy CR sau khi có commit ghép vẫn đưa khung về đúng nội dung trước |
| A5 | M4 ẩn ô gửi khi đội Agent đang chạy | Sau khi PR #75 vào develop: dùng `view.busy` | Đang chạy thì không có nút Gửi yêu cầu |

**Vì sao trước đây cho chạy lần lượt, và cách mở song song**

Song song dùng git worktree. Mỗi module xong thì *ghép* (merge) vào nhánh chính, tạo commit ghép.

"Hủy yêu cầu" đang hoàn tác bằng `git revert khungHead..HEAD`. Lệnh này **không hoàn tác được commit ghép** khi không có
`-m`. Mình chọn lần lượt để hủy luôn đúng.

Cách sửa: hủy bằng cách lấy lại nguyên cây file của commit trước CR:
- `git restore --source=<khungHead> --staged --worktree :/`;
- xóa file mới thêm sau CR;
- tạo một commit "hủy CR-xx".

Cách này không phụ thuộc commit thường hay commit ghép, lịch sử vẫn còn, không reset. Xong thì CR dùng đúng chế độ
build người dùng chọn ở M4 (lần lượt hoặc song song N worker).

Lợi ích thật chỉ có khi CR đụng 2 module trở lên hoặc thêm nhiều module. CR nhỏ (sửa một trang) vẫn chỉ một phiên.

---

## Phần B. Agent Thiết kế viết API và trang theo từng module (S2-78, điểm nghẽn chính của đề lớn)

### Kiến trúc hiện tại

```
Phân tích ──> Kiến trúc (code chấm, chia module) ──> Thiết kế (1 việc "design")
                                                       ├─ lượt 1: API của CẢ web    (1 lời gọi, trần 32k → tự nới 64k)
                                                       └─ lượt 2: trang của CẢ web  (1 lời gọi, trần 64k)
                                                     ──> Cổng G2 (Validator cả blueprint) ──> UX/UI, Dựng khung
```

- Bảng dữ liệu không dùng AI: đổi từ Mô hình nghiệp vụ bằng code. Chỉ API và trang dùng AI.
- Đề mẫu ShopVN (41 chức năng): 87 API, 36 trang, vẫn vừa.
- Đề khoảng 100 chức năng trở lên: khoảng 200 API, mỗi API có lỗi nguyên văn, vượt 64 nghìn token. AI bị cắt, đội Agent
  dừng ở bước Kiến trúc. Không có cách nào đi tiếp ngoài chia nhỏ.
- G2 trượt thì cả lượt API và trang viết lại từ đầu, kể cả lỗi chỉ nằm ở một module: tốn token gấp nhiều lần.
- Hai lượt chạy nối tiếp, không tận dụng được song song.

### Các cách đã cân nhắc

| Cách | Ưu | Nhược | Kết luận |
|---|---|---|---|
| 1. Tăng trần lên 128k token | Sửa 1 dòng | Một lời gọi rất lâu (10–20 phút); vẫn có trần; G2 trượt viết lại cả bài; dễ mất mạch giữa chừng | Không giải quyết tận gốc |
| 2. **Theo từng module** (đề xuất) | Mỗi lời gọi nhỏ, không bao giờ chạm trần; chạy song song theo tầng phụ thuộc; G2 trượt chỉ làm lại module lỗi; CR thiết kế lại đúng module bị ảnh hưởng | Phải giữ hợp đồng chung (auth, quy ước API, object dùng chung) nhất quán giữa các lượt | Chọn |
| 3. Theo lô requirement (như Tiêu chí) | Rất nhỏ | Một module bị chia nhiều lượt, API của module không liền mạch, trùng endpoint | Loại |

### Thiết kế cách 2

1. **Lượt nền (1 lời gọi nhỏ):** quy ước API, `defaults`, các object dùng chung, endpoint đăng nhập và tài khoản, phần
   chung của giao diện (testid chung, auth). Prompt `interface-core.v1`.
2. **Lượt API từng module** (`interface-api-module.v1`):
   - Mỗi module nhận requirement, bảng, quyền của chính module, cùng hợp đồng nền.
   - Module mình phụ thuộc chỉ gửi dạng gọn (id, method, path).
   - Các module cùng tầng phụ thuộc chạy song song, giới hạn số lời gọi cùng lúc như UX/UI.
3. **Lượt trang từng module** (`interface-ui-module.v1`):
   - Trang chia theo chủ trang, cùng luật với khung (`pageOwner`).
   - Mỗi module nhận API đã chốt của mình và API được gọi tới.
4. **Ghép bằng code** thành đúng `DesignBundle` hiện có. Artifact, cổng G2, Dựng khung, UX/UI không đổi.
5. **G2 trượt:** code gán lỗi về module (theo id endpoint, route trang). Chỉ module có lỗi hỏi lại kèm lỗi. Module khác
   cùng prompt, cùng dữ liệu nên trúng cache, không tốn token.
6. **Yêu cầu bổ sung:**
   - `patchDesignRun` thay bằng "chạy lại lượt của module bị ảnh hưởng và module mới".
   - Module khác giữ nguyên từng byte.
   - Cách này gọn hơn bản vá hiện tại và cùng chất lượng với luồng chính.
7. **Dự án cũ:**
   - Việc `design` đổi phiên bản prompt. Thiết kế đã được Dựng khung dùng thì giữ (luật L-15), không thiết kế lại.
   - Dự án đang dở bước Thiết kế thì chạy theo cách mới.
8. **CLI/golden:** `pipeline.ts` vẫn dùng `interfaceAgent` cũ. Golden không đổi.

**Ước lượng cho đề khoảng 15 module:**
- Khoảng 1 + 15 + 15 lời gọi, mỗi lời gọi 3–8 nghìn token ra.
- Thời gian theo tầng phụ thuộc, thường 3–5 tầng, nên nhanh hơn 2 lời gọi khổng lồ nối tiếp.
- Tổng token vào tăng khoảng 20–40% vì mỗi lượt kèm hợp đồng nền. Bù lại, G2 trượt không phải viết lại cả bài.

### Test chốt

- Đề 30 module giả: không lời gọi nào vượt trần; số lời gọi đúng 1 + 2×30.
- G2 trượt ở module `orders`: lần làm lại chỉ gọi AI cho `orders`.
- Kết quả ghép qua G2 với đề ShopVN (AI giả trả theo module).
- Dự án cũ có thiết kế đã dựng khung: Chạy tiếp 0 lời gọi.
- CR thêm module `comments`: chỉ gọi lượt của `comments` (và module chủ trang nếu trang cũ đổi).

---

## Phần C. Các điểm nghẽn còn lại để làm trọn một web dùng thật (S2-79)

| # | Chỗ | Hiện tại | Đề xuất |
|---|---|---|---|
| C1 | Spec viết requirements | 1 lời gọi cho cả đề, trần 48k (nới 64k). Khoảng 150 chức năng là sát trần | Chia lô theo nhóm chức năng (như Tiêu chí), đánh mã R liên tục bằng code. Prompt mới, dự án cũ giữ |
| C2 | Mô hình nghiệp vụ | 1 lời gọi, trần 32k | Chia theo module của chức năng: lượt vai trò và quyền chung, rồi bảng và quy tắc từng module, ghép bằng code |
| C3 | Mockup UX/UI | Vẽ tối đa 6 trang đại diện. Trang còn lại Build làm theo DESIGN.md và token màu | Giữ 6 (tiết kiệm). Thêm lựa chọn ở M11 "vẽ thêm trang" cho trang người dùng muốn chốt mắt |
| C4 | Kiểm chứng | Chưa chạy thật đề trên 41 chức năng | Chạy thật 1 đề khoảng 100 chức năng (cần bạn đồng ý, ước khoảng 20–40 triệu token, vài giờ). Ghi thời gian, token, test pass, số lần can thiệp. Theo NFR-13: đề mẫu cơ bản 5/5, đề mẫu chuẩn 3/3 |

C1 và C2 cùng kiểu với Phần B nên làm sau B, dùng lại bộ chia và ghép.

---

## Thứ tự đề xuất

1. **A** (A1–A5). Cùng nhánh, khoảng 1 PR.
2. **B** (thiết kế theo module). 1 PR, có test đề 30 module giả.
3. **C1, C2** (chia lô Spec, Mô hình nghiệp vụ). 1 PR.
4. **C4** chạy thật đề lớn, khi bạn đồng ý; sửa theo kết quả. C3 tùy kết quả chạy thật.

## Cần bạn quyết

1. Duyệt thứ tự A → B → C ở trên, hay làm B trước A?
2. A4 song song trong CR: theo chế độ đã chọn ở M4 (đề xuất), hay luôn song song khi CR đụng 2 module trở lên?
3. C3: giữ 6 trang mockup và thêm nút "vẽ thêm trang" (đề xuất), hay vẽ đủ mọi trang (tốn token gấp nhiều lần)?
4. C4: đồng ý chạy thật một đề khoảng 100 chức năng sau khi xong B và C1, C2?
