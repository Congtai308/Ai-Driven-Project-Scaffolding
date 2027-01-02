/** Đọc docs/HDSD.md của web đã build thành chức năng theo vai trò, từng bước kèm trang và chữ cần khoanh (S2-151). */
export interface HdsdFeature { title: string; steps: string[]; done: string }
export interface Hdsd { accounts: { role: string; email: string; password: string }[]; features: HdsdFeature[] }
export interface GuideBp {
  roles?: { id: string; name: string; kind: string }[];
  pages?: { name: string; route: string; auth: string; testids?: { element: string }[] }[];
}
export interface GuideFeature { title: string; role: string; done: string; steps: { text: string; route: string; terms: string[] }[] }

const section = (md: string, title: RegExp) => md.split(/^## /m).find((s) => title.test(s.split('\n')[0]!)) ?? '';

/** Bước đánh số; không có thì gạch đầu dòng; không có nữa thì mỗi đoạn văn là một bước. Dòng còn lại là câu "Xong". */
function stepsOf(lines: string[]): { steps: string[]; done: string } {
  const mark = [/^\d+\.\s+(.*)/, /^[-*]\s+(.*)/].find((re) => lines.some((l) => re.test(l)));
  const steps: string[] = [];
  const rest: string[] = [];
  for (const line of lines) {
    const m = mark?.exec(line);
    if (m) steps.push(m[1]!);
    else if (mark && /^\s+\S/.test(line) && steps.length && !rest.length) steps[steps.length - 1] += ` ${line.trim()}`;
    else if (line.trim()) rest.push(line.trim());
  }
  return mark ? { steps, done: rest.join(' ') } : { steps: rest, done: '' };
}

export function parseHdsd(md: string): Hdsd {
  const text = md.replace(/\r\n?/g, '\n');
  const rows = section(text, /^Tài khoản/i).split('\n').filter((l) => l.startsWith('|')).map((l) => l.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, '')));
  const head = rows[0]?.map((c) => c.toLowerCase()) ?? [];
  const col = (r: string[], name: string) => r[head.findIndex((h) => h.includes(name))] ?? '';
  const accounts = rows.slice(2).map((r) => ({ role: col(r, 'vai trò'), email: col(r, 'email'), password: col(r, 'mật khẩu') })).filter((a) => a.email.includes('@'));
  const features = section(text, /^Chức năng/i).split(/^### /m).slice(1).map((block) => {
    const [title = '', ...lines] = block.replace(/^```[^]*?^```/gm, '').split('\n');
    return { title: title.trim(), ...stepsOf(lines) };
  }).filter((f) => f.steps.length);
  return { accounts, features };
}

/** Chữ nhìn thấy trên màn hình ứng với một bước, để tìm chỗ khoanh. */
export function stepTerms(step: string): string[] {
  const bold = [...step.matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]!.trim());
  if (bold.length) return bold;
  const field = /(?:^|\s)(?:nhập|chọn)\s+((?:[\p{L}]+ ?){1,3})/iu.exec(step.split(/[(.,;:]| và | dạng /)[0]!)?.[1]?.trim();
  return field ? [field] : [];
}

export const stepHtml = (step: string): string =>
  step.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');

const lower = (s: string) => s.toLocaleLowerCase('vi');

export function guideFeatures(bp: GuideBp, features: HdsdFeature[]): GuideFeature[] {
  const roles = bp.roles ?? [];
  const pages = (bp.pages ?? []).filter((p) => p.route !== '*');
  const guest = roles.find((r) => r.kind === 'guest')?.name ?? 'Mọi người';
  const nameOf = (auth: string) => (auth === 'public' || auth === 'guest' ? guest : roles.find((r) => auth.split(/[|,]/).map((a) => a.trim()).includes(r.id))?.name);
  const routesIn = (text: string) => [...text.matchAll(/`(\/[^`\s]*)`/g)].map((m) => m[1]!).filter((r) => pages.some((p) => p.route === r));
  /** Trang duy nhất có phần tử mang đúng chữ in đậm này. */
  const pageWith = (terms: string[]) => {
    for (const t of terms) {
      const hit = pages.filter((p) => p.testids?.some((x) => lower(x.element).includes(lower(t))));
      if (hit.length === 1) return hit[0];
    }
    return undefined;
  };
  let previous = guest;
  return features.map((f) => {
    const routes = routesIn(f.steps.join('\n'));
    const main = routes.find((r) => r !== '/') ?? routes[0];
    const byRoute = pages.find((p) => p.route === main);
    const byWords = byRoute ?? pageWith(f.steps.flatMap(stepTerms));
    // Trang chỉ một nhóm vào được nói chắc hơn chữ trong tiêu đề ("Khách hàng" có thể là mục quản trị).
    const closed = byRoute && !['public', 'guest', 'auth'].includes(byRoute.auth) ? nameOf(byRoute.auth) : undefined;
    const role = closed ?? roles.find((r) => lower(f.title).includes(lower(r.name)))?.name ?? (byWords ? nameOf(byWords.auth) : undefined) ?? previous;
    previous = role;
    const id = roles.find((r) => r.name === role)?.id;
    const home = byWords?.route ?? pages.find((p) => (role === guest ? p.route === '/' : !!id && p.auth.split(/[|,]/).includes(id)))?.route ?? '/';
    let at = home;
    const steps = f.steps.map((text) => {
      at = routesIn(text).at(-1) ?? at;
      return { text, route: at, terms: stepTerms(text) };
    });
    return { title: f.title, role, done: f.done, steps };
  });
}

type Route = { name: string; route: string };

/** Trang cần chụp. Route có tham số cần liên kết thật, lấy từ trang chủ và trang danh sách phía trên nó. */
export function capturePages<P extends Route>(pages: P[], routes: string[]): P[] {
  const dynamic = routes.filter((r) => r.includes(':'));
  const parent = (p: string) => !!dynamic.length && (p === '/' || dynamic.some((d) => d.startsWith(`${p}/`)));
  return pages.filter((p) => routes.includes(p.route) || (!p.route.includes(':') && parent(p.route)));
}

/** Lời báo khi còn trang chưa chụp được; null là đủ ảnh. */
export function missingNote(pages: Route[], routes: string[], images: Record<string, unknown>, failed: { route: string; why: string }[]): string | null {
  const missing = routes.filter((r) => !images[r]);
  if (!missing.length) return null;
  const line = (r: string) => `${pages.find((p) => p.route === r)?.name ?? r}: ${failed.find((f) => f.route === r)?.why ?? 'không mở được trang'}`;
  const login = failed.some((f) => f.why.includes('đăng nhập'));
  return `Chưa chụp được ${missing.length}/${routes.length} trang (${missing.slice(0, 3).map(line).join('; ')}). Trang đó dùng ảnh giao diện đã duyệt nếu có.${login ? ' Web đang chạy có thể nối nhầm cơ sở dữ liệu: tắt web đó, bấm Chạy thử rồi tạo lại hướng dẫn.' : ''}`;
}
