/**
 * Nghiệp vụ đổi mà hợp đồng API không đổi chữ nào (L-72): code so đặc tả cũ với mới, tìm module dính tới module đã đổi;
 * Agent Thiết kế hỏi AI một lần xem phần giữ lại nào sẽ sai, rồi chỉ sửa phần đó.
 */
import type { DomainModel, SpecDoc } from '@aipco/contracts';
import { z } from 'zod';
import { COMMON } from '../agents/analysis';
import { stableJson } from '../../util';

export interface SemanticChange {
  /** Mã requirement, BR-xx hoặc ST-xx. */
  ma: string;
  /** Module sở hữu phần đổi. */
  modules: string[];
  truoc?: unknown;
  sau?: unknown;
}

type Side = { spec?: SpecDoc | undefined; domain?: DomainModel | undefined };

const reqText = ({ title, roles, description, preconditions, flow, result, errors, constraints }: SpecDoc['requirements'][number]) => ({ title, roles, description, preconditions, flow, result, errors, constraints });

function diff<T>(a: T[], b: T[], key: (x: T) => string, view: (x: T) => unknown, modules: (old: T | undefined, next: T | undefined) => string[]): SemanticChange[] {
  const before = new Map(a.map((x) => [key(x), x]));
  const after = new Map(b.map((x) => [key(x), x]));
  const out: SemanticChange[] = [];
  for (const ma of new Set([...after.keys(), ...before.keys()])) {
    const o = before.get(ma);
    const n = after.get(ma);
    if (o && n && stableJson(view(o)) === stableJson(view(n))) continue;
    out.push({ ma, modules: modules(o, n), ...(o ? { truoc: view(o) } : {}), ...(n ? { sau: view(n) } : {}) });
  }
  return out;
}

/** Requirement, quy tắc, trạng thái đổi giữa hai bản. Thiếu bản cũ (không còn trong history) thì không đoán. */
export function semanticChanges(prev: Side, next: Side, moduleOfReq: Map<string, string>): SemanticChange[] {
  const of = (ids: string[]) => [...new Set(ids.flatMap((r) => moduleOfReq.get(r) ?? []))];
  const out: SemanticChange[] = [];
  if (prev.spec && next.spec) out.push(...diff(prev.spec.requirements, next.spec.requirements, (r) => r.id, reqText, (o, n) => of([(n ?? o)!.id])));
  if (prev.domain && next.domain) {
    const owner = new Map(next.domain.entities.map((e) => [e.code, e.module]));
    out.push(...diff(prev.domain.rules ?? [], next.domain.rules ?? [], (r) => r.code, (r) => r.statement, (o, n) => of([...(o?.requirements ?? []), ...(n?.requirements ?? [])])));
    out.push(...diff(prev.domain.states ?? [], next.domain.states ?? [], (s) => s.code, (s) => ({ states: s.states, transitions: s.transitions }), (o, n) => [...new Set([...(owner.has((n ?? o)!.entity) ? [owner.get((n ?? o)!.entity)!] : []), ...of([...(o?.transitions ?? []), ...(n?.transitions ?? [])].map((t) => t.requirement))])]));
  }
  return out.filter((c) => c.modules.length);
}

/** Dấu vết để biết module nào dính tới module nào. */
export interface LinkWorld {
  dependsOn: Map<string, string[]>;
  /** Module của các API mà trang của module đang gọi. */
  calls: Map<string, string[]>;
  /** Module chủ các bảng có quan hệ với bảng của module. */
  tables: Map<string, string[]>;
  /** Requirement và quy tắc của module, gộp thành chữ. */
  text: Map<string, string>;
  /** Tên dữ liệu (tiếng Việt) do module sở hữu. */
  names: Map<string, string[]>;
}

const mentions = (text: string, names: string[]) => {
  const t = text.toLowerCase();
  return names.some((n) => n.length >= 3 && t.includes(n.toLowerCase()));
};

export function linkedTo(module: string, change: SemanticChange, w: LinkWorld): boolean {
  if (change.modules.includes(module)) return true;
  if ([w.dependsOn, w.calls, w.tables].some((m) => (m.get(module) ?? []).some((x) => change.modules.includes(x)))) return true;
  return mentions(w.text.get(module) ?? '', change.modules.flatMap((m) => w.names.get(m) ?? [])) || mentions(stableJson([change.truoc ?? null, change.sau ?? null]), w.names.get(module) ?? []);
}

export const ImpactOut = z.object({ canSua: z.array(z.object({ module: z.string(), phan: z.enum(['api', 'ui']), lyDo: z.string() })).default([]) });

/** Số phần tối đa mỗi lượt hỏi (đề lớn). */
export const IMPACT_BATCH = 16;

export const IMPACT_SYSTEM = `${COMMON}

VAI TRÒ: Agent thiết kế, lượt KIỂM ẢNH HƯỞNG CHÉO.
NHIỆM VỤ: "thayDoi" là requirement, quy tắc, trạng thái vừa đổi ("truoc" → "sau"); "phan" là các phần thiết kế đang GIỮ NGUYÊN.
Soát từng nút, thông báo, hành vi, lỗi, trường của mỗi phần với nghiệp vụ mới. Trả "canSua" gồm phần có khả năng SAI nếu giữ nguyên (module, phan "api" hoặc "ui", lyDo nêu đúng chỗ sai). Phần không bị ảnh hưởng thì không nêu; không phần nào thì trả mảng rỗng.`;
