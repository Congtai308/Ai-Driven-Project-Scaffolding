import {
  ARTIFACT_PATHS,
  Confirmed,
  DomainModel,
  EXTRACT_FLAG_LABEL,
  Proposal,
  FollowUps,
  type Coverage,
  AGENT_DECIDES,
  type Question,
  type Extracted,
  SpecDoc,
  SpecRequirement,
  type AgentChoice,
  type KnowledgeSystem,
  type Answers,
  type FeatureList,
  type TopicFile,
  type AppliedChange,
  type TestLevel,
  type SrsColors,
  type SrsDesign,
} from '@aipco/contracts';
import { sha256, stableJson } from '../../util';
import { AMBIGUOUS } from '../../validate';
import { feedbackLines, lineTarget, reqIdsIn } from './ticket-lines';
import { delta } from '../change/delta';
import { batchQuery, docsFor, pickRelevant, RULE_BUDGET_CHARS } from './relevant';
import { askStructured, llmTask } from '../llm-task';
import { askSplit } from '../split';
import { mapLimit } from '../ux/limit';
import { domainByModule, DOMAIN_MODULES } from './domain-batch';
import { ADVANCED_RULES, BASIC_RULES, coverageTask, frGate, mergeSplitFr, shapeProposal, type AskLevel } from './asklevel';
import type { IndexDecl } from '../design/indexes';
import type { Source } from '../sources';
import { VAGUE_WORDS } from './vague';
import { AiUnavailableError, AwaitUserError, OutputTruncatedError, RateLimitError, type AgentContext, type TeamTask } from '../types';
import { z } from 'zod';

/** Đầu vào người dùng của một lần chạy, extension đọc từ .aipso/input/ trước khi chạy. */
export interface TeamInput {
  projectId: string;
  topic: TopicFile;
  /** Tài liệu yêu cầu đã chuyển sang văn bản có vị trí (Word, PDF, Markdown); không đọc được thì có `problem`. */
  docs: Source[];
  /**
   * Kết quả trích xuất lần trước, còn dùng được vì tài liệu không sửa sau đó (extension quyết định). Có thì không trích
   * lại: nâng cấp cách đọc tài liệu hay prompt Trích xuất không làm Spec, Thiết kế, Dựng khung chạy lại (L-14).
   */
  keepExtracted?: Extracted | null;
  /** Bộ chức năng người dùng sửa ở M2. */
  features: FeatureList | null;
  answers: Answers | null;
  runMode: 'auto' | 'review';
  /** Tên thư mục dự án (không gồm đường dẫn): trùng tên dự án thì khung ghi thẳng vào thư mục dự án. */
  dirName?: string;
  /** Hướng giao diện người dùng chọn ở M11 (input/ui-choice.json). */
  uiChoice?: string | null;
  /** Mục Giao diện đọc từ tài liệu (chỉ khi chọn "Theo giao diện trong SRS") và màu đổi ở M11 (S2-134). */
  srsDesign?: SrsDesign | null;
  uiColors?: Partial<SrsColors>;
  /** Chỉ mục CSDL khai trong tài liệu (S2-142); không khai thì không có khóa này. */
  srsIndexes?: IndexDecl[];
  /** Mockup mẫu người dùng đưa ở M1 (S2-139). */
  mockup?: { dir: string; entry: string };
  /** Mẫu kiến trúc người dùng chọn ở M3 (null: dùng mẫu code chấm cao nhất). */
  archChoice?: string | null;
  /** Yêu cầu sửa giao diện bằng lời ở M11 (input/ui-requests.jsonl), là dữ liệu. */
  uiRequests?: string[];
  /** Agent tick thêm ở M1; không có thì bật cả ba. */
  /** Agent tick thêm ở M1; thiếu trường (dự án cũ, test) thì theo mặc định của AgentChoice. */
  agents?: Partial<AgentChoice>;
  /** Bản chép loại hệ thống trong bộ tri thức lúc tạo dự án (.aipso/input/knowledge.json); dự án cũ không có. */
  knowledge?: KnowledgeSystem | null;
  /** Mức hỏi của Spec ở M1 (S2-26); không có = Cơ bản. */
  askLevel?: AskLevel;
  /** Mức test ở M1 (S2-109); không có = đủ cả ba. */
  testLevels?: TestLevel[];
  /** Công tắc test nghiệm thu (S2-136): false = không sinh, không chạy. Không có (dự án cũ) = có build thì tự bật. */
  acceptance?: boolean;
  /** Trang người dùng bấm "Vẽ thêm" ở M11 (input/ui-extra-pages.json, route); không có thì chỉ vẽ trang đại diện. */
  uiExtraPages?: string[];
  /** Yêu cầu bổ sung đã áp (input/changes.json, S2-75); dự án chưa có CR thì không có hoặc rỗng. */
  changes?: AppliedChange[];
}

/**
 * Thêm danh sách CR vào userInput/dữ liệu chỉ khi có CR: dự án chưa có CR giữ nguyên mã băm của mọi việc (L-15), sau một
 * CR thì luồng chính thấy đúng mã băm kế hoạch CR đã ghi và bỏ qua hết (S2-75).
 */
export function withChanges<T extends object>(base: T, changes?: readonly AppliedChange[]): T & { changes?: AppliedChange[] } {
  return changes?.length ? { ...base, changes: [...changes] } : base;
}

/** Dữ liệu gửi AI: các yêu cầu bổ sung đã áp (ưu tiên hơn đề gốc), chỉ khi có. */
export function changeData(input: Pick<TeamInput, 'changes'>): { yeuCauBoSung?: string[] } {
  return input.changes?.length ? { yeuCauBoSung: input.changes.map((c) => c.text) } : {};
}

/** Phiên bản prompt các Agent phân tích (đổi prompt thì tăng). */
export const ANALYSIS_PROMPTS = {
  propose: 'spec-propose.v5',
  clarify: 'spec-clarify.v2',
  coverage: 'spec-coverage.v1',
  spec: 'spec-requirements.v4',
  domain: 'domain.v3',
  /** Bằng ACCEPT_PROMPTS.batch (agents/accept.ts); giữ ở đây cho chỗ dùng cũ. */
  accept: 'acceptance.v5',
  /** Biến thể khi dự án có bộ tri thức đầy đủ (M10): thêm KB_RULES; dự án cũ giữ phiên bản cũ, không phải chạy lại. */
  proposeKb: 'spec-propose.v5+kb1',
  specKb: 'spec-requirements.v4+kb1',
  /** Spec chia lô khi đề lớn (S2-79). */
  specBatch: 'spec-batch.v1',
} as const;

/** Bộ tri thức (M10): chức năng bắt buộc, vai trò, yêu cầu phi chức năng mặc định là nền để không bỏ sót. */
const KB_RULES = `KHI CÓ BỘ TRI THỨC (dữ liệu "boTriThuc" gồm chucNangBatBuoc, vaiTroThuongGap, phiChucNangMacDinh):
- features phải phủ MỌI chức năng trong chucNangBatBuoc hợp với đề tài (giữ tên gần nguyên văn); chức năng nào không hợp đề tài thì bỏ và hỏi lại trong questions.
- Vai trò lấy từ vaiTroThuongGap trước, chỉ thêm vai trò khác khi đề tài cần.
- nonFunctional bắt đầu từ phiChucNangMacDinh (giữ nguyên số đo), rồi mới bổ sung.`;

export const COMMON = `Bạn là một Agent trong AIPSO, đội Agent phân tích yêu cầu phần mềm và dựng khung dự án web.
- Stack cố định: React, NestJS, Prisma, PostgreSQL, Docker. Không đề xuất hay hỏi về công nghệ.
- Viết tiếng Việt, ngắn gọn, cụ thể. Mã kỹ thuật (module, tên trường) bằng tiếng Anh.
- Không dùng từ mơ hồ (nhanh, dễ dùng, thân thiện, phù hợp, hợp lý, tối ưu, hiệu quả, linh hoạt, đẹp, đơn giản, một số, khoảng, v.v., nếu cần): thay bằng số đo hoặc hành vi kiểm chứng được.
- Tuyệt đối không viết các chữ "tùy chọn", "nếu cần", "TBD", "TODO", "v.v." ở bất kỳ đâu, kể cả câu hỏi và đáp án (Validator chặn): phần chọn thêm thì viết "lựa chọn thêm" hoặc nêu cụ thể.`;

