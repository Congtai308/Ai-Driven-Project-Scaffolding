import {
  G1_THRESHOLD,
  QUALITY_CRITERIA,
  QualityReview,
  ARTIFACT_PATHS,
  type Acceptance,
  type Confirmed,
  type DomainModel,
  type SpecDoc,
} from '@aipco/contracts';
import type { TeamTask } from '../types';

type Criterion = (typeof QUALITY_CRITERIA)[number];
type Finding = QualityReview['findings'][number];

/**
 * Từ mơ hồ tiếng Việt (đơn nghĩa, ISO/IEC/IEEE 29148). Bản POC; danh sách đầy đủ và thang điểm
 * đối chiếu với người chấm trên mẫu khoảng 30 requirement do người làm Agent Phản biện bổ sung.
 */
export const VAGUE_WORDS = [
  'nhanh', 'nhanh chóng', 'dễ dùng', 'dễ sử dụng', 'thân thiện', 'phù hợp', 'hợp lý', 'tối ưu', 'hiệu quả', 'linh hoạt',
  'đẹp', 'đơn giản', 'v.v', 'nếu cần', 'một số', 'khoảng', 'tương đối', 'mạnh mẽ', 'hiện đại', 'tiện lợi',
  // Validator bộ khung (cổng G3) cũng cấm các từ này trong tài liệu sinh ra: bắt sớm ở G1, gửi đúng Spec sửa.
  'tùy chọn', 'TBD', 'TODO',
] as const;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const VAGUE_RE = VAGUE_WORDS.map((w) => ({ w, re: new RegExp(`(^|[^\\p{L}])${esc(w)}(?=$|[^\\p{L}])`, 'iu') }));

/** Tỉ lệ đạt (0–100), một chữ số thập phân; không có mục nào thì 100. */
const pct = (ok: number, total: number) => (total ? Math.round((ok / total) * 1000) / 10 : 100);

/** Chấm chất lượng requirement bằng code theo 5 đặc tính 29148 (FR-51). Tất định, không gọi AI. */
export function scoreQuality(confirmed: Confirmed, spec: SpecDoc, domain: DomainModel, acc: Acceptance): Omit<QualityReview, 'ticketsOpened'> {
  const findings: Finding[] = [];
  const add = (target: string, criterion: Criterion, owner: Finding['owner'], message: string) => findings.push({ target, criterion, owner, message });
  const reqs = spec.requirements;

  // Đơn nghĩa: không có từ mơ hồ.
  let unambOk = 0;
  for (const r of reqs) {
    const text = [r.title, r.story, r.description, ...r.preconditions, ...r.flow, r.result, ...r.constraints, ...r.errors.flatMap((e) => [e.case, e.message])].join(' \n ');
    const hits = VAGUE_RE.filter((v) => v.re.test(text)).map((v) => v.w);
    if (hits.length) add(r.id, 'unambiguous', 'spec', `${r.id} dùng từ mơ hồ: ${hits.join(', ')}. Thay bằng số đo hoặc hành vi cụ thể.`);
    else unambOk++;
  }

  // Đơn nhất: tên requirement chỉ một hành vi.
  let singleOk = 0;
  for (const r of reqs) {
    if (/\s(và|hoặc)\s|[,;/]/u.test(r.title)) add(r.id, 'singular', 'spec', `${r.id} "${r.title}" gộp nhiều hành vi; tách thành nhiều requirement.`);
    else singleOk++;
  }

  // Kiểm chứng được: có kịch bản thuận, lỗi (khi có lỗi) và biên.
  let verOk = 0;
  for (const r of reqs) {
    const kinds = new Set(acc.scenarios.filter((s) => s.requirement === r.id).map((s) => s.kind));
    const need: Acceptance['scenarios'][number]['kind'][] = ['happy', ...(r.errors.length ? (['error'] as const) : []), 'edge'];
    const miss = need.filter((k) => !kinds.has(k));
    if (miss.length) add(r.id, 'verifiable', 'acceptance', `${r.id} thiếu kịch bản Given/When/Then: ${miss.join(', ')}.`);
    else verOk++;
  }

  // Truy vết được: chức năng ↔ requirement, vai trò có trong mô hình, kịch bản trỏ đúng requirement.
  const featureIds = new Set(confirmed.features.map((f) => f.id));
  const roleCodes = new Set(domain.roles.map((r) => r.code));
  const reqIds = new Set(reqs.map((r) => r.id));
  let traceOk = 0;
  let traceTotal = 0;
  for (const r of reqs) {
    traceTotal++;
    const bad = [!featureIds.has(r.featureId) ? `chức năng ${r.featureId} không có` : '', ...r.roles.filter((c) => !roleCodes.has(c)).map((c) => `vai trò ${c} không có trong mô hình nghiệp vụ`)].filter(Boolean);
    if (bad.length) add(r.id, 'traceable', 'spec', `${r.id}: ${bad.join('; ')}.`);
    else traceOk++;
  }
  for (const f of confirmed.features) {
    traceTotal++;
    if (reqs.some((r) => r.featureId === f.id)) traceOk++;
    else add(f.id, 'traceable', 'spec', `Chức năng ${f.id} "${f.name}" chưa có requirement nào.`);
  }
  for (const s of acc.scenarios) {
    traceTotal++;
    if (reqIds.has(s.requirement)) traceOk++;
    else add(s.id, 'traceable', 'acceptance', `Kịch bản ${s.id} trỏ tới ${s.requirement} không có.`);
  }

  // Đầy đủ: requirement nào cũng có vai trò được phép; trạng thái nào cũng có đường vào.
  let compOk = 0;
  let compTotal = 0;
  for (const r of reqs) {
    compTotal++;
    if (domain.permissions.some((p) => p.requirement === r.id)) compOk++;
    else add(r.id, 'complete', 'domain', `${r.id} chưa có vai trò nào được phép trong ma trận quyền.`);
  }
  for (const m of domain.states) {
    compTotal++;
    const unreachable = m.states.slice(1).filter((s) => !m.transitions.some((t) => t.to === s));
    if (unreachable.length) add(m.code, 'complete', 'domain', `${m.code}: trạng thái ${unreachable.join(', ')} không có đường vào.`);
    else compOk++;
  }

  const byCriterion: Record<Criterion, number> = {
    unambiguous: pct(unambOk, reqs.length),
    singular: pct(singleOk, reqs.length),
    verifiable: pct(verOk, reqs.length),
    traceable: pct(traceOk, traceTotal),
    complete: pct(compOk, compTotal),
  };
  const score = Math.round((QUALITY_CRITERIA.reduce((s, c) => s + byCriterion[c], 0) / QUALITY_CRITERIA.length) * 10) / 10;
  return { score, byCriterion, findings };
}

