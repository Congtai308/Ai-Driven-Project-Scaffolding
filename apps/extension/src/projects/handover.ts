/** Ba file HTML bàn giao (S2-150): hướng dẫn sử dụng, hướng dẫn deploy, báo cáo kiểm thử. Dựng bằng code, không gọi AI. */
import { stepHtml, type GuideFeature, type Hdsd } from './guide-data.js';
import { testQuestions, verdict, VERDICT_PASS, type Criterion } from '../webview/criteria.js';

interface Page { name: string; route: string; auth: string; description: string; testids: { element: string }[]; behaviors: string[]; messages: { text: string; when: string }[] }
export interface HandoverBp {
  project?: { name?: string; summary?: string };
  roles?: { id: string; name: string; kind: string }[];
  pages?: Page[];
  seed?: { accounts?: { email: string; password: string; role: string }[] };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/&#60;/g, '&lt;').replace(/&#62;/g, '&gt;').replace(/&#38;/g, '&amp;').replace(/&#34;/g, '&quot;');
const nameOf = (bp: HandoverBp) => bp.project?.name ?? 'Website';

const CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.65 "Segoe UI",system-ui,sans-serif;color:#2a2320;background:#f7f4f1}
header{background:#1d1612;color:#f6ead9;padding:22px 5vw;border-bottom:4px solid #e8a04a}header h1{margin:0;font-size:24px}header p{margin:2px 0 0;color:#cbb9a4}
main{max-width:980px;margin:0 auto;padding:24px 20px 90px}h2{font-size:20px;margin:28px 0 10px;border-bottom:2px solid #e8a04a;padding-bottom:6px}
.card{background:#fff;border:1px solid #e4dbd2;border-radius:12px;padding:18px 20px;margin:12px 0}img{max-width:100%;border:1px solid #e4dbd2;border-radius:10px}
nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}button{font:inherit;border:1px solid #d9cdc0;background:#fff;border-radius:8px;padding:6px 14px;cursor:pointer}button.on{background:#e8a04a;border-color:#e8a04a;font-weight:600}
.q{background:#fff;border:1px solid #e4dbd2;border-radius:12px;margin:8px 0;padding:12px 16px}.q summary{display:flex;flex-wrap:wrap;gap:12px;justify-content:space-between;cursor:pointer}dl{display:grid;grid-template-columns:150px 1fr;gap:4px 12px;margin:10px 0 0}dt{color:#756a61}dd{margin:0}.tech{font-size:13px;color:#8a7d72}@media(max-width:600px){dl{grid-template-columns:1fr}}
table{width:100%;border-collapse:collapse;background:#fff}th,td{border:1px solid #e4dbd2;padding:8px 10px;text-align:left;vertical-align:top}th{background:#f1e9e0}
code,pre{background:#f1e9e0;border-radius:5px;padding:1px 5px}pre{padding:12px;overflow:auto}.ok{color:#17753a;font-weight:700}.bad{color:#b3261e;font-weight:700}.na{color:#8a7d72}
.big{font-size:26px;font-weight:800}@media print{.move,nav{display:none}.step{display:block!important;break-inside:avoid}}`;
const doc = (title: string, sub: string, body: string) => `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}</style></head>
<body><header><h1>${title}</h1><p>${sub}</p></header><main>${body}</main></body></html>
`;

export type GuideImages = Record<string, { src: string; marks: Record<string, number[] | null> }>;

/** Hướng dẫn theo vai trò, từng chức năng; bấm bước nào thì hình khoanh chỗ đó (S2-151). */
export function userGuide(bp: HandoverBp, hdsd: Hdsd, features: GuideFeature[], images: GuideImages): string {
  const roles = [...new Set(features.map((f) => f.role))];
  const routes = [...new Set(features.flatMap((f) => f.steps.map((s) => s.route)))].filter((r) => images[r]);
  const data = {
    img: routes.map((r) => images[r]!.src),
    roles: roles.map((name) => ({ name, accounts: hdsd.accounts.filter((a) => a.role === name).map((a) => `${a.email} / ${a.password}`) })),
    f: features.map((f) => ({ r: roles.indexOf(f.role), t: f.title, done: f.done.replace(/[*`]/g, ''), s: f.steps.map((s) => ({ h: stepHtml(s.text), i: routes.indexOf(s.route), b: images[s.route]?.marks[s.terms.join('|')] ?? null })) })),
  };
  return doc(`Hướng dẫn sử dụng · ${esc(nameOf(bp))}`, esc(bp.project?.summary ?? ''), `<style>
.roles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;margin-bottom:14px}.roles button{text-align:left;padding:12px 16px;min-width:0;overflow-wrap:anywhere}.roles small{display:block;color:#8a7d72}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}button.on{background:#d9480f;border-color:#d9480f;color:#fff}button.on small{color:#ffe0cf}button.on code{color:#2a2320}
.how{display:grid;grid-template-columns:280px 1fr;gap:14px;align-items:start}.how ol{list-style:none;margin:0;padding:0}.how li button{display:flex;gap:10px;width:100%;text-align:left;margin-bottom:6px}
.wrap{max-height:75vh;overflow:auto;border:1px solid #ddd2c7;border-radius:12px;background:#fff}.pic{position:relative;overflow:hidden}.pic img{display:block;width:100%;border:0;border-radius:0}
#ring{position:absolute;border:3px solid #d9480f;border-radius:10px;box-shadow:0 0 0 3000px #0007}.good{background:#e7f6ec;border:1px solid #b6dfc3;border-radius:10px;padding:8px 14px;margin-top:10px}
@media(max-width:720px){.how{grid-template-columns:1fr}}[hidden]{display:none!important}</style>
<div class="roles"></div><p class="na" id="acc"></p><div class="chips"></div><h2 id="title"></h2>
<div class="how"><ol id="steps"></ol><div><div class="wrap" id="wrap"><div class="pic"><img id="img" alt="Trang web tại bước đang chọn"><div id="ring" hidden></div></div></div><p class="na" id="noimg" hidden>Chưa có ảnh cho bước này.</p><div class="good" id="good"><b>Xong:</b> <span id="done"></span></div></div></div>
<script>var D=${JSON.stringify(data).replace(/</g, '\\u003c')},cur=0;
function $(q){return document.querySelector(q)}
function btn(box,html,on,click,li){var b=document.createElement('button');b.type='button';b.innerHTML=html;if(on)b.className='on';b.onclick=click;if(li){var l=document.createElement('li');l.appendChild(b);box.appendChild(l)}else box.appendChild(b)}
function txt(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function ring(b){var r=$('#ring');r.hidden=!b;if(!b)return;r.style.left=b[0]+'%';r.style.top=b[1]+'%';r.style.width=b[2]+'%';r.style.height=b[3]+'%';var w=$('#wrap');w.scrollTop=Math.max(0,r.offsetTop-(w.clientHeight-r.offsetHeight)/2)}
function step(k){var x=D.f[cur].s[k],img=$('#img'),has=x.i>=0;$('#wrap').hidden=!has;$('#noimg').hidden=has;document.querySelectorAll('#steps button').forEach(function(b,i){b.className=i===k?'on':''});if(!has)return;img.onload=function(){ring(x.b)};if(img.getAttribute('src')!==D.img[x.i])img.src=D.img[x.i];else ring(x.b)}
function show(n){cur=n;var f=D.f[n],role=D.roles[f.r];var R=$('.roles'),C=$('.chips'),S=$('#steps');R.innerHTML=C.innerHTML=S.innerHTML='';
D.roles.forEach(function(r,i){var list=D.f.filter(function(x){return x.r===i});btn(R,'<b>'+txt(r.name)+'</b><small>'+list.length+' chức năng</small>',i===f.r,function(){show(D.f.indexOf(list[0]))})});
D.f.forEach(function(x,i){if(x.r===f.r)btn(C,txt(x.t),i===n,function(){show(i)})});
f.s.forEach(function(x,k){btn(S,'<b>'+(k+1)+'.</b><span>'+x.h+'</span>',false,function(){step(k)},true)});
$('#acc').textContent=role.accounts.length?'Tài khoản dùng thử: '+role.accounts.join(' · ')+' (đổi mật khẩu trước khi cho người ngoài dùng)':'';
$('#title').textContent=f.t;$('#done').textContent=f.done;$('#good').hidden=!f.done;step(0)}
show(0);</script>`);
}