/**
 * Tài liệu yêu cầu (SRS) là nguồn chuẩn: các Agent chỉ được bổ sung theo hướng lấp chỗ trống, không trái tài liệu.
 * Chạy thật 05/12 (SRS Cà Phê Mộc): câu hỏi đưa ra "size ngừng bán", Mô hình nghiệp vụ thêm "khách có tài khoản"
 * trái tài liệu, Phản biện bắt mâu thuẫn mãi, đội Agent sửa 6 vòng.
 */
const DOC_RULES = `KHI CÓ TÀI LIỆU YÊU CẦU (dữ liệu "taiLieu", mỗi mục có nguồn): tài liệu là nguồn chuẩn, thứ tự ưu tiên: tài liệu > câu trả lời định hướng > mặc định tự chọn.
- Giữ nguyên mọi con số, giới hạn, thông báo nguyên văn, vai trò, đường dẫn, trạng thái, quy tắc, trường dữ liệu và phạm vi của tài liệu.
- Không thêm vai trò, thực thể, trường, trạng thái, chức năng, trường hợp lỗi hay ràng buộc mà tài liệu không nói, trừ khi thiếu thì không code được; khi đó thêm mặc định nhỏ nhất, ghi "Mặc định: …", không trái câu nào của tài liệu.
- Phần tài liệu ghi là không bao gồm hoặc giai đoạn sau thì không đưa vào phạm vi.
- Câu trả lời định hướng chỉ lấp chỗ tài liệu bỏ trống; câu trả lời nào trái tài liệu thì theo tài liệu.`;

/**
 * Chuỗi nào chứa chữ Validator bộ khung cấm (tùy chọn, nếu cần, TBD, TODO, v.v.), kèm đường dẫn trong dữ liệu.
 * Dùng làm cổng ngay sau Agent viết ra, để sửa tại nguồn thay vì trượt ở G3.
 */
export function bannedIn(data: unknown, path = ''): string[] {
  if (typeof data === 'string') return AMBIGUOUS.test(data) ? [`${path}: "${data.slice(0, 80)}"`] : [];
  if (Array.isArray(data)) return data.flatMap((v, i) => bannedIn(v, path ? `${path}.${i}` : String(i)));
  if (data && typeof data === 'object') return Object.entries(data).flatMap(([k, v]) => bannedIn(v, path ? `${path}.${k}` : k));
  return [];
}
export const bannedGate = (d: unknown) => bannedIn(d).slice(0, 20).map((x) => `Chữ bị cấm (tùy chọn, nếu cần, TBD, TODO, v.v.) ở ${x}: viết lại cụ thể`);

/** Đầu vào "Từ tài liệu yêu cầu": Spec Agent đọc yêu cầu Agent Trích xuất đã trích (có dẫn nguồn), không đọc toàn văn. */
export const fromDocs = (input: TeamInput) => input.topic.source.kind === 'docs';

/** Yêu cầu đã trích, dạng gọn để đưa vào prompt (mã X, nguồn "file vị trí", cờ mơ hồ/mâu thuẫn). */
export function extractedData(x: Extracted & { ghiChu?: string }) {
  return {
    ...(x.ghiChu ? { ghiChu: x.ghiChu } : {}),
    yeuCau: x.items.map((i) => ({
      ma: i.id,
      vaiTro: i.role,
      viec: i.action,
      ...(i.data.length ? { duLieu: i.data } : {}),
      ...(i.constraints.length ? { rangBuoc: i.constraints } : {}),
      nguon: `${i.source.file} ${i.source.loc}`,
      ...(i.flags.length ? { danhDau: i.flags.map((f) => EXTRACT_FLAG_LABEL[f]), ghiChu: i.note } : {}),
    })),
    ...(x.conflicts.length ? { mauThuan: x.conflicts } : {}),
  };
}

/** Phần đề tài mà Agent đọc (L-01: khai userInput để sửa đề tài thì chạy lại). */
export const topicKey = (t: TeamInput['topic']) => ({ name: t.name, description: t.description, source: t.source });

/** Bộ tri thức đầy đủ của dự án (chỉ khi bắt đầu từ bộ tri thức và có bản chép). */
const kbOf = (input: TeamInput) => (input.topic.source.kind === 'knowledge' ? (input.knowledge ?? null) : null);
const kbData = (k: KnowledgeSystem) => ({ ten: k.name, chucNangBatBuoc: k.features, vaiTroThuongGap: k.roles.map((r) => `${r.name}: ${r.does}`), phiChucNangMacDinh: k.nfr.map((n) => `${n.label}: ${n.value}`) });
/** userInput của Agent đọc đề tài: thêm bộ tri thức khi có (sửa bộ tri thức đã chép thì chạy lại). */
const topicInput = (input: TeamInput) => {
  const k = kbOf(input);
  return k ? { ...topicKey(input.topic), boTriThuc: k } : topicKey(input.topic);
};

const topicData = (input: TeamInput, inputs: Record<string, unknown> = {}) => {
  const k = kbOf(input);
  return {
    deTai: { ten: input.topic.name, moTa: input.topic.description },
    nguon: input.topic.source.kind === 'knowledge' ? { boTriThuc: k ? kbData(k) : input.topic.source.system } : { taiLieu: extractedData(inputs.extracted as Extracted) },
  };
};

/**
 * Quy tắc câu hỏi làm rõ (mentor 08/12: câu hỏi còn cứng). Không giới hạn cứng số câu, không khuôn chủ đề cố định:
 * câu hỏi sinh từ chỗ tài liệu còn hở (cờ của Agent Trích xuất), xếp theo mức ảnh hưởng, nhiều dạng trả lời.
 */
const QUESTION_RULES = `- questions: câu hỏi làm rõ. Số câu theo số chỗ còn hở thật, 0 câu là hợp lệ; không hỏi theo danh sách chủ đề cố định. Mã Q1, Q2… Mỗi câu:
  - impact: "high" khi câu trả lời đổi vai trò, thực thể, trạng thái hoặc quy tắc nghiệp vụ; "medium" khi đổi luồng hoặc kiểm tra dữ liệu; "low" khi chỉ đổi hiển thị. Chỗ hở mức low mà có mặc định hợp lý thì không hỏi, ghi thẳng "Mặc định: …" vào description của chức năng.
  - kind: "single" (2–6 options, suggested là một option), "multi" (2–6 options, suggested là các option nối bằng "; "), "number" (options rỗng, suggested là một số, unit là đơn vị như "ly", "phút"), "text" (options rỗng, suggested là câu trả lời ngắn đề xuất). Chọn dạng hợp câu hỏi, không ép mọi câu thành trắc nghiệm.
  - why: thông tin còn thiếu và hệ quả nếu đoán sai.
  - Có tài liệu: sources BẮT BUỘC là mã X của các yêu cầu trích có danhDau (Mơ hồ, Mâu thuẫn, Còn thiếu) hoặc nằm trong mauThuan mà câu hỏi giải quyết; câu không trỏ về yêu cầu có cờ sẽ bị loại. Chỉ hỏi chỗ tài liệu thật sự bỏ trống; không hỏi điều tài liệu đã quyết. why trích nguồn tài liệu (file, vị trí). MỌI option phải đúng với mọi câu của tài liệu: giữ con số, vai trò, trường dữ liệu, phạm vi; các option chỉ khác nhau ở chi tiết còn bỏ trống. Không có option nào thêm vai trò, thực thể, trạng thái, chức năng hay hành vi ngoài tài liệu (ví dụ tài liệu chỉ có món đang bán thì không hỏi về size ngừng bán).
  - Không có tài liệu: sources rỗng. Hỏi những điểm đề tài (và bộ tri thức nếu có) chưa quyết mà không hỏi thì người làm phải đoán, ưu tiên điểm làm khác mô hình dữ liệu hoặc quyền.`;

