import type { Acceptance, DomainModel, SpecDoc } from '@aipco/contracts';
import { stableJson } from '../../util';
import { changedRequirements } from './affected';

/** Requirement thêm/sửa (đầy đủ) và mã bị bỏ, so với đặc tả trước. */
export function delta(prevSpec: SpecDoc, spec: SpecDoc) {
  const ch = changedRequirements(prevSpec, spec);
  const touched = new Set([...ch.added, ...ch.modified]);
  return { ...ch, touched, reqs: spec.requirements.filter((r) => touched.has(r.id)), none: !touched.size && !ch.removed.length };
}

/** Mục đổi, thêm hoặc bỏ giữa hai danh sách có mã (cả bản cũ lẫn bản mới của mục đó). */
function changedItems<T>(a: T[], b: T[], key: (x: T) => string): T[] {
  const old = new Map(a.map((x) => [key(x), x]));
  const now = new Map(b.map((x) => [key(x), x]));
  return [...new Set([...old.keys(), ...now.keys()])].flatMap((k) =>
    old.has(k) && now.has(k) && stableJson(old.get(k)) === stableJson(now.get(k)) ? [] : [old.get(k), now.get(k)].filter((x): x is T => x !== undefined));
}

/** Requirement gắn với quy tắc BR- hoặc vòng đời ST- vừa đổi: kịch bản và phần kiểm của chúng phải xem lại. */
export function domainTouched(prev: DomainModel, dom: DomainModel): Set<string> {
  return new Set([
    ...changedItems(prev.rules, dom.rules, (r) => r.code).flatMap((r) => r.requirements),
    ...changedItems(prev.states, dom.states, (s) => s.code).flatMap((s) => s.transitions.map((t) => t.requirement)),
  ]);
}

/** Requirement có kịch bản vừa đổi. */
export function acceptTouched(prev: Acceptance, acc: Acceptance): Set<string> {
  return new Set(changedItems(prev.scenarios, acc.scenarios, (s) => s.id).map((s) => s.requirement));
}
