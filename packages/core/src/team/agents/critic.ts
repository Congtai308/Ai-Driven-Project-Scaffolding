import {
  ArchReview,
  ArchStressAi,
  CRITIC_KIND_LABEL,
  CriticAiReview,
  CriticReview,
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
  type Ticket,
} from '@aipco/contracts';
import { askStructured } from '../llm-task';
import { BATCH_CONCURRENCY, mapLimit } from '../ux/limit';
import { acceptTouched, delta, domainTouched } from '../change/delta';
import { extractedData } from './analysis';
import { reqIdsIn } from './ticket-lines';
import { batchQuery, docsFor, DOC_BUDGET_CHARS, pickRelevant, RULE_BUDGET_CHARS } from './relevant';
import { findWords, multiAction } from '../../quality-words';
import type { AgentContext, TeamTask } from '../types';

type Criterion = (typeof QUALITY_CRITERIA)[number];
type Finding = QualityReview['findings'][number];

export { VAGUE_WORDS } from './vague';

/** Tỉ lệ đạt (0–100), một chữ số thập phân; không có mục nào thì 100. */
const pct = (ok: number, total: number) => (total ? Math.round((ok / total) * 1000) / 10 : 100);

/** Chấm chất lượng requirement bằng code theo 5 đặc tính 29148 (FR-51). Tất định, không gọi AI. */
export function scoreQuality(confirmed: Confirmed, spec: SpecDoc, domain: DomainModel, acc?: Acceptance): Omit<QualityReview, 'ticketsOpened' | 'issues'> {
  const findings: Finding[] = [];
  const add = (target: string, criterion: Criterion, owner: Finding['owner'], message: string) => findings.push({ target, criterion, owner, message });
  const reqs = spec.requirements;

  // Đơn nghĩa: không có từ mơ hồ. Story ("… để chọn nhanh") là lý do, không phải điều phải kiểm, nên không chấm (L-49).
  let unambOk = 0;
  for (const r of reqs) {
    const text = [r.title, r.description, ...r.preconditions, ...r.flow, r.result, ...r.constraints, ...r.errors.flatMap((e) => [e.case, e.message])].join(' \n ');
    const hits = findWords(text, 'vague');
    if (hits.length) add(r.id, 'unambiguous', 'spec', `${r.id} dùng từ mơ hồ: ${hits.join(', ')}. Thay bằng số đo hoặc hành vi cụ thể.`);
    else unambOk++;
  }

  // Đơn nhất: tên requirement chỉ một hành vi.
  let singleOk = 0;
  for (const r of reqs) {
    if (multiAction(r.title)) add(r.id, 'singular', 'spec', `${r.id} "${r.title}" gộp nhiều hành vi; tách thành nhiều requirement.`);
    else singleOk++;
  }

  // Kiểm chứng được: có kịch bản thuận, lỗi (khi có lỗi) và biên. Không bật Tiêu chí chấp nhận thì không áp dụng.
  let verOk = 0;
  if (acc) for (const r of reqs) {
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
  for (const s of acc?.scenarios ?? []) {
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
    // Không có chuyển vào mà có chuyển ra là trạng thái khởi tạo thứ hai (giao dịch vào thẳng "Cần đối soát"), không phải lỗi.
    const unreachable = m.states.slice(1).filter((s) => !m.transitions.some((t) => t.to === s || t.from === s));
    if (unreachable.length) add(m.code, 'complete', 'domain', `${m.code}: trạng thái ${unreachable.join(', ')} không có đường vào.`);
    else compOk++;
  }

  const byCriterion: Partial<Record<Criterion, number>> = {
    unambiguous: pct(unambOk, reqs.length),
    singular: pct(singleOk, reqs.length),
    ...(acc ? { verifiable: pct(verOk, reqs.length) } : {}),
    traceable: pct(traceOk, traceTotal),
    complete: pct(compOk, compTotal),
  };
  const used = QUALITY_CRITERIA.filter((c) => byCriterion[c] !== undefined);
  const score = Math.round((used.reduce((s, c) => s + byCriterion[c]!, 0) / used.length) * 10) / 10;
  return { score, byCriterion, findings };
}

/**
 * Số lỗ hổng tối đa giữ lại mỗi lô (nặng trước). Trần 5 cũ che lỗi: vòng đầu báo 5, sửa xong vòng sau lại lòi 5 lỗi khác
 * (chạy thật 23/12: 45 lỗi nặng, sửa xong còn 50 mục, 26/27 lỗi nặng ở mã mới) (L-49).
 */
export const CRITIC_MAX_PER_BATCH = 15;
/** Số vòng sửa phiếu của Phản biện: vòng 1 sửa lỗi nặng của lượt đọc đầu, vòng 2 sửa phần kiểm lại thấy còn. */
export const CRITIC_TICKET_ROUNDS = 2;
/** Phiếu của cổng G1 (điểm do code chấm) chỉ một vòng. */
export const G1_TICKET_ROUNDS = 1;
/** Số requirement mỗi lượt AI đọc (FR-52); đề lớn chia lô, các lô chạy song song. */
export const CRITIC_BATCH = 15;

/** Phiên bản prompt Agent Phản biện (đổi prompt thì tăng). */
export const CRITIC_PROMPTS = {
  review: 'critic-review.v6',
  verify: 'critic-verify.v2',
  stress: 'critic-stress.v1',
} as const;

type Owner = (typeof REVIEW_OWNERS)[number];
const SEVERITY_RANK = { critical: 0, major: 1, minor: 2 } as const;

const REVIEW_SYSTEM = `Bạn là Agent Phản biện trong AIPSO, đội Agent phân tích yêu cầu và dựng khung dự án web.
Bạn đóng vai khách hàng khó tính và người kiểm thử: đọc requirement do Agent khác viết và tìm lỗ hổng TRƯỚC khi thiết kế.
Điểm 29148 đã do code chấm; bạn KHÔNG chấm điểm, chỉ tìm LỖI NẶNG mà code không thấy, theo bảng tiêu chí.
CHỈ GHI LỖI NẶNG: làm theo sẽ ra web sai hoặc không code được. Không bắt bẻ câu chữ, không đòi thêm chi tiết, không góp ý cho hay hơn. Không có lỗi nặng thì trả issues rỗng; đó là kết quả tốt.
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
- title và impact dành cho người không rành kỹ thuật: mỗi trường một câu dưới 15 từ, không có mã, không có thuật ngữ. title nói cái gì sai; impact nói người dùng web sẽ gặp gì nếu không sửa.
- KHÔNG ghi phần khung project tự sinh sẵn: mật khẩu băm, trường đăng nhập và vai trò của tài khoản, id, thời điểm tạo/sửa, phiên đăng nhập, đăng xuất, phân trang, kiểm tra kiểu dữ liệu cơ bản (để trống, sai kiểu) đã có trong khung.
- KHÔNG đề xuất chức năng mới ngoài bộ chức năng đã chốt (chucNang); thiếu chức năng thì chỉ ghi khi requirement đã chốt không làm được nếu thiếu nó.
- Mỗi lỗ hổng một mục; không lặp lỗi code đã ghi trong daGhiNhan. Ghi HẾT lỗi nặng thấy được trong lượt này (tối đa 15 mục, nặng trước), không để dành cho lượt sau; mục major, minor chỉ ghi khi người làm thật sự không code được nếu không biết.
- "phanCanDoc" là các requirement của lượt này; "tatCaRequirement" chỉ để đối chiếu mâu thuẫn chéo, chỉ ghi lỗ hổng có liên quan tới phanCanDoc.
Khi có "taiLieu" (yêu cầu trích từ tài liệu của người dùng, có dẫn nguồn), tài liệu là nguồn chuẩn:
- Requirement, entity, vai trò, quy tắc hay kịch bản trái tài liệu (khác con số, thông báo nguyên văn, vai trò, đường dẫn, trạng thái, phạm vi) là contradiction mức critical; message trích nguồn tài liệu.
- Phần requirement thêm ngoài tài liệu (vai trò, trường, trạng thái, lỗi, ràng buộc tài liệu không nói và không cần để làm) mà gây mâu thuẫn: cách sửa là BỎ phần thêm đó, không thêm quy tắc mới để vá.
- KHÔNG ghi lỗ hổng đòi chi tiết tài liệu không yêu cầu (ví dụ tài liệu chỉ có món đang bán thì không đòi xử lý size ngừng bán). Chỗ tài liệu bỏ trống mà người làm buộc phải đoán: cách sửa là một mặc định nhỏ nhất không trái tài liệu.`;

/** Lượt kiểm lại sau khi sửa: chỉ xác nhận lỗi cũ và bắt mâu thuẫn do bản sửa gây ra, để số lỗi giảm dần (L-49). */
const VERIFY_SYSTEM = `${REVIEW_SYSTEM}

ĐÂY LÀ LƯỢT KIỂM LẠI sau khi các Agent đã sửa:
- "loiDaBao" là lỗi của lượt trước. Lỗi nào đã hết thì bỏ; lỗi nào CÒN thì ghi lại đúng target, kind, severity cũ và nói phần còn sai.
- Lỗi mới chỉ ghi khi là critical và chắc chắn (thường do bản sửa vừa rồi tạo ra). KHÔNG ghi thêm mục major, minor mới.
- Mọi lỗi đã hết thì trả issues rỗng.`;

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
function knownTargets(confirmed: Confirmed, spec: SpecDoc, domain: DomainModel, acc?: Acceptance): Set<string> {
  return new Set([
    ...spec.requirements.map((r) => r.id),
    ...confirmed.features.map((f) => f.id),
    ...domain.roles.map((r) => r.code),
    ...domain.entities.map((e) => e.code),
    ...domain.rules.map((r) => r.code),
    ...domain.states.map((s) => s.code),
    ...(acc?.scenarios ?? []).map((s) => s.id),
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
  return dropRepeats(out.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.target.localeCompare(b.target, 'en')));
}

const wordsOf = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}/-]{2,}/gu) ?? []);

