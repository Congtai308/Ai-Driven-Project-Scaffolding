# Kế hoạch: Báo cáo chi tiết dự án trong khung xuất ra (S2-91)

> Mục tiêu: khung dự án xuất ra có tài liệu mô tả, báo cáo chi tiết của dự án, đặt trong `docs/`, gồm cả **đầu vào**
> (file SRS) và **đầu ra**.

## 1. Hiện trạng

| Đã có | Ở đâu | Thiếu gì |
|---|---|---|
| `BAO-CAO-KHUNG.md` (7 mục: số liệu, mục–nội dung–Agent, kiến trúc, chất lượng 29148, vai trò, NFR, bước tiếp) | gốc khung, viết lúc dựng khung | Không có đầu vào, không cập nhật sau build, không có truy vết |
| File SRS gốc + bản văn bản có số dòng | `.aipso/input/docs/`, `.aipso/input/sources/` | Không nằm trong khung (không lên GitHub cùng code) |
| Yêu cầu trích (X01…), câu hỏi làm rõ, câu trả lời | `.aipso/spec/` | Chưa ai đọc được ngoài AIPSO |
| Kết quả G3, G4, test nghiệm thu, commit, token, chi phí | `.aipso/design/`, `.aipso/modules/`, `.metrics/` | Rải rác, chưa gom thành báo cáo |
| `docs/REQUIREMENTS.md`, `ARCHITECTURE.md`, `API.md`, `TESTING.md`… | `docs/` của khung | Là tài liệu kỹ thuật cho Agent build, không phải báo cáo |

Chưa có liên kết **yêu cầu trong SRS → chức năng → requirement**. `Feature.origin = 'srs'` chỉ cho biết chức năng có trong
SRS, không cho biết đến từ đoạn nào.

## 2. Đầu ra đề xuất

```
<khung>/
├── BAO-CAO-KHUNG.md            giữ: một dòng trỏ sang docs/BAO-CAO-DU-AN.md (khung cũ không gãy link)
└── docs/
    ├── BAO-CAO-DU-AN.md        BÁO CÁO CHI TIẾT (mới)
    └── input/                  ĐẦU VÀO (mới)
        ├── SRS.docx            file gốc người dùng đưa vào (giữ nguyên tên, nhiều file thì đủ cả)
        ├── SRS.docx.md         bản văn bản có số dòng ⟦dòng n⟧ (đối chiếu nguồn)
        └── README.md           danh sách nguồn: tên file, số khối, mục bỏ qua, lỗi đọc (nếu có)
```

Đề từ **bộ tri thức** (không có file SRS): `docs/input/README.md` ghi bộ tri thức, mô tả, danh sách chức năng người dùng chốt.

## 3. Nội dung `docs/BAO-CAO-DU-AN.md`

| # | Mục | Nguồn dữ liệu | Khi nào có |
|---|---|---|---|
| 0 | **Tóm tắt một trang**: tên, mục tiêu, stack, số chức năng, kết quả (G1/G3/G4, test x/y), thời gian, chi phí | tổng hợp | luôn |
| 1 | **Đầu vào**: file SRS (link `docs/input/…`), bộ tri thức; số yêu cầu trích; mâu thuẫn trong tài liệu và cách xử lý | `extracted.json`, `input/sources` | sau Trích xuất |
| 2 | **Làm rõ yêu cầu**: câu hỏi, gợi ý, câu trả lời, ai quyết (người dùng / Agent) | `confirmed.json` | sau M2 |
| 3 | **Phân tích**: chức năng F, requirement R (ưu tiên, vai trò), quy tắc BR, NFR có số đo; điểm 29148 (G1) | `spec`, `domain`, `review` | sau Phân tích |
| 4 | **Thiết kế**: mẫu kiến trúc + lý do (ADR), module, thực thể, API, trang; giao diện đã duyệt (ảnh mockup) | `architecture`, `design`, `ui` | sau Kiến trúc |
| 5 | **Đầu ra khung**: cây thư mục, danh sách tài liệu, kết quả G3 (6 bước), sửa khung nếu có | `scaffold`, `g3` | sau Dựng khung |
| 6 | **Build**: từng phần (nền tảng, module, tích hợp): task, commit, G4, test nghiệm thu đạt/trượt, test bị Agent Test sửa, thời gian, token | `modules/*/module.json`, `test-disputes.json` | sau Build |
| 7 | **Nghiệm thu và tồn đọng**: requirement chưa có test, test trượt còn lại, giả định (`DECISIONS.md`), phiếu chấp nhận còn mở | tổng hợp | sau Build |
| 8 | **Chi phí**: token theo Agent, tiền theo chế độ AI (gói Claude / API key, cùng quy tắc S2-89) | `calls.jsonl`, build | luôn |
| 9 | **Yêu cầu bổ sung**: CR-xx, nội dung, phần bị ảnh hưởng, trạng thái | `requests/` | khi có CR |
| PL | **Phụ lục: ma trận truy vết** SRS (file, dòng) → X → F → R → module → API/trang → test → commit | tổng hợp | đủ dần theo bước |

