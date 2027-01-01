import {
  ARCH_LABEL,
  ARTIFACT_PATHS,
  ScaffoldReport,
  type Acceptance,
  type Approvals,
  type ArchReview,
  type CriticReview,
  type ArchitectureDoc,
  type Confirmed,
  type DomainModel,
  type Proposal,
  type QualityReview,
  type SpecDoc,
  type SkillCandidates,
} from '@aipco/contracts';
import { assembleBlueprint, findCombo, DataDesign, InterfaceDesign, RequirementAnalysis, type ArchitectureChoice, type Blueprint } from '@aipco/blueprint';
import { z } from 'zod';
import { coreHash, designByModule, DESIGN_PROMPTS, newDesignMemo, type DesignMemo } from '../design/by-module';
import { semanticChanges } from '../design/impact';
import { applyIndexes, withDefaultIndexes } from '../design/indexes';
import { legacyParts } from '../design/legacy';
import { generatePackage } from '../../generate';
import { loadComposedPack } from '../../packs';
import { sha256, stableJson } from '../../util';
import { validateBlueprint, type Issue } from '../../validate';
import { AwaitUserError, NeedsFixError, type AgentContext, type TeamTask } from '../types';
import { bannedIn, changeData, topicKey, withChanges, type TeamInput } from './analysis';
import { chosenSkills, fetchSkills, mergeSkillSection } from './skills';
import type { SkillSource } from '../runtime/skills';
import { answerMap, folderName, projectInput, toAnalysis } from './convert';
import { actorsFrom, dataMatchesDomain, domainToData } from './data';
import { mapNfr } from './nfr';
import { PROJECT_REPORT_PATH } from './project-report';

/** Thiết kế module: phần dữ liệu và giao diện của bộ khung, kèm kết quả phân tích đã chuyển dạng. */
export const DesignBundle = z.object({
  analysis: RequirementAnalysis,
  data: DataDesign,
  iface: InterfaceDesign,
  /** Yêu cầu bổ sung: ghim thứ tự module và chủ trang của bản trước (mã task không đổi); luồng chính không có. */
  layoutPin: z.object({ order: z.array(z.string()), pageOwner: z.record(z.string(), z.string().nullable()) }).optional(),
  /** Câu trả lời từng phần của Agent thiết kế: lần sau phần không đổi giữ nguyên (L-70). */
  parts: z.record(z.string(), z.object({ h: z.string(), deps: z.string().optional(), out: z.unknown() })).optional(),
});
export type DesignBundle = z.infer<typeof DesignBundle>;

export const DesignApproval = z.object({ by: z.enum(['auto', 'user']), designHash: z.string() });

/** Ghi khung vào thư mục dự án; extension cài đặt (không ghi đè file người dùng). */
export interface ScaffoldWriter {
  write(files: Map<string, string>): Promise<{ written: number; skipped: string[] }>;
  /** Xóa file AIPSO đã ghi trong thư mục (khớp match) mà không còn trong keep: spec test cũ khi bộ test đổi (S2-83). */
  prune?(dir: string, keep: Set<string>, match: (path: string) => boolean): Promise<string[]>;
}

/** Bộ khung S1 (stack cố định). */
const PACK_ID = findCombo('react', 'nestjs').packId;



export type DesignInputs = { proposal: Proposal; confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance: Acceptance; architecture: ArchitectureDoc };

/** Không bật Agent Tiêu chí chấp nhận: không có kịch bản, không có luồng màn hình. */
export const NO_ACCEPTANCE: Acceptance = { scenarios: [], flows: [] };
/** Đầu vào thiết kế với phần của Agent tick thêm có thể vắng. */
export const designInputs = (raw: Record<string, unknown>): DesignInputs => ({ ...(raw as DesignInputs), acceptance: (raw.acceptance as Acceptance | undefined) ?? NO_ACCEPTANCE });

