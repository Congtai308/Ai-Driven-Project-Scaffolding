import type { Approvals } from '@aipco/contracts';
import type { TeamTask } from '../types';
import { skillsFindTask } from './skills';
import type { SkillSource } from '../runtime/skills';
import { acceptTask } from './accept';
import { clarifyTask, coverageFor, levelOf, confirmTask, domainTask, fromDocs, proposeTask, specTask, type TeamInput } from './analysis';
import { archTask } from './arch';
import { approveDesignTask, designTask, scaffoldTask, type RescaffoldGuard, type ScaffoldWriter } from './build';
import { buildTeamTasks, type BuildOptions } from './build-agent';
import { archStressTask, criticTask, qualityTask } from './critic';
import { extractTasks } from './extract';
import { approveUiFinalTask, approveUiTask, uxDirectionTask, uxPagesTask, type UxOptions } from './ux';
import { uiBriefTask } from './ux-brief';
import { g3Task, type G3Runtime } from './g3';
import { testFilesTask, testPlanTask } from './test';

export * from './accept';
export * from './analysis';
export * from './arch';
export * from './build';
export * from './build-agent';
export * from './convert';
export * from './critic';
export * from './data';
export * from './extract';
export * from './g3';
export * from './nfr';
export * from './asklevel';
export * from './skills';
export * from './report';
export * from './project-report';
export * from './ux-brief';
export * from './ux';
export * from './test';
export * from './ux-gates';

export interface AipsoTeamOptions {
  input: TeamInput;
  approvals: Approvals;
  writer: ScaffoldWriter;
  /** Thư mục stack-packs (bản .vsix đóng gói kèm). */
  packsDir?: string;
  /** Agent UX/UI (E1): bật khi runner truyền thư mục skill và thư mục design/ui của dự án. */
  ux?: Omit<UxOptions, 'topic'>;
  /** G3 chạy thật + Agent sửa khung (UC-18, UC-24): có thì thêm việc g3 sau dựng khung. */
  runtime?: G3Runtime;
  /** Build Agent (UC-19): có khi người dùng yêu cầu build (input/build.json) và khung đã có blueprint.json. */
  build?: Omit<BuildOptions, 'runMode'>;
  /** Chặn dựng lại khung khi đã build (spec mục 7.2). */
  rescaffold?: RescaffoldGuard;
  /** Tìm và lấy skill trên skills.sh (S2-24); không có thì không tìm, khung chỉ có skill của Stack Pack. */
  skills?: SkillSource;
}

/** Đề tài đưa cho Agent UX/UI: có mockup mẫu thì giao diện theo mẫu, không theo phong cách web nào (kể cả "Theo SRS"). */
export function uxTopic(topic: TeamInput['topic'], mockup: unknown): TeamInput['topic'] {
  if (!mockup) return topic;
  const { webStyle: _s, webPalette: _p, ...rest } = topic;
  return rest;
}

/**
 * Đội Agent thật, bản POC theo SRS. Bắt buộc: Trích xuất (khi có tài liệu), Spec (đề xuất → chốt M2 → requirements),
 * Mô hình nghiệp vụ, chấm chất lượng G1 bằng code, Kiến trúc (G2a), thiết kế module (G2), điểm duyệt, dựng khung (G3).
 * Tick thêm ở M1 (input.agents, mặc định bật cả ba): Tiêu chí chấp nhận; Phản biện (AI chỉ bắt lỗi nặng 1 vòng + kiểm sức
 * chịu kiến trúc với lộ trình); UX/UI (khi có tùy chọn ux): ui-brief → chia hướng → duyệt M11 → vẽ đủ trang → duyệt giao diện.
 * Agent tắt thì không có trong kế hoạch; các việc phía sau khai báo đầu vào không bắt buộc nên Agent tổng tự xử lý.
 */
export function aipsoTasks(o: AipsoTeamOptions): TeamTask[] {
  const on = { accept: true, critic: true, ux: true, test: false, ...o.input.agents };
  const ux = o.ux && on.ux ? { ...o.ux, topic: uxTopic(o.input.topic, o.input.mockup), srsDesign: o.input.srsDesign, uiColors: o.input.uiColors, ...(o.input.mockup ? { mockup: o.input.mockup } : {}) } : null;
  // Agent Test (S2-83): tắt mặc định; người dùng yêu cầu build thì tự bật (test sinh trước code, G4 chạy test).
  const build = o.build && o.runtime ? o.build : null;
  const testStep = on.test ? 'design' : 'build';
  const testsOff = o.input.acceptance === false;
  const test = !testsOff && (on.test || build)
    ? [testPlanTask(o.input, testStep, o.packsDir), testFilesTask(o.input, testStep, o.writer, { packsDir: o.packsDir, aipsoDir: build?.rt.aipsoDir, afterG3: !!o.runtime })]
    : [];
  return [
    // Đầu vào "Từ tài liệu yêu cầu": Agent Trích xuất đọc song song từng phần rồi gộp (UC-20).
    ...(o.input.topic.source.kind === 'docs' ? extractTasks(o.input.docs, o.input.keepExtracted) : []),
    // Mức Nâng cao: Spec chấm bao phủ 10 khía cạnh trước khi đề xuất (S2-26).
    ...(levelOf(o.input) === 'advanced' ? [coverageFor(o.input)] : []),
    proposeTask(o.input),
    // Tìm skill theo ý người dùng ở M1, bằng code, song song phân tích (S2-24).
    ...(o.skills && o.input.topic.skillWishes?.length ? [skillsFindTask(o.input, o.skills)] : []),
    // Hỏi tiếp vòng 2 sau câu trả lời của người dùng (chỉ chế độ Có điểm duyệt; không gọi AI khi dùng đáp án đề xuất).
    // Mức Cơ bản 1 vòng; Nâng cao hỏi tiếp tới vòng 3.
    ...(levelOf(o.input) === 'advanced' ? [clarifyTask(o.input, 2), clarifyTask(o.input, 3)] : []),
    confirmTask(o.input),
    specTask(o.input),
    domainTask(o.input),
    ...(on.accept ? [acceptTask()] : []),
    qualityTask(),
    ...(on.critic ? [criticTask(fromDocs(o.input))] : []),
    archTask(o.input),
    // Phản biện kiểm sức chịu kiến trúc với lộ trình trước G2 (FR-55), chỉ ghi vào báo cáo.
    ...(on.critic ? [archStressTask()] : []),
    designTask(o.input, o.packsDir),
    approveDesignTask(o.input, o.approvals),
    // Agent UX/UI song song nhánh Kiến trúc và dựng khung; build chờ giao diện được duyệt (uiFinal là đầu vào không bắt buộc của build-preflight).
    ...(ux ? [uiBriefTask(o.input.topic, o.input.uiExtraPages ?? []), uxDirectionTask(ux), approveUiTask(o.input), uxPagesTask(ux, o.input), approveUiFinalTask(o.input, o.approvals)] : []),
    scaffoldTask(o.input, o.writer, o.packsDir, o.rescaffold, o.skills),
    ...(o.runtime ? [g3Task(o.input, o.runtime, { packsDir: o.packsDir })] : []),
    ...test,
    // Bước build chỉ có trong kế hoạch khi người dùng yêu cầu và có G3 chạy thật (đầu vào của build-preflight).
    ...(build ? buildTeamTasks({ ...build, runMode: o.input.runMode, changes: o.input.changes, verify: test.length > 0, ...(testsOff ? { acceptance: false } : {}), ...(o.packsDir ? { packsDir: o.packsDir } : {}) }) : []),
  ] as TeamTask[];
}
export * from './test-guard';
