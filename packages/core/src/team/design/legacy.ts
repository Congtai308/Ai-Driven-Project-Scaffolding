/**
 * Bản thiết kế chưa ghi `parts` (dự án cũ, hoặc vừa qua yêu cầu bổ sung) vẫn giữ được phần không đổi (L-73): bản đó lưu
 * sẵn phân tích và dữ liệu lúc làm ra, so thẳng với bản mới để dựng lại câu trả lời từng phần.
 */
import { sha256, stableJson } from '../../util';
import { pageModule, type ByModuleInput, type DesignParts } from './by-module';
import { pageDeps, relatedTables, type ApiObj } from './drift';

type Analysis = ByModuleInput['analysis'];
type Data = ByModuleInput['data'];
type Iface = NonNullable<ByModuleInput['reuse']>['iface'];
type Mod = Analysis['modules'][number];

export interface OldDesign {
  analysis: Analysis;
  data: Data;
  iface: Iface;
}

/** Endpoint đăng nhập thuộc lượt nền: module đăng nhập được thiết kế lại cũng không làm mất. */
export const isAuthPath = (e: { path: string }) => e.path.startsWith('/auth/');

/** Phần đầu vào riêng của một module. */
function slice(analysis: Analysis, data: Data, m: Mod): string {
  // Chỉ mục không đổi thiết kế API, trang (S2-142): bỏ khỏi so sánh để khai thêm chỉ mục không phải gọi AI lại.
  const tables = data.entities
    .filter((e) => (m.entities ?? []).includes(e.name))
    .map(({ indexes: _i, ...t }) => ({ ...t, fields: t.fields.map(({ index: _f, ...f }) => f) }));
  const used = JSON.stringify(tables);
  return stableJson({
    name: m.name,
    responsibility: m.responsibility,
    dependsOn: m.dependsOn ?? [],
    requirements: analysis.requirements.filter((r) => (m.requirements ?? []).includes(r.id)),
    tables,
    enums: (data.enums ?? []).filter((x) => used.includes(`"${x.name}"`)),
  });
}

/** `changed`: module có quy tắc, trạng thái, requirement đổi (không nằm trong bản thiết kế cũ nên phải truyền vào). */
export function legacyParts(old: OldDesign, next: { analysis: Analysis; data: Data }, changed: Set<string>): DesignParts {
  const mods = next.analysis.modules.filter((m) => !m.internal);
  const before = new Map(old.analysis.modules.filter((m) => !m.internal).map((m) => [m.id, m]));
  const out: DesignParts = {};
  const endpoints = old.iface.endpoints as Parameters<typeof pageDeps>[1];
  const objects: ApiObj[] = old.iface.api.objects ?? [];
  // Object thuộc module đầu tiên có API nhắc tên; còn lại thuộc lượt nền.
  const owned = new Map<string, ApiObj[]>();
  const taken = new Set<string>();
  for (const m of before.values()) {
    const text = JSON.stringify(endpoints.filter((e) => e.module === m.id && !isAuthPath(e)));
    const mine = objects.filter((o) => !taken.has(o.name) && new RegExp(`\\b${o.name}\\b`).test(text));
    for (const o of mine) taken.add(o.name);
    owned.set(m.id, mine);
  }
  const sameCore =
    stableJson(old.analysis.roles) === stableJson(next.analysis.roles) &&
    stableJson(old.data.seed.accounts) === stableJson(next.data.seed.accounts) &&
    stableJson([...before.keys()]) === stableJson(mods.map((m) => m.id));
  if (sameCore) {
    out.core = {
      h: '',
      out: {
        defaults: old.iface.defaults,
        api: { ...old.iface.api, objects: objects.filter((o) => !taken.has(o.name)) },
        endpoints: endpoints.filter(isAuthPath),
        ui: old.iface.ui,
        auth: old.iface.auth,
        pages: old.iface.pages.filter((p) => pageModule(p, mods) === null),
      },
    };
  }
  for (const m of mods) {
    const was = before.get(m.id);
    if (!was || changed.has(m.id) || slice(old.analysis, old.data, was) !== slice(next.analysis, next.data, m)) continue;
    const api = endpoints.filter((e) => e.module === m.id);
    const pages = old.iface.pages.filter((p) => pageModule(p, mods) === m.id) as Parameters<typeof pageDeps>[0];
    if (!api.length && !pages.length) continue;
    out[`api:${m.id}`] = { h: '', deps: sha256(stableJson(relatedTables(old.data.entities, was.entities ?? []))), out: { endpoints: api, objects: owned.get(m.id) ?? [] } };
    out[`ui:${m.id}`] = { h: '', deps: pageDeps(pages, endpoints, objects, m.id), out: { pages } };
  }
  return out;
}
