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
.chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}button.on{background:#d9480f;border-color:#d9480f;color:#fff}button.on small{color:#ffe0cf}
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

export function deployGuide(bp: HandoverBp): string {
  const step = (title: string, price: string, text: string) => `<div class="card"><h2>${title}</h2><p class="tech">${price}</p><p>${text}</p></div>`;
  return doc(`Đưa web lên mạng · ${esc(nameOf(bp))}`, 'Ba bước, không cần biết lập trình', `
${step('1. Thuê VPS', 'VPS 5–12 USD/tháng', 'Chọn loại <b>Ubuntu, 2 GB</b>. Nhà cung cấp gửi bạn <b>địa chỉ IP</b> và <b>mật khẩu</b>.')}
${step('2. Mua tên miền', 'khoảng 450.000đ/năm', 'Trong trang tên miền, dán địa chỉ IP vào ô <b>bản ghi A</b>.')}
${step('3. Bấm nút Deploy', 'chờ 10 phút', 'Mở AIPSO, vào Tổng quan của dự án, bấm <b>Deploy lên VPS</b>. Một cửa sổ đen hỏi IP, tên miền, mật khẩu máy chủ (mật khẩu hỏi 2 lần, gõ không hiện chữ là bình thường).')}
<h2>File AIPSO soạn sẵn</h2><div class="card">Nằm trong thư mục <b>dua-len-mang</b> của dự án:<ul><li><b>cau-hinh.env</b>: file lưu cấu hình: IP, tên miền, mật khẩu cơ sở dữ liệu đã tạo sẵn. Giữ kỹ, không gửi cho ai.</li><li><b>cai-dat.sh</b>: AIPSO tự chép lên máy chủ để cài, tự bật ổ khóa HTTPS.</li></ul>Web có sẵn tài khoản mẫu: đổi mật khẩu trước khi cho người khác dùng.</div>
<h2>Không vào được web?</h2><div class="card">Chờ 30 phút rồi bấm Deploy lên VPS lần nữa. Vẫn lỗi thì chụp màn hình gửi người hỗ trợ.</div>`);
}

export function testReport(name: string, at: string, list: Criterion[]): string {
  const questions = testQuestions(list);
  const ok = questions.filter((x) => x.pass).length;
  const cls = (p: boolean | null) => (p ? 'ok' : p === false ? 'bad' : 'na');
  return doc(`Báo cáo kiểm thử · ${esc(name)}`, `Lập ngày ${esc(new Date(at).toLocaleDateString('vi-VN'))}`, `
<div class="card"><div class="big ${cls(VERDICT_PASS[verdict(list)])}">Web đạt ${ok}/${questions.length} việc</div><p>Máy tự đo, AI không tự chấm. Bấm từng câu để xem kiểm gì.</p></div>
${questions.map((x) => `<details class="q"><summary><b>${esc(x.q)}</b><span class="${cls(x.pass)}">${esc(x.res)}</span></summary><dl><dt>Kiểm gì</dt><dd>${esc(x.check)}</dd><dt>Đạt khi nào</dt><dd>${esc(x.when)}</dd><dt class="tech">Dành cho hội đồng</dt><dd class="tech">${esc(x.tech)}</dd></dl></details>`).join('')}
<p class="tech">Chưa kiểm: chịu được bao nhiêu người cùng lúc, và độ an toàn.</p>`);
}