/**
 * Lọc câu hỏi bằng code (cổng sau Spec): bắt đầu từ tài liệu thì câu hỏi phải trỏ về yêu cầu trích có cờ
 * Mơ hồ/Mâu thuẫn/Còn thiếu (hoặc nằm trong danh sách mâu thuẫn); câu không có căn cứ bị bỏ. Không có tài liệu: giữ nguyên.
 */
export function groundQuestions(questions: Question[], x: Extracted | null, coverage?: Coverage | null): Question[] {
  if (!x) return questions;
  const all = new Set(x.items.map((i) => i.id));
  const open = new Set([...x.items.filter((i) => i.flags.length).map((i) => i.id), ...x.conflicts.flatMap((c) => c.items)]);
  // Mức Nâng cao: câu hỏi về khía cạnh tài liệu chưa quyết (partial, open) cũng có căn cứ.
  const gap = new Set((coverage?.aspects ?? []).filter((a) => a.status !== 'decided').map((a) => a.id));
  return questions.filter((q) => q.sources.length > 0 && q.sources.every((id) => all.has(id)) && (q.sources.some((id) => open.has(id)) || (!!q.aspect && gap.has(q.aspect))));
}

/** Xếp câu hỏi: mức Cao trước, rồi Vừa, Thấp; cùng mức giữ thứ tự của Agent. */
export const IMPACT_ORDER: Record<Question['impact'], number> = { high: 0, medium: 1, low: 2 };
export const byImpact = (qs: Question[]) => [...qs].sort((a, b) => IMPACT_ORDER[a.impact] - IMPACT_ORDER[b.impact]);

/** Câu hỏi nối tiếp (vòng 2) đánh mã từ Q101 để tách khỏi câu trả lời vòng 1. */
export const FOLLOWUP_BASE = 100;
const qNum = (id: string) => Number(id.slice(1));
/** Câu trả lời vòng 1 (mã Q < Q101): đầu vào của việc hỏi tiếp, để trả lời vòng 2 không làm việc hỏi tiếp chạy lại. */
export const roundOneAnswers = (a: Record<string, string>) => answersBefore(a, 2);
/** Câu trả lời của các vòng trước vòng `round` (vòng 2: mã ≤ Q100; vòng 3: mã ≤ Q200). */
export const answersBefore = (a: Record<string, string>, round: number) => Object.fromEntries(Object.entries(a).filter(([k]) => qNum(k) <= FOLLOWUP_BASE * (round - 1)));

/** Mức hỏi của dự án (S2-26); dự án cũ không có thì Cơ bản. */
export const levelOf = (input: TeamInput): AskLevel => input.askLevel ?? 'basic';

/** Spec chấm bao phủ K1–K10 (mức Nâng cao): đọc đề tài và yêu cầu trích như lượt đề xuất. */
export const coverageFor = (input: TeamInput) =>
  coverageTask({ fromDocs: fromDocs(input), promptVersion: ANALYSIS_PROMPTS.coverage, data: (i) => topicData(input, i), userInput: topicInput(input) });

/** Spec Agent, lượt 1: đề xuất bộ chức năng, lộ trình và câu hỏi định hướng (FR-02, FR-04, FR-46, FR-49). */
export function proposeTask(input: TeamInput): TeamTask<Proposal> {
  const level = levelOf(input);
  const t = llmTask<Proposal>({
    id: 'propose',
    agent: 'spec',
    step: 'analyze',
    userInput: { ...topicInput(input), ...(level === 'advanced' ? { askLevel: level } : {}) },
    inputs: [...(fromDocs(input) ? ['extracted'] : []), ...(level === 'advanced' ? ['coverage'] : [])],
    output: { kind: 'proposal', path: ARTIFACT_PATHS.proposal, schema: Proposal },
    // Cổng: chữ cấm của Validator + đủ chức năng FR của tài liệu (F-SRS).
    gate: (d, i) => [...bannedGate(d), ...frGate(d, i.extracted as Extracted | undefined)],
    promptVersion: `${kbOf(input) ? ANALYSIS_PROMPTS.proposeKb : ANALYSIS_PROMPTS.propose}${level === 'advanced' ? '+adv' : ''}`,
    maxTokens: 32_000,
    pick: (i) => ({ ...topicData(input, i), ...(i.coverage ? { baoPhu: (i.coverage as Coverage).aspects } : {}) }),
    system: `${COMMON}

VAI TRÒ: Spec Agent, lượt đề xuất.
NHIỆM VỤ: từ đề tài và nguồn (tài liệu yêu cầu hoặc loại hệ thống trong bộ tri thức), đề xuất:
- slug (kebab-case không dấu), systemType (loại hệ thống), summary (1 câu), goal (mục tiêu đo được).
- features: bộ chức năng chính, mã F01, F02… liên tục. Mỗi chức năng: name (động từ + đối tượng), description 1 câu, module (kebab-case theo nhóm nghiệp vụ: auth, catalog, orders…), priority Must/Should/Could. Không giới hạn số chức năng nhưng không thêm chức năng ngoài phạm vi đề tài.
  - Có tài liệu: mỗi yêu cầu chức năng của tài liệu (FR-01, FR-02…) là ĐÚNG MỘT chức năng, name theo tên trong tài liệu, description bắt đầu bằng mã trong tài liệu, ví dụ "(FR-01) Khách …". Không tách các bước của một yêu cầu thành nhiều chức năng (các bước thành requirement ở lượt sau). Đăng nhập chỉ có khi tài liệu nói; tài khoản do quán cấp thì không có đăng ký.
  - Không có tài liệu: web có tài khoản thì luôn có chức năng đăng ký và đăng nhập ở module auth.
- roadmap: 3–8 chức năng giai đoạn sau, dependsOn là mã F liên quan. Có tài liệu thì lấy đúng phần giai đoạn sau của tài liệu (có thể ít hơn 3).
${QUESTION_RULES}

${level === 'advanced' ? ADVANCED_RULES : BASIC_RULES}

${DOC_RULES}${kbOf(input) ? `

${KB_RULES}` : ''}`,
  });
  // Cổng bằng code: bỏ câu hỏi không có căn cứ trong tài liệu, xếp theo mức ảnh hưởng.
  return {
    ...t,
    run: async (ctx) => {
      const p = await t.run(ctx);
      const x = fromDocs(input) ? ((ctx.inputs.extracted as Extracted | undefined) ?? null) : null;
      // FR tách đôi: gộp bằng code trước khi chấm cổng F-SRS, khỏi một lượt AI viết lại (L-20).
      const grounded = { ...mergeSplitFr(p, x), questions: byImpact(groundQuestions(p.questions, x, ctx.inputs.coverage as Coverage | undefined)) };
      return shapeProposal(grounded, level);
    },
  };
}

/**
 * Chốt bộ chức năng và câu trả lời (M2, khóa stack FR-06). "Agent tự quyết": dùng đề xuất và đáp án đề xuất.
 * "Có điểm duyệt": chờ người dùng xác nhận ở M2; đề xuất đổi thì phải xác nhận lại.
 */
