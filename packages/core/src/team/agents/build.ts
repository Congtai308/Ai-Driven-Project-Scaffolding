import {
  ARTIFACT_PATHS,
  ScaffoldReport,
  type Acceptance,
  type Approvals,
  type ArchitectureDoc,
  type Confirmed,
  type DomainModel,
  type Proposal,
  type SpecDoc,
} from '@aipco/contracts';
import { assembleBlueprint, findCombo, DataDesign, InterfaceDesign, RequirementAnalysis, type Blueprint } from '@aipco/blueprint';
import type { LlmProvider, StructuredDeps } from '@aipco/llm';
import { z } from 'zod';
import { dataAgent, interfaceAgent, PROMPT_VERSIONS } from '../../agents';
import { generatePackage } from '../../generate';
import { loadComposedPack } from '../../packs';
import { sha256, stableJson } from '../../util';
import { validateBlueprint } from '../../validate';
import { AwaitUserError, type AgentContext, type TeamTask } from '../types';
import { bannedIn, type TeamInput } from './analysis';
import { answerMap, folderName, projectInput, toAnalysis } from './convert';

/** Thiết kế module: phần dữ liệu và giao diện của bộ khung, kèm kết quả phân tích đã chuyển dạng. */
export const DesignBundle = z.object({ analysis: RequirementAnalysis, data: DataDesign, iface: InterfaceDesign });
export type DesignBundle = z.infer<typeof DesignBundle>;

export const DesignApproval = z.object({ by: z.enum(['auto', 'user']), designHash: z.string() });

/** Ghi khung vào thư mục dự án; extension cài đặt (không ghi đè file người dùng). */
export interface ScaffoldWriter {
  write(files: Map<string, string>): Promise<{ written: number; skipped: string[] }>;
}

/** Bộ khung S1 (stack cố định). */
const PACK_ID = findCombo('react', 'nestjs').packId;

const WEB_PROMPT: Record<string, string> = { data: PROMPT_VERSIONS.data, 'interface-api': PROMPT_VERSIONS.interfaceApi, 'interface-ui': PROMPT_VERSIONS.interfaceUi };

/** Cho Agent thiết kế của bộ khung gọi AI qua cầu nối của Agent tổng (cache, model theo Settings, đếm token). */
function viaTeam(ctx: AgentContext): StructuredDeps {
  const provider: LlmProvider = {
    name: 'claude-code',
    model: 'aipso-team',
    complete: async (req) => {
      const key = req.mockKey ?? 'design';
      const res = await ctx.call({ promptVersion: `team-${WEB_PROMPT[key] ?? key}`, system: req.system, user: req.user, maxTokens: req.maxTokens });
      return { text: res.text, inputTokens: res.tokensIn, outputTokens: res.tokensOut };
    },
  };
  return { provider };
}

type DesignInputs = { proposal: Proposal; confirmed: Confirmed; spec: SpecDoc; domain: DomainModel; acceptance: Acceptance; architecture: ArchitectureDoc };

function blueprintOf(input: TeamInput, i: Pick<DesignInputs, 'confirmed'>, d: DesignBundle, packVersion: string): Blueprint {
  return assembleBlueprint({ input: projectInput(input.topic, i.confirmed), analysis: d.analysis, answers: answerMap(i.confirmed), data: d.data, iface: d.iface, tests: { tests: [] }, packVersion });
}

/** Agent thiết kế module (Design Module): dữ liệu, API, trang theo kiến trúc đã chọn. Cổng G2: Validator Blueprint 0 lỗi. */
export function designTask(input: TeamInput, packsDir?: string): TeamTask<DesignBundle> {
  return {
    id: 'design',
    agent: 'design',
    step: 'design',
    inputs: ['proposal', 'confirmed', 'spec', 'domain', 'acceptance', 'architecture'],
    output: { kind: 'design', path: ARTIFACT_PATHS.design, schema: DesignBundle },
    gateId: 'G2',
    gate: (d, inputs) => {
      const pack = loadComposedPack(PACK_ID, packsDir);
      const issues = validateBlueprint(blueprintOf(input, inputs as DesignInputs, d, pack.version));
      // Chữ Validator gói cấm (vào FRONTEND.md, API.md, DATABASE.md): bắt ngay ở G2 để Thiết kế viết lại.
      const banned = bannedIn({ data: d.data, iface: d.iface }).slice(0, 20).map((x) => `Chữ bị cấm (tùy chọn, nếu cần, TBD, TODO, v.v.) ở ${x}: viết lại cụ thể`);
      return [...issues.filter((x) => x.severity === 'error').slice(0, 30).map((x) => `[${x.check}] ${x.message}`), ...banned];
    },
    run: async (ctx) => {
      const i = ctx.inputs as DesignInputs;
      const pack = loadComposedPack(PACK_ID, packsDir);
      const analysis = toAnalysis(i.proposal, i.confirmed, i.spec, i.domain, i.acceptance, i.architecture);
      const pi = projectInput(input.topic, i.confirmed);
      const answers = { ...answerMap(i.confirmed), ...(ctx.feedback.length ? { _loi_lan_truoc: ctx.feedback.join('\n') } : {}) };
      const deps = viaTeam(ctx);
      const extra = { moHinhNghiepVu: i.domain, kienTruc: { mau: i.architecture.pattern, modules: i.architecture.modules } };
      const data = await dataAgent(deps, pi, analysis, answers, extra);
      const iface = await interfaceAgent(deps, pi, analysis, data, answers, pack.urls, { luongManHinh: i.acceptance.flows });
      return DesignBundle.parse({ analysis, data, iface });
    },
  };
}