/** Hai lô cùng báo một lỗi của một quy tắc chung (BR-56) bằng câu chữ hơi khác: giữ mục nặng hơn, đã xếp trước. */
function dropRepeats(sorted: CriticIssue[]): CriticIssue[] {
  const kept: { x: CriticIssue; w: Set<string> }[] = [];
  for (const x of sorted) {
    const w = wordsOf(x.message);
    const same = kept.some((k) => {
      if (k.x.target !== x.target || k.x.kind !== x.kind) return false;
      const both = [...w].filter((a) => k.w.has(a)).length;
      return both / Math.max(1, Math.min(w.size, k.w.size)) >= 0.5;
    });
    if (!same) kept.push({ x, w });
  }
  return kept.map((k) => k.x);
}

/** Lô ít requirement (kiểm lại vài mục) thì cần ít tài liệu hơn: một phần tư cố định, còn lại theo số requirement. */
const batchBudget = (full: number, n: number) => Math.round(full * (0.25 + 0.75 * Math.min(1, n / CRITIC_BATCH)));

/** Dữ liệu một lượt AI đọc: phần requirement của lô và phần mô hình, kịch bản liên quan. */
function reviewBatch(batch: SpecRequirement[], all: { confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance?: Acceptance; extracted?: Extracted }, noted: string[]) {
  const ids = new Set(batch.map((r) => r.id));
  const { confirmed, spec, domain, acceptance } = all;
  const fids = new Set(batch.map((r) => r.featureId));
  const own = domain.rules.filter((b) => b.requirements.some((r) => ids.has(r)));
  const query = batchQuery(confirmed.features.filter((f) => fids.has(f.id)), batch, own.map((b) => b.statement));
  const rules = pickRelevant(domain.rules.map((b) => ({ item: b, text: b.statement, size: JSON.stringify(b).length })), query, (p) => own.includes(p.item), batchBudget(RULE_BUDGET_CHARS, batch.length));
  return {
    phanCanDoc: batch,
    tatCaRequirement: spec.requirements.map((r) => ({ id: r.id, title: r.title, roles: r.roles })),
    chucNang: confirmed.features.map((f) => ({ id: f.id, name: f.name, priority: f.priority })),
    cauTraLoiDinhHuong: confirmed.answers.map((a) => ({ question: a.question, answer: a.answer })),
    phiChucNang: spec.nonFunctional,
    vaiTro: domain.roles,
    entity: domain.entities.map((e) => ({ code: e.code, name: e.name, fields: e.fields.map((f) => `${f.name}:${f.type}${f.required ? '' : '?'}${f.rule ? ` (${f.rule})` : ''}`) })),
    quyen: domain.permissions.filter((p) => ids.has(p.requirement)),
    quyTac: rules,
    vongDoi: domain.states,
    kichBan: (acceptance?.scenarios ?? []).filter((s) => ids.has(s.requirement)),
    daGhiNhan: noted,
    ...(all.extracted ? { taiLieu: extractedData(docsFor(all.extracted, query, batchBudget(DOC_BUDGET_CHARS, batch.length))) } : {}),
  };
}

