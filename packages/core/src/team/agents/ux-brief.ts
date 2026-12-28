import { ARTIFACT_PATHS, UiBrief, type Acceptance, type DomainModel, type Proposal, type SpecDoc, type TopicFile } from '@aipco/contracts';
import type { InterfaceDesign } from '@aipco/blueprint';
import type { TeamTask } from '../types';

/** "/don-cua-toi" → "don-cua-toi", "/" → "trang-chu"; bỏ ký tự không phải chữ thường hoặc dấu - (mã trang kebab-case). */
const pageId = (path: string) =>
  path.trim() === '/' ? 'trang-chu' : path
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'trang';

/**
 * Trang chính từ luồng màn hình của Tiêu chí chấp nhận (không AI): mỗi bước dạng đường dẫn là một trang, gắn requirement
 * có `fe` trỏ tới đường dẫn đó (không có thì requirement của vai trò). Luồng không có đường dẫn: mỗi vai trò một trang.
 */
export function pickPages(acc: Acceptance, spec: SpecDoc, domain: DomainModel): UiBrief['pages'] {
  const reqs = spec.requirements;
  const pages: UiBrief['pages'] = [];
  const seen = new Set<string>();
  for (const f of acc.flows) {
    for (const step of f.steps) {
      const path = step.match(/\/[\p{L}\p{N}/_:-]*/u)?.[0];
      if (!path || path === '/') continue;
      const id = pageId(path);
      if (seen.has(id)) continue;
      const own = reqs.filter((r) => new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}/_-])`, 'u').test(r.fe));
      const picked = own.length ? own : reqs.filter((r) => r.roles.includes(f.role));
      if (!picked.length) continue;
      seen.add(id);
      pages.push({ id, name: picked[0]!.title, role: f.role, purpose: picked.map((r) => r.title).join('; '), requirements: picked.map((r) => r.id), fields: [], route: '', spec: '', kind: 'page' });
    }
  }
  if (!pages.length) {
    const roles = [...new Set(reqs.flatMap((r) => r.roles))].filter((c) => domain.roles.some((x) => x.code === c));
    for (const role of roles) {
      const picked = reqs.filter((r) => r.roles.includes(role));
      const id = pageId(picked[0]!.title);
      if (seen.has(id)) continue;
      seen.add(id);
      pages.push({ id, name: picked[0]!.title, role, purpose: picked.map((r) => r.title).join('; '), requirements: picked.map((r) => r.id), fields: [], route: '', spec: '', kind: 'page' });
    }
  }
  // Kiểu trang theo vai trò (S2-80): quản trị/nhân viên là màn làm việc, còn lại là trang web.
  return pages.map((p) => ({ ...p, kind: kindOfRole(p.role, domain) }));
}

const kindOfRole = (role: string, domain: DomainModel): 'app' | 'page' => {
  const k = domain.roles.find((r) => r.code === role)?.kind;
  return k === 'admin' || k === 'staff' ? 'app' : 'page';
};

type DesignPage = InterfaceDesign['pages'][number];
const SPEC_MAX = 2500;

/** Vai trò (mã Mô hình nghiệp vụ) của trang theo quyền trang trong thiết kế: public/guest → khách, auth → người dùng cuối, mã vai trò → đúng loại. */
function roleOf(auth: string, domain: DomainModel): string {
  const kind = auth === 'public' || auth === 'guest' ? 'guest' : auth === 'auth' ? 'customer' : auth.toLowerCase();
  return (domain.roles.find((r) => r.kind === kind) ?? domain.roles.find((r) => r.code.endsWith(auth)) ?? domain.roles[0]!).code;
}

/** Đặc tả một trang rút từ thiết kế (cùng nguồn với FRONTEND.md): mockup vẽ đúng phần này. */
export function pageSpec(p: DesignPage): string {
  const lines = [
    `Route ${p.route} (khu ${p.layout}, quyền ${p.auth}). ${p.description}`,
    ...(p.testids.length ? ['Thành phần bắt buộc (gắn data-testid đúng mã):', ...p.testids.map((t) => `- ${t.id}: ${t.element}${t.note ? ` (${t.note})` : ''}`)] : []),
    ...(p.messages.length ? ['Thông báo nguyên văn:', ...p.messages.map((m) => `- "${m.text}" khi ${m.when}`)] : []),
    ...(p.behaviors.length ? ['Hành vi:', ...p.behaviors.map((b) => `- ${b}`)] : []),
  ];
  const text = lines.join('\n');
  return text.length > SPEC_MAX ? `${text.slice(0, SPEC_MAX)}…` : text;
}

/**
 * Trang cần vẽ lấy đúng từ thiết kế (route, khối, testid như FRONTEND.md): mockup và web build ra cùng một đặc tả.
 * Vẽ đủ mọi trang có requirement (S2-80, L-31: trước đây tối đa 6 trang, bỏ cả trang chủ và trang đăng nhập); bỏ 404 và
 * trang không requirement (trang chuyển hướng; trang gắn SEC có thành phần thì vẫn vẽ). Trang đại diện (vẽ ở bước chia hướng) là trang chủ nếu có, không thì
 * trang nhiều requirement nhất. Trang khu quản trị hoặc của nhân viên/quản trị là màn làm việc ('app'), còn lại trang web.
 */
export function pagesFromDesign(pages: DesignPage[], domain: DomainModel, _extra: readonly string[] = [], scope: 'all' | 'main' = 'all'): UiBrief['pages'] {
  const out = pages
    .filter((p) => p.route !== '*')
    .map((p) => ({ p, reqs: p.requirements.filter((r) => /^R\d+$/.test(r)) }))
    // Trang đăng nhập chỉ gắn SEC (không có mã R) vẫn phải vẽ; trang SEC không có thành phần nào thì bỏ (L-53).
    .filter((x) => x.reqs.length || (x.p.requirements.includes('SEC') && x.p.testids.length))
    .map(({ p, reqs }) => {
      const role = roleOf(p.auth, domain);
      const kind: 'app' | 'page' = p.layout === 'admin' ? 'app' : kindOfRole(role, domain);
      return { id: pageId(p.route), name: p.name, role, purpose: p.description.slice(0, 300), requirements: reqs, fields: [], route: p.route, spec: pageSpec(p), kind };
    });
  const seen = new Set<string>();
  const uniq = out.filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));
  if (!uniq.length) return [];
  const top = uniq.find((p) => p.route === '/') ?? uniq.reduce((a, b) => (b.requirements.length > a.requirements.length ? b : a), uniq[0]!);
  const ordered = [top, ...uniq.filter((p) => p !== top)];
  if (scope === 'all') return ordered;
  // Chỉ trang chính (S2-82): mọi trang cho khách và người dùng cuối, cộng 2 trang quản trị nhiều requirement nhất làm mẫu
  // cho màn quản trị (Build làm các màn quản trị khác theo bộ nhận diện).
  const admins = new Set([...ordered.filter((p) => p.kind === 'app')].sort((a, b) => b.requirements.length - a.requirements.length).slice(0, 2));
  return ordered.filter((p) => p === top || p.kind === 'page' || admins.has(p));
}

/** Giá trị mẫu theo kiểu trường của mô hình nghiệp vụ (tiền 35.000đ, giờ 24h, enum lấy giá trị đầu). */
function sampleValue(f: DomainModel['entities'][number]['fields'][number]): string {
  switch (f.type) {
    case 'money': return '35.000đ';
    case 'int': return '2';
    case 'bool': return 'Có';
    case 'datetime': return '09:45';
    case 'enum': return (f.rule.replace(/^[^:]*:/, '').split(/[,;]/)[0] ?? '').trim() || f.label;
    case 'ref': return f.rule.match(/ENT-[A-Z][A-Z0-9_]*/)?.[0] ?? f.label;
    default: return f.label;
  }
}

/** Phần giao diện cần, rút từ phân tích. Không chứa câu chữ dài của requirement nên đổi câu chữ không làm vẽ lại. */
export function buildUiBrief(topic: Pick<TopicFile, 'name' | 'uiStyle' | 'uiPages'>, proposal: Proposal, spec: SpecDoc, domain: DomainModel, acc: Acceptance, design?: Pick<InterfaceDesign, 'pages'>, extra: readonly string[] = []): UiBrief {
  const fromDesign = design ? pagesFromDesign(design.pages, domain, extra, topic.uiPages ?? 'all') : [];
  return UiBrief.parse({
    projectName: topic.name,
    systemType: proposal.systemType,
    uiStyle: topic.uiStyle,
    roles: domain.roles.map((r) => ({ code: r.code, name: r.name, kind: r.kind })),
    pages: fromDesign.length ? fromDesign : pickPages(acc, spec, domain),
    routes: (design?.pages ?? []).filter((p) => p.route !== '*').map((p) => ({ route: p.route, name: p.name, auth: p.auth })),
    sample: Object.fromEntries(domain.entities.map((e) => [e.code, Object.fromEntries(e.fields.map((f) => [f.name, sampleValue(f)]))])),
  });
}

/**
 * Phần code của Agent UX/UI: bản tóm tắt giao diện. Đọc `review` và `archReview` nên chỉ chạy khi phân tích đã qua G1, kiến trúc đã kiểm sức chịu và hết vòng phiếu
 * (Agent tổng định tuyến phiếu ngay khi Phản biện xong, kéo các việc phía sau về chờ).
 */
export function uiBriefTask(topic: Pick<TopicFile, 'name' | 'uiStyle' | 'uiPages'>, extraPages: readonly string[] = []): TeamTask<UiBrief> {
  return {
    id: 'ui-brief',
    agent: 'ux',
    step: 'design',
    // Trang vẽ thêm (C3) chỉ vào userInput khi có: dự án cũ giữ mã băm.
    userInput: { name: topic.name, uiStyle: topic.uiStyle, ...(extraPages.length ? { extraPages: [...extraPages] } : {}), ...(topic.uiPages === 'main' ? { uiPages: 'main' } : {}) },
    // Chờ cả Phản biện kiến trúc: phiếu của bước đó gửi Mô hình nghiệp vụ sẽ kéo phân tích chạy lại; vẽ trước thì phí lượt vẽ (chạy thật 05/12: 158k token).
    // Chờ Thiết kế module: trang vẽ đúng route, khối, testid của FRONTEND.md (người dùng chốt 07/12: mockup theo đặc tả).
    inputs: ['proposal', 'spec', 'domain', 'review', 'design'],
    optionalInputs: ['acceptance', 'criticReview', 'archReview'],
    output: { kind: 'uiBrief', path: ARTIFACT_PATHS.uiBrief, schema: UiBrief },
    run: async (ctx) => {
      const i = ctx.inputs as { proposal: Proposal; spec: SpecDoc; domain: DomainModel; acceptance?: Acceptance; design: { iface: Pick<InterfaceDesign, 'pages'> } };
      // Không bật Tiêu chí chấp nhận: không có luồng màn hình, mỗi vai trò một trang.
      return buildUiBrief(topic, i.proposal, i.spec, i.domain, i.acceptance ?? { scenarios: [], flows: [] }, i.design.iface, extraPages);
    },
  };
}