/* Hình vẽ của bản thiết kế đã duyệt (mục E). */
const ART = [
  '<svg viewBox="0 0 160 110" class="art"><rect x="34" y="12" width="92" height="26" rx="6" fill="#1d2a5a"/><rect x="34" y="43" width="92" height="26" rx="6" fill="#26367a"/><rect x="34" y="74" width="92" height="26" rx="6" fill="#1d2a5a"/><g fill="#5fe08a"><circle cx="48" cy="25" r="4"/><circle cx="48" cy="56" r="4"/><circle cx="48" cy="87" r="4"/></g><g stroke="#8fa0d8" stroke-width="4" stroke-linecap="round"><path d="M70 25h42M70 56h42M70 87h42"/></g></svg>',
  '<svg viewBox="0 0 160 110" class="art"><rect x="12" y="14" width="136" height="84" rx="9" fill="#fff" stroke="#d9cdc0" stroke-width="2"/><path d="M12 38h136" stroke="#d9cdc0" stroke-width="2"/><rect x="40" y="20" width="98" height="13" rx="6" fill="#ffe2b0"/><text x="47" y="30" font-size="10" font-weight="700" fill="#7a3d00">tenmien.vn</text><g fill="#d9cdc0"><circle cx="22" cy="26" r="3"/><circle cx="31" cy="26" r="3"/></g><circle cx="80" cy="68" r="19" fill="none" stroke="#d9480f" stroke-width="3"/><path d="M61 68h38M80 49c11 12 11 26 0 38M80 49c-11 12-11 26 0 38" fill="none" stroke="#d9480f" stroke-width="2"/></svg>',
  '<svg viewBox="0 0 160 110" class="art"><path d="M52 8h40l20 20v74H52z" fill="#fff" stroke="#d9cdc0" stroke-width="2"/><path d="M92 8v20h20" fill="none" stroke="#d9cdc0" stroke-width="2"/><rect x="40" y="48" width="70" height="26" rx="6" fill="#d9480f"/><text x="75" y="66" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">DEPLOY</text><path d="M104 70l28 20-13 2 8 13-8 4-7-14-9 9z" fill="#1d1612" stroke="#fff" stroke-width="2"/></svg>',
];
const ICON = [
  '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',
  '<svg class="i" viewBox="0 0 24 24"><path d="M14 6a4 4 0 005 5l-9 9a2.8 2.8 0 01-4-4l9-9zM14 6a4 4 0 015-3l-2 3 2 2 3-2"/></svg>',
];