/** Một dòng phiếu của một lỗ hổng: một dòng duy nhất, mã đứng đầu để Agent sở hữu tách đúng lô. */
const issueLine = (x: CriticIssue) => `[${CRITIC_KIND_LABEL[x.kind]}, ${x.severity}] ${x.target}: ${x.message}${x.suggestion ? ` Cách sửa: ${x.suggestion}` : ''}`.replace(/\s*\n\s*/g, ' ');

/** Một phiếu critical cho mỗi Agent sở hữu có dòng cần sửa. */
function ticketPerOwner(ctx: AgentContext, lines: { owner: Owner; text: string }[], title: (n: number) => string, maxRounds: number): number {
  let opened = 0;
  for (const owner of REVIEW_OWNERS) {
    const mine = lines.filter((x) => x.owner === owner).map((x) => x.text);
    if (!mine.length) continue;
    ctx.openTicket({ artifact: owner, severity: 'critical', title: title(mine.length), detail: mine.join('\n'), maxRounds });
    opened++;
  }
  return opened;
}

/**
 * Cổng G1 (FR-51): code chấm chất lượng requirement theo 29148, luôn chạy, không gọi AI. Dưới ngưỡng thì gửi một phiếu
 * critical (1 vòng) cho mỗi Agent sở hữu kèm phát hiện của Agent đó; Agent tổng chờ sửa rồi chấm lại, không tự chấm lại.
 * Không bật Tiêu chí chấp nhận thì tiêu chí "kiểm chứng được" không áp dụng.
 */
