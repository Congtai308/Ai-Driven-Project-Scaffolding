/** Đổi dòng lỗi của terminal thành ba ý: lỗi gì, ảnh hưởng gì, bấm nút nào (S2-150). */
import { icon } from './art.js';
import { esc } from './team-view.js';

export interface Explained { what: string; impact: string; fix: { label: string; action?: string; screen?: string } }

const resume = (label = 'Chạy tiếp') => ({ label, action: 'run.resume' });
const KEPT = 'Đội Agent đang dừng. Phần đã xong vẫn còn, không phải làm lại.';
const RULES: [RegExp, Explained][] = [
  [/usage limit|rate.?limit|hạn mức|\b429\b/i, { what: 'Hết hạn mức gói Claude.', impact: `${KEPT} Chờ hạn mức mở lại rồi chạy tiếp.`, fix: resume() }],
  [/\b401\b|authentication|unauthorized|\/login|chưa đăng nhập|api key/i, { what: 'Claude chưa đăng nhập hoặc khóa API sai.', impact: 'Không Agent nào gọi được AI cho tới khi đăng nhập lại.', fix: { label: 'Kiểm tra môi trường', screen: 'M9' } }],
  [/docker/i, { what: 'Docker chưa chạy.', impact: 'Không bật được cơ sở dữ liệu nên chưa kiểm được web.', fix: { label: 'Kiểm tra môi trường', screen: 'M9' } }],
  [/EADDRINUSE|already allocated|cổng \d+|port \d+ .*(use|busy)/i, { what: 'Cổng mạng đang bị chương trình khác giữ.', impact: 'Web không bật được để kiểm. Tắt web đang chạy rồi chạy tiếp.', fix: resume() }],
  [/ENOSPC|no space left/i, { what: 'Ổ đĩa đã đầy.', impact: 'Không ghi được file. Dọn ổ đĩa rồi chạy tiếp.', fix: resume() }],
  [/ENOTFOUND|ETIMEDOUT|ECONNRESET|ECONNREFUSED|fetch failed|network/i, { what: 'Mất kết nối mạng.', impact: `${KEPT} Kiểm tra mạng rồi chạy tiếp.`, fix: resume() }],
  [/\bG[1-4]\b|không đạt|typecheck|lint|test/i, { what: 'Một bước kiểm tra chưa đạt.', impact: 'Phần này chưa được ghi nhận. Chạy tiếp để Agent sửa đúng chỗ trượt.', fix: resume('Sửa lỗi') }],
];

const BY_REASON: Record<string, Explained> = {
  ai: { what: 'AI chưa dùng được.', impact: 'Làm lại ngay cũng không khỏi: cần kiểm tra đăng nhập hoặc model.', fix: { label: 'Kiểm tra môi trường', screen: 'M9' } },
  env: { what: 'Máy chưa sẵn sàng.', impact: KEPT, fix: { label: 'Kiểm tra môi trường', screen: 'M9' } },
  fix: { what: 'Còn lỗi mà Agent chưa sửa được.', impact: 'Phần này chưa được ghi nhận. Bấm Sửa lỗi để Agent sửa tiếp đúng lý do.', fix: resume('Sửa lỗi') },
};

export function explainError(raw: string, reason = ''): Explained {
  // Lý do "fix" là lỗi của web đang làm: chữ /login, 401 trong đó không phải lỗi đăng nhập Claude.
  if (reason === 'fix') return BY_REASON.fix!;
  return RULES.find(([re]) => re.test(raw))?.[1] ?? BY_REASON[reason] ?? { what: 'Đội Agent dừng giữa chừng.', impact: KEPT, fix: resume() };
}

export function renderError(raw: string, reason = '', extra = ''): string {
  const e = explainError(raw, reason);
  // Chạy tiếp đã có nút ở đầu trang: chỉ gọi tên nút đó, không vẽ nút thứ hai giống hệt.
  const how = e.fix.screen
    ? `<button type="button" class="cta" data-screen="${e.fix.screen}">${icon('play')}${e.fix.label}</button>, rồi bấm Chạy tiếp`
    : `Bấm nút <b>${e.fix.label}</b> ở đầu trang`;
  return `<section class="ex-card" role="alert"><dl><dt>Lỗi gì</dt><dd>${e.what}</dd><dt>Ảnh hưởng</dt><dd>${e.impact}${extra}</dd><dt>Cách sửa</dt><dd>${how}</dd></dl>
<details><summary>Chi tiết kỹ thuật</summary><pre>${esc(raw)}</pre></details></section>`;
}
