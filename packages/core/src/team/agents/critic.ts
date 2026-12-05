import {
  ArchReview,
  ArchStressAi,
  CRITIC_KIND_LABEL,
  CriticAiReview,
  G1_THRESHOLD,
  QUALITY_CRITERIA,
  QualityReview,
  REVIEW_OWNERS,
  ARTIFACT_PATHS,
  type Acceptance,
  type ArchitectureDoc,
  type Confirmed,
  type CriticIssue,
  type DomainModel,
  type Extracted,
  type SpecDoc,
  type SpecRequirement,
} from '@aipco/contracts';
import { askStructured } from '../llm-task';
import { extractedData } from './analysis';
import type { AgentContext, TeamTask } from '../types';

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
export function scoreQuality(confirmed: Confirmed, spec: SpecDoc, domain: DomainModel, acc: Acceptance): Omit<QualityReview, 'ticketsOpened' | 'issues'> {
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

/** Số dòng tối đa ghi vào một phiếu (phiếu dài thì prompt sửa dài). */
const MAX_PER_TICKET = 20;
/** Số lỗ hổng tối đa giữ lại mỗi lô (nặng trước): nhiều quá thì đội Agent sửa vòng vòng (chạy thật 04/12: 17 mục cho 2 requirement). */
export const CRITIC_MAX_PER_BATCH = 10;
/** Số requirement mỗi lượt AI đọc (FR-52); đề lớn chia lô, các lô chạy song song. */
export const CRITIC_BATCH = 15;

/** Phiên bản prompt Agent Phản biện (đổi prompt thì tăng). */
export const CRITIC_PROMPTS = {
  review: 'critic-review.v3',
  stress: 'critic-stress.v1',
} as const;

type Owner = (typeof REVIEW_OWNERS)[number];
const SEVERITY_RANK = { critical: 0, major: 1, minor: 2 } as const;

const REVIEW_SYSTEM = `Bạn là Agent Phản biện trong AIPSO, đội Agent phân tích yêu cầu và dựng khung dự án web.
Bạn đóng vai khách hàng khó tính và người kiểm thử: đọc requirement do Agent khác viết và tìm lỗ hổng TRƯỚC khi thiết kế.
Điểm 29148 đã do code chấm; bạn KHÔNG chấm điểm, chỉ tìm lỗ hổng mà code không thấy, theo bảng tiêu chí.
VIỆC ĐẦU TIÊN: so mọi con số và giới hạn của cùng một đại lượng (số lượng, độ dài, thời gian, số tiền, số lần) giữa requirement (flow, constraints, errors), quy tắc BR, trường entity và kịch bản AC. Lệch nhau dù một chút là contradiction mức critical, ghi rõ hai giá trị.
- contradiction (Mâu thuẫn): hai requirement, quy tắc BR, vòng đời ST hoặc kịch bản nói ngược nhau (ví dụ R07 cho hủy đơn đã pha, ST-ORDER không có chuyển từ "Đang pha" sang "Đã hủy").
- missing (Thiếu): luồng thiếu bước, thiếu trường hợp lỗi hiển nhiên, thiếu dữ liệu để làm (trường, quyền, trạng thái), câu trả lời định hướng chưa được phản ánh.
- infeasible (Khó khả thi): đòi hỏi vượt khung web React · NestJS · PostgreSQL thông thường hoặc mâu thuẫn với yêu cầu phi chức năng.
- unclear (Khó hiểu): câu đọc được nhiều nghĩa, thiếu số đo, người làm phải hỏi lại mới code được.
Mức độ:
- critical: làm theo sẽ ra web sai hoặc không kiểm thử được (mâu thuẫn thật, thiếu dữ liệu bắt buộc). Chỉ dùng khi chắc chắn.
- major: người làm phải tự đoán một quyết định quan trọng.
- minor: nên làm rõ nhưng không chặn.
Quy tắc:
- target là ĐÚNG MỘT mã có trong dữ liệu: R.., F.., ROLE-.., ENT-.., BR-.., ST-.., AC-R..-n. Không bịa mã.
- owner là Agent sở hữu phần cần sửa: "spec" (requirement, chức năng, NFR), "domain" (vai trò, quyền, entity, BR, ST), "acceptance" (kịch bản AC, luồng màn hình).
- message nói rõ lỗ hổng bằng tiếng Việt, có trích mã liên quan; suggestion nói cách sửa cụ thể (con số, trạng thái, thông báo nguyên văn).
- KHÔNG ghi phần khung project tự sinh sẵn: mật khẩu băm, trường đăng nhập và vai trò của tài khoản, id, thời điểm tạo/sửa, phiên đăng nhập, đăng xuất, phân trang, kiểm tra kiểu dữ liệu cơ bản (để trống, sai kiểu) đã có trong khung.
- KHÔNG đề xuất chức năng mới ngoài bộ chức năng đã chốt (chucNang); thiếu chức năng thì chỉ ghi khi requirement đã chốt không làm được nếu thiếu nó.
- Mỗi lỗ hổng một mục; không lặp lỗi code đã ghi trong daGhiNhan. Không có lỗ hổng thì trả issues rỗng. Tối đa 10 mục, chỉ giữ chỗ người làm thật sự phải đoán, nặng trước.
- "phanCanDoc" là các requirement của lượt này; "tatCaRequirement" chỉ để đối chiếu mâu thuẫn chéo, chỉ ghi lỗ hổng có liên quan tới phanCanDoc.
Khi có "taiLieu" (yêu cầu trích từ tài liệu của người dùng, có dẫn nguồn), tài liệu là nguồn chuẩn:
- Requirement, entity, vai trò, quy tắc hay kịch bản trái tài liệu (khác con số, thông báo nguyên văn, vai trò, đường dẫn, trạng thái, phạm vi) là contradiction mức critical; message trích nguồn tài liệu.
- Phần requirement thêm ngoài tài liệu (vai trò, trường, trạng thái, lỗi, ràng buộc tài liệu không nói và không cần để làm) mà gây mâu thuẫn: cách sửa là BỎ phần thêm đó, không thêm quy tắc mới để vá.
- KHÔNG ghi lỗ hổng đòi chi tiết tài liệu không yêu cầu (ví dụ tài liệu chỉ có món đang bán thì không đòi xử lý size ngừng bán). Chỗ tài liệu bỏ trống mà người làm buộc phải đoán: cách sửa là một mặc định nhỏ nhất không trái tài liệu.`;

const STRESS_SYSTEM = `Bạn là Agent Phản biện trong AIPSO, kiểm sức chịu của kiến trúc trước cổng G2 (FR-55).
Cho kiến trúc đã chọn (module, entity mỗi module với các trường, phụ thuộc) và danh sách chức năng lộ trình giai đoạn sau.
Với TỪNG chức năng lộ trình, thử xếp vào kiến trúc và kết luận:
- fits: làm được trong module có sẵn, chỉ thêm API/trang, không đổi entity có sẵn.
- extend: cần thêm module hoặc bảng mới, chỉ thêm trường không bắt buộc, không đổi ranh giới module có sẵn.
- core-change: phải sửa phần lõi: đổi kiểu, nghĩa hoặc ràng buộc của trường có sẵn, thêm trường bắt buộc, tách/gộp module có sẵn, đảo chiều phụ thuộc, đổi vòng đời trạng thái.
Quy tắc:
- name chép đúng tên chức năng lộ trình. modules là mã module (có sẵn hoặc mới, kebab-case) sẽ chứa nó.
- coreChanges chỉ có khi core-change: owner "domain" nếu sửa entity, trường, vai trò, trạng thái (target là ENT-.., ROLE-.., ST-..); owner "architecture" nếu sửa ranh giới hoặc phụ thuộc module (target là mã module). change nói cụ thể phải sửa gì.
- Ưu tiên kết luận nhẹ nhất đúng sự thật; chỉ ghi core-change khi thật sự phải sửa phần có sẵn.
- note giải thích ngắn bằng tiếng Việt.`;

/** Mã chuẩn có trong dữ liệu: AI chỉ được trỏ tới các mã này. */
function knownTargets(confirmed: Confirmed, spec: SpecDoc, domain: DomainModel, acc: Acceptance): Set<string> {
  return new Set([
    ...spec.requirements.map((r) => r.id),
    ...confirmed.features.map((f) => f.id),
    ...domain.roles.map((r) => r.code),
    ...domain.entities.map((e) => e.code),
    ...domain.rules.map((r) => r.code),
    ...domain.states.map((s) => s.code),
    ...acc.scenarios.map((s) => s.id),
    ...spec.nonFunctional.map((n) => n.id),
  ]);
}

/** Chủ sở hữu theo mã: AC thuộc Tiêu chí chấp nhận, ROLE/ENT/BR/ST thuộc Mô hình nghiệp vụ; còn lại giữ như AI ghi. */
function ownerOf(target: string, fallback: Owner): Owner {
  if (target.startsWith('AC-')) return 'acceptance';
  if (/^(ROLE|ENT|BR|ST)-/.test(target)) return 'domain';
  if (/^(R|F)\d/.test(target) || target.startsWith('NFR-')) return fallback === 'acceptance' ? 'acceptance' : 'spec';
  return fallback;
}

/**
 * Lọc lỗ hổng AI ghi: bỏ mục trỏ tới mã không có (không bịa nguồn), chỉnh chủ sở hữu theo mã, bỏ trùng,
 * xếp theo mức độ rồi theo mã. Tất định với cùng đầu vào.
 */
export function cleanIssues(raw: CriticIssue[], known: Set<string>): CriticIssue[] {
  const seen = new Set<string>();
  const out: CriticIssue[] = [];
  for (const x of raw) {
    const target = x.target.trim();
    if (!known.has(target)) continue;
    const it = { ...x, target, owner: ownerOf(target, x.owner) };
    const k = `${it.target}|${it.kind}|${it.message.trim().toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.target.localeCompare(b.target, 'en'));
}

/** Dữ liệu một lượt AI đọc: phần requirement của lô và phần mô hình, kịch bản liên quan. */
function reviewBatch(batch: SpecRequirement[], all: { confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance: Acceptance; extracted?: Extracted }, noted: string[]) {
  const ids = new Set(batch.map((r) => r.id));
  const { confirmed, spec, domain, acceptance } = all;
  return {
    phanCanDoc: batch,
    tatCaRequirement: spec.requirements.map((r) => ({ id: r.id, title: r.title, roles: r.roles })),
    chucNang: confirmed.features.map((f) => ({ id: f.id, name: f.name, priority: f.priority })),
    cauTraLoiDinhHuong: confirmed.answers.map((a) => ({ question: a.question, answer: a.answer })),
    phiChucNang: spec.nonFunctional,
    vaiTro: domain.roles,
    entity: domain.entities.map((e) => ({ code: e.code, name: e.name, fields: e.fields.map((f) => `${f.name}:${f.type}${f.required ? '' : '?'}${f.rule ? ` (${f.rule})` : ''}`) })),
    quyen: domain.permissions.filter((p) => ids.has(p.requirement)),
    quyTac: domain.rules,
    vongDoi: domain.states,
    kichBan: acceptance.scenarios.filter((s) => ids.has(s.requirement)),
    daGhiNhan: noted,
    ...(all.extracted ? { taiLieu: extractedData(all.extracted) } : {}),
  };
}

/** Mở phiếu cho từng Agent sở hữu: gộp phát hiện của code (khi dưới ngưỡng) và lỗ hổng AI mức critical/major. */
function openTickets(ctx: AgentContext, r: Omit<QualityReview, 'ticketsOpened' | 'issues'>, issues: CriticIssue[]): number {
  let opened = 0;
  const below = r.score < G1_THRESHOLD;
  // Lượt duyệt lại sau khi sửa: chỉ lỗ hổng critical mới gửi phiếu; major chỉ ghi lại để đội Agent hội tụ, không sửa vòng vòng.
  const ticketed = (x: CriticIssue) => (ctx.pass > 0 ? x.severity === 'critical' : x.severity !== 'minor');
  for (const owner of REVIEW_OWNERS) {
    const codeLines = below ? r.findings.filter((f) => f.owner === owner).map((f) => f.message) : [];
    const ai = issues.filter((x) => x.owner === owner && ticketed(x));
    if (!codeLines.length && !ai.length) continue;
    const critical = below || ai.some((x) => x.severity === 'critical');
    const aiLines = ai.map((x) => `[${CRITIC_KIND_LABEL[x.kind]}, ${x.severity}] ${x.target}: ${x.message}${x.suggestion ? ` Cách sửa: ${x.suggestion}` : ''}`);
    const title = below
      ? `Điểm chất lượng ${r.score}/100 dưới ngưỡng ${G1_THRESHOLD}: ${codeLines.length + ai.length} chỗ cần sửa`
      : `Phản biện tìm ra ${ai.length} lỗ hổng cần sửa`;
    ctx.openTicket({ artifact: owner, severity: critical ? 'critical' : 'major', title, detail: [...codeLines, ...aiLines].slice(0, MAX_PER_TICKET).join('\n') });
    opened++;
  }
  return opened;
}

/**
 * Agent Phản biện trước G1: code chấm điểm 29148 (FR-51), AI đọc theo bảng tiêu chí mâu thuẫn, thiếu, khả thi, dễ hiểu
 * (FR-52) bằng prompt và model riêng (Settings của Agent Phản biện). Lỗ hổng gửi phiếu cho Agent sở hữu sửa tại nguồn;
 * Agent tổng chạy lại Phản biện sau khi sửa, tối đa 2 vòng (FR-62). Điểm cổng G1 chỉ do code chấm.
 */
export function criticTask(withDocs = false): TeamTask<QualityReview> {
  return {
    id: 'critic',
    agent: 'critic',
    step: 'analyze',
    inputs: ['confirmed', 'spec', 'domain', 'acceptance', ...(withDocs ? ['extracted'] : [])],
    output: { kind: 'review', path: ARTIFACT_PATHS.review, schema: QualityReview },
    gateId: 'G1',
    gate: (d) => (d.score >= G1_THRESHOLD ? [] : [`Điểm chất lượng requirement ${d.score} dưới ngưỡng ${G1_THRESHOLD}`]),
    run: async (ctx) => {
      const i = ctx.inputs as { confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance: Acceptance; extracted?: Extracted };
      const r = scoreQuality(i.confirmed, i.spec, i.domain, i.acceptance);
      const reqs = i.spec.requirements;
      const batches = Array.from({ length: Math.ceil(reqs.length / CRITIC_BATCH) }, (_, k) => reqs.slice(k * CRITIC_BATCH, (k + 1) * CRITIC_BATCH));
      const answers = await Promise.all(
        batches.map((b) => {
          const ids = new Set(b.map((x) => x.id));
          const noted = r.findings.filter((f) => ids.has(f.target)).map((f) => f.message);
          return askStructured(ctx, { promptVersion: CRITIC_PROMPTS.review, system: REVIEW_SYSTEM, schema: CriticAiReview, data: reviewBatch(b, i, noted) });
        }),
      );
      const known = knownTargets(i.confirmed, i.spec, i.domain, i.acceptance);
      const issues = cleanIssues(answers.flatMap((a) => cleanIssues(a.issues, known).slice(0, CRITIC_MAX_PER_BATCH)), known);
      const ticketsOpened = openTickets(ctx, r, issues);
      return { ...r, issues, ticketsOpened };
    },
  };
}

/**
 * Agent Phản biện trước G2 (FR-55): thử xếp từng chức năng lộ trình vào kiến trúc. Chỗ phải sửa lõi thuộc Mô hình nghiệp vụ
 * thì gửi phiếu cho Agent đó sửa tại nguồn (kiến trúc chạy lại theo); chỗ thuộc ranh giới module ghi lại để người dùng
 * thấy ở M3/M4 (Agent Kiến trúc bản hiện tại chấm bằng code, chưa tự sửa theo phiếu). Không có lộ trình thì không gọi AI.
 */
export function archStressTask(): TeamTask<ArchReview> {
  return {
    id: 'arch-review',
    agent: 'critic',
    step: 'design',
    inputs: ['architecture', 'domain'],
    output: { kind: 'archReview', path: ARTIFACT_PATHS.archReview, schema: ArchReview },
    run: async (ctx) => {
      const arch = ctx.inputs.architecture as ArchitectureDoc;
      const domain = ctx.inputs.domain as DomainModel;
      if (!arch.roadmap.length) return { items: [], ticketsOpened: 0 };
      const ents = new Map(domain.entities.map((e) => [e.code, e]));
      const a = await askStructured(ctx, {
        promptVersion: CRITIC_PROMPTS.stress,
        system: STRESS_SYSTEM,
        schema: ArchStressAi,
        data: {
          mauKienTruc: arch.pattern,
          module: arch.modules.map((m) => ({
            id: m.id,
            name: m.name,
            dependsOn: m.dependsOn,
            entity: m.entities.map((c) => ({ code: c, fields: (ents.get(c)?.fields ?? []).map((f) => `${f.name}:${f.type}${f.required ? '' : '?'}`) })),
          })),
          vongDoi: domain.states.map((s) => ({ code: s.code, entity: s.entity, states: s.states })),
          vaiTro: domain.roles.map((r) => ({ code: r.code, kind: r.kind })),
          loTrinh: arch.roadmap.map((r) => ({ name: r.name, choDuKien: r.plan, module: r.modules })),
        },
      });
      // Chỉ giữ chức năng có trong lộ trình; chức năng AI bỏ sót thì ghi rõ để không coi là đã kiểm.
      const byName = new Map(a.items.map((x) => [x.name.trim(), x]));
      const known = new Set([...domain.entities.map((e) => e.code), ...domain.roles.map((r) => r.code), ...domain.states.map((s) => s.code)]);
      const items = arch.roadmap.map((r) => {
        const x = byName.get(r.name.trim());
        if (!x) return { name: r.name, verdict: 'extend' as const, modules: r.modules, coreChanges: [], note: 'AI chưa trả kết luận cho chức năng này; giữ chỗ dự kiến của Agent Kiến trúc.' };
        const coreChanges = x.verdict === 'core-change' ? x.coreChanges.filter((c) => c.owner === 'architecture' || known.has(c.target)) : [];
        return { ...x, name: r.name, verdict: x.verdict === 'core-change' && !coreChanges.length ? ('extend' as const) : x.verdict, coreChanges };
      });
      const forDomain = items.flatMap((x) => x.coreChanges.filter((c) => c.owner === 'domain').map((c) => `Lộ trình "${x.name}" phải sửa lõi ở ${c.target}: ${c.change}`));
      let ticketsOpened = 0;
      if (forDomain.length) {
        ctx.openTicket({
          artifact: 'domain',
          severity: 'major',
          title: `Kiến trúc chưa chịu được ${forDomain.length} thay đổi của lộ trình; chừa sẵn trong mô hình nghiệp vụ`,
          detail: forDomain.slice(0, MAX_PER_TICKET).join('\n'),
        });
        ticketsOpened++;
      }
      return { items, ticketsOpened };
    },
  };
}