/** Quyết định của Agent Kiến trúc dạng bộ sinh khung dùng: mẫu, lý do, các phương án đã xét, ADR. */
export function architectureChoice(a: ArchitectureDoc): ArchitectureChoice {
  const ranked = [...a.scores].sort((x, y) => y.score - x.score);
  const chosen = a.scores.find((s) => s.pattern === a.pattern)!;
  return {
    pattern: a.pattern,
    label: ARCH_LABEL[a.pattern],
    reasons: chosen.reasons,
    alternatives: ranked.filter((s) => s.pattern !== a.pattern && s.score > 0).slice(0, 2).map((s) => ({ label: ARCH_LABEL[s.pattern], score: s.score, reasons: s.reasons })),
    adr: a.adr,
  };
}

export function blueprintOf(input: TeamInput, i: DesignInputs, d: DesignBundle, packVersion: string): Blueprint {
  const { config, trace } = mapNfr(i.spec.nonFunctional);
  const { lifecycles } = domainToData(i.domain);
  return assembleBlueprint({
    input: projectInput(input.topic, i.confirmed),
    analysis: d.analysis,
    answers: answerMap(i.confirmed),
    data: d.data,
    iface: d.iface,
    tests: { tests: [] },
    packVersion,
    extra: {
      architecture: architectureChoice(i.architecture),
      runtimeConfig: config,
      nfrTrace: trace,
      lifecycles,
      // Lộ trình (FR-49): Agent Kiến trúc đã chừa chỗ; mô tả lấy từ đề xuất của Spec Agent.
      roadmap: i.architecture.roadmap.map((r) => ({ ...r, description: i.proposal.roadmap.find((x) => x.name === r.name)?.description ?? '' })),
      // Quy tắc nghiệp vụ BR-xx vào REQUIREMENTS.md: Build Agent đọc đúng quy tắc của requirement mình làm.
      ...(i.domain.rules.length ? { businessRules: i.domain.rules } : {}),
      ...(d.layoutPin ? { layoutPin: d.layoutPin } : {}),
    },
  });
}

/**
 * Agent thiết kế module (Design Module): API, trang theo kiến trúc đã chọn. Dữ liệu lấy đúng Mô hình nghiệp vụ
 * (spec/domain.json), không thiết kế lại. Cổng G2: Validator Blueprint 0 lỗi + dữ liệu khớp Mô hình nghiệp vụ.
 */
