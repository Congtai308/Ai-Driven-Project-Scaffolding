/**
 * Hình bìa dựng sẵn cho mockup (S2-116), dùng cho nhiều ngành. Mỗi hình là SVG chỉ có độ đậm nhạt (dùng làm mask), nên
 * tự mang màu thương hiệu của dự án. Không chữ, không lồng <svg>.
 */
const svg = (body: string) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 130'>${body}</svg>`;
/** Khối mờ phía sau, khối vừa ở giữa, khối đậm ở trước. */
const a = `fill-opacity='.22'`, b = `fill-opacity='.55'`;
const rect = (x: number, y: number, w: number, h: number, r = 6, o = '') => `<rect x='${x}' y='${y}' width='${w}' height='${h}' rx='${r}' ${o}/>`;
const dot = (x: number, y: number, r: number, o = '') => `<circle cx='${x}' cy='${y}' r='${r}' ${o}/>`;
const path = (d: string, o = '') => `<path d='${d}' ${o}/>`;
const line = (d: string, w = 7, o = '1') => `<path d='${d}' fill='none' stroke='#000' stroke-width='${w}' stroke-linecap='round' stroke-linejoin='round' stroke-opacity='${o}'/>`;
/** Cửa sổ ứng dụng làm nền cho các hình phần mềm. */
const window_ = rect(30, 14, 140, 104, 12, a) + dot(44, 27, 4, b) + dot(57, 27, 4, b) + dot(70, 27, 4, b);

export const ART: Record<string, string> = {
  key: svg(rect(34, 30, 132, 80, 14, a) + dot(72, 66, 26, b) + dot(72, 66, 10) + rect(92, 60, 66, 12, 4) + rect(132, 72, 9, 18, 3) + rect(148, 72, 9, 12, 3)),
  code: svg(window_ + line('M76 56 L56 74 L76 92') + line('M124 56 L144 74 L124 92') + line('M108 50 L92 98', 7, '.55')),
  api: svg(rect(16, 46, 54, 40, 10, b) + rect(130, 14, 54, 34, 10, a) + rect(130, 82, 54, 34, 10, a) + line('M70 66 H100 V31 H130', 6, '.55') + line('M100 66 V99 H130', 6, '.55') + dot(100, 66, 12) + dot(157, 31, 7) + dot(157, 99, 7)),
  account: svg(rect(36, 16, 128, 100, 16, a) + dot(100, 52, 20) + path('M62 104c4-22 20-30 38-30s34 8 38 30z', b) + dot(148, 30, 9)),
  file: svg(rect(58, 24, 80, 98, 10, a) + path('M46 10h56l28 28v66a8 8 0 0 1-8 8H46a8 8 0 0 1-8-8V18a8 8 0 0 1 8-8z', b) + path('M102 10l28 28h-28z') + rect(54, 54, 60, 8, 4) + rect(54, 70, 44, 8, 4) + rect(54, 86, 52, 8, 4)),
  tool: svg(window_ + rect(46, 48, 108, 12, 6, b) + rect(46, 48, 74, 12, 6) + path('M104 66l-22 26h16l-6 20 26-30h-17z') + rect(46, 74, 28, 8, 4, b) + rect(132, 74, 22, 8, 4, b)),
  food: svg(`<ellipse cx='100' cy='104' rx='80' ry='14' ${a}/>` + path('M36 62h128c-4 30-30 44-64 44S40 92 36 62z') + path('M52 62c6-26 26-36 48-36s42 10 48 36z', b) + line('M82 14c-6 6 6 8 0 14M108 10c-6 6 6 8 0 14', 5, '.55')),
  drink: svg(`<ellipse cx='96' cy='112' rx='62' ry='10' ${a}/>` + path('M52 46h88v34c0 20-16 30-44 30S52 100 52 80z') + line('M140 56c26-2 26 34-4 32', 9) + rect(52, 46, 88, 12, 2, b) + line('M80 14c-8 8 8 10 0 22M108 12c-8 8 8 10 0 22', 6, '.55')),
  fashion: svg(dot(100, 66, 58, a) + path('M76 20l-40 20 12 28 18-7v55h68V61l18 7 12-28-40-20c-4 10-14 15-24 15s-20-5-24-15z', b) + rect(84, 66, 32, 26, 6)),
  device: svg(rect(30, 20, 118, 80, 10, b) + rect(40, 30, 98, 60, 4, a) + rect(18, 100, 142, 10, 5) + rect(134, 44, 44, 76, 10) + rect(141, 54, 30, 52, 4, a)),
  course: svg(rect(46, 70, 108, 44, 8, a) + path('M100 14l84 34-84 34-84-34z') + path('M54 66v28c14 16 78 16 92 0V66l-46 19z', b) + line('M168 56v38', 6) + dot(168, 100, 8)),
  book: svg(rect(30, 26, 140, 90, 8, a) + path('M38 24c24-8 46-6 58 6v80c-14-10-36-12-58-6z', b) + path('M162 24c-24-8-46-6-58 6v80c14-10 36-12 58-6z') + line('M52 46c12-2 22 0 30 4M52 64c12-2 22 0 30 4', 5)),
  calendar: svg(rect(36, 24, 128, 96, 12, a) + rect(36, 24, 128, 28, 12, b) + rect(62, 12, 10, 24, 5) + rect(128, 12, 10, 24, 5) + rect(52, 64, 20, 16, 4, b) + rect(82, 64, 20, 16, 4, b) + rect(112, 64, 36, 16, 4) + rect(52, 90, 20, 16, 4, b) + rect(82, 90, 20, 16, 4, b)),
  house: svg(rect(14, 112, 172, 6, 3, a) + path('M100 12l78 58H22z') + path('M40 70h120v42H40z', b) + rect(86, 80, 28, 32, 3) + rect(54, 80, 20, 16, 3) + rect(126, 80, 20, 16, 3)),
  health: svg(rect(38, 14, 124, 104, 26, a) + path('M86 32h28v22h22v28h-22v22H86V82H64V54h22z') + line('M20 68h30l8-16 12 32 8-16', 5, '.55')),
  ticket: svg(rect(44, 24, 130, 70, 10, a) + path('M22 42h142v18a14 14 0 0 0 0 28v18H22V88a14 14 0 0 0 0-28z', b) + line('M112 52v44', 4) + path('M66 56l6 13 14 2-10 10 3 14-13-7-13 7 3-14-10-10 14-2z')),
  vehicle: svg(rect(14, 100, 172, 6, 3, a) + path('M30 92V72l20-6 18-24h58l26 26 20 6v18z', b) + path('M74 50h22v18H60zM104 50h18l18 18h-36z') + dot(60, 94, 16) + dot(144, 94, 16) + dot(60, 94, 6, a) + dot(144, 94, 6, a)),
  box: svg(path('M100 10l72 30-72 30-72-30z') + path('M28 46l68 29v47L28 93z', b) + path('M172 46l-68 29v47l68-29z', a) + path('M62 25l72 30v18l-12 5V60L50 30z', a)),
};

