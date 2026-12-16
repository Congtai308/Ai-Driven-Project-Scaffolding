/**
 * Từ mơ hồ tiếng Việt (đơn nghĩa, ISO/IEC/IEEE 29148). Bản POC; danh sách đầy đủ và thang điểm
 * đối chiếu với người chấm trên mẫu khoảng 30 requirement do người làm Agent Phản biện bổ sung.
 */
export const VAGUE_WORDS = [
  'nhanh', 'nhanh chóng', 'dễ dùng', 'dễ sử dụng', 'thân thiện', 'phù hợp', 'hợp lý', 'tối ưu', 'hiệu quả', 'linh hoạt',
  'đẹp', 'đơn giản', 'v.v', 'nếu cần', 'một số', 'khoảng', 'tương đối', 'mạnh mẽ', 'hiện đại', 'tiện lợi',
  // Validator bộ khung (cổng G3) cũng cấm các từ này trong tài liệu sinh ra: bắt sớm ở G1, gửi đúng Spec sửa.
  'tùy chọn', 'TBD', 'TODO',
] as const;