export function qualityTask(): TeamTask<QualityReview> {
  return {
    id: 'quality',
    agent: 'orchestrator',
    step: 'analyze',
    inputs: ['confirmed', 'spec', 'domain'],
    optionalInputs: ['acceptance'],
    output: { kind: 'review', path: ARTIFACT_PATHS.review, schema: QualityReview },
    gateId: 'G1',
    gate: (d) => (d.score >= G1_THRESHOLD ? [] : [`Điểm chất lượng requirement ${d.score} dưới ngưỡng ${G1_THRESHOLD}`]),
    run: async (ctx) => {
      const i = ctx.inputs as { confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance?: Acceptance };
      const r = scoreQuality(i.confirmed, i.spec, i.domain, i.acceptance);
      const ticketsOpened = r.score < G1_THRESHOLD
        ? ticketPerOwner(ctx, r.findings.map((f) => ({ owner: f.owner, text: f.message })), (n) => `Điểm chất lượng ${r.score}/100 dưới ngưỡng ${G1_THRESHOLD}: ${n} chỗ cần sửa`, G1_TICKET_ROUNDS)
        : 0;
      return { ...r, issues: [], ticketsOpened };
    },
  };
}

type CriticInputs = { confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; review: QualityReview; acceptance?: Acceptance; extracted?: Extracted };

