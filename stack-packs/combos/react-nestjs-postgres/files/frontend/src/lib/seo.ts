import { API_URL } from './env';

interface Meta {
  title: string;
  description: string;
  index: boolean;
}
interface Router {
  state: { location: { pathname: string } };
  subscribe: (fn: (state: { location: { pathname: string } }) => void) => unknown;
}

function head(name: string): HTMLMetaElement {
  const found = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  return found ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name }));
}

/** Đổi trang thì đổi tiêu đề và mô tả theo cùng nguồn với máy chủ (/api/seo/meta). DO AIPSO SINH. */
export function followSeo(router: Router): void {
  let last = '';
  const apply = async (path: string) => {
    if (path === last) return;
    last = path;
    const res = await fetch(`${API_URL}/seo/meta?path=${encodeURIComponent(path)}`);
    if (!res.ok || path !== last) return;
    const meta = (await res.json()) as Meta;
    document.title = meta.title;
    head('description').content = meta.description;
    if (meta.index) document.head.querySelector('meta[name="robots"]')?.remove();
    else head('robots').content = 'noindex';
  };
  // Không lấy được thì giữ tiêu đề hiện có.
  const run = (path: string) => void apply(path).catch(() => undefined);
  run(router.state.location.pathname);
  router.subscribe((s) => run(s.location.pathname));
}
