/** Ba file HTML bàn giao (S2-150): hướng dẫn sử dụng, hướng dẫn deploy, báo cáo kiểm thử. Dựng bằng code, không gọi AI. */
import { BASE_CSS, DEPLOY_CSS, GUIDE_CSS, REPORT_CSS } from './handover-css.js';
import { stepHtml, type GuideFeature, type Hdsd } from './guide-data.js';
import { testQuestions, verdict, type Criterion } from '../webview/criteria.js';

interface Page { name: string; route: string; auth: string; description: string; testids: { element: string }[]; behaviors: string[]; messages: { text: string; when: string }[] }
export interface HandoverBp {
  project?: { name?: string; summary?: string };
  roles?: { id: string; name: string; kind: string }[];
  pages?: Page[];
  seed?: { accounts?: { email: string; password: string; role: string }[] };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/&#60;/g, '&lt;').replace(/&#62;/g, '&gt;').replace(/&#38;/g, '&amp;').replace(/&#34;/g, '&quot;');
const nameOf = (bp: HandoverBp) => bp.project?.name ?? 'Website';

const doc = (title: string, sub: string, css: string, body: string, script = '') => `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${BASE_CSS}
${css}</style></head>
<body><div class="screen"><header class="top"><h1>${title}</h1><p>${sub}</p></header>${body}</div>${script ? `<script>${script}</script>` : ''}</body></html>
`;

export type GuideImages = Record<string, { src: string; marks: Record<string, number[] | null> }>;

const GUIDE_BODY = `<div class="guide"><aside class="side"><h3>Bạn là ai?</h3><div class="roles" id="R"></div><h3>Bạn muốn làm gì?</h3><div class="funcs" id="F"></div><div class="acc" id="A"></div></aside>
<div class="main"><div class="frame"><button type="button" class="nav l" id="prev" aria-label="Bước trước" title="Bước trước"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" class="nav r" id="next" aria-label="Bước tiếp" title="Bước tiếp"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><button type="button" class="lens" id="Z" aria-pressed="false" aria-label="Phóng to chỗ khoanh" title="Phóng to chỗ khoanh"><svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/><path class="v" d="M10.5 7.5v6"/></svg></button><div class="wrap" id="W"><div class="pic"><img id="I" alt="Trang web tại bước đang chọn"><div id="ring" hidden></div></div><p class="none" id="N" hidden>Bước này chưa chụp được ảnh.</p></div></div><div class="steps" id="S"></div><div class="done" id="G"><b>Xong:</b> <span id="X"></span></div></div></div>`;

/* Chạy trong file HTML, không phụ thuộc gì bên ngoài. */
const GUIDE_JS = String.raw`var $=function(i){return document.getElementById(i)};
function esc(s){var d=document.createElement('div');d.textContent=s;return d.innerHTML}
function btn(box,html,on,fn){var b=document.createElement('button');b.type='button';b.innerHTML=html;if(on)b.className='on';b.onclick=fn;box.appendChild(b)}
var box=null,zoom=null;
/* Mặc định cả trang nằm trọn khung; trang quá dài (thu lại thì không đọc được) thì mở sẵn chế độ phóng to quanh chỗ khoanh. */
function fit(){var img=$('I'),w=$('W'),p=img.parentNode,W=w.clientWidth,H=w.clientHeight,iw=img.naturalWidth,ih=img.naturalHeight;if(!iw||!W)return;
var base=Math.min(W/iw,H/Math.min(ih,iw*0.55)),near=base*1.9,sc=zoom?near:base,pw=iw*sc,ph=ih*sc;
var cx=box?(box[0]+box[2]/2)/100*pw:pw/2,cy=box?(box[1]+box[3]/2)/100*ph:0;
var pos=function(size,room,c){return size<=room?(room-size)/2:-Math.max(0,Math.min(size-room,c-room/2))};
p.style.width=pw+'px';p.style.left=pos(pw,W,cx)+'px';p.style.top=pos(ph,H,cy)+'px';
$('Z').setAttribute('aria-pressed',zoom);$('Z').title=zoom?'Thu lại':'Phóng to chỗ khoanh'}
function ring(b){var r=$('ring');box=b;r.hidden=!b;if(b){r.style.left=b[0]+'%';r.style.top=b[1]+'%';r.style.width=b[2]+'%';r.style.height=b[3]+'%'}fit()}
$('Z').onclick=function(){zoom=!zoom;fit()};window.onresize=fit;
function step(n){k=n;zoom=false;var f=D.f[cur],x=f.s[n],has=x.i>=0,img=$('I');document.querySelectorAll('#S button').forEach(function(b,i){b.className=i===n?'on':''});$('prev').disabled=!n;$('next').disabled=n===f.s.length-1;
img.parentNode.hidden=!has;$('N').hidden=has;$('Z').hidden=!has;if(!has)return;img.onload=function(){ring(x.b)};if(img.getAttribute('src')!==D.img[x.i])img.src=D.img[x.i];else ring(x.b)}
function copy(b,text){var done=function(){var t=b.textContent;b.textContent='Đã chép';b.className='ok';setTimeout(function(){b.textContent=t;b.className=''},1200)};
var old=function(){var a=document.createElement('textarea');a.value=text;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove();done()};
if(navigator.clipboard)navigator.clipboard.writeText(text).then(done,old);else old()}
function accounts(list){var box=$('A');box.hidden=!list.length;box.innerHTML='<b>Tài khoản dùng thử</b>';
list.forEach(function(t){var mail=t.u,pass=t.p,c=document.createElement('div');c.className='card';
c.innerHTML='<div class="line"><label>TK</label><code title="'+esc(mail)+'">'+esc(mail)+'</code><span><button type="button" aria-label="Chép tài khoản">Chép</button></span></div><div class="line"><label>MK</label><code>••••••••</code><span><button type="button" aria-pressed="false" aria-label="Hiện hoặc ẩn mật khẩu">Hiện</button><button type="button" aria-label="Chép mật khẩu">Chép</button></span></div>';
var b=c.querySelectorAll('button'),code=c.querySelectorAll('code')[1];
b[0].onclick=function(){copy(b[0],mail)};b[2].onclick=function(){copy(b[2],pass)};
b[1].onclick=function(){var on=b[1].getAttribute('aria-pressed')!=='true';b[1].setAttribute('aria-pressed',on);b[1].textContent=on?'Ẩn':'Hiện';code.textContent=on?pass:'••••••••'};
box.appendChild(c)});
var n=document.createElement('small');n.textContent='Đổi mật khẩu trước khi cho người ngoài dùng.';box.appendChild(n)}
function show(n){cur=n;var f=D.f[n];$('R').innerHTML=$('F').innerHTML=$('S').innerHTML='';
D.roles.forEach(function(r,i){var l=D.f.filter(function(x){return x.r===i});btn($('R'),'<span>'+esc(r.name)+'</span><small>'+l.length+'</small>',i===f.r,function(){show(D.f.indexOf(l[0]))})});
D.f.forEach(function(x,i){if(x.r===f.r)btn($('F'),esc(x.t),i===n,function(){show(i)})});
f.s.forEach(function(x,i){btn($('S'),'<i>'+(i+1)+'</i><span>'+x.h+'</span>',false,function(){step(i)})});
accounts(D.roles[f.r].accounts);
$('X').textContent=f.done;$('G').hidden=!f.done;step(0)}
$('prev').onclick=function(){step(k-1)};$('next').onclick=function(){step(k+1)};
show(0);`;

/** Hướng dẫn theo vai trò, từng chức năng; bấm bước nào thì hình khoanh chỗ đó (S2-151, bố cục S2-154). */
export function userGuide(bp: HandoverBp, hdsd: Hdsd, features: GuideFeature[], images: GuideImages): string {
  const roles = [...new Set(features.map((f) => f.role))];
  const routes = [...new Set(features.flatMap((f) => f.steps.map((s) => s.route)))].filter((r) => images[r]);
  const data = {
    img: routes.map((r) => images[r]!.src),
    roles: roles.map((name) => ({ name, accounts: hdsd.accounts.filter((a) => a.role === name).map((a) => ({ u: a.email, p: a.password })) })),
    f: features.map((f) => ({ r: roles.indexOf(f.role), t: f.title, done: f.done.replace(/[*`]/g, ''), s: f.steps.map((s) => ({ h: stepHtml(s.text), i: routes.indexOf(s.route), b: images[s.route]?.marks[s.terms.join('|')] ?? null })) })),
  };
  return doc(`Hướng dẫn sử dụng · ${esc(nameOf(bp))}`, esc(bp.project?.summary ?? ''), GUIDE_CSS, GUIDE_BODY, `var D=${JSON.stringify(data).replace(/</g, '\\u003c')},cur=0,k=0;\n${GUIDE_JS}`);
}

const ART = [
  '<svg viewBox="0 0 160 110" class="art"><rect x="34" y="12" width="92" height="26" rx="6" fill="#1d2a5a"/><rect x="34" y="43" width="92" height="26" rx="6" fill="#26367a"/><rect x="34" y="74" width="92" height="26" rx="6" fill="#1d2a5a"/><g fill="#5fe08a"><circle cx="48" cy="25" r="4"/><circle cx="48" cy="56" r="4"/><circle cx="48" cy="87" r="4"/></g><g stroke="#8fa0d8" stroke-width="4" stroke-linecap="round"><path d="M70 25h42M70 56h42M70 87h42"/></g></svg>',
  '<svg viewBox="0 0 160 110" class="art"><rect x="12" y="14" width="136" height="84" rx="9" fill="#fff" stroke="#d9cdc0" stroke-width="2"/><path d="M12 38h136" stroke="#d9cdc0" stroke-width="2"/><rect x="40" y="20" width="98" height="13" rx="6" fill="#ffe2b0"/><text x="47" y="30" font-size="10" font-weight="700" fill="#7a3d00">tenmien.vn</text><g fill="#d9cdc0"><circle cx="22" cy="26" r="3"/><circle cx="31" cy="26" r="3"/></g><circle cx="80" cy="68" r="19" fill="none" stroke="#d9480f" stroke-width="3"/><path d="M61 68h38M80 49c11 12 11 26 0 38M80 49c-11 12-11 26 0 38" fill="none" stroke="#d9480f" stroke-width="2"/></svg>',
  '<svg viewBox="0 0 160 110" class="art"><path d="M52 8h40l20 20v74H52z" fill="#fff" stroke="#d9cdc0" stroke-width="2"/><path d="M92 8v20h20" fill="none" stroke="#d9cdc0" stroke-width="2"/><rect x="40" y="48" width="70" height="26" rx="6" fill="#d9480f"/><text x="75" y="66" font-size="14" font-weight="800" fill="#fff" text-anchor="middle">DEPLOY</text><path d="M104 70l28 20-13 2 8 13-8 4-7-14-9 9z" fill="#1d1612" stroke="#fff" stroke-width="2"/></svg>',
];
const STEPS = [
  { title: '1. Thuê VPS', price: 'VPS 5–12 USD/tháng', todo: ['Vào trang một nhà cung cấp VPS, chọn <b>Ubuntu, bộ nhớ 2 GB</b>.', 'Trả tiền (5–12 USD mỗi tháng).', 'Lưu lại <b>địa chỉ IP</b> và <b>mật khẩu</b> họ gửi qua email.'] },
  { title: '2. Mua tên miền', price: 'khoảng 450.000đ/năm', todo: ['Mua một tên, ví dụ <code>tencuaban.vn</code>.', 'Mở mục quản lý tên miền, thêm <b>bản ghi A</b>.', 'Dán địa chỉ IP ở bước 1 vào rồi lưu.'] },
  { title: '3. Bấm nút Deploy', price: 'chờ 10 phút', todo: ['Mở AIPSO, chọn dự án, vào <b>Tổng quan</b>.', 'Bấm nút xanh <b>Deploy lên VPS</b>.', 'Cửa sổ đen hỏi IP, tên miền, mật khẩu (hỏi 2 lần, gõ không hiện chữ là bình thường).', 'Chờ khoảng 10 phút rồi mở tên miền của bạn.'] },
];
const DEPLOY_JS = `document.querySelectorAll('[data-e]').forEach(function(b){b.onclick=function(){var e=b.dataset.e;document.querySelectorAll('[data-e]').forEach(function(x){x.classList.toggle('on',x===b)});document.querySelectorAll('[data-p]').forEach(function(p){p.hidden=p.dataset.p!==e});document.getElementById('dt').textContent='Việc cần làm: '+b.querySelector('b').textContent.slice(3)}});`;

/** Ba hình bấm vào xem việc cần làm, hai file soạn sẵn. `khung`: thư mục web, để chỉ đúng chỗ lưu file. */
export function deployGuide(bp: HandoverBp, khung: string): string {
  const tiles = STEPS.map((s, i) => `<button type="button" class="tile${i ? '' : ' on'}" data-e="${i}">${ART[i]}<b>${s.title}</b><span>${s.price}</span></button>`).join('<i>➜</i>');
  const lists = STEPS.map((s, i) => `<ol class="do" data-p="${i}"${i ? ' hidden' : ''}>${s.todo.map((x) => `<li><span>${x}</span></li>`).join('')}</ol>`).join('');
  const file = (tag: string, name: string, what: string) => `<div class="file"><i>${tag}</i><div><b>${name}</b><span>${what}</span></div></div>`;
  return doc(`Đưa web lên mạng · ${esc(nameOf(bp))}`, 'Ba bước, không cần biết lập trình', DEPLOY_CSS, `<div class="wide"><div class="flow">${tiles}</div>
<div class="two"><section class="box"><h2 id="dt">Việc cần làm: Thuê VPS</h2>${lists}</section>
<section class="box"><h2>File AIPSO soạn sẵn cho bạn</h2><p class="where">Thư mục: <code>${esc(khung)}\\dua-len-mang\\</code> (có sau khi bấm Deploy lên VPS lần đầu)</p>
${file('ENV', 'cau-hinh.env', 'lưu IP, tên miền, mật khẩu cơ sở dữ liệu đã tạo sẵn. Giữ kỹ, không gửi cho ai.')}
${file('SH', 'cai-dat.sh', 'tự chép lên máy chủ để cài, tự bật ổ khóa HTTPS')}
<div class="click"><span class="fake">Deploy lên VPS</span><p>Nút này nằm trong AIPSO: dự án → Tổng quan. Web có sẵn tài khoản mẫu: đổi mật khẩu trước khi cho người khác dùng.</p></div></section></div>
<details class="box help"><summary>Không vào được web?</summary><p>Chờ 30 phút rồi bấm Deploy lên VPS lần nữa. Vẫn lỗi thì chụp màn hình gửi người hỗ trợ.</p></details></div>`, DEPLOY_JS);
}

export function testReport(name: string, at: string, list: Criterion[]): string {
  const questions = testQuestions(list);
  const ok = questions.filter((x) => x.pass).length;
  const bad = questions.filter((x) => x.pass === false).length;
  const na = questions.length - ok - bad;
  const head = { pass: 'Web dùng được', fail: 'Có việc chưa đạt', missing: 'Chưa đủ để kết luận' }[verdict(list)];
  const untried = questions.some((x) => x.q.startsWith('Hôm nay') && x.pass === null) ? 'vào AIPSO, tab <b>Kiểm thử</b>, bấm <b>Chạy kiểm thử</b>.' : 'xem các thẻ màu xám.';
  const legend = [[ok, '', 'đạt'], [bad, ' bad', 'chưa đạt'], [na, ' na', 'chưa thử']].filter(([n]) => n).map(([n, c, label]) => `<span><i class="dot${c}"></i>${n} ${label}</span>`).join('');
  const cards = questions.map((x) => `<article class="qc${x.pass ? '' : x.pass === false ? ' bad' : ' na'}"><h3><i>${x.pass ? '✓' : x.pass === false ? '✕' : '–'}</i>${esc(x.q)}</h3><div class="res">${esc(x.res)}</div><dl><dt>Kiểm gì</dt><dd>${esc(x.check)}</dd><dt>Đạt khi nào</dt><dd>${esc(x.when)}</dd></dl><details><summary>Dành cho hội đồng</summary>${esc(x.tech)}</details></article>`).join('');
  return doc(`Báo cáo kiểm thử · ${esc(name)}`, `Lập ngày ${esc(new Date(at).toLocaleDateString('vi-VN'))}`, REPORT_CSS, `<div class="wide rep"><aside class="box score"><div class="ring" style="--p:${questions.length ? Math.round((ok / questions.length) * 100) : 0}"><div><b>${ok}/${questions.length}</b><span>việc đạt</span></div></div><h2>${head}</h2><div class="legend">${legend}</div>${na ? `<p class="note">Còn ${na} việc chưa thử: ${untried}</p>` : ''}<p class="where">Máy tự đo, AI không tự chấm. Chưa kiểm: chịu được bao nhiêu người cùng lúc, và độ an toàn.</p></aside><div class="qs">${cards}</div></div>`);
}