Mỗi mục chưa tới bước ghi một dòng "Chưa tới bước này", không bỏ trống.

## 4. Cách làm

- **Không dùng AI, không tốn token.** Hàm thuần `renderProjectReport(data)` đọc dữ liệu `.aipso/`, viết Markdown; cùng chỗ với
  `renderScaffoldReport` (`packages/core/src/team/agents/report.ts`).
- **Ghi lại ở 3 thời điểm**: sau Dựng khung (mục 0–5, 8), sau phần Tích hợp của Build (đủ 0–8), sau mỗi yêu cầu bổ sung (mục 9).
  Mỗi lần ghi là một commit riêng `docs(report): …` để không lẫn vào commit của Build.
- **Bảo vệ**: `docs/BAO-CAO-DU-AN.md` và `docs/input/**` nằm ngoài vùng Build Agent được sửa (`zones.ts`, `fix-guard.ts`),
  giống `acceptance/`.
- **Truy vết SRS → requirement**: nối bằng code, không sửa prompt Spec, không tốn token. Spec vốn ghi mã FR của tài liệu vào mô tả
  chức năng ("(FR-01) …", cổng F-SRS kiểm); yêu cầu trích (X01…) mang mã FR trong mục và câu trích, kèm file, mục, dòng. Chức năng
  không có mã FR (tài liệu không đánh mã, chức năng bổ trợ, yêu cầu bổ sung) ghi rõ nguồn gốc thay vì dòng trong SRS.
- **M4**: thêm nút "Mở báo cáo dự án"; README của khung trỏ tới báo cáo.
- **Golden**: gói mẫu (CLI) cũng có `docs/BAO-CAO-DU-AN.md`; nội dung tất định (không giờ, không mã lần chạy) để golden không lệch.

## 5. Các bước (mỗi bước có test)

1. Truy vết SRS → chức năng bằng mã FR (code, không đổi prompt).
2. `renderProjectReport` + test với dữ liệu mẫu ShopVN (đủ mục, mục chưa tới bước, thoát ký tự Markdown).
3. Sao chép đầu vào vào `docs/input/` lúc dựng khung (file gốc, bản văn bản, README nguồn); test file có dấu, nhiều file.
4. Ghi báo cáo sau Dựng khung, sau Tích hợp, sau CR; commit riêng; test chạy tiếp không ghi trùng (L-13/14/15).
5. Chặn Build Agent sửa báo cáo và `docs/input/`; test fix-guard.
6. M4 nút mở báo cáo, README khung, `BAO-CAO-KHUNG.md` trỏ sang báo cáo mới; golden 0 lỗi 0 cảnh báo; nhật ký, CLAUDE.md.

## 6. Đã chốt (20/12/2026)

1. Gộp `BAO-CAO-KHUNG.md` vào báo cáo mới; file cũ ở gốc chỉ còn một dòng trỏ sang `docs/BAO-CAO-DU-AN.md` (nội dung cũ nằm ở mục 5).
2. Chép file SRS gốc và bản văn bản vào `docs/input/`; Settings `aipso.report.copyInputs` tắt được khi tài liệu nhạy cảm.
3. Markdown trước; `.docx` làm sau nếu cần bản in.
4. Có truy vết SRS → requirement (làm bằng code theo mã FR, không tốn thêm token).