export function designTask(input: TeamInput, packsDir?: string): TeamTask<DesignBundle> {
  let memo: DesignMemo & { key?: string } = newDesignMemo();
  /** Phân tích và dữ liệu ghép bằng code từ các bước trước. */
  const prepare = (inputs: Record<string, unknown>) => {
    const i = designInputs(inputs);
    const pack = loadComposedPack(PACK_ID, packsDir);
    const analysis = toAnalysis(i.proposal, i.confirmed, i.spec, i.domain, i.acceptance, i.architecture);
    const { data } = domainToData(i.domain);
    // Entity User thêm cho đăng nhập (Mô hình nghiệp vụ chưa có) thuộc module auth. Đề đã có entity tài khoản
    // (vd. "Tài khoản quản trị") thì dùng entity đó, không có bảng User.
    const owner = analysis.modules.find((m) => m.id === 'auth') ?? analysis.modules[0]!;
    const userAdded = data.entities.some((e) => e.name === 'User');
    if (userAdded && !analysis.modules.some((m) => (m.entities ?? []).includes('User'))) owner.entities = ['User', ...(owner.entities ?? [])];
    return { i, pack, analysis, data };
  };
  return {
    id: 'design',
    agent: 'design',
    step: 'design',
    userInput: withChanges({ ...topicKey(input.topic), uiStyle: input.topic.uiStyle, ...(input.srsIndexes?.length ? { indexes: input.srsIndexes } : {}) }, input.changes),
    // Thiết kế theo từng module (S2-78). Dự án cũ đã dựng khung: đổi phiên bản mà thiết kế đã được dùng thì giữ (L-15).
    version: [DESIGN_PROMPTS.core, DESIGN_PROMPTS.api, DESIGN_PROMPTS.ui].join('+'),
    inputs: ['proposal', 'confirmed', 'spec', 'domain', 'architecture'],
    optionalInputs: ['acceptance', 'archReview'],
    output: { kind: 'design', path: ARTIFACT_PATHS.design, schema: DesignBundle },
    gateId: 'G2',
    gate: (d, inputs) => {
      const i = designInputs(inputs);
      const pack = loadComposedPack(PACK_ID, packsDir);
      const issues = validateBlueprint(blueprintOf(input, i, d, pack.version));
      const mismatch = dataMatchesDomain(i.domain, d.data).map((x) => `[khớp-mô-hình] ${x}`);
      // Chữ Validator gói cấm (vào FRONTEND.md, API.md, DATABASE.md): bắt ngay ở G2 để Thiết kế viết lại.
      const banned = bannedIn({ data: d.data, iface: d.iface }).slice(0, 20).map((x) => `Chữ bị cấm (tùy chọn, nếu cần, TBD, TODO, v.v.) ở ${x}: viết lại cụ thể`);
      return [...mismatch, ...issues.filter((x) => x.severity === 'error').slice(0, 30).map((x) => `[${x.check}] ${x.message}`), ...banned];
    },
    redo: (inputs, previous) => {
      const last = DesignBundle.safeParse(previous.data).data;
      if (!last) return null;
      const { i, pack, analysis, data } = prepare(inputs);
      const kept = last.parts?.core
        ? last.parts.core.h === coreHash({ project: projectInput(input.topic, i.confirmed), analysis, data, answers: answerMap(i.confirmed), ports: pack.urls })
        : !!legacyParts(last, { analysis, data }, new Set()).core;
      return kept ? null : `Đề tài, vai trò, tài khoản mẫu hoặc danh sách module đã đổi nên phải thiết kế lại toàn bộ ${analysis.modules.length} module (khoảng ${analysis.modules.length * 2 + 1} lời gọi AI)`;
    },
    run: async (ctx) => {
      const { i, pack, analysis, data } = prepare(ctx.inputs);
      // Phân tích và dữ liệu ghép bằng code từ các bước trước: sai khuôn thì AI thiết kế viết lại bao nhiêu lần cũng trượt.
      // Kiểm trước khi gọi AI (chạy thật 23/12: đề 212 requirement tốn khoảng 2,2 triệu token rồi mới trượt vì mã R100) (L-48).
      const bad = [['analysis', RequirementAnalysis.safeParse(analysis)], ['data', DataDesign.safeParse(data)]] as const;
      const errs = bad.flatMap(([k, r]) => (r.success ? [] : r.error.issues.map((x) => `${k}.${x.path.join('.')}: ${x.message}`)));
      if (errs.length) throw new NeedsFixError(`Đặc tả chưa đúng khuôn để thiết kế, chưa gọi AI: ${errs.slice(0, 5).join('; ')}`);
      const pi = projectInput(input.topic, i.confirmed);
      const extra = { moHinhNghiepVu: i.domain, kienTruc: { mau: i.architecture.pattern, modules: i.architecture.modules }, luongManHinh: i.acceptance.flows, ...changeData(input) };
      // Kết quả từng module của lần thử trước (cùng đầu vào): lỗi cổng chỉ hỏi lại module có lỗi (S2-78).
      const key = sha256(stableJson(ctx.inputs));
      // Kẹt cùng một lỗi: phần giữ lại có thể chính là chỗ sai mà cổng không chỉ được module, thiết kế lại hết (L-74).
      if (memo.key !== key || ctx.stuck) memo = { key, ...newDesignMemo() };
      const last = ctx.stuck ? undefined : DesignBundle.safeParse(ctx.previous?.data).data;
      const before = last?.parts;
      // Nghiệp vụ đổi so với lúc thiết kế lần trước (bản cũ lấy từ history/): để kiểm ảnh hưởng chéo (L-72).
      const moduleOfReq = new Map([...(last?.analysis.modules ?? []), ...analysis.modules].flatMap((m) => (m.requirements ?? []).map((r) => [r, m.id] as const)));
      const changes = last ? semanticChanges(ctx.previous!.inputs as { spec?: SpecDoc; domain?: DomainModel }, { spec: i.spec, domain: i.domain }, moduleOfReq) : [];
      // Bản cũ chưa ghi `parts` (hoặc vừa qua yêu cầu bổ sung): dựng lại phần không đổi từ chính bản đó (L-73).
      const legacy = last ? legacyParts(last, { analysis, data }, new Set(changes.flatMap((c) => c.modules))) : undefined;
      const iface = await designByModule(ctx, { project: pi, analysis, data, answers: answerMap(i.confirmed), ports: pack.urls, extra, changes, ...(before ? { before } : {}), ...(legacy ? { legacy } : {}) }, memo);
      // Tài khoản bộ test lấy đúng seed theo loại vai trò, không để AI đoán.
      iface.auth = { ...iface.auth, actors: actorsFrom(data.seed.accounts, i.domain.roles) };
      // Chỉ mục ghi vào sau khi thiết kế API, trang: AI không cần thấy, khai thêm không phải thiết kế lại.
      const indexed = applyIndexes(data, i.domain, input.srsIndexes ?? []);
      if (indexed.unknown.length) ctx.progress(`bỏ qua chỉ mục không khớp bảng hoặc cột: ${indexed.unknown.join(', ')}`);
      return DesignBundle.parse({ analysis, data: withDefaultIndexes(indexed.data), iface, parts: memo.parts });
    },
  };
}