/** Ba hình bấm vào mới đọc, hai file soạn sẵn. `khung`: thư mục web, để chỉ đúng chỗ lưu file. */
export function deployGuide(bp: HandoverBp, khung: string): string {
  const steps = [
    ['1. Thuê VPS', 'VPS 5–12 USD/tháng', 'Chọn loại <b>Ubuntu, 2 GB</b>. Nhà cung cấp gửi bạn <b>địa chỉ IP</b> và <b>mật khẩu</b>.'],
    ['2. Mua tên miền', 'khoảng 450.000đ/năm', 'Trong trang tên miền, dán địa chỉ IP vào ô <b>bản ghi A</b>.'],
    ['3. Bấm nút Deploy', 'chờ 10 phút', 'Bấm nút <b>Deploy lên VPS</b> trong AIPSO, gõ IP, tên miền, mật khẩu rồi chờ.'],
  ] as const;
  const file = (i: number, name: string, what: string) => `<div class="fr">${ICON[i]}<div><b>${name}</b><span>${what}</span></div></div>`;
  return doc(`Đưa web lên mạng · ${esc(nameOf(bp))}`, 'Ba bước, không cần biết lập trình', `<style>
.flow{display:grid;grid-template-columns:1fr 24px 1fr 24px 1fr;align-items:center;gap:6px}.flow>i{font-style:normal;font-size:24px;color:#d9480f;text-align:center}
button.big{padding:12px;border-radius:14px;width:100%;height:100%;font-size:16px;font-weight:400;text-align:center}.art{width:100%;max-width:190px;height:auto}.big b{display:block;font-size:16px}.big span{color:#756a61;font-size:13px}button.big.on{background:#fff7f1;border:2px solid #d9480f;font-weight:400}
.how{margin-top:10px}.how h3{display:none;margin:0}.how p{display:none;margin:0}.how [data-on]{display:block}
.files{background:#fff;border:1px solid #e4dbd2;border-radius:12px;padding:14px 16px;margin-top:10px}.where{margin:4px 0;color:#756a61;font-size:13.5px}.where code{overflow-wrap:anywhere}
.fr{display:flex;gap:12px;align-items:center;border:1px dashed #d9cdc0;border-radius:10px;padding:8px 12px;margin-top:8px;background:#fffaf4}.fr span{color:#756a61;font-size:13.5px;margin-left:10px}.i{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;flex:none}
.go{border:2px solid #d9480f;background:#fff7f1;border-radius:12px;padding:12px 16px;margin-top:12px}.go b{color:#b53a08}
@media(max-width:720px){.flow{grid-template-columns:1fr}.flow>i{display:none}}@media print{.how h3,.how p{display:block}}</style>
<div class="flow">${steps.map(([t, price], i) => `<button type="button" class="big${i ? '' : ' on'}" data-e="${i}">${ART[i]}<b>${t}</b><span>${price}</span></button>`).join('<i>➜</i>')}</div>
<div class="card how">${steps.map(([, , text], i) => `<p data-p="${i}"${i ? '' : ' data-on'}>${text}</p>`).join('')}</div>
<div class="files"><b>File AIPSO soạn sẵn cho bạn</b>
<p class="where">Thư mục: <code>${esc(khung)}\\dua-len-mang\\</code> (có sau khi bấm Deploy lên VPS lần đầu)</p>
${file(0, 'cau-hinh.env', 'file lưu cấu hình: IP, tên miền, mật khẩu cơ sở dữ liệu đã tạo sẵn. Giữ kỹ, không gửi cho ai')}
${file(1, 'cai-dat.sh', 'AIPSO tự chép lên máy chủ để cài, tự bật ổ khóa HTTPS')}
<div class="go"><b>Nút bấm ở đâu?</b> Mở AIPSO → dự án này → Tổng quan → <b>Deploy lên VPS</b>. Một cửa sổ đen mở ra hỏi IP, tên miền, mật khẩu máy chủ (mật khẩu hỏi 2 lần, gõ không hiện chữ là bình thường). Web có sẵn tài khoản mẫu: đổi mật khẩu trước khi cho người khác dùng.</div></div>
<details class="q"><summary><b>Không vào được web?</b></summary>Chờ 30 phút rồi bấm Deploy lên VPS lần nữa. Vẫn lỗi thì chụp màn hình gửi người hỗ trợ.</details>
<script>document.querySelectorAll('[data-e]').forEach(function(b){b.onclick=function(){document.querySelectorAll('[data-e]').forEach(function(x){x.classList.toggle('on',x===b)});document.querySelectorAll('[data-p]').forEach(function(p){p.toggleAttribute('data-on',p.dataset.p===b.dataset.e)})}})</script>`);
}

