import type { Acceptance, ArchitectureDoc, Confirmed, DomainModel, Proposal, SpecDoc, TopicFile } from '@aipco/contracts';
import type { ProjectInput, RequirementAnalysis } from '@aipco/blueprint';
import type { z } from 'zod';

/** Phong cách ở M1 → preset giao diện của bộ khung. */
export const STYLE_PRESET: Record<TopicFile['uiStyle'], ProjectInput['stylePreset']> = {
  'ban-hang': 'clean-commerce',
  'doanh-nghiep': 'corporate',
  'am-cung': 'friendly',
  'toi-gian': 'minimal-dark',
};

/** ProjectInput giới hạn 60 tên chức năng; phần còn lại vẫn có trong requirements. */
const MAX_FEATURE_NAMES = 60;

/**
 * Thư mục con chứa khung trong thư mục dự án, đặt theo tên dự án người dùng đặt:
 * "Quán Cà Phê Online" → quan-ca-phe-online (bỏ dấu, kebab-case, tối đa 50 ký tự). Khung không lẫn với .aipso/.
 */
export function folderName(name: string, fallback: string): string {
  const s = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/, '');
  return s || fallback;
}

/** ENT-ORDER_ITEM → OrderItem (tên entity PascalCase của bộ khung). */
export function entityName(code: string): string {
  return code
    .replace(/^ENT-/, '')
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join('');
}

export function projectInput(topic: TopicFile, confirmed: Confirmed): ProjectInput {
  return {
    name: topic.name,
    description: topic.description,
    frontend: 'react',
    backend: 'nestjs',
    features: confirmed.features.slice(0, MAX_FEATURE_NAMES).map((f) => f.name),
    stylePreset: STYLE_PRESET[topic.uiStyle],
  };
}

export function answerMap(confirmed: Confirmed): Record<string, string> {
  return Object.fromEntries(confirmed.answers.map((a) => [a.id, a.answer]));
}

/**
 * Kết quả phân tích theo SRS (Spec, Mô hình nghiệp vụ, Tiêu chí chấp nhận, Kiến trúc) → RequirementAnalysis
 * mà bộ sinh khung tất định dùng. Vai trò nghiệp vụ xếp vào 4 loại bộ khung S1 hỗ trợ (GUEST, CUSTOMER, STAFF, ADMIN).
 */
export function toAnalysis(p: Proposal, c: Confirmed, spec: SpecDoc, dom: DomainModel, acc: Acceptance, arch: ArchitectureDoc): z.input<typeof RequirementAnalysis> {
  const kindOf = new Map(dom.roles.map((r) => [r.code, r.kind.toUpperCase()]));
  const roleId = (code: string) => kindOf.get(code) ?? 'CUSTOMER';
  const kinds = [...new Set(dom.roles.map((r) => r.kind.toUpperCase()))];
  const hasAuth = arch.modules.some((m) => m.id === 'auth');
  return {
    project: { slug: p.slug, type: p.systemType, summary: p.summary, goal: p.goal, outOfScope: p.roadmap.map((r) => r.name) },
    roles: kinds.map((k) => {
      const mine = dom.roles.filter((r) => r.kind.toUpperCase() === k);
      return { id: k, name: mine.map((r) => r.name).join(', '), description: mine.map((r) => r.description || r.name).join('; ') };
    }),
    requirements: spec.requirements.map((r) => {
      const scenarios = acc.scenarios.filter((s) => s.requirement === r.id);
      return {
        id: r.id,
        title: r.title,
        priority: r.priority,
        roles: [...new Set(r.roles.map(roleId))],
        description: `${r.story}. ${r.description}`,
        flow: r.flow,
        constraints: [...r.preconditions.map((x) => `Điều kiện: ${x}`), ...r.constraints, ...(r.result ? [`Kết quả: ${r.result}`] : [])],
        edgeCases: r.errors.map((e) => ({ case: e.case, result: e.message })),
        acceptance: scenarios.length ? scenarios.map((s) => `Given ${s.given} When ${s.when} Then ${s.then}`) : [r.result],
      };
    }),
    nonFunctional: spec.nonFunctional.map((n) => `${n.id} ${n.statement} (${n.metric})`),
    modules: arch.modules.map((m) => ({
      id: m.id,
      name: m.name,
      responsibility: m.name,
      requirements: [...m.requirements, ...(m.id === 'auth' && hasAuth ? ['SEC'] : [])],
      entities: m.entities.map(entityName),
      dependsOn: m.dependsOn,
      internal: false,
      transactions: [],
    })),
    clarifications: c.answers.map((a) => ({ id: a.id, question: a.question, options: a.options, default: a.suggested })),
  };
}