/** Nhãn ghi trước lỗi do mẫu của AIPSO trong báo cáo khung (M4, BAO-CAO-KHUNG.md). */
export const AIPSO_TEMPLATE_TAG = '[lỗi mẫu AIPSO]';

/**
 * Lỗi Validator do chính AIPSO (mẫu stack-pack, bộ ghép PROMPT/TASKS): tham chiếu file hoặc anchor trong tài liệu khung
 * không khớp. Không Agent nào sửa được nên không gửi phiếu (trước đây gửi Thiết kế module, tốn vòng vô ích, L-03/L-07).
 */
export function isAipsoTemplateError(x: { check: string }): boolean {
  return x.check === 'prompt' || x.check === 'prompt-anchor' || x.check === 'prompt-tham-chiếu';
}

/** Điểm duyệt sau bước Thiết kế ở chế độ "Có điểm duyệt" (FR-42). */
export function approveDesignTask(input: TeamInput, approvals: Approvals): TeamTask<z.infer<typeof DesignApproval>> {
  return {
    id: 'approve-design',
    agent: 'orchestrator',
    step: 'design',
    userInput: { runMode: input.runMode, archChoice: input.archChoice ?? null },
    inputs: ['design', 'architecture'],
    output: { kind: 'designApproval', path: ARTIFACT_PATHS.designApproval, schema: DesignApproval },
    run: async (ctx) => {
      const designHash = sha256(stableJson(ctx.inputs.design));
      if (input.runMode === 'auto') return { by: 'auto', designHash };
      // Người dùng duyệt kiến trúc (mẫu + module), không duyệt từng dòng API do AI viết: thiết kế chạy lại vì phiếu G3
      // hay yêu cầu M11 mà kiến trúc giữ nguyên thì không hỏi lại. Bấm "Chọn mẫu này" cũng là đã chọn (L-30).
      const archHash = sha256(stableJson(ctx.inputs.architecture));
      const chosen = !!input.archChoice && (ctx.inputs.architecture as { pattern?: string }).pattern === input.archChoice;
      if (approvals.design?.hash === designHash || approvals.design?.arch === archHash || chosen) return { by: 'user', designHash };
      throw new AwaitUserError('M3', 'Thiết kế xong. Xem mẫu kiến trúc và các module rồi bấm "Duyệt thiết kế" để dựng khung.');
    },
  };
}

/**
 * Thư mục khung trong thư mục dự án: thư mục con mang tên dự án (quan-ca-phe-online/); nếu chính thư mục dự án
 * đã mang tên đó thì ghi thẳng vào đó, mở thư mục dự án là thấy khung.
 */
export function khungDir(input: TeamInput, slug: string): string {
  const name = folderName(input.topic.name, slug);
  return input.dirName && folderName(input.dirName, '') === name ? '.' : name;
}