export function testReport(name: string, at: string, list: Criterion[]): string {
  const questions = testQuestions(list);
  const ok = questions.filter((x) => x.pass).length;
  const cls = (p: boolean | null) => (p ? 'ok' : p === false ? 'bad' : 'na');
  return doc(`Báo cáo kiểm thử · ${esc(name)}`, `Lập ngày ${esc(new Date(at).toLocaleDateString('vi-VN'))}`, `<style>
.big{text-align:center;margin-bottom:8px}.q summary{flex-wrap:nowrap;align-items:center;justify-content:flex-start;list-style:none}.q summary::-webkit-details-marker{display:none}.q summary::after{content:"▾";color:#8a7d72}.q[open] summary::after{content:"▴"}
.res{margin-left:auto;text-align:right}.dot{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;flex:none;background:#efe9e3}.dot.ok{background:#e7f6ec}.dot.bad{background:#fdecea}dl{margin-left:40px}@media(max-width:600px){dl{margin-left:0}}</style>
<div class="big ${cls(VERDICT_PASS[verdict(list)])}">Web đạt ${ok}/${questions.length} việc</div>
${questions.map((x) => `<details class="q" name="q"><summary><span class="dot ${cls(x.pass)}">${x.pass ? '✓' : x.pass === false ? '✕' : '–'}</span><b>${esc(x.q)}</b><span class="res ${cls(x.pass)}">${esc(x.res)}</span></summary><dl><dt>Kiểm gì</dt><dd>${esc(x.check)}</dd><dt>Đạt khi nào</dt><dd>${esc(x.when)}</dd><dt class="tech">Dành cho hội đồng</dt><dd class="tech">${esc(x.tech)}</dd></dl></details>`).join('')}
<p class="tech">Máy tự đo, AI không tự chấm. Chưa kiểm: chịu được bao nhiêu người cùng lúc, và độ an toàn.</p>`);
}