export function confirmTask(input: TeamInput): TeamTask<Confirmed> {
  return {
    id: 'confirm',
    agent: 'orchestrator',
    step: 'analyze',
    // M2: câu trả lời, bộ chức năng, cách chạy (L-01).
    userInput: { runMode: input.runMode, answers: input.answers, features: input.features },
    inputs: ['proposal'],
    optionalInputs: ['followups', 'followups3'],
    output: { kind: 'confirmed', path: ARTIFACT_PATHS.confirmed, schema: Confirmed },
    run: async (ctx) => {
      const p = ctx.inputs.proposal as Proposal;
      const more = [...((ctx.inputs.followups as FollowUps | undefined)?.questions ?? []), ...((ctx.inputs.followups3 as FollowUps | undefined)?.questions ?? [])];
      const hash = sha256(stableJson(p));
      const mine = input.answers && input.answers.proposalHash === hash && input.answers.stackLocked ? input.answers : null;
      if (!mine && input.runMode === 'review') {
        throw new AwaitUserError('M2', 'Spec Agent đã đề xuất bộ chức năng. Xem lại, trả lời câu hỏi và khóa stack ở màn "Chức năng & hỏi lại" để chạy tiếp.');
      }
      const open = mine ? more.filter((q) => mine.answers[q.id] === undefined) : [];
      if (open.length && input.runMode === 'review') {
        throw new AwaitUserError('M2', `Spec Agent hỏi thêm ${open.length} câu sau câu trả lời của bạn. Trả lời ở màn "Chức năng & hỏi lại" để chạy tiếp.`);
      }
      return {
        features: mine && input.features?.features.length ? input.features.features : p.features,
        answers: [...p.questions, ...more].map((q) => {
          const a = mine?.answers[q.id];
          const agent = a === undefined || a.trim() === '' || a === AGENT_DECIDES;
          return { id: q.id, question: q.question, options: q.options, suggested: q.suggested, answer: agent ? q.suggested : a, decidedBy: agent ? ('agent' as const) : ('user' as const) };
        }),
        stackLocked: true,
        by: mine ? 'user' : 'auto',
      };
    },
  };
}

/**
 * Spec Agent hỏi tiếp (vòng 2): người dùng trả lời khác đáp án đề xuất hoặc tự viết ý khác thì xét xem câu trả lời đó
 * có mở chỗ hở mới mức Cao không. "Agent tự quyết" hoặc dùng hết đề xuất thì không gọi AI.
 */
export function clarifyTask(input: TeamInput, round: 2 | 3 = 2): TeamTask<FollowUps> {
  const first = input.answers ? answersBefore(input.answers.answers, round) : null;
  return {
    id: round === 2 ? 'clarify' : 'clarify-3',
    agent: 'spec',
    step: 'analyze',
    version: ANALYSIS_PROMPTS.clarify,
    // Chỉ câu trả lời các vòng trước: trả lời câu hỏi của vòng này không làm việc này chạy lại (L-01).
    userInput: { runMode: input.runMode, answers: first, proposalHash: input.answers?.proposalHash ?? null },
    inputs: ['proposal', ...(round === 3 ? ['followups'] : []), ...(fromDocs(input) ? ['extracted'] : [])],
    output: round === 2 ? { kind: 'followups', path: ARTIFACT_PATHS.followups, schema: FollowUps } : { kind: 'followups3', path: ARTIFACT_PATHS.followups3, schema: FollowUps },
    gate: bannedGate,
    run: async (ctx) => {
      const p = ctx.inputs.proposal as Proposal;
      if (input.runMode !== 'review' || !first || input.answers?.proposalHash !== sha256(stableJson(p))) return { questions: [] };
      // Vòng 2 xét câu trả lời vòng 1; vòng 3 xét câu trả lời vòng 2.
      const asked = round === 2 ? p.questions : ((ctx.inputs.followups as FollowUps | undefined)?.questions ?? []);
      const changed = asked.filter((q) => first[q.id] !== undefined && first[q.id]!.trim() !== '' && first[q.id] !== q.suggested && first[q.id] !== AGENT_DECIDES);
      if (!changed.length) return { questions: [] };
      const out = await askStructured(ctx, {
        promptVersion: ANALYSIS_PROMPTS.clarify,
        schema: FollowUps,
        maxTokens: 8_000,
        data: {
          ...topicData(input, ctx.inputs),
          chucNang: p.features.map((f) => `${f.id} ${f.name}`),
          daHoi: [...p.questions, ...(round === 3 ? asked : [])].map((q) => ({ ma: q.id, hoi: q.question, deXuat: q.suggested, traLoi: first[q.id] ?? q.suggested })),
          traLoiKhacDeXuat: changed.map((q) => q.id),
        },
        system: `${COMMON}

VAI TRÒ: Spec Agent, lượt hỏi tiếp.
NHIỆM VỤ: người dùng vừa trả lời câu hỏi làm rõ; các câu trong traLoiKhacDeXuat có câu trả lời khác đáp án đề xuất hoặc là ý tự viết. Xét xem các câu trả lời đó có mở ra chỗ hở MỚI mức high (đổi vai trò, thực thể, trạng thái hoặc quy tắc nghiệp vụ) mà chưa câu nào hỏi không. Ví dụ trả lời "có thanh toán trực tuyến" thì còn hở trạng thái thanh toán và việc hoàn tiền.
- Có: trả questions (tối đa 4), impact "high", why nói câu trả lời nào mở ra chỗ hở này.
- Không: questions rỗng. Không hỏi lại điều đã hỏi, không hỏi điều câu trả lời đã quyết.
- kind: "single" (2–6 options, suggested là một option), "multi" (suggested là các option nối bằng "; "), "number" (options rỗng, suggested là số, unit là đơn vị), "text" (options rỗng, suggested là câu trả lời ngắn). Có tài liệu thì sources là mã X liên quan, không thì rỗng. Mã Q1, Q2… (AIPSO đánh lại mã).

${DOC_RULES}`,
      });
      return { questions: out.questions.filter((q) => q.impact === 'high').slice(0, 4).map((q, i) => ({ ...q, id: `Q${FOLLOWUP_BASE * (round - 1) + 1 + i}`, round })) };
    },
  };
}

/**
 * Quy tắc phòng lỗ hổng ngay khi viết (L-16): các lỗi Phản biện hay bắt nhất ở chạy thật (thiếu lỗi trạng thái, thao tác
 * hàng loạt không rõ, từ mơ hồ G1 chấm) được nói trước cho Spec, để bớt một vòng phiếu và một lượt Phản biện.
 */
const SPEC_PREVENT = `- KHÔNG dùng các từ (code chấm là mơ hồ): ${VAGUE_WORDS.map((w) => `"${w}"`).join(', ')}. Thay bằng số đo hoặc hành vi cụ thể.
- Requirement thao tác trên một bản ghi có sẵn (sửa, xóa, duyệt, ẩn, gỡ, hủy, xuất bản, đánh dấu…) PHẢI có trong errors: bản ghi không tồn tại; trạng thái hiện tại không cho phép thao tác (nêu trạng thái được phép). Thông báo nguyên văn.
- Thao tác hàng loạt nêu số phần tử tối đa và cách xử lý khi có phần tử không hợp lệ (mặc định: từ chối cả lô, thông báo nêu mã phần tử lỗi).
- Chuyển trạng thái nêu trong flow phải giống nhau ở mọi requirement nói về cùng đối tượng: requirement nào cho chuyển (ví dụ gỡ bài về Nháp) thì requirement mô tả vòng đời của đối tượng đó cũng có chuyển này.
- Dữ liệu hệ thống tự đặt (người tạo là người đang đăng nhập, thời điểm, trạng thái khởi tạo) thì ghi rõ là hệ thống đặt, không nhận từ người dùng, không viết lỗi kiểm tra giá trị người dùng gửi lên.`;