/** Dựng khung (Scaffold, không dùng AI) và Validator (cổng G3 phần tĩnh). Chỉ ghi vào dự án khi Validator 0 lỗi (FR-12). */
/** Đã bắt đầu build (có phần build đã xong hoặc đang dở) và người dùng đã xác nhận dựng lại khung chưa (spec mục 7.2). */
/** BAO-CAO-KHUNG.md ở gốc khung (S2-91): báo cáo đã gộp vào docs/BAO-CAO-DU-AN.md, file cũ giữ để link cũ không gãy. */
export function scaffoldReportPointer(name: string): string {
  return [
    `# Báo cáo khung project: ${name}`,
    '',
    `Báo cáo đã gộp vào **[${PROJECT_REPORT_PATH}](${PROJECT_REPORT_PATH})**: đầu vào (tài liệu yêu cầu), làm rõ, phân tích, thiết kế và khung, build, test nghiệm thu, chi phí, ma trận truy vết.`,
    '',
  ].join('\n');
}

export interface RescaffoldGuard {
  buildStarted: boolean;
  rescaffoldOk: boolean;
}

export function scaffoldTask(input: TeamInput, writer: ScaffoldWriter, packsDir?: string, guard?: RescaffoldGuard, skillSource?: SkillSource): TeamTask<ScaffoldReport> {
  return {
    id: 'scaffold',
    agent: 'scaffold',
    step: 'scaffold',
    // Tên đề tài quyết định thư mục khung (L-01).
    // Skill người dùng chọn ở M2 (S2-24) cũng quyết định nội dung khung.
    userInput: { ...topicKey(input.topic), uiStyle: input.topic.uiStyle, dirName: input.dirName, ...(input.answers?.skills ? { skills: input.answers.skills } : {}) },
    inputs: ['proposal', 'confirmed', 'spec', 'domain', 'review', 'architecture', 'design', 'designApproval'],
    // Phần của Agent tick thêm: có thì chờ và đưa vào báo cáo. Khung không dùng giao diện (áp lúc build), nên dựng khung và
    // G3 chạy song song lúc Agent UX/UI vẽ và người dùng duyệt ở M11; build-preflight mới chờ uiFinal (S2-80).
    optionalInputs: ['acceptance', 'criticReview', 'archReview', 'skillCandidates'],
    compat: { retired: ['uiFinal'] },
    output: { kind: 'scaffold', path: ARTIFACT_PATHS.scaffold, schema: ScaffoldReport },
    gateId: 'G3',
    gate: (d) => (d.validator.errors ? d.validator.issues : []),
    run: async (ctx) => {
      // Dựng lại khung ghi đè code Build Agent đã viết: chỉ làm khi người dùng xác nhận ở M4.
      if (guard?.buildStarted && !guard.rescaffoldOk) {
        throw new AwaitUserError('M4', 'Đề tài hoặc thiết kế đã đổi nên cần dựng lại khung, nhưng khung đã được build: dựng lại sẽ ghi đè code đã build. Bấm "Dựng lại khung" ở M4 để xác nhận, hoặc giữ nguyên đề như cũ.');
      }
      const k = await generateKhung(ctx, input, packsDir, skillSource);
      // Luôn ghi khung (kể cả khi G3 còn lỗi): người dùng chấp nhận phiếu còn lại thì vẫn có khung để mở, BAO-CAO-KHUNG.md ghi số lỗi.
      // Lần sửa sau ghi đè các file AIPSO đã ghi (fsScaffoldWriter giữ danh sách).
      const files = new Map(k.files);
      // Báo cáo khung đã gộp vào docs/BAO-CAO-DU-AN.md (S2-91, ghi sau G3 và sau mỗi lần chạy); file cũ ở gốc trỏ sang.
      files.set('BAO-CAO-KHUNG.md', scaffoldReportPointer(k.bp.project.name));
      const { skipped } = await writer.write(new Map([...files].map(([p, c]) => [`${k.prefix}${p}`, c])));
      k.report.validator.issues.push(...skipped.map((p) => `Không ghi đè file có sẵn: ${p}`));
      ticketKhungErrors(ctx, k.errors);
      return k.report;
    },
  };
}

/** Sửa tại nguồn (FR-57): chữ mơ hồ trong REQUIREMENTS.md đến từ phân tích (Spec); lỗi còn lại do thiết kế module. */
export function ticketKhungErrors(ctx: AgentContext, errors: Issue[]): void {
  if (!errors.length) return;
  const fromSpec = (x: Issue) => x.check === 'mơ-hồ' && x.message.startsWith('docs/REQUIREMENTS.md');
  const groups: [string, Issue[]][] = [['spec', errors.filter(fromSpec)], ['design', errors.filter((x) => !fromSpec(x))]];
  for (const [artifact, mine] of groups) {
    if (mine.length) ctx.openTicket({ artifact, severity: 'critical', title: `Khung chưa qua Validator: ${mine.length} lỗi`, detail: mine.slice(0, 20).map((x) => `[${x.check}] ${x.message}`).join('\n') });
  }
}

