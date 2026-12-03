/** Gặp giới hạn tần suất hoặc hết hạn mức (429): chờ rồi gọi lại. retryAfterMs = thời gian chờ nhà cung cấp báo, nếu có. */
export class LlmRateLimitError extends Error {
  override readonly name = 'LlmRateLimitError';
  constructor(message: string, readonly retryAfterMs?: number) {
    super(message);
  }
}

/**
 * AI không dùng được và làm lại cũng không khỏi: chưa cài hoặc chưa đăng nhập Claude Code, sai API key,
 * không có quyền dùng model, model không tồn tại, model từ chối trả lời. message nói người dùng cần làm gì.
 */
export class LlmUnavailableError extends Error {
  override readonly name = 'LlmUnavailableError';
}
