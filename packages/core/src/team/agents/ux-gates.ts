import type { PageCheck, UiBrief } from '@aipco/contracts';
import { SHARED_CSS } from '../ux/prompts';

/** Tiền sai định dạng: thiếu dấu chấm hàng nghìn, dấu phẩy, VNĐ, hoặc khoảng trắng trước đ. */
const BAD_MONEY = /\b\d{4,}\s*đ|\d{1,3}(,\d{3})+\s*đ|\d[\d.]*\s*VNĐ|\d{1,3}(\.\d{3})+\s+đ(?![\p{L}])/u;

/**
 * Cổng bằng code cho một trang mockup (quy tắc AIPSO đo được, spec mục 4b). Trả danh sách lỗi, rỗng là đạt.
 * Quy tắc 2 (ảnh), 4 (điểm nhấn), 5 (dòng phụ), 14–15 do bước chấm thẩm mỹ xét trên ảnh. S2-80 bỏ cổng "phải có svg/img"
 * (L-31): trang đăng nhập, form không cần hình, cổng cũ ép AI vẽ clip-art cho đủ.
 */
export function pageGates(html: string, page: UiBrief['pages'][number], brief: UiBrief, check: PageCheck): string[] {
  const errs: string[] = [];
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
  const body = html.replace(/<head>[\s\S]*?<\/head>/i, '');
  if (!title.includes(brief.projectName) || !body.includes(brief.projectName)) errs.push(`1. Tên sản phẩm phải đúng tên dự án "${brief.projectName}" ở thanh trên và trong <title>.`);
  if (check.primaryAboveFold === null) errs.push('3. Gắn data-primary vào nút chính của trang.');
  else if (!check.primaryAboveFold) errs.push('3. Nút chính (data-primary) phải nằm trong 900 px đầu ở 1440 px.');
  const missing = page.requirements.filter((r) => !new RegExp(`data-req=["']${r}["']`).test(html));
  if (missing.length) errs.push(`6. Thiếu điều khiển cho requirement ${missing.join(', ')}: gắn data-req lên phần tử làm chức năng đó.`);
  if (check.consoleErrors.length) errs.push(`7. Lỗi console khi mở trang (số liệu không khớp?): ${check.consoleErrors.slice(0, 3).join(' | ')}`);
  for (const f of check.fails) errs.push(`8–9. inspect/lint FAIL ${f}`);
  const money = body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').match(BAD_MONEY)?.[0];
  if (money) errs.push(`10. Tiền sai định dạng "${money.trim()}": viết 35.000đ (dấu chấm hàng nghìn, chữ đ liền sau số).`);
  return errs;
}

/** Quy tắc 13: trang vẽ sau Bộ nhận diện dùng shared.css, không đặt lại biến gốc (màu, chữ) cho riêng trang. */
export function sharedGates(html: string): string[] {
  const errs: string[] = [];
  const head = html.match(/<head[\s>][\s\S]*?<\/head>/i)?.[0] ?? '';
  if (!/<link\b[^>]*href=["'](?:\.\/)?shared\.css["']/i.test(head)) errs.push(`13. Thêm <link rel="stylesheet" href="${SHARED_CSS}"> trong <head> và dùng lại class của Bộ nhận diện.`);
  const own = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!).join('\n');
  if (/(^|[\s}]):root\s*\{/.test(own)) errs.push('13. <style> riêng của trang không định nghĩa lại :root (màu, chữ, khoảng cách lấy từ shared.css).');
  return errs;
}

/** Cổng của trang Bộ nhận diện: có <style id="shared"> để tách shared.css, có logo chữ <svg data-logo>, đúng tên dự án. */
export function guideGates(html: string, brief: UiBrief): string[] {
  const errs: string[] = [];
  if (!/<style[^>]*\bid=["']shared["'][^>]*>[\s\S]*?\S[\s\S]*?<\/style>/i.test(html)) errs.push('Thiếu <style id="shared"> chứa toàn bộ CSS dùng chung.');
  if (!/<svg[^>]*\bdata-logo\b[\s\S]*?<\/svg>/i.test(html)) errs.push('Thiếu logo chữ <svg data-logo …>…</svg>.');
  if (!html.includes(brief.projectName)) errs.push(`Bộ nhận diện phải ghi đúng tên dự án "${brief.projectName}".`);
  return errs;
}

/** Tách CSS dùng chung và logo từ trang Bộ nhận diện (đã qua guideGates). */
export function splitGuide(html: string): { css: string; logo: string | null } {
  const css = html.match(/<style[^>]*\bid=["']shared["'][^>]*>([\s\S]*?)<\/style>/i)?.[1]?.trim() ?? '';
  const svg = html.match(/<svg[^>]*\bdata-logo\b[\s\S]*?<\/svg>/i)?.[0] ?? null;
  const logo = svg ? (/\bxmlns=/.test(svg) ? svg : svg.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')) : null;
  return { css: `${css}\n`, logo: logo ? `${logo}\n` : null };
}