/** Requirement mà một lỗ hổng thuộc về (để biết lô nào phải kiểm lại nó). */
function reqOfIssue(x: CriticIssue, spec: SpecDoc, domain: DomainModel): string | null {
  const has = (id?: string) => (id && spec.requirements.some((r) => r.id === id) ? id : null);
  return has(reqIdsIn(x.target)[0])
    ?? has(spec.requirements.find((r) => r.featureId === x.target)?.id)
    ?? has(domain.rules.find((r) => r.code === x.target)?.requirements[0])
    ?? has(reqIdsIn(x.message).find((id) => has(id)))
    ?? null;
}

/**
 * Phạm vi kiểm lại: requirement vừa đổi (kể cả đổi qua quy tắc, vòng đời, kịch bản) và nơi còn lỗi nặng cũ. null: không có
 * bản trước hoặc không biết phần nào đổi, phải đọc lại hết.
 */
function verifyScope(ctx: AgentContext, i: CriticInputs): { prev: CriticReview; ids: Set<string> } | null {
  const p = ctx.previous;
  const spec = p?.inputs.spec as SpecDoc | undefined;
  const domain = p?.inputs.domain as DomainModel | undefined;
  const acc = p?.inputs.acceptance as Acceptance | undefined;
  if (!p || !spec || !domain || !!acc !== !!i.acceptance || p.changed.some((k) => !['spec', 'domain', 'acceptance', 'review', '@version'].includes(k))) return null;
  const prev = p.data as CriticReview;
  const heavy = prev.issues.filter((x) => x.severity === 'critical').map((x) => reqOfIssue(x, i.spec, i.domain));
  const ids = new Set([...delta(spec, i.spec).touched, ...domainTouched(domain, i.domain), ...(acc && i.acceptance ? acceptTouched(acc, i.acceptance) : []), ...heavy].filter((x): x is string => !!x));
  return { prev, ids };
}

/**
 * Agent Phản biện (tick thêm, FR-52): AI đọc requirement theo bảng tiêu chí, chỉ bắt lỗi nặng. Lượt đầu đọc hết; lỗ hổng
 * critical gửi phiếu cho Agent sở hữu sửa tại nguồn, major và minor ghi lại. Sau khi sửa chỉ kiểm lại phần vừa đổi và lỗi
 * cũ; còn lỗi nặng thì gửi thêm một vòng phiếu, hết 2 vòng thì ghi lại cho người dùng quyết (L-49).
 */