/** Số phát hiện tối đa ghi vào một phiếu (phiếu dài thì prompt sửa dài). */
const MAX_PER_TICKET = 20;

/**
 * Agent Phản biện (bản POC): chấm bằng code; dưới ngưỡng G1 thì gửi phiếu nghiêm trọng cho Agent sở hữu sửa tại nguồn.
 * Phần đọc requirement bằng AI theo bảng tiêu chí (FR-52) và kiểm sức chịu kiến trúc (FR-55) do người làm Agent Phản biện bổ sung.
 */
export function criticTask(): TeamTask<QualityReview> {
  return {
    id: 'critic',
    agent: 'critic',
    step: 'analyze',
    inputs: ['confirmed', 'spec', 'domain', 'acceptance'],
    output: { kind: 'review', path: ARTIFACT_PATHS.review, schema: QualityReview },
    gateId: 'G1',
    gate: (d) => (d.score >= G1_THRESHOLD ? [] : [`Điểm chất lượng requirement ${d.score} dưới ngưỡng ${G1_THRESHOLD}`]),
    run: async (ctx) => {
      const i = ctx.inputs as { confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance: Acceptance };
      const r = scoreQuality(i.confirmed, i.spec, i.domain, i.acceptance);
      let ticketsOpened = 0;
      if (r.score < G1_THRESHOLD) {
        for (const owner of ['spec', 'domain', 'acceptance'] as const) {
          const mine = r.findings.filter((f) => f.owner === owner);
          if (!mine.length) continue;
          ctx.openTicket({
            artifact: owner,
            severity: 'critical',
            title: `Điểm chất lượng ${r.score}/100 dưới ngưỡng ${G1_THRESHOLD}: ${mine.length} chỗ cần sửa`,
            detail: mine.slice(0, MAX_PER_TICKET).map((f) => f.message).join('\n'),
          });
          ticketsOpened++;
        }
      }
      return { ...r, ticketsOpened };
    },
  };
}
