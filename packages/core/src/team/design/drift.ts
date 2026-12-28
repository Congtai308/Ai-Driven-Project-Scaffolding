/**
 * Phần thiết kế được giữ lại không được lệch với phần đã đổi (L-71): mỗi phần ghi mã băm hợp đồng của module khác mà nó
 * đang dựa vào; hợp đồng đổi thì sửa đúng chỗ lệch, code chặn việc đổi route, id, testid.
 */
import type { Endpoint, Page } from '@aipco/blueprint';
import type { z } from 'zod';
import { sha256, stableJson } from '../../util';

type Ep = z.infer<typeof Endpoint>;
type Pg = z.infer<typeof Page>;
export type ApiObj = { name: string; shape: string };
type Table = { name: string; fields: { ref?: { entity: string } | undefined }[] };

const contract = (e: Ep) => ({ id: e.id, method: e.method, path: e.path, auth: e.auth, query: e.query, body: e.body, status: e.status, response: e.response, paged: e.paged, errors: e.errors });
const named = (objects: ApiObj[], text: string) => objects.filter((o) => new RegExp(`\\b${o.name}\\b`).test(text));
const byName = (xs: ApiObj[]) => [...xs].sort((a, b) => (a.name < b.name ? -1 : 1));

/** Bảng của module khác có quan hệ (một bước, cả hai chiều) với bảng của module này. */
export function relatedTables<T extends Table>(all: T[], own: string[]): T[] {
  const mine = new Set(own);
  const linked = new Set<string>();
  for (const t of all) {
    for (const f of t.fields) {
      const to = f.ref?.entity;
      if (to === undefined) continue;
      if (mine.has(t.name)) linked.add(to);
      if (mine.has(to)) linked.add(t.name);
    }
  }
  return all.filter((t) => linked.has(t.name) && !mine.has(t.name));
}

/** Hợp đồng API của module khác mà các trang đang gọi (null: không còn). */
export function calledElsewhere(pages: Pg[], endpoints: Ep[], module: string) {
  const by = new Map(endpoints.map((e) => [e.id, e]));
  return [...new Set(pages.flatMap((p) => p.apis ?? []))]
    .sort()
    .filter((id) => by.get(id)?.module !== module)
    .map((id) => (by.has(id) ? contract(by.get(id)!) : { id, khongCon: true }));
}

export function pageDeps(pages: Pg[], endpoints: Ep[], objects: ApiObj[], module: string): string {
  const called = new Set(pages.flatMap((p) => p.apis ?? []));
  const text = JSON.stringify(endpoints.filter((e) => called.has(e.id)).map(contract));
  return sha256(stableJson({ api: calledElsewhere(pages, endpoints, module), objects: byName(named(objects, text)) }));
}

/** Object mà API còn nhắc tên nhưng không module nào khai nữa: lấy lại định nghĩa cũ. */
export function restoreObjects(objects: ApiObj[], endpoints: Ep[], previous: ApiObj[]): ApiObj[] {
  const out = [...objects];
  const text = JSON.stringify(endpoints.map(contract));
  for (const o of named(previous, text)) if (!out.some((x) => x.name === o.name)) out.push(o);
  return out;
}

const addNew = <T>(old: T[], next: T[], key: (x: T) => string) => [...old, ...next.filter((n) => !old.some((o) => key(o) === key(n)))];

/**
 * Ghép bản sửa lệch: chỉ trang đã có; giữ route, tên, nhóm, quyền, requirement và mọi testid, thông báo cũ.
 * `replace` (nghiệp vụ đổi, hoặc API đang gọi bị bỏ): lấy đúng testid, thông báo của bản sửa để nút cũ được gỡ.
 */
export function mergePages(old: Pg[], fixed: Pg[], replace = false): Pg[] {
  return old.map((p) => {
    const n = fixed.find((x) => x.route === p.route);
    if (!n) return p;
    const base = { ...n, name: p.name, group: p.group, layout: p.layout, auth: p.auth, requirements: p.requirements };
    // Bản sửa không có testid nào là AI bỏ sót, không phải gỡ hết nút.
    if (replace && n.testids?.length) return { ...base, testids: n.testids, messages: n.messages ?? [] };
    return { ...base, testids: addNew(p.testids ?? [], n.testids ?? [], (t) => t.id), messages: addNew(p.messages ?? [], n.messages ?? [], (m) => m.text) };
  });
}

/** Chỉ endpoint đã có; giữ id, method, path, requirement. Quyền chỉ đổi khi sửa vì nghiệp vụ đổi (`allowAuth`). */
export function mergeEndpoints(old: Ep[], fixed: Ep[], allowAuth = false): Ep[] {
  return old.map((e) => {
    const n = fixed.find((x) => x.id === e.id);
    return n ? { ...n, id: e.id, module: e.module, method: e.method, path: e.path, auth: allowAuth ? n.auth : e.auth, requirements: e.requirements } : e;
  });
}