const url = (name: string) => `url("data:image/svg+xml,${encodeURIComponent(ART[name]!)}")`;
const BASE = `
[data-art]{position:relative;isolation:isolate}
.k-art[data-art]{display:block;aspect-ratio:200/130}
.k-cover[data-art]::before{content:"";position:absolute;z-index:-1;width:75%;aspect-ratio:1;right:-18%;top:-30%;border-radius:50%;background:radial-gradient(closest-side,var(--k-accent),transparent);opacity:.32}
.k-cover[data-art]::after,.k-art[data-art]::after{content:"";position:absolute;inset:14% 12% 8%;background:linear-gradient(150deg,#fff -20%,var(--k-accent) 55%);-webkit-mask:var(--art,${url('box')}) center/contain no-repeat;mask:var(--art,${url('box')}) center/contain no-repeat;transition:transform .25s}
.k-art[data-art]::after{inset:0;background:linear-gradient(150deg,var(--k-brand),var(--k-dark))}
.k-card:hover .k-cover[data-art]::after{transform:translateY(-4px) scale(1.04)}
.k-card:nth-child(3n+2) .k-cover[data-art]{background:linear-gradient(215deg,var(--k-brand),var(--k-dark))}
.k-card:nth-child(3n) .k-cover[data-art]{background:linear-gradient(20deg,var(--k-brand) -30%,var(--k-dark) 80%)}
`;

/** CSS cho đúng những hình trang đang dùng (không chèn cả bộ). Trang không dùng hình thì không thêm gì. */
export function artCss(html: string): string {
  const used = [...new Set([...html.matchAll(/data-art=["']([\w-]+)["']/g)].map((m) => m[1]!))];
  if (!used.length) return '';
  return BASE + used.filter((n) => ART[n]).map((n) => `[data-art="${n}"]{--art:${url(n)}}`).join('\n') + '\n';
}