export function criticTask(withDocs = false): TeamTask<CriticReview> {
  return {
    id: 'critic',
    agent: 'critic',
    step: 'analyze',
    version: CRITIC_PROMPTS.review,
    inputs: ['confirmed', 'spec', 'domain', 'review'],
    optionalInputs: ['acceptance', ...(withDocs ? ['extracted'] : [])],
    output: { kind: 'criticReview', path: ARTIFACT_PATHS.criticReview, schema: CriticReview },
    run: async (ctx) => {
      const i = ctx.inputs as CriticInputs;
      const known = knownTargets(i.confirmed, i.spec, i.domain, i.acceptance);
      const scope = verifyScope(ctx, i);
      const reqs = scope ? i.spec.requirements.filter((r) => scope.ids.has(r.id)) : i.spec.requirements;
      const old = (scope?.prev.issues ?? []).filter((x) => known.has(x.target)).map((x) => ({ x, req: reqOfIssue(x, i.spec, i.domain) }));
      // Lỗ hổng ở phần không đổi vẫn còn nguyên: giữ lại, không tốn lượt đọc.
      const keep = old.filter((o) => !o.req || !scope!.ids.has(o.req)).map((o) => o.x);
      if (scope) ctx.progress(`kiểm lại ${reqs.length}/${i.spec.requirements.length} requirement vừa sửa`);
      const batches = Array.from({ length: Math.ceil(reqs.length / CRITIC_BATCH) }, (_, k) => reqs.slice(k * CRITIC_BATCH, (k + 1) * CRITIC_BATCH));
      // Chạm hạn mức: chờ lô đang chạy xong (kết quả vào cache) rồi mới báo, không bắn thêm lô (L-56).
      const perBatch = await mapLimit(batches, BATCH_CONCURRENCY, async (b) => {
        const ids = new Set(b.map((x) => x.id));
        const noted = i.review.findings.filter((f) => ids.has(f.target)).map((f) => f.message);
        const loiDaBao = old.filter((o) => o.req && ids.has(o.req)).map((o) => issueLine(o.x));
        const a = await askStructured(ctx, {
          promptVersion: scope ? CRITIC_PROMPTS.verify : CRITIC_PROMPTS.review,
          system: scope ? VERIFY_SYSTEM : REVIEW_SYSTEM,
          schema: CriticAiReview,
          data: { ...reviewBatch(b, i, noted), ...(scope ? { loiDaBao } : {}) },
          independent: true,
        });
        return cleanIssues(a.issues, known).slice(0, CRITIC_MAX_PER_BATCH);
      });
      const issues = cleanIssues([...keep, ...perBatch.flat()], known);
      // Lượt trước đã khép (không còn phiếu) mà phần phân tích lại đổi: người dùng vừa cho sửa, nên còn một vòng nữa.
      // Dữ liệu cũ không ghi số vòng: coi như đã hết vòng, chỉ ghi lại.
      const reopened = !!scope && !scope.prev.ticketsOpened && ctx.previous!.changed.some((k) => k !== '@version' && k !== 'review');
      const used = reopened ? CRITIC_TICKET_ROUNDS - 1 : scope ? (scope.prev.round ?? CRITIC_TICKET_ROUNDS) : ctx.pass > 0 ? CRITIC_TICKET_ROUNDS : 0;
      const ticketsOpened = used >= CRITIC_TICKET_ROUNDS || ctx.onlyPicked ? 0 : ticketPerOwner(
        ctx,
        issues.filter((x) => x.severity === 'critical').map((x) => ({ owner: x.owner, text: issueLine(x) })),
        (n) => `Phản biện tìm ra ${n} lỗi nặng cần sửa`,
        CRITIC_TICKET_ROUNDS,
      );
      const round = ticketsOpened ? used + 1 : used;
      return { issues, ticketsOpened, ...(round ? { round } : {}) };
    },
  };
}

/**
 * Phiếu người dùng tự mở khi bấm "Sửa lỗ hổng" (L-49): mọi lỗ hổng còn lại, mỗi Agent sở hữu một phiếu. byUser nên luôn được
 * sửa dù Phản biện đã hết vòng.
 */
export function ticketsFromReview(r: CriticReview, existing: string[], now: string): Ticket[] {
  let n = Math.max(0, ...existing.map((id) => Number(id.slice(2)) || 0));
  const toAgent = { spec: 'spec', domain: 'domain', acceptance: 'accept' } as const;
  return REVIEW_OWNERS.flatMap((owner): Ticket[] => {
    const mine = r.issues.filter((x) => x.owner === owner);
    if (!mine.length) return [];
    return [{
      id: `T-${String(++n).padStart(3, '0')}`, scope: 'agent', fromAgent: 'critic', toAgent: toAgent[owner], fromModule: null, toModule: null,
      artifact: owner, severity: 'critical', title: `Người dùng yêu cầu sửa ${mine.length} lỗ hổng`, detail: mine.map(issueLine).join('\n'),
      status: 'open', round: 0, createdAt: now, closedAt: null, byUser: true,
    }];
  });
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
    version: CRITIC_PROMPTS.stress,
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
      // Chỉ ghi vào báo cáo (M4, BAO-CAO-KHUNG.md), không gửi phiếu: phiếu ở bước này kéo cả phân tích và UX chạy lại (chạy thật 05/12).
      const ticketsOpened = 0;
      return { items, ticketsOpened };
    },
  };
}