/** Sinh khung tất định từ các artifact (dùng chung cho Dựng khung và bản vá khung của yêu cầu bổ sung). */
export async function generateKhung(ctx: AgentContext, input: TeamInput, packsDir?: string, skillSource?: SkillSource) {
  const raw = ctx.inputs as { design: DesignBundle; review: QualityReview; archReview?: ArchReview; criticReview?: CriticReview; acceptance?: Acceptance };
  const i = { ...designInputs(ctx.inputs), design: raw.design, review: raw.review, archReview: raw.archReview, criticReview: raw.criticReview, hasAcceptance: !!raw.acceptance };
  const pack = loadComposedPack(PACK_ID, packsDir);
  // Giao diện M11 không vào lúc dựng khung: bước build áp vào (Agent UX/UI chỉ vẽ), khung không phải dựng lại.
  const bp = blueprintOf(input, i, i.design, pack.version);
  const gen = generatePackage(bp, { packsDir });
  const all = gen.report.issues.filter((x) => x.severity === 'error');
  // Lỗi do mẫu của AIPSO (L-07): không Agent nào sửa được, không mở phiếu, không làm G3 trượt; ghi thành cảnh báo
  // "[lỗi mẫu AIPSO]" ở M4 và BAO-CAO-KHUNG.md để báo nhóm phát triển. Golden/CLI vẫn coi là lỗi.
  const fromAipso = all.filter(isAipsoTemplateError);
  const errors = all.filter((x) => !isAipsoTemplateError(x));
  const outDir = khungDir(input, bp.project.slug);
  // Skill thêm từ skills.sh: lấy, quét, chép vào .claude/skills/ (không có mạng thì bỏ qua, ghi lý do).
  const wanted = chosenSkills(input, ctx.inputs.skillCandidates as SkillCandidates | undefined);
  const packSkills = new Set([...gen.files.keys()].filter((p) => p.startsWith('.claude/skills/')).map((p) => p.split('/')[2]!));
  if (wanted.length) ctx.progress(`lấy ${wanted.length} skill từ skills.sh`);
  const extra = wanted.length && skillSource ? await fetchSkills(wanted, skillSource, packSkills) : { files: new Map<string, string>(), installs: wanted.map((c) => ({ id: c.id, ok: false, files: 0, hash: '', problem: 'không có nguồn tải skill' })) };
  if (extra.files.size) {
    for (const [p, c] of extra.files) gen.files.set(p, c);
    const names = extra.installs.filter((x) => x.ok).map((x) => wanted.find((c) => c.id === x.id)!);
    gen.files.set('CLAUDE.md', mergeSkillSection(gen.files.get('CLAUDE.md')!, names));
  }
  const report: ScaffoldReport = {
    slug: bp.project.slug,
    files: gen.files.size + 1,
    counts: { requirements: bp.requirements.length, entities: bp.entities.length, endpoints: bp.endpoints.length, pages: bp.pages.length, modules: bp.modules.length },
    validator: {
      errors: errors.length,
      warnings: gen.report.warnings + fromAipso.length,
      issues: [...errors.slice(0, 30).map((x) => `[${x.check}] ${x.message}`), ...fromAipso.slice(0, 10).map((x) => `${AIPSO_TEMPLATE_TAG} [${x.check}] ${x.message}`)],
    },
    outDir,
    // Theo nội dung file khung (không gồm BAO-CAO-KHUNG.md có mã lần chạy): G3 chạy lại khi khung đổi, bản vá khóa theo nó.
    contentHash: sha256(stableJson(Object.fromEntries([...gen.files].sort(([x], [y]) => (x < y ? -1 : 1))))),
    skills: extra.installs,
  };
  return { i, bp, files: gen.files, report, errors, prefix: outDir === '.' ? '' : `${outDir}/` };
}