/** Điểm duyệt sau bước Thiết kế ở chế độ "Có điểm duyệt" (FR-42). */
export function approveDesignTask(input: TeamInput, approvals: Approvals): TeamTask<z.infer<typeof DesignApproval>> {
  return {
    id: 'approve-design',
    agent: 'orchestrator',
    step: 'design',
    inputs: ['design', 'architecture'],
    output: { kind: 'designApproval', path: ARTIFACT_PATHS.designApproval, schema: DesignApproval },
    run: async (ctx) => {
      const designHash = sha256(stableJson(ctx.inputs.design));
      if (input.runMode === 'auto') return { by: 'auto', designHash };
      if (approvals.design?.hash === designHash) return { by: 'user', designHash };
      throw new AwaitUserError('M3', 'Thiết kế xong. Xem mẫu kiến trúc và các module rồi bấm "Duyệt thiết kế" để dựng khung.');
    },
  };
}

/** Dựng khung (Scaffold, không dùng AI) và Validator (cổng G3 phần tĩnh). Chỉ ghi vào dự án khi Validator 0 lỗi (FR-12). */
export function scaffoldTask(input: TeamInput, writer: ScaffoldWriter, packsDir?: string): TeamTask<ScaffoldReport> {
  return {
    id: 'scaffold',
    agent: 'scaffold',
    step: 'scaffold',
    inputs: ['confirmed', 'design', 'designApproval'],
    output: { kind: 'scaffold', path: ARTIFACT_PATHS.scaffold, schema: ScaffoldReport },
    gateId: 'G3',
    gate: (d) => (d.validator.errors ? d.validator.issues : []),
    run: async (ctx) => {
      const i = ctx.inputs as { confirmed: Confirmed; design: DesignBundle };
      const pack = loadComposedPack(PACK_ID, packsDir);
      const bp = blueprintOf(input, i, i.design, pack.version);
      const gen = generatePackage(bp, { packsDir, meta: { projectId: input.projectId, runId: ctx.runId } });
      const errors = gen.report.issues.filter((x) => x.severity === 'error');
      const outDir = folderName(input.topic.name, bp.project.slug);
      let skipped: string[] = [];
      if (!errors.length) skipped = (await writer.write(new Map([...gen.files].map(([p, c]) => [`${outDir}/${p}`, c])))).skipped;
      // Sửa tại nguồn (FR-57): chữ mơ hồ trong REQUIREMENTS.md đến từ phân tích (Spec); lỗi còn lại do thiết kế module.
      else {
        const fromSpec = (x: (typeof errors)[number]) => x.check === 'mơ-hồ' && x.message.startsWith('docs/REQUIREMENTS.md');
        const groups: [string, typeof errors][] = [['spec', errors.filter(fromSpec)], ['design', errors.filter((x) => !fromSpec(x))]];
        for (const [artifact, mine] of groups) {
          if (mine.length) ctx.openTicket({ artifact, severity: 'critical', title: `Khung chưa qua Validator: ${mine.length} lỗi`, detail: mine.slice(0, 20).map((x) => `[${x.check}] ${x.message}`).join('\n') });
        }
      }
      return {
        slug: bp.project.slug,
        files: gen.files.size,
        counts: { requirements: bp.requirements.length, entities: bp.entities.length, endpoints: bp.endpoints.length, pages: bp.pages.length, modules: bp.modules.length },
        validator: {
          errors: errors.length,
          warnings: gen.report.warnings,
          issues: [...errors.slice(0, 30).map((x) => `[${x.check}] ${x.message}`), ...skipped.map((p) => `Không ghi đè file có sẵn: ${p}`)],
        },
        outDir,
      };
    },
  };
}
