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
  const tables = data.entities.filter((e) => (m.entities ?? []).includes(e.name));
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

/**
 * Bản thiết kế đã lưu có thêm chỉ mục ghi sau khi thiết kế (SRS S2-142, mặc định S2-143), còn dữ liệu đem so thì chưa:
 * trả chỉ mục của bản cũ về như bản mới, kẻo mọi bảng bị coi là đã đổi và gọi AI lại.
 */
function sameIndexes(old: Data, next: Data): Data {
  const now = new Map(next.entities.map((e) => [e.name, e]));
  const entities = old.entities.map((e) => {
    const n = now.get(e.name);
    if (!n) return e;
    const flags = new Map(n.fields.map((f) => [f.name, f.index]));
    const { indexes: _i, ...rest } = e;
    return { ...rest, ...(n.indexes ? { indexes: n.indexes } : {}), fields: e.fields.map((f) => ({ ...f, index: flags.get(f.name) ?? f.index })) };
  });
  return { ...old, entities };
}

/** `changed`: module có quy tắc, trạng thái, requirement đổi (không nằm trong bản thiết kế cũ nên phải truyền vào). */
export function legacyParts(saved: OldDesign, next: { analysis: Analysis; data: Data }, changed: Set<string>): DesignParts {
  const old = { ...saved, data: sameIndexes(saved.data, next.data) };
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
