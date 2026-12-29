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
/* Header nhiều tầng và màn đầu kiểu sàn (S2-130): dải tiện ích, thanh chính màu thương hiệu, ô tìm trắng, ba cột. */
.k-util{background:var(--k-dark);color:#fff;font-size:13px;font-weight:600}
.k-util .k-wrap{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 24px;min-height:32px}
.k-util a,.k-util span{display:inline-flex;align-items:center;gap:6px;color:inherit;text-decoration:none;white-space:nowrap}
.k-top.is-rich{background:linear-gradient(180deg,color-mix(in srgb,var(--k-brand) 88%,#fff),var(--k-brand));box-shadow:0 10px 24px -18px rgba(10,20,40,.7)}
.k-top.is-rich .k-top-row{gap:14px;min-height:72px}
.k-top.is-rich .k-search{height:48px;background:#fff;border-color:#fff;color:var(--k-ink)}
.k-top.is-rich .k-search input{color:var(--k-ink)}
.k-top.is-rich .k-search:focus-within{box-shadow:0 0 0 3px var(--k-accent)}
.k-cat,.k-pill{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border-radius:12px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.14);color:#fff;font:inherit;font-weight:700;text-decoration:none;white-space:nowrap;cursor:pointer}
.k-cat:hover,.k-pill:hover{background:rgba(255,255,255,.26)}
.k-pill b{min-width:20px;padding:0 5px;border-radius:999px;background:var(--k-accent);color:var(--k-dark);font-size:12px;text-align:center}
.k-home{display:grid;grid-template-columns:232px minmax(0,1fr) 272px;gap:14px;padding-block:14px;align-items:stretch}
.k-home>*{min-width:0}
.k-side{background:#fff;color:var(--k-ink);border:1px solid var(--k-line);border-radius:16px;padding:10px;display:flex;flex-direction:column;gap:2px;font-size:14px;font-weight:600}
.k-side a{display:flex;align-items:center;gap:10px;min-height:40px;padding:0 10px;border-radius:10px;color:inherit;text-decoration:none}
.k-side a:hover{background:var(--k-soft);color:var(--k-brand)}
.k-stage{display:flex;flex-direction:column;border:1px solid var(--k-line);border-radius:16px;overflow:hidden;background:#fff;color:var(--k-ink)}
.k-stage>.k-hero{flex:1;padding:32px}
.k-stage .k-h1{font-size:clamp(28px,3vw,42px)}
.k-facts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));text-align:center;font-size:12px;color:var(--k-muted)}
.k-facts>*{padding:12px 6px;border-left:1px solid var(--k-line)}
.k-facts>*:first-child{border-left:0}
.k-facts b{display:block;color:var(--k-brand);font-size:14px}
.k-promos{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.k-promo{position:relative;overflow:hidden;display:flex;flex-direction:column;gap:6px;min-height:150px;padding:20px;border-radius:16px;color:#fff;text-decoration:none;background:linear-gradient(120deg,var(--k-brand),var(--k-dark))}
.k-promo:nth-child(2){background:linear-gradient(120deg,color-mix(in srgb,var(--k-brand) 45%,#7a1030),#b4173f)}
.k-promo:nth-child(3){background:linear-gradient(120deg,var(--k-dark),color-mix(in srgb,var(--k-brand) 55%,#0a8f9c))}
.k-promo::after{content:'';position:absolute;right:-34px;bottom:-44px;width:150px;height:150px;border-radius:50%;border:22px solid rgba(255,255,255,.1)}
.k-promo small{align-self:flex-start;padding:2px 9px;border-radius:7px;background:rgba(255,255,255,.2);font-weight:800;text-transform:uppercase}
.k-promo strong{font-size:19px}
.k-promo span{max-width:80%;font-size:13px;opacity:.92}
.k-tabs{display:flex;justify-content:center;gap:8px;overflow-x:auto}
.k-tabs>*{min-height:46px;padding:0 34px;border:0;border-radius:14px 14px 0 0;background:color-mix(in srgb,var(--k-brand) 70%,var(--k-dark));color:rgba(255,255,255,.75);font:inherit;font-weight:800;text-transform:uppercase;white-space:nowrap;cursor:pointer}
.k-tabs>.is-on,.k-tabs>[aria-selected="true"]{background:var(--k-brand);color:#fff}
.k-deal{padding:18px;border-radius:18px;background:var(--k-brand);color:#fff;box-shadow:0 22px 44px -30px var(--k-brand)}
.k-deal .k-grid{grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}
@media (max-width:1180px){.k-home{grid-template-columns:220px minmax(0,1fr)}.k-home>:nth-child(3){display:none}.k-deal .k-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:800px){.k-home{grid-template-columns:minmax(0,1fr)}.k-side{flex-direction:row;overflow-x:auto;white-space:nowrap}.k-side a{flex:none}.k-facts{grid-template-columns:repeat(2,minmax(0,1fr))}.k-promos{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:78%;overflow-x:auto}.k-tabs{justify-content:flex-start}.k-tabs>*{padding:0 18px}.k-deal .k-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.k-util .k-wrap{justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto}.k-top.is-rich .k-cat span,.k-top.is-rich .k-pill span{display:none}}
@media (max-width:640px){.k-top.is-rich .k-cat{display:none}.k-top.is-rich .k-pill,.k-top.is-rich .k-actions .k-btn{padding:0 12px}.k-top.is-rich .k-actions{gap:8px}}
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
