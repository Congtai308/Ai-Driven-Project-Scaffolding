import { artCss } from './ui-art';

/**
 * Bộ CSS dựng sẵn cho mockup (S2-116): các thành phần hay sai (thanh trên, thẻ sản phẩm, dải cam kết, lưới, chân trang)
 * được viết và chỉnh sẵn, code chèn vào trang sau khi AI vẽ. AI chỉ lắp class và đặt màu thương hiệu trên body.
 * Không dùng :root (cổng 13). CSS của trang nằm sau nên đè được.
 */
export const UI_KIT_CSS = `
body{--k-ink:#16191f;--k-muted:#5a6270;--k-dark:#14171f;--k-brand:#3b4a8c;--k-accent:#c7d2fe;--k-soft:#f3f4f8;--k-line:rgba(20,25,40,.1);margin:0;color:var(--k-ink)}
*{box-sizing:border-box}
.k-wrap{width:min(1200px,calc(100% - 40px));margin-inline:auto;min-width:0}
.k-top{position:sticky;top:0;z-index:20;background:var(--k-dark);color:#fff}
.k-top a{color:inherit;text-decoration:none}
.k-top-row{display:flex;align-items:center;gap:20px;min-height:68px}
.k-search{flex:1;min-width:0;display:flex;align-items:center;gap:10px;height:44px;padding:0 14px;border-radius:12px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.14)}
.k-search input{flex:1;min-width:0;background:none;border:0;outline:0;color:#fff;font:inherit}
.k-search:focus-within{border-color:var(--k-accent)}
.k-nav{display:flex;align-items:center;gap:22px;min-height:44px;border-top:1px solid rgba(255,255,255,.1);font-size:14px;font-weight:600;overflow-x:auto;white-space:nowrap}
.k-actions{display:flex;align-items:center;gap:10px;flex:none}
.k-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 18px;border-radius:12px;border:1px solid var(--k-line);background:#fff;color:var(--k-ink);font:inherit;font-weight:700;text-decoration:none;cursor:pointer;transition:transform .15s,box-shadow .15s}
.k-btn:hover{transform:translateY(-2px);box-shadow:0 10px 22px -12px rgba(10,40,25,.45)}
.k-btn:focus-visible{outline:3px solid var(--k-accent);outline-offset:2px}
.k-btn.is-main{background:var(--k-accent);border-color:var(--k-accent);color:var(--k-dark)}
.k-btn.is-dark{background:var(--k-dark);border-color:var(--k-dark);color:#fff}
.k-top .k-btn:not(.is-main){background:transparent;border-color:rgba(255,255,255,.28);color:#fff}
.k-hero{padding:72px 0;background:radial-gradient(90% 80% at 85% 0%,var(--k-soft),transparent 70%);color:var(--k-ink)}
.k-hero.is-dark{background:radial-gradient(120% 90% at 80% 0%,var(--k-brand) -40%,var(--k-dark) 60%);color:#fff}
.k-h1{font-size:clamp(40px,5.6vw,80px);line-height:1.04;letter-spacing:-.02em;margin:0 0 18px;text-wrap:balance}
.k-h1 em{font-style:normal;color:var(--k-brand)}
.is-dark .k-h1 em{color:var(--k-accent)}
.k-sec{padding:64px 0}
.k-sec.is-soft{background:var(--k-soft)}
.k-sec.is-dark{background:var(--k-dark);color:#fff}
.k-sec-head{display:flex;align-items:end;justify-content:space-between;gap:16px;margin-bottom:28px}
.k-sec-head h2{margin:0;font-size:clamp(26px,3vw,36px);line-height:1.15}
.k-grid{display:grid;gap:18px;grid-template-columns:repeat(4,minmax(0,1fr))}
.k-grid.cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.k-grid.cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}
.k-box{background:#fff;color:var(--k-ink);border:1px solid var(--k-line);border-radius:18px;padding:22px;min-width:0;box-shadow:0 14px 34px -24px rgba(10,40,25,.4)}
.k-card{display:flex;flex-direction:column;background:#fff;color:var(--k-ink);border:1px solid var(--k-line);border-radius:18px;overflow:hidden;min-width:0;box-shadow:0 14px 34px -24px rgba(10,40,25,.4);transition:transform .2s,box-shadow .2s}
.k-card:hover{transform:translateY(-4px);box-shadow:0 24px 44px -24px rgba(10,40,25,.5)}
.k-cover{position:relative;aspect-ratio:16/10;overflow:hidden;background:linear-gradient(140deg,var(--k-brand),var(--k-dark));color:#fff;padding:44px 16px 16px}
.k-badge{position:absolute;top:12px;left:12px;padding:4px 10px;border-radius:999px;background:#fff;color:var(--k-ink);font-size:12px;font-weight:700}
.k-badge.is-right{left:auto;right:12px}
.k-body{display:flex;flex-direction:column;gap:8px;flex:1;padding:16px}
.k-name{margin:0;font-size:16px;line-height:1.35;min-height:2.7em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.k-meta{display:flex;flex-wrap:wrap;gap:4px 12px;color:var(--k-muted);font-size:13px}
.k-stars{color:#a86400;font-weight:700}
.k-price{margin-top:auto;font-size:22px;font-weight:800}
.k-strip{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));background:#fff;color:var(--k-ink);border:1px solid var(--k-line);border-radius:20px;overflow:hidden}
.k-strip>*{padding:24px;border-left:1px solid var(--k-line);min-width:0}
.k-strip>*:first-child{border-left:0}
.k-coupon{display:flex;align-items:center;justify-content:space-between;gap:14px;border:2px dashed var(--k-brand);border-radius:16px;padding:18px;background:#fff;color:var(--k-ink)}
.k-foot{background:var(--k-dark);color:#d5d9e2;padding:56px 0 28px;font-size:14px}
.k-foot a{color:inherit;text-decoration:none;display:block;padding:6px 0}
.k-foot h3{color:#fff;font-size:15px;margin:0 0 12px}
@media (max-width:1024px){.k-grid,.k-grid.cols-3{grid-template-columns:repeat(2,minmax(0,1fr))}.k-strip{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:640px){.k-top-row{flex-wrap:wrap;gap:10px;padding-block:10px}.k-search{order:3;flex-basis:100%}.k-actions{margin-left:auto}.k-hero{padding:40px 0}.k-sec{padding:44px 0}.k-sec-head{flex-direction:column;align-items:start}.k-grid,.k-grid.cols-3,.k-grid.cols-2,.k-strip{grid-template-columns:minmax(0,1fr)}.k-strip>*{border-left:0;border-top:1px solid var(--k-line)}}
`;

/** Chèn bộ CSS vào đầu <head> (một lần), để <style> của trang đứng sau và đè được. */
export function injectKit(html: string): string {
  if (html.includes('id="ui-kit"')) return html;
  return html.replace(/<head(\s[^>]*)?>/i, (head) => `${head}\n<style id="ui-kit">${UI_KIT_CSS}${artCss(html)}</style>`);
}

/** Bỏ bộ CSS khi gửi trang cho AI làm mẫu tham chiếu: không tốn token cho phần code tự chèn. */
export const stripKit = (html: string): string => html.replace(/\n?<style id="ui-kit">[\s\S]*?<\/style>/, '');