/** System prompt lượt viết requirements (dùng chung cho một lượt và chia lô). */
const specSystem = (input: TeamInput) => `${COMMON}

VAI TRÒ: Spec Agent, lượt viết requirements (theo ISO/IEC/IEEE 29148).
NHIỆM VỤ: viết requirements cho MỌI chức năng đã chốt, dùng câu trả lời làm rõ.
- id R01, R02… liên tục; featureId là mã F của chức năng; chức năng nào cũng có ít nhất một requirement.
- Mỗi requirement chỉ một hành vi (tên không chứa "và", "hoặc", dấu phẩy).
- roles: mã vai trò ROLE-… viết HOA (ROLE-GUEST cho người chưa đăng nhập, ROLE-CUSTOMER, ROLE-STAFF, ROLE-ADMIN hoặc vai trò nghiệp vụ khác). Dùng thống nhất một mã cho một vai trò.
- story: "Là <vai trò>, tôi muốn <việc> để <lợi ích>".
- preconditions, flow (các bước người dùng làm), result (kết quả quan sát được), errors (mọi trường hợp lỗi kèm thông báo NGUYÊN VĂN tiếng Việt), constraints (độ dài, định dạng, giới hạn bằng số).
- fe, be, db: phần việc giao diện, API, dữ liệu, mỗi phần một câu.
- Chỗ mơ hồ tự chọn mặc định nhỏ nhất làm được và ghi vào constraints dạng "Mặc định: …".
${SPEC_PREVENT}
- nonFunctional: 4–8 yêu cầu có số đo (security, performance, scale, availability, usability), mã NFR-01…; có tài liệu thì giữ nguyên NFR của tài liệu (số đo, mã) rồi mới bổ sung.
- Có tài liệu: requirement bám luồng chính, trường hợp lỗi, ràng buộc của tài liệu; errors dùng đúng thông báo nguyên văn của tài liệu; không viết requirement cho hành vi tài liệu không có. Khách không cần tài khoản thì dùng ROLE-GUEST, không tạo vai trò khách có tài khoản.

${DOC_RULES}${kbOf(input) ? `

${KB_RULES}` : ''}`;

/** Spec Agent, lượt 2: requirements và yêu cầu phi chức năng (FR-03, FR-48). */
export function specTask(input: TeamInput): TeamTask<SpecDoc> {
  const t = llmTask<SpecDoc>({
    id: 'spec',
    agent: 'spec',
    step: 'analyze',
    userInput: withChanges(topicInput(input), input.changes),
    inputs: ['proposal', 'confirmed', ...(fromDocs(input) ? ['extracted'] : [])],
    output: { kind: 'spec', path: ARTIFACT_PATHS.spec, schema: SpecDoc },
    gate: bannedGate,
    promptVersion: kbOf(input) ? ANALYSIS_PROMPTS.specKb : ANALYSIS_PROMPTS.spec,
    version: `${kbOf(input) ? ANALYSIS_PROMPTS.specKb : ANALYSIS_PROMPTS.spec}+${SPEC_FIX_PROMPT}`,
    maxTokens: 48_000,
    pick: (i) => {
      const p = i.proposal as Proposal;
      const c = i.confirmed as Confirmed;
      return { ...topicData(input, i), loaiHeThong: p.systemType, mucTieu: p.goal, chucNang: c.features, traLoi: c.answers.map((a) => ({ hoi: a.question, dap: a.answer })), loTrinh: p.roadmap, ...changeData(input) };
    },
    system: specSystem(input),
  });
  /** Bản của lần thử trước trong lần chạy này: làm lại theo phiếu hay cổng thì chỉ sửa requirement được nêu (L-21). */
  let last: SpecDoc | null = null;
  const echoed = new Set<string>();
  /**
   * Lỗi của đặc tả thường kéo theo quy tắc BR, bảng, trạng thái nói cùng một điều: gửi luôn cho Agent Mô hình nghiệp vụ, không
   * đợi Phản biện vòng sau mới thấy "requirement đã sửa mà quy tắc còn nguyên" (L-50). Mức major: không chặn, hết vòng thì ghi nhận.
   */
  const tellDomain = (ctx: AgentContext) => {
    const lines = feedbackLines(ctx.feedback).filter((l) => /\b(?:BR|ENT|ST)-\w/.test(l) && !echoed.has(l));
    if (!lines.length) return;
    for (const l of lines) echoed.add(l);
    ctx.openTicket({ artifact: 'domain', severity: 'major', title: `Đặc tả vừa sửa ${lines.length} chỗ liên quan quy tắc nghiệp vụ, cần khớp theo`, detail: lines.join('\n') });
  };
  return {
    ...t,
    run: async (ctx) => {
      // Phiếu gửi bản đã có từ lần chạy trước (đầu vào không đổi): cũng chỉ vá, không viết lại cả đặc tả (L-49).
      if (!last && ctx.previous?.changed.every((k) => k === '@version')) last = ctx.previous.data as SpecDoc;
      if (last && ctx.feedback.length) {
        const fixed = await patchSpec(ctx, last).catch(rewriteUnlessAi);
        if (fixed) {
          tellDomain(ctx);
          return (last = fixed);
        }
      }
      // Đề lớn: chia lô theo nhóm chức năng (S2-79); đề nhỏ: một lượt như cũ (cùng prompt, trúng cache).
      const c = ctx.inputs.confirmed as Confirmed;
      return (last = c.features.length > SPEC_BATCH ? await specBatched(ctx, input) : await t.run(ctx).catch((e: unknown) => {
        if (e instanceof OutputTruncatedError && c.features.length > 1) return specBatched(ctx, input, Math.ceil(c.features.length / 2));
        throw e;
      }));
    },
  };
}

/**
 * Lượt sửa hỏng thì viết lại đầy đủ (null). Hết hạn mức, mất mạng, 429 không phải lượt sửa hỏng: báo cho Agent tổng để tạm
 * dừng hoặc chờ, không nuốt lỗi rồi gọi AI viết lại cả bản (L-37).
 */
export function rewriteUnlessAi(e: unknown): null {
  if (e instanceof AiUnavailableError || e instanceof RateLimitError) throw e;
  return null;
}

/** Số chức năng mỗi lô của Spec: đề lớn hơn thì chia lô, mỗi lô một lời gọi song song. Lô nào vẫn bị cắt thì tự chia đôi (L-46). */
export const SPEC_BATCH = 12;

const SpecBatchOut = z.object({ requirements: z.array(SpecRequirement.extend({ id: z.string().min(1) })), nonFunctional: SpecDoc.shape.nonFunctional });

