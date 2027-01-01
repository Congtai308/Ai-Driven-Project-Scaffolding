/** Ba file HTML bàn giao (S2-150): hướng dẫn sử dụng, hướng dẫn deploy, báo cáo kiểm thử. Dựng bằng code, không gọi AI. */
import { verdict, VERDICT_TEXT, type Criterion } from '../webview/criteria.js';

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
.move{position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:14px;align-items:center;background:#fff;border-top:1px solid #e4dbd2;padding:10px}
table{width:100%;border-collapse:collapse;background:#fff}th,td{border:1px solid #e4dbd2;padding:8px 10px;text-align:left;vertical-align:top}th{background:#f1e9e0}
code,pre{background:#f1e9e0;border-radius:5px;padding:1px 5px}pre{padding:12px;overflow:auto}.ok{color:#17753a;font-weight:700}.bad{color:#b3261e;font-weight:700}.na{color:#8a7d72}
.big{font-size:26px;font-weight:800}@media print{.move,nav{display:none}.step{display:block!important;break-inside:avoid}}`;
const doc = (title: string, sub: string, body: string) => `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>${CSS}</style></head>
<body><header><h1>${title}</h1><p>${sub}</p></header><main>${body}</main></body></html>
`;

/** "Ô nhập họ tên" thành "Nhập họ tên"; chỉ lấy thứ người dùng thao tác được. */
function action(element: string): string | null {
  const rules: [RegExp, string][] = [[/^ô nhập /i, 'Nhập '], [/^ô chọn |^danh sách chọn |^hộp chọn /i, 'Chọn '], [/^nút /i, 'Bấm nút '], [/^liên kết /i, 'Mở liên kết ']];
  const hit = rules.find(([re]) => re.test(element));
  return hit ? element.replace(hit[0], hit[1]) : null;
}

export function userGuide(bp: HandoverBp, shots: Record<string, string>): string {
  const roles = bp.roles ?? [];
  const pages = (bp.pages ?? []).filter((p) => p.route !== '*');
  const open = (p: Page) => p.auth === 'public' || p.auth === 'guest';
  // Luồng sử dụng: trang ai cũng vào (trang chủ trước), đăng nhập, rồi trang theo vai trò.
  const order = (p: Page) => (p.route === '/' ? 0 : p.auth === 'public' ? 1 : p.auth === 'guest' ? 2 : 3);
  const sorted = [...pages].sort((a, b) => order(a) - order(b));
  const who = (p: Page) => (open(p) ? 'Ai cũng vào được' : p.auth.split(/[|,]/).map((a) => roles.find((r) => r.id === a.trim())?.name ?? a).join(', '));
  const accounts = (bp.seed?.accounts ?? []).map((a) => `<tr><td>${esc(roles.find((r) => r.id === a.role)?.name ?? a.role)}</td><td><code>${esc(a.email)}</code></td><td><code>${esc(a.password)}</code></td></tr>`).join('');
  const steps = sorted.map((p, i) => {
    const acts = p.testids.map((t) => action(t.element)).filter(Boolean);
    return `<section class="step card"${i ? ' hidden' : ''}><h2>Bước ${i + 1}. ${esc(p.name)}</h2><p><b>Dành cho:</b> ${esc(who(p))} · <b>Địa chỉ:</b> <code>${esc(p.route)}</code></p><p>${esc(p.description)}</p>
${shots[p.name] ? `<p><img src="${esc(shots[p.name])}" alt="Giao diện trang ${esc(p.name)}"></p>` : '<p class="na">Chưa có ảnh minh họa cho trang này.</p>'}
${acts.length ? `<h3>Thao tác</h3><ol>${acts.map((a) => `<li>${esc(a)}</li>`).join('')}</ol>` : ''}
${p.behaviors.length ? `<h3>Web sẽ làm gì</h3><ul>${p.behaviors.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
${p.messages.length ? `<h3>Khi thấy thông báo</h3><table><tr><th>Thông báo</th><th>Vì sao</th></tr>${p.messages.map((m) => `<tr><td>${esc(m.text)}</td><td>${esc(m.when)}</td></tr>`).join('')}</table>` : ''}</section>`;
  }).join('\n');
  return doc(`Hướng dẫn sử dụng · ${esc(nameOf(bp))}`, esc(bp.project?.summary ?? ''), `${accounts ? `<h2>Tài khoản dùng thử</h2><table><tr><th>Vai trò</th><th>Email</th><th>Mật khẩu</th></tr>${accounts}</table><p class="na">Đổi mật khẩu trước khi đưa cho người ngoài dùng.</p>` : ''}
<h2>Các bước</h2><nav>${sorted.map((p, i) => `<button type="button" data-go="${i}"${i ? '' : ' class="on"'}>${i + 1}. ${esc(p.name)}</button>`).join('')}</nav>
${steps}
<div class="move"><button type="button" id="prev">← Trước</button><span id="at">1/${sorted.length}</span><button type="button" id="next">Sau →</button></div>
<script>var s=document.querySelectorAll('.step'),t=document.querySelectorAll('[data-go]'),n=0;function go(i){n=Math.max(0,Math.min(s.length-1,i));s.forEach(function(x,k){x.hidden=k!==n});t.forEach(function(x,k){x.className=k===n?'on':''});document.getElementById('at').textContent=(n+1)+'/'+s.length;scrollTo(0,0)}
t.forEach(function(x){x.onclick=function(){go(+x.dataset.go)}});document.getElementById('prev').onclick=function(){go(n-1)};document.getElementById('next').onclick=function(){go(n+1)};</script>`);
}

const ENV: Record<string, string> = {
  DATABASE_URL: 'Địa chỉ PostgreSQL. Trên máy chủ thật phải đổi tài khoản và mật khẩu mặc định.',
  PORT: 'Cổng của backend.', JWT_SECRET: 'Chuỗi ký phiên đăng nhập. Bắt buộc đổi: chuỗi ngẫu nhiên từ 32 ký tự.',
  JWT_REFRESH_SECRET: 'Chuỗi ký phiên làm mới. Bắt buộc đổi, khác JWT_SECRET.',
  CORS_ORIGIN: 'Địa chỉ trang web được phép gọi backend, ví dụ https://tenmien.vn.', VITE_API_URL: 'Địa chỉ API mà trình duyệt gọi. Đổi xong phải build lại giao diện.',
  JWT_ACCESS_TTL: 'Thời gian sống của phiên đăng nhập.', JWT_REFRESH_TTL: 'Thời gian được làm mới phiên.',
  PAGE_SIZE: 'Số dòng mỗi trang danh sách.', PAGE_SIZE_MAX: 'Số dòng tối đa một lần tải.', BCRYPT_ROUNDS: 'Độ khó băm mật khẩu.', LOG_LEVEL: 'Mức ghi nhật ký.',
};

export function deployGuide(bp: HandoverBp, envKeys: string[]): string {
  const rows = envKeys.map((k) => `<tr><td><code>${esc(k)}</code></td><td>${esc(ENV[k] ?? 'Xem docs/STACK.md hoặc .env.example.')}</td></tr>`).join('');
  return doc(`Hướng dẫn deploy · ${esc(nameOf(bp))}`, 'Từ máy của bạn lên máy chủ thật', `
<h2>0. Thử trước trên máy</h2><div class="card">Mở extension AIPSO, tab Tổng quan, bấm <b>Deploy</b>. Web chạy ở <code>http://localhost:8080</code>. Bấm <b>Deploy online</b> để có link tạm cho người khác xem; tắt máy là link mất, chỉ dùng để trình diễn.</div>
<h2>1. Máy chủ (hosting)</h2><div class="card"><ol><li>Thuê một VPS Ubuntu, tối thiểu 2 GB RAM (DigitalOcean, Hetzner, hoặc nhà cung cấp trong nước).</li><li>Đăng nhập: <code>ssh root@IP_MAY_CHU</code></li><li>Cài Docker: <code>curl -fsSL https://get.docker.com | sh</code></li><li>Cài Node.js 22 (theo hướng dẫn ở nodejs.org cho Ubuntu).</li><li>Đưa mã lên: <code>git clone &lt;repo của bạn&gt;</code> (đẩy GitHub bằng nút trong extension).</li></ol></div>
<h2>2. Biến môi trường</h2><p>Tạo file <code>.env</code> trên máy chủ từ <code>.env.example</code>. Không đưa file này lên GitHub.</p><table><tr><th>Biến</th><th>Ý nghĩa</th></tr>${rows}</table>
<h2>3. Cơ sở dữ liệu</h2><div class="card"><ol><li>Trong <code>docker-compose.yml</code> đổi cổng thành <code>"127.0.0.1:5432:5432"</code> và đổi mật khẩu (sửa cả <code>DATABASE_URL</code>). Không làm bước này thì CSDL mở ra Internet.</li><li>Bật: <code>docker compose up -d db</code></li><li>Cài thư viện và tạo bảng ở thư mục gốc: <code>npm ci</code> rồi <code>npm run db:migrate</code></li><li>Nạp dữ liệu mẫu chỉ khi muốn demo: <code>npm run db:reseed</code> (xóa dữ liệu đang có).</li><li>Sao lưu mỗi ngày: <code>docker compose exec -T db pg_dump -U app app &gt; sao-luu.sql</code>, cất nơi khác máy chủ.</li></ol></div>
<h2>4. Build, chạy, tên miền và HTTPS</h2><div class="card"><ol><li>Mua tên miền, tạo bản ghi <b>A</b> trỏ về IP máy chủ.</li><li>Đặt <code>CORS_ORIGIN=https://tenmien.vn</code> và <code>VITE_API_URL=https://tenmien.vn/api</code>.</li><li>Build: <code>npm run build</code></li><li>Chạy backend nền: <code>npm i -g pm2</code>, rồi <code>cd backend &amp;&amp; pm2 start dist/main.js --name api &amp;&amp; pm2 save</code></li><li>Cài Caddy (tự xin chứng chỉ HTTPS), ghi <code>/etc/caddy/Caddyfile</code> như dưới, rồi <code>systemctl reload caddy</code>.</li></ol><pre>tenmien.vn {
  handle /api/* {
    reverse_proxy localhost:4000
  }
  handle {
    root * /srv/web/frontend/dist
    try_files {path} /index.html
    file_server
  }
}</pre><p class="na">Thay <code>/srv/web</code> bằng thư mục bạn clone mã.</p></div>
<h2>5. Chi phí ước tính</h2><table><tr><th>Khoản</th><th>Mức tham khảo</th></tr><tr><td>VPS 2 GB</td><td>khoảng 5–12 USD/tháng</td></tr><tr><td>Tên miền .com</td><td>khoảng 430.000–460.000 đồng/năm khi gia hạn</td></tr><tr><td>Tên miền .vn</td><td>phí nhà nước duy trì 350.000 đồng/năm (Thông tư 10/2025/TT-BTC); giá ở nhà đăng ký cao hơn</td></tr><tr><td>Chứng chỉ HTTPS</td><td>miễn phí (Let's Encrypt)</td></tr></table><p class="na">Tra ngày 02/01/2027 từ bài tổng hợp và trang nhà đăng ký, không phải báo giá. Kiểm lại trước khi mua.</p>
<h2>6. Khi gặp lỗi</h2><table><tr><th>Thấy gì</th><th>Làm gì</th></tr><tr><td>Trang trắng hoặc gọi API lỗi CORS</td><td>So <code>CORS_ORIGIN</code> với địa chỉ trên thanh trình duyệt, sửa rồi chạy lại backend.</td></tr><tr><td>502 Bad Gateway</td><td>Backend chưa chạy: xem <code>pm2 logs api</code>.</td></tr><tr><td>Không kết nối được cơ sở dữ liệu</td><td>Kiểm <code>DATABASE_URL</code> và dịch vụ db đã chạy.</td></tr><tr><td>port is already allocated</td><td>Có chương trình khác giữ cổng: tắt nó hoặc đổi cổng.</td></tr><tr><td>Hết dung lượng</td><td><code>docker system df</code>, rồi dọn ảnh cũ bằng <code>docker image prune</code>.</td></tr></table>`);
}

export function testReport(name: string, at: string, list: Criterion[]): string {
  const v = verdict(list);
  const mark = (p: boolean | null) => (p ? '<span class="ok">Đạt</span>' : p === false ? '<span class="bad">Không đạt</span>' : '<span class="na">Chưa chạy</span>');
  return doc(`Báo cáo kiểm thử · ${esc(name)}`, `Lập ngày ${esc(new Date(at).toLocaleDateString('vi-VN'))}`, `
<div class="card"><div class="big ${v === 'pass' ? 'ok' : v === 'fail' ? 'bad' : 'na'}">${VERDICT_TEXT[v]}</div><p>${list.filter((c) => c.pass).length}/${list.length} tiêu chí đạt. Mọi phép đo bằng code (mã thoát lệnh, đếm, đối chiếu); AI không tự chấm. Tiêu chí tùy chọn chưa chạy không làm trượt.</p></div>
<h2>Tiêu chí, căn cứ, ngưỡng, kết quả</h2><table><tr><th>Tiêu chí</th><th>Dựa vào đâu</th><th>Ngưỡng đạt</th><th>Kết quả</th><th>Kết luận</th></tr>
${list.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.basis)}</td><td>${esc(c.threshold)}</td><td>${esc(c.result)}</td><td>${mark(c.pass)}</td></tr>`).join('')}</table>
<h2>Giới hạn của báo cáo</h2><div class="card">Báo cáo cho biết web build được và qua các phép kiểm trên. Nó không chứng minh mọi nghiệp vụ đúng ý khách hàng, và chưa đo tải hay bảo mật.</div>`);
}
