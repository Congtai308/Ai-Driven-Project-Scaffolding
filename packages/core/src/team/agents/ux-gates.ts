import type { PageCheck, UiBrief } from '@aipco/contracts';
import { hasVietnamese, viFont } from '../ux/fonts';
import { SHARED_CSS } from '../ux/prompts';

/** Tiền sai định dạng: thiếu dấu chấm hàng nghìn, dấu phẩy, VNĐ, hoặc khoảng trắng trước đ. */
const BAD_MONEY = /\b\d{4,}\s*đ|\d{1,3}(,\d{3})+\s*đ|\d[\d.]*\s*VNĐ|\d{1,3}(\.\d{3})+\s+đ(?![\p{L}])/u;

/** Đầu dòng lỗi thẩm mỹ đo bằng taste (khác các quy tắc bắt buộc của AIPSO). */
export const TASTE_FAIL = '8–9. inspect/lint FAIL';

/** Đầu dòng lỗi giao diện người duyệt đã chê (L-52): bắt Agent sửa đủ vòng; hết vòng thì ghi lại, không vẽ lại cả trang. */
export const LOOK_FAIL = '16. Giao diện:';
/** Sản phẩm số: không có ảnh chụp ngoài đời nào đúng, ảnh ngẫu nhiên luôn lạc đề (L-52). */
const DIGITAL = /bản quyền|mã nguồn|phần mềm|sản phẩm số|license|saas|\bkey\b|\btool\b|\bapi\b/iu;
const STOCK_PHOTO = /picsum\.photos|images\.unsplash\.com|loremflickr\.com|cdn\.stocksnap\.io|images\.rawpixel\.com|wikimedia\.org/i;

/** Luật của taste cho trang giới thiệu (ảnh lớn, hero, chuyển động): chỉ đúng với trang đại diện, không đúng với giỏ hàng, hồ sơ, form. */
const LANDING_ONLY = /^(few-pictures|no-real-pictures|no-footage|focal-point|no-hero|still-page):/;

/** Lỗi font do chính AIPSO thay font không có tiếng Việt (Jost → Lexend): AI không thể thỏa, sửa chỉ tốn token (L-51). */
function substitutedFont(fail: string): boolean {
  const m = /^font-not-dealt: The sheet dealt (.+), but the page renders (.+)\.$/.exec(fail);
  if (!m) return false;
  const dealt = m[1]!.split(' and ');
  const used = m[2]!.toLowerCase();
  return dealt.every((f) => !hasVietnamese(f) && used.includes(viFont(f).toLowerCase()));
}

/** Lỗi taste đáng tính cho một trang: bỏ lỗi do chính AIPSO gây ra và luật chỉ dành cho trang đại diện. */
export const realFails = (fails: string[], landing: boolean): string[] => fails.filter((f) => !substitutedFont(f) && (landing || !LANDING_ONLY.test(f)));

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
  const landing = page.id === brief.pages[0]?.id;
  for (const f of realFails(check.fails, landing)) errs.push(`${TASTE_FAIL} ${f}`);
  const money = body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').match(BAD_MONEY)?.[0];
  if (money) errs.push(`10. Tiền sai định dạng "${money.trim()}": viết 35.000đ (dấu chấm hàng nghìn, chữ đ liền sau số).`);
  // Chỉ xét trang đo bằng bản có hai số đo này: trang đã duyệt từ trước không bị vẽ lại.
  if (check.blends?.length) errs.push(`${LOOK_FAIL} ${check.blends.join(', ')} cùng màu nền trang; cho nền màu đậm của thương hiệu, chữ sáng, sửa trong <style> của trang hoặc class dùng chung.`);
  if (check.covered?.length) errs.push(`${LOOK_FAIL} bị che, không bấm được: ${check.covered.slice(0, 5).join(', ')}; thanh cố định thì thêm padding-bottom đủ chiều cao, không đặt đè.`);
  if (check.covered && DIGITAL.test(`${brief.projectName} ${brief.systemType}`) && STOCK_PHOTO.test(body)) errs.push(`${LOOK_FAIL} sản phẩm số không dùng ảnh chụp ngẫu nhiên (lạc đề); thay bằng SVG minh họa cùng bảng màu.`);
  return errs;
}

const HOME_BLOCKS = [
  { block: 'coupons', asked: /mã giảm giá|khuyến mãi/iu, name: 'mã giảm giá đang chạy' },
  { block: 'reviews', asked: /đánh giá/iu, name: 'đánh giá của khách' },
  { block: 'steps', asked: /các bước|quy trình/iu, name: 'các bước mua hàng' },
];

/**
 * Trang chủ phải có đủ khối mà đặc tả trang nêu (S2-116). Không ép theo dữ liệu dự án: khối đặc tả không nêu thì web
 * build ra không có API cho nó. Chỉ xét khi vẽ mới, không xét trang đã vẽ.
 */
export function blockGates(html: string, page: UiBrief['pages'][number], brief: UiBrief): string[] {
  if (page.id !== brief.pages[0]?.id) return [];
  const spec = `${page.spec ?? ''} ${page.purpose ?? ''}`;
  return HOME_BLOCKS.filter((b) => b.asked.test(spec) && !html.includes(`data-block="${b.block}"`))
    .map((b) => `${LOOK_FAIL} trang chủ thiếu khối ${b.name}: thêm <section data-block="${b.block}">.`);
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