/** Chia chức năng thành lô: giữ chức năng cùng module trong một lô khi được, mỗi lô tối đa SPEC_BATCH. */
export function specBatches<T extends { module: string }>(features: T[], size = SPEC_BATCH): T[][] {
  const groups = new Map<string, T[]>();
  for (const f of features) groups.set(f.module, [...(groups.get(f.module) ?? []), f]);
  const out: T[][] = [];
  let cur: T[] = [];
  for (const g of groups.values()) {
    // Module vừa một lô: giữ nguyên trong một lô (không vừa chỗ trống thì sang lô mới).
    if (g.length <= size) {
      if (cur.length + g.length > size) {
        out.push(cur);
        cur = [];
      }
      cur.push(...g);
      continue;
    }
    // Module lớn hơn một lô: lấp chỗ trống của lô đang có rồi chia tiếp.
    for (const x of g) {
      if (cur.length === size) {
        out.push(cur);
        cur = [];
      }
      cur.push(x);
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

const BATCH_RULES = `CHIA LÔ: đề lớn nên chia lô; lần này chỉ viết requirement cho các chức năng trong "chucNang" của lô (chucNangKhac chỉ để biết bối cảnh, KHÔNG viết).
- id tạm R01, R02… trong lô (AIPSO tự đánh lại mã liên tục cho cả đề).
- nonFunctional: chỉ lô có "vietPhiChucNang": true viết; lô khác trả mảng rỗng.`;

/** Spec chia lô: mỗi lô một lời gọi song song; code đánh lại mã R liên tục; lô thiếu requirement cho chức năng thì hỏi lại một lần. */
async function specBatched(ctx: AgentContext, input: TeamInput, size = SPEC_BATCH): Promise<SpecDoc> {
  const p = ctx.inputs.proposal as Proposal;
  const c = ctx.inputs.confirmed as Confirmed;
  const batches = specBatches(c.features, size);
  const system = `${specSystem(input)}

${BATCH_RULES}`;
  const promptVersion = `${kbOf(input) ? ANALYSIS_PROMPTS.specKb : ANALYSIS_PROMPTS.spec}+${ANALYSIS_PROMPTS.specBatch}`;
  const write = async (b: typeof c.features, k: number, first: boolean, canSplit: boolean) => {
    const mine = new Set(b.map((f) => f.id));
    const data = {
      ...topicData(input, fromDocs(input) ? { ...ctx.inputs, extracted: docsFor(ctx.inputs.extracted as Extracted, batchQuery(b)) } : ctx.inputs), loaiHeThong: p.systemType, mucTieu: p.goal,
      lo: { so: k + 1, tong: batches.length }, vietPhiChucNang: first,
      chucNang: b, chucNangKhac: c.features.filter((f) => !mine.has(f.id)).map((f) => ({ id: f.id, name: f.name, module: f.module })),
      traLoi: c.answers.map((a) => ({ hoi: a.question, dap: a.answer })), loTrinh: p.roadmap, ...changeData(input),
    };
    const ask = (extra: object = {}) => askStructured({ ...ctx, feedback: [], level: 'normal' }, { promptVersion, system, schema: SpecBatchOut, data: { ...data, ...extra }, maxTokens: 48_000, fresh: ctx.stuck, split: canSplit });
    let out = await ask();
    const missing = (o: z.infer<typeof SpecBatchOut>) => b.filter((f) => !o.requirements.some((r) => r.featureId === f.id)).map((f) => f.id);
    const miss = missing(out);
    if (miss.length) {
      const again = await ask({ loiLanTruoc: [`Chức năng ${miss.join(', ')} chưa có requirement nào.`] });
      if (missing(again).length < miss.length) out = again;
    }
    // Chỉ requirement của chức năng trong lô (bỏ phần AI viết nhầm cho lô khác).
    return { ...out, requirements: out.requirements.filter((r) => mine.has(r.featureId)) };
  };
  // Lô bị cắt vì quá dài thì chia đôi; nửa đầu của lô 1 vẫn là nơi viết phi chức năng.
  const outs = (await mapLimit(batches, SPEC_CONCURRENCY, (b, k) =>
    askSplit(b, (part, canSplit) => write(part, k, k === 0 && part[0] === b[0], canSplit), (n) => ctx.progress(`lô ${k + 1} dài quá trần token, chia đôi ${n} chức năng`)))).flat();
  let n = 0;
  const requirements: SpecRequirement[] = [];
  for (const o of outs) {
    const ids = new Map(o.requirements.map((r) => [r.id, `R${String(++n).padStart(2, '0')}`]));
    const text = JSON.stringify(o.requirements).replace(/\bR\d{2,}\b/g, (m) => ids.get(m) ?? m);
    requirements.push(...(JSON.parse(text) as SpecRequirement[]));
  }
  return SpecDoc.parse({ requirements, nonFunctional: outs[0]?.nonFunctional ?? [] });
}

/** Số lô Spec chạy cùng lúc. */
const SPEC_CONCURRENCY = 4;

/** Phiên bản prompt lượt sửa requirements theo phản hồi (đổi prompt thì tăng). */
export const SPEC_FIX_PROMPT = 'spec-fix.v2';
/** Số requirement mỗi lượt sửa: phiếu dài chia lô để không bị cắt và không bỏ sót lỗi nào (L-49). */
export const SPEC_FIX_BATCH = 8;

const SpecPatch = z.object({
  requirements: z.array(SpecRequirement.extend({ id: z.string().regex(/^(R\d{2,}|NEW\d+)$/, 'Mã R có sẵn hoặc NEW1, NEW2… cho requirement mới') })).default([]),
});

/**
 * Lượt sửa Spec: mỗi dòng phiếu trỏ tới một requirement (R02) hoặc chức năng (F06). AI viết lại các requirement đó theo lô,
 * hoặc thêm requirement còn thiếu; code ghép theo mã. Phản hồi không nêu mã nào (lỗi chung, NFR) hoặc phần sửa hỏng thì trả
 * null để viết lại đầy đủ như cũ. Chạy thật 14/12: viết lại cả đặc tả khoảng 94 nghìn token vào, 63 nghìn ra.
 */
async function patchSpec(ctx: AgentContext, cur: SpecDoc): Promise<SpecDoc | null> {
  const has = new Map(cur.requirements.map((r) => [r.id, r]));
  const jobs = feedbackLines(ctx.feedback).map((line) => {
    const t = lineTarget(line);
    const ids = t?.startsWith('F') ? cur.requirements.filter((r) => r.featureId === t).map((r) => r.id) : t && has.has(t) ? [t] : reqIdsIn(line).filter((id) => has.has(id));
    return { line, ids };
  }).filter((x) => x.ids.length);
  if (!jobs.length) return null;
  const named = new Set(jobs.flatMap((x) => x.ids));
  const target = cur.requirements.filter((r) => named.has(r.id));
  const batches = Array.from({ length: Math.ceil(target.length / SPEC_FIX_BATCH) }, (_, k) => target.slice(k * SPEC_FIX_BATCH, (k + 1) * SPEC_FIX_BATCH));
  const system = `${COMMON}

VAI TRÒ: Spec Agent, lượt sửa requirement theo phản hồi.
NHIỆM VỤ: viết lại các requirement trong "canSua" để hết các lỗi trong <phan_hoi>; giữ nguyên id, featureId và mọi phần không bị nêu.
- Trả "requirements" gồm các requirement trong "canSua" có sửa, mỗi requirement viết đầy đủ mọi trường.
- "lienQuan" chỉ để đối chiếu, KHÔNG viết lại: sửa phía "canSua" cho khớp với chúng và với tài liệu mà phản hồi trích.
- Phản hồi nói THIẾU hẳn một hành vi mà không requirement nào trong "tatCaRequirement" làm: thêm requirement mới, mã tạm NEW1, NEW2… (AIPSO tự đánh mã R), featureId là chức năng của requirement bị nêu. Thiếu một chi tiết thì sửa requirement có sẵn, không thêm mới.
- Giữ cách viết như các requirement khác (mã vai trò, thông báo lỗi nguyên văn tiếng Việt, ràng buộc có số).
${SPEC_PREVENT}`;
  const ask = (part: SpecRequirement[], canSplit: boolean) => {
    const mine = new Set(part.map((r) => r.id));
    // Dòng của cả chức năng (F06) chỉ gửi lô giữ requirement đầu tiên của nó, để không thêm trùng requirement mới.
    const lines = jobs.filter((x) => mine.has(x.ids[0]!) || (!/^\[[^\]]+\] F\d/.test(x.line) && x.ids.some((id) => mine.has(id)))).map((x) => x.line);
    const near = new Set(lines.flatMap(reqIdsIn));
    return askStructured({ ...ctx, feedback: lines }, {
      promptVersion: SPEC_FIX_PROMPT,
      system,
      schema: SpecPatch,
      data: { canSua: part, lienQuan: cur.requirements.filter((r) => near.has(r.id) && !mine.has(r.id)), tatCaRequirement: cur.requirements.map((r) => ({ id: r.id, featureId: r.featureId, title: r.title, roles: r.roles })) },
      maxTokens: 48_000,
      split: canSplit,
    }).then((p) => p.requirements.filter((r) => mine.has(r.id) || r.id.startsWith('NEW')));
  };
  // Lô trả lời hỏng thì xin lại từng requirement (dữ liệu khác nên không trúng cache), không viết lại cả đặc tả (S2-113).
  const small = (b: SpecRequirement[]) => askSplit(b, ask).catch(async (e: unknown) => {
    rewriteUnlessAi(e);
    if (b.length === 1) throw e;
    return mapLimit(b, SPEC_CONCURRENCY, (r) => ask([r], false));
  });
  const outs = (await mapLimit(batches, SPEC_CONCURRENCY, small)).flat();
  const features = new Set(cur.requirements.map((r) => r.featureId));
  let n = Math.max(0, ...cur.requirements.map((r) => Number(r.id.slice(1)) || 0));
  const added: SpecRequirement[] = [];
  const byId = new Map<string, SpecRequirement>();
  for (const o of outs) {
    const titles = new Set([...cur.requirements, ...added].map((r) => r.title.trim().toLowerCase()));
    const fresh = o.filter((r) => r.id.startsWith('NEW') && features.has(r.featureId) && !titles.has(r.title.trim().toLowerCase()));
    const ids = new Map(fresh.map((r) => [r.id, `R${String(++n).padStart(2, '0')}`]));
    const named2 = JSON.parse(JSON.stringify(o.filter((r) => !r.id.startsWith('NEW') || ids.has(r.id))).replace(/\bNEW\d+\b/g, (m) => ids.get(m) ?? m)) as SpecRequirement[];
    for (const r of named2) if (has.has(r.id)) byId.set(r.id, r); else added.push(r);
  }
  if (!byId.size && !added.length) return null;
  const ok = SpecDoc.safeParse({ ...cur, requirements: [...cur.requirements.map((r) => byId.get(r.id) ?? r), ...added] });
  return ok.success ? ok.data : null;
}

/** Agent Mô hình nghiệp vụ (FR-47). */
export function domainTask(input?: TeamInput): TeamTask<DomainModel> {
  const docs = !!input && fromDocs(input);
  const t = llmTask<DomainModel>({
    id: 'domain',
    agent: 'domain',
    step: 'analyze',
    ...(input ? { userInput: topicKey(input.topic) } : {}),
    inputs: ['confirmed', 'spec', ...(docs ? ['extracted'] : [])],
    output: { kind: 'domain', path: ARTIFACT_PATHS.domain, schema: DomainModel },
    gate: bannedGate,
    promptVersion: ANALYSIS_PROMPTS.domain,
    version: `${ANALYSIS_PROMPTS.domain}+${DOMAIN_FIX_PROMPT}`,
    maxTokens: 32_000,
    pick: (i) => ({
      chucNang: (i.confirmed as Confirmed).features,
      requirements: (i.spec as SpecDoc).requirements,
      ...(docs ? { taiLieu: extractedData(i.extracted as Extracted) } : {}),
    }),
    system: `${COMMON}

VAI TRÒ: Agent Mô hình nghiệp vụ.
NHIỆM VỤ: từ requirements, lập mô hình nghiệp vụ có mã chuẩn.
- roles: MỌI mã ROLE- xuất hiện trong requirements; kind: guest (chưa đăng nhập), customer (người dùng cuối có tài khoản), staff (nhân viên vận hành), admin (quản trị hệ thống).
- entities: mã ENT-… viết HOA (ENT-ORDER, ENT-ORDER_ITEM); module là module của chức năng sở hữu dữ liệu; fields camelCase, không liệt kê id và thời điểm tạo/sửa; type ∈ text|longtext|int|money|bool|datetime|enum|ref; rule ghi độ dài, định dạng, các giá trị enum, hoặc mã ENT- được tham chiếu (với ref).
- permissions: với MỖI requirement, liệt kê các vai trò được phép (role, requirement).
- rules: quy tắc nghiệp vụ mã BR-01… có số cụ thể, gắn requirement liên quan.
- states: vòng đời trạng thái (mã ST-…) cho entity có trạng thái; trạng thái đầu tiên là trạng thái khởi tạo, mọi trạng thái khác phải có ít nhất một chuyển vào; transitions ghi vai trò (by) và requirement.
- Có tài liệu: entity và trường theo đúng bảng dữ liệu của tài liệu (tên trường camelCase tiếng Anh, giữ kiểu, độ dài, ràng buộc); vai trò đúng các vai trò tài liệu nêu; quy tắc giữ số và ý của quy tắc trong tài liệu; trạng thái đúng danh sách của tài liệu. Không thêm trường, trạng thái, vai trò tài liệu không có trừ khi requirement cần để code được.

${DOC_RULES}`,
  });
  /** Bản của lần thử trước trong lần chạy này: làm lại theo phiếu hay cổng thì chỉ sửa phần được nêu (L-21). */
  let last: DomainModel | null = null;
  return {
    ...t,
    run: async (ctx) => {
      const spec = ctx.inputs.spec as SpecDoc;
      const p = ctx.previous;
      const old = p?.inputs.spec as SpecDoc | undefined;
      const d = p && old && p.changed.every((k) => k === 'spec' || k === '@version') ? delta(old, spec) : null;
      // Chỉ một phần đặc tả đổi: vá theo phần đó. Đổi quá nửa thì lập lại mô hình cho gọn (L-49).
      if (d && d.touched.size <= spec.requirements.length / 2) {
        last ??= p!.data as DomainModel;
        if (d.none && !ctx.feedback.length) return last;
        const note = d.none ? [] : [`Đặc tả vừa sửa: requirement thêm hoặc đổi ${[...d.touched].join(', ') || '(không có)'}${d.removed.length ? `; bỏ ${d.removed.join(', ')}` : ''}. Cập nhật vai trò, trường, quyền, quy tắc, trạng thái cho khớp; requirement mới phải có quyền.`];
        const fixed = await patchDomain({ ...ctx, feedback: [...ctx.feedback, ...note] }, last, spec).catch(rewriteUnlessAi);
        if (fixed) {
          const gone = new Set(d.removed);
          return (last = { ...fixed, permissions: fixed.permissions.filter((x) => !gone.has(x.requirement)) });
        }
      } else if (last && ctx.feedback.length) {
        const fixed = await patchDomain(ctx, last, spec).catch(rewriteUnlessAi);
        if (fixed) return (last = fixed);
      }
      // Đề lớn (nhiều module): lượt nền + mỗi module một lượt song song (S2-79); đề nhỏ một lượt như cũ.
      const c = ctx.inputs.confirmed as Confirmed;
      const many = new Set(c.features.map((f) => f.module)).size >= DOMAIN_MODULES;
      return (last = many ? await domainByModule(ctx, { confirmed: c, spec: ctx.inputs.spec as SpecDoc, ...(docs ? { extracted: ctx.inputs.extracted as Extracted } : {}) }) : await t.run(ctx));
    },
  };
}

/** Phiên bản prompt lượt sửa Mô hình nghiệp vụ theo phiếu (đổi prompt thì tăng). */
export const DOMAIN_FIX_PROMPT = 'domain-fix.v2';

const DomainPatch = z.object({
  roles: DomainModel.shape.roles.element.array().optional(),
  entities: DomainModel.shape.entities.element.array().optional(),
  rules: DomainModel.shape.rules.unwrap().element.array().optional(),
  states: DomainModel.shape.states.unwrap().element.array().optional(),
  /** Thay quyền của các requirement có mặt trong danh sách. */
  permissions: DomainModel.shape.permissions.unwrap().optional(),
  /** Mã ROLE-/ENT-/BR-/ST- cần bỏ. */
  removed: z.array(z.string()).default([]),
});

/** Số requirement mỗi lượt vá Mô hình nghiệp vụ. */
export const DOMAIN_FIX_BATCH = 12;

const DOMAIN_FIX_SYSTEM = () => `${COMMON}

VAI TRÒ: Agent Mô hình nghiệp vụ, lượt sửa theo phản hồi.
NHIỆM VỤ: sửa "moHinhHienTai" đúng các lỗi trong <phan_hoi> và cho khớp với "requirements" (bản mới nhất), giữ nguyên mọi phần khác.
- Requirement là bản đúng: đọc TỪNG quy tắc có mã trong "quyTacPhaiKhop" (gắn với requirement vừa đổi); con số, thông báo trong ngoặc kép, điều kiện, trạng thái, vai trò nào lệch với requirement thì viết lại quy tắc đó cho khớp. Trường và vòng đời lệch với requirement cũng sửa.
- Phản hồi nêu một quy tắc, bảng hoặc trạng thái (BR-, ENT-, ST-) thì phải sửa chính mục đó, kể cả khi requirement đã được sửa rồi.
- Trả CHỈ phần thay đổi: roles, entities, rules, states là danh sách mục viết lại đầy đủ (mỗi mục thay mục cùng mã hoặc thêm mới); permissions chỉ trả khi đổi quyền và trả đủ mọi vai trò của requirement được đổi; removed là các mã cần bỏ.
- Không trả mục không đổi. Giữ đúng mã chuẩn đang có (ROLE-, ENT-, BR-, ST-); mã mới đánh tiếp số.
- "moHinhHienTai.rules" có thể chỉ là phần liên quan; "tatCaRequirement" để đối chiếu mã.`;

/** Sửa cùng một mục ở hai lô: lấy bản của lô sau, giữ thay đổi của lô trước ở trường mà lô sau không động tới. */
function overlay<T>(base: T[], mid: T[], next: T[], key: (x: T) => string): T[] {
  const at = (xs: T[]) => new Map(xs.map((x) => [key(x), stableJson(x)]));
  const b = at(base);
  const n = new Map(next.map((x) => [key(x), x]));
  const out = mid.flatMap((x) => {
    const y = n.get(key(x));
    if (!y) return b.has(key(x)) ? [] : [x];
    return [stableJson(y) === b.get(key(x)) ? x : y];
  });
  const have = new Set(mid.map(key));
  return [...out, ...next.filter((x) => !have.has(key(x)) && !b.has(key(x)))];
}

/**
 * Lượt sửa: AI nhận phần mô hình liên quan và phản hồi, trả CHỈ phần cần sửa (thay theo mã, thêm mới, bỏ mã); code ghép.
 * Chia lô theo requirement được nhắc, mỗi lô kèm danh sách quy tắc phải khớp: chạy thật 23/12 một lượt cho cả mô hình 322
 * quy tắc thì requirement đã sửa mà quy tắc của nó còn nguyên (L-50). Không lô nào dùng được hoặc ghép xong không hợp lệ thì
 * trả null để viết lại đầy đủ như cũ.
 */
export async function patchDomain(ctx: AgentContext, cur: DomainModel, spec: SpecDoc): Promise<DomainModel | null> {
  const byId = new Map(spec.requirements.map((r) => [r.id, r]));
  const rulesOf = new Map(cur.rules.map((b) => [b.code, b.requirements]));
  const jobs = feedbackLines(ctx.feedback).map((line) => ({
    line,
    ids: [...new Set([...reqIdsIn(line), ...(line.match(/\bBR-\d+\b/g) ?? []).flatMap((c) => rulesOf.get(c) ?? [])])].filter((id) => byId.has(id)),
  }));
  const named = new Set(jobs.flatMap((j) => j.ids));
  const reqs = spec.requirements.filter((r) => named.has(r.id));
  const batches = reqs.length ? Array.from({ length: Math.ceil(reqs.length / DOMAIN_FIX_BATCH) }, (_, k) => reqs.slice(k * DOMAIN_FIX_BATCH, (k + 1) * DOMAIN_FIX_BATCH)) : [[]];
  const system = DOMAIN_FIX_SYSTEM();
  let failed: unknown;
  const outs = await mapLimit(batches, SPEC_CONCURRENCY, async (part, k) => {
    const mine = new Set(part.map((r) => r.id));
    const lines = jobs.filter((j) => (j.ids.length ? j.ids.some((id) => mine.has(id)) : k === 0)).map((j) => j.line);
    const codes = new Set(lines.join(' ').match(/\b(?:BR|ENT|ST)-\w+/g) ?? []);
    const must = cur.rules.filter((b) => codes.has(b.code) || b.requirements.some((r) => mine.has(r)));
    const rules = pickRelevant(cur.rules.map((b) => ({ item: b, text: b.statement, size: JSON.stringify(b).length })), [...lines, ...part.map((r) => JSON.stringify(r))].join('\n'), (x) => must.includes(x.item), RULE_BUDGET_CHARS);
    return askStructured({ ...ctx, feedback: lines }, {
      promptVersion: DOMAIN_FIX_PROMPT,
      system,
      schema: DomainPatch,
      data: {
        moHinhHienTai: { ...cur, rules, permissions: batches.length > 1 ? cur.permissions.filter((x) => mine.has(x.requirement)) : cur.permissions },
        quyTacPhaiKhop: must.map((b) => b.code),
        requirements: part,
        tatCaRequirement: spec.requirements.map((r) => ({ id: r.id, title: r.title, roles: r.roles })),
      },
      maxTokens: 32_000,
    }).catch((e: unknown) => {
      // Hết hạn mức, mất mạng, 429: báo lên. Một lô hỏng thì giữ phần của các lô khác, lượt kiểm lại sẽ thấy chỗ còn.
      rewriteUnlessAi(e);
      failed = e;
      return null;
    });
  });
  const good = outs.filter((x) => x !== null);
  if (!good.length) throw failed;
  if (good.length < outs.length) ctx.progress(`${outs.length - good.length}/${outs.length} lô vá Mô hình nghiệp vụ hỏng, giữ phần còn lại`);
  let next = cur;
  for (const o of good) {
    // Quy tắc mới của hai lô có thể trùng mã: đánh tiếp số và đổi mã được nhắc trong câu.
    const used = new Set(next.rules.map((b) => b.code));
    let n = Math.max(0, ...[...used, ...(o.rules ?? []).map((b) => b.code)].map((c) => Number(/\d+/.exec(c)?.[0]) || 0));
    const ids = new Map((o.rules ?? []).filter((b) => !rulesOf.has(b.code) && used.has(b.code)).map((b) => [b.code, `BR-${String(++n).padStart(2, '0')}`]));
    const p = { ...o, rules: o.rules?.map((b) => ({ ...b, code: ids.get(b.code) ?? b.code, statement: b.statement.replace(/\bBR-\d+\b/g, (m) => ids.get(m) ?? m) })) };
    const gone = new Set(p.removed);
    const merge = <T,>(old: T[], mid: T[], add: T[] | undefined, key: (x: T) => string) => {
      const byKey = new Map(old.filter((x) => !gone.has(key(x))).map((x) => [key(x), x]));
      for (const x of add ?? []) byKey.set(key(x), x);
      return overlay(old, mid, [...byKey.values()], key);
    };
    // Lô trước vừa thêm trường cho cùng bảng: giữ trường đó khi lô này viết lại bảng.
    const before = next;
    const entities = p.entities?.map((e) => {
      const had = cur.entities.find((x) => x.code === e.code);
      const now = before.entities.find((x) => x.code === e.code);
      return had && now ? { ...e, fields: overlay(had.fields, now.fields, e.fields, (f) => f.name) } : e;
    });
    const states = p.states?.map((x) => {
      const had = cur.states.find((y) => y.code === x.code);
      const now = before.states.find((y) => y.code === x.code);
      const tk = (t: (typeof x.transitions)[number]) => stableJson(t);
      return had && now ? { ...x, states: overlay(had.states, now.states, x.states, String), transitions: overlay(had.transitions, now.transitions, x.transitions, tk) } : x;
    });
    const permReqs = new Set((p.permissions ?? []).map((x) => x.requirement));
    next = {
      ...before,
      roles: merge(cur.roles, before.roles, p.roles, (x) => x.code),
      entities: merge(cur.entities, before.entities, entities, (x) => x.code),
      rules: merge(cur.rules, before.rules, p.rules, (x) => x.code),
      states: merge(cur.states, before.states, states, (x) => x.code),
      permissions: [...before.permissions.filter((x) => !permReqs.has(x.requirement)), ...(p.permissions ?? [])].filter((x) => !gone.has(x.role)),
    };
  }
  const ok = DomainModel.safeParse(next);
  return ok.success ? ok.data : null;
}
