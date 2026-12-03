import { z } from 'zod';
import { EnvReport } from './env.js';
import { AiStatus, LlmAgent, ModelPreset } from './models.js';
import { ProjectSummary } from './projects.js';
import { UsageLimits, UsageReport } from './usage.js';
import { ProjectFile } from './store.js';
import { TeamSnapshot } from './team.js';

export const ScreenId = z.enum(['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11']);
export type ScreenId = z.infer<typeof ScreenId>;

/** Màn mở tab riêng để đặt cạnh code; các màn còn lại dùng chung một tab chính. */
export const OWN_TAB_SCREENS: readonly ScreenId[] = ['M3', 'M8'];

export const SCREEN_TITLE: Record<ScreenId, string> = {
  M0: 'Dự án',
  M1: 'Dự án mới',
  M2: 'Chức năng & hỏi lại',
  M3: 'Đội Agent',
  M4: 'Kết quả',
  M5: 'GitHub',
  M6: 'Story',
  M7: 'Usage & hạn mức',
  M8: 'Dashboard',
  M9: 'Kiểm tra môi trường',
  M10: 'Bộ tri thức',
  M11: 'Duyệt giao diện',
};

/** Chỉ mở bằng trình duyệt các địa chỉ trên máy (website do AIPSO chạy). */
const LocalUrl = z.url({ protocol: /^https?$/, hostname: /^(localhost|127\.0\.0\.1)$/ });

/** Webview → extension. Mọi thông điệp đều qua parseToExtension. */
export const ToExtension = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('navigate'), screen: ScreenId }),
  z.object({ type: z.literal('openExternal'), url: LocalUrl }),
  z.object({ type: z.literal('env.recheck') }),
  z.object({ type: z.literal('run.demo') }),
  z.object({ type: z.literal('run.pause') }),
  z.object({ type: z.literal('run.resume') }),
  z.object({ type: z.literal('ai.probe') }),
  z.object({ type: z.literal('ai.setKey') }),
  z.object({ type: z.literal('projects.action'), id: z.uuid(), action: z.enum(['open', 'remove', 'relocate', 'restore', 'resume', 'propose', 'build']) }),
  z.object({ type: z.literal('m1.pickDir') }),
  z.object({ type: z.literal('m1.pickDocs') }),
  z.object({ type: z.literal('m1.clearDocs') }),
  /** Bản nháp form M1; extension kiểm lại bằng NewProjectForm. */
  z.object({ type: z.literal('m1.create'), draft: z.record(z.string(), z.unknown()) }),
  z.object({ type: z.literal('limits.save'), limits: UsageLimits }),
]);
export type ToExtension = z.infer<typeof ToExtension>;

/** Extension → webview. */
export const ToWebview = z.discriminatedUnion('type', [
  z.object({ type: z.literal('state'), screen: ScreenId, project: ProjectFile.nullable(), env: EnvReport.nullable() }),
  z.object({ type: z.literal('env.report'), report: EnvReport }),
  z.object({ type: z.literal('run.snapshot'), snapshot: TeamSnapshot }),
  z.object({ type: z.literal('ai.status'), status: AiStatus }),
  z.object({ type: z.literal('projects.list'), projects: z.array(ProjectSummary) }),
  z.object({ type: z.literal('usage.report'), report: UsageReport, ai: AiStatus.pick({ mode: true, apiKeySet: true }) }),
  z.object({ type: z.literal('m1.state'), state: z.lazy(() => NewProjectState) }),
  z.object({ type: z.literal('error'), message: z.string() }),
]);
export type ToWebview = z.infer<typeof ToWebview>;

/** Trả null khi thông điệp sai kiểu; không ném lỗi. */
export function parseToExtension(raw: unknown): ToExtension | null {
  const r = ToExtension.safeParse(raw);
  return r.success ? r.data : null;
}

/** Trạng thái M1 extension gửi xuống: thư mục, tài liệu đã chọn, cảnh báo, bảng model, lỗi kiểm form. */
export const NewProjectState = z.object({
  dir: z.string().nullable(),
  /** Thư mục đã có .aipso/ (UC-04 1a). */
  dirHasProject: z.boolean(),
  docs: z.array(z.string()),
  /** Thành phần môi trường còn thiếu (UC-04 1b). */
  envMissing: z.array(z.string()),
  /** Đã hết hạn mức tháng và chọn tạm dừng (UC-04 6a). */
  limitOver: z.boolean(),
  presets: z.record(ModelPreset, z.record(LlmAgent, z.string())),
  modelIds: z.array(z.string()),
  preset: ModelPreset,
  models: z.record(LlmAgent, z.string()),
  errors: z.record(z.string(), z.string()),
});
export type NewProjectState = z.infer<typeof NewProjectState>;
