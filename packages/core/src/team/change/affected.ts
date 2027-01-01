import type { Blueprint } from '@aipco/blueprint';
import type { SpecDoc } from '@aipco/contracts';
import { moduleLayout } from '../../assemble/modules';
import { stableJson } from '../../util';

/** Requirement thêm, sửa, bỏ giữa hai bản đặc tả (so theo mã, so nội dung bằng stableJson). */
export function changedRequirements(prev: SpecDoc, next: SpecDoc): { added: string[]; modified: string[]; removed: string[] } {
  const before = new Map(prev.requirements.map((r) => [r.id, stableJson(r)]));
  const after = new Map(next.requirements.map((r) => [r.id, stableJson(r)]));
  return {
    added: [...after.keys()].filter((id) => !before.has(id)),
    modified: [...after.keys()].filter((id) => before.has(id) && before.get(id) !== after.get(id)),
    removed: [...before.keys()].filter((id) => !after.has(id)),
  };
}

/** Khóa của phần tử đổi giữa hai danh sách (thêm, sửa, bỏ). */
function diffKeys<T>(a: readonly T[], b: readonly T[], key: (x: T) => string): string[] {
  const m1 = new Map(a.map((x) => [key(x), stableJson(x)]));
  const m2 = new Map(b.map((x) => [key(x), stableJson(x)]));
  return [...new Set([...m1.keys(), ...m2.keys()])].filter((k) => m1.get(k) !== m2.get(k));
}

export interface Affected {
  /** Module đã có bị ảnh hưởng (đúng mã module công khai; module đăng nhập là phần nền tảng), theo thứ tự build. */
  modules: string[];
  /** Module mới (chưa có ở bản trước): build như thường. */
  newModules: string[];
  /** Route trang đổi hoặc mới, hoặc trang người dùng yêu cầu sửa giao diện. */
  pages: string[];
  /** File dùng chung phải vá (schema Prisma, seed, router): bảng, trường, enum, seed đổi hoặc route thêm/bỏ. */
  sharedFiles: boolean;
}

/**
 * Phần bị ảnh hưởng của một yêu cầu bổ sung: so bản thiết kế trước (prev) và sau (next, đã ghim bố cục).
 * o.requirements: requirement thêm/sửa/bỏ; o.uiPages: trang người dùng yêu cầu sửa giao diện.
 */
export function affectedParts(prev: Blueprint, next: Blueprint, o: { requirements: string[]; uiPages: string[] }): Affected {
  const layout = moduleLayout(next);
  const hosts = [...(layout.auth ? [layout.auth] : []), ...layout.ordered];
  const hostOf = new Map<string, string>(hosts.map((m) => [m.id, m.id]));
  for (const [h, ims] of layout.attach) for (const im of ims) hostOf.set(im.id, h);
  const prevIds = new Set(prev.modules.map((m) => m.id));
  const newModules = hosts.filter((m) => !prevIds.has(m.id)).map((m) => m.id);
  const hit = new Set<string>();
  const mark = (moduleId: string | null | undefined) => {
    const h = moduleId ? hostOf.get(moduleId) : undefined;
    if (h) hit.add(h);
  };

  // Requirement đổi: module sở hữu nó (bản trước hoặc bản sau).
  for (const m of [...prev.modules, ...next.modules]) if (m.requirements.some((r) => o.requirements.includes(r))) mark(m.id);
  // Endpoint đổi: module của endpoint.
  const endpointsOf = (bp: Blueprint) => new Map(bp.endpoints.map((e) => [e.id, e.module]));
  const epPrev = endpointsOf(prev);
  const epNext = endpointsOf(next);
  for (const id of diffKeys(prev.endpoints, next.endpoints, (e) => e.id)) mark(epNext.get(id) ?? epPrev.get(id));
  // Bảng đổi: module chính của bảng (bảng đứng đầu danh sách của module, nếu không thì module đầu tiên dùng nó).
  const ownerOf = (name: string) => (next.modules.find((m) => m.entities[0] === name) ?? next.modules.find((m) => m.entities.includes(name)))?.id;
  // Chỉ mục không đổi code của module: bỏ khỏi so sánh, kẻo dự án cũ thêm yêu cầu là build lại mọi module (S2-143).
  const plain = (list: Blueprint['entities']) => list.map(({ indexes: _i, ...e }) => ({ ...e, fields: e.fields.map(({ index: _f, ...f }) => f) }));
  const entities = diffKeys(plain(prev.entities), plain(next.entities), (e) => e.name);
  for (const name of entities) mark(ownerOf(name));
  // Trang đổi hoặc được yêu cầu sửa: module chủ trang (null là nền tảng = module đăng nhập).
  const pages = [...new Set([...diffKeys(prev.pages, next.pages, (p) => p.route).filter((r) => next.pages.some((p) => p.route === r)), ...o.uiPages])];
  for (const r of pages) mark(layout.pageOwner.get(r) ?? layout.auth?.id ?? null);

  const prevRoutes = new Set(prev.pages.map((p) => p.route));
  const nextRoutes = new Set(next.pages.map((p) => p.route));
  const routesChanged = prevRoutes.size !== nextRoutes.size || [...nextRoutes].some((r) => !prevRoutes.has(r));
  const sharedFiles = entities.length > 0 || stableJson(prev.enums) !== stableJson(next.enums) || stableJson(prev.seed) !== stableJson(next.seed) || routesChanged;
  return {
    modules: hosts.map((m) => m.id).filter((id) => hit.has(id) && !newModules.includes(id)),
    newModules,
    pages,
    sharedFiles,
  };
}
