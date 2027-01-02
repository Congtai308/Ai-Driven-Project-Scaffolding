import { ProjectCost } from './project-cost.js';
import { z } from 'zod';
import { ChangeIntake, ChangeRequest } from './change.js';
import { DashboardView, StoryView } from './dashboard.js';
import { SidebarState } from './sidebar.js';
import { KnowledgeSystem } from './knowledge.js';
import { GithubView } from './github.js';
import { EnvReport } from './env.js';
import { AiStatus, LlmAgent, ModelPreset } from './models.js';
import { TestLevel, ProjectSummary } from './projects.js';
import { UsageLimits, UsageReport } from './usage.js';
import { Feature, ProjectFile } from './store.js';
import { ArchReview, ArchitectureDoc, UiDoc, Confirmed, CriticReview, Extracted, FollowUps, Coverage, Proposal, SkillCandidate, SkillCandidates, QualityReview, ScaffoldReport, G3Report, G3Step, BuildPartResult, BuildRequest } from './artifacts.js';
import { TeamSnapshot } from './team.js';
import { SettingsPatch, SettingsView } from './settings.js';

/** Bộ lọc M0 gửi kèm khi mở màn (vd. "Cần bạn" ở thanh bên mở M0 lọc sẵn dự án chờ bạn). */
export const NavFilter = z.enum(['all', 'web', 'running', 'waiting', 'paused', 'done', 'missing']);
export type NavFilter = z.infer<typeof NavFilter>;

export const ScreenId = z.enum(['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12']);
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
  M12: 'Cài đặt',
};

/** Chỉ mở bằng trình duyệt các địa chỉ trên máy (website do AIPSO chạy). */
const LocalUrl = z.url({ protocol: /^https?$/, hostname: /^(localhost|127\.0\.0\.1)$/ });

/** Webview → extension. Mọi thông điệp đều qua parseToExtension. */
export const ToExtension = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('navigate'), screen: ScreenId, filter: NavFilter.optional() }),
  z.object({ type: z.literal('openExternal'), url: LocalUrl }),
  z.object({ type: z.literal('env.recheck') }),
  // M9 (S2-132): cài công cụ còn thiếu và đăng nhập Claude trong terminal.
  z.object({ type: z.literal('env.installNode') }),
  z.object({ type: z.literal('env.installGit') }),
  z.object({ type: z.literal('env.installClaude') }),
  z.object({ type: z.literal('env.login') }),
  z.object({ type: z.literal('run.demo') }),
  z.object({ type: z.literal('run.pause') }),
  z.object({ type: z.literal('run.stop') }),
  z.object({ type: z.literal('run.resume') }),
  /** Hủy hẹn tự chạy tiếp khi gói Claude mở lại. */
  z.object({ type: z.literal('run.cancelAutoResume') }),
  z.object({ type: z.literal('ai.probe') }),
  z.object({ type: z.literal('ai.setKey') }),
  // review: mở màn duyệt (M2/M3/M11) của dự án mà không chạy đội Agent.
  z.object({ type: z.literal('projects.action'), id: z.uuid(), action: z.enum(['open', 'remove', 'relocate', 'restore', 'resume', 'propose', 'build', 'review', 'github', 'addSkill', 'stop']), screen: z.enum(['M2', 'M3', 'M11']).optional() }),
  z.object({ type: z.literal('m1.pickDir') }),
  z.object({ type: z.literal('m1.pickDocs') }),
  z.object({ type: z.literal('m1.clearDocs') }),
  /** M1: chọn / bỏ mockup mẫu (S2-139). */
  z.object({ type: z.literal('m1.pickMockup') }),
  z.object({ type: z.literal('m1.clearMockup') }),
  /** Bản nháp form M1; extension kiểm lại bằng NewProjectForm. */
  z.object({ type: z.literal('m1.create'), draft: z.record(z.string(), z.unknown()) }),
  z.object({ type: z.literal('m1.writeSrs'), name: z.string().max(80), description: z.string().max(4000) }),
  /** M1: tìm skill trên skills.sh theo chữ người dùng gõ ở ô skill. */
  z.object({ type: z.literal('skills.search'), query: z.string().trim().min(2).max(80) }),
  z.object({ type: z.literal('limits.save'), limits: UsageLimits }),
  /** M2: chốt bộ chức năng, câu trả lời và khóa stack (FR-04, FR-06) rồi chạy tiếp. */
  z.object({ type: z.literal('m2.confirm'), features: z.array(Feature).min(1), answers: z.record(z.string(), z.string()), stackLocked: z.literal(true), skills: z.array(z.string().max(200)).max(30).optional() }),
  /** Điểm duyệt sau Thiết kế ở chế độ "Có điểm duyệt" (FR-42). */
  z.object({ type: z.literal('design.approve') }),
  /** M3: gửi mọi lỗ hổng Phản biện còn ghi nhận cho Agent sở hữu sửa rồi chạy tiếp (L-49). */
  z.object({ type: z.literal('critic.fix'), index: z.number().int().nonnegative().optional() }),
  /** M3: chọn mẫu kiến trúc khác mẫu code chấm cao nhất; Agent Kiến trúc và Thiết kế làm lại theo mẫu đó. */
  z.object({ type: z.literal('design.choosePattern'), pattern: z.string().regex(/^[a-z][a-z-]{1,40}$/) }),
  /** Yêu cầu bổ sung sau khi xong 4 bước (S2-75): gửi, duyệt phần AIPSO hiểu (M2), hủy. */
  z.object({ type: z.literal('change.submit'), text: z.string().trim().min(1).max(4000) }),
  z.object({ type: z.literal('change.approve'), id: z.string().regex(/^CR-\d{2,}$/) }),
  z.object({ type: z.literal('change.cancel'), id: z.string().regex(/^CR-\d{2,}$/) }),
  /** M8: chọn dự án xem trên Dashboard (null = tất cả). */
  z.object({ type: z.literal('dashboard.select'), id: z.string().nullable() }),
  /** M5: bật/tắt công tắc Cấu hình GitHub. */
  z.object({ type: z.literal('gh.option'), key: z.enum(['autoPush', 'pushModuleBranches']), value: z.boolean() }),
  /** Tab File: mở một file trong thư mục khung (đường dẫn tương đối, extension kiểm nằm trong khung). */
  z.object({ type: z.literal('file.open'), path: z.string().min(1).max(260) }),
  /** Tab Cấu hình: đổi cách chạy của dự án đang mở. */
  z.object({ type: z.literal('project.options'), runMode: z.enum(['auto', 'review']), workers: z.number().int().min(1).max(6), buildAfterScaffold: z.boolean(), compareUi: z.boolean().optional(), acceptance: z.boolean().optional(), testLevels: z.array(TestLevel).optional() }),
  /** Khung bên: mở Cài đặt AIPSO hoặc trợ giúp. */
  z.object({ type: z.literal('sidebar.command'), cmd: z.enum(['settings', 'help']) }),
  /** M4: Build đủ chức năng (UC-19), lần lượt (mặc định) hoặc song song bằng git worktree. */
  z.object({ type: z.literal('build.start'), mode: z.enum(['sequential', 'parallel']) }),
  /** M4: xác nhận dựng lại khung dù đã build (ghi đè code đã build, spec mục 7.2). */
  z.object({ type: z.literal('build.rescaffold') }),
  /** M4: bật DB, chạy web, chờ health rồi mở trình duyệt. */
  z.object({ type: z.literal('build.openWebsite') }),
  /** M4 "Xuất SRS nộp" (S2-137): chụp web đã build và ghép vào file Word. */
  z.object({ type: z.literal('build.exportSrs') }),
  /** Tài liệu bàn giao và kiểm thử lại (S2-150). */
  z.object({ type: z.literal('handover.make'), kind: z.enum(['guide', 'deploy', 'report']) }),
  z.object({ type: z.literal('handover.test') }),
  /** Mở tài liệu đã tạo, không làm lại (S2-156). */
  z.object({ type: z.literal('handover.open'), kind: z.enum(['guide', 'deploy', 'report']) }),
  /** M4 "Deploy" (S2-145): chạy bản thật trên máy bằng Docker; mở link công khai tạm; dừng. */
  z.object({ type: z.literal('build.deploy') }),
  z.object({ type: z.literal('build.deployPublic') }),
  z.object({ type: z.literal('build.deployStop') }),
  z.object({ type: z.literal('build.deployCancel') }),
  /** M4 "Deploy lên VPS" và các nút mở file soạn sẵn (S2-151). */
  z.object({ type: z.literal('build.deployVps') }),
  z.object({ type: z.literal('vps.open'), target: z.enum(['folder', 'env', 'script']) }),
  /** Mở hoặc sao chép link đang hiện ở M4 (S2-147); địa chỉ lấy ở extension, không nhận từ webview. */
  z.object({ type: z.literal('build.deployOpen'), target: z.enum(['local', 'lan', 'online']) }),
  z.object({ type: z.literal('build.deployCopy'), target: z.enum(['local', 'lan', 'online']) }),
  /** M4: mở thư mục dự án hoặc PROMPT.md của khung. */
  z.object({ type: z.literal('result.open'), target: z.enum(['folder', 'prompt', 'report', 'advice']) }),
  /** M4: hỏi Agent tư vấn độc lập (một lời gọi AI, chỉ khi bấm). */
  z.object({ type: z.literal('result.advice') }),
  /** M11 (FR-69): chọn hướng giao diện, gõ yêu cầu sửa, duyệt giao diện, mở trang tổng bằng trình duyệt. */
  z.object({ type: z.literal('ui.choose'), direction: z.string().regex(/^[a-z][a-z-]*$/) }),
  /**
   * Không có scope: extension kiểm, giống đổi nghiệp vụ thì hỏi lại (ui.confirmBusiness) thay vì ghi.
   * 'business': người dùng xác nhận đổi nghiệp vụ → mở phiếu cho Spec và Mô hình nghiệp vụ; 'ui': chỉ sửa giao diện.
   */
  /** M11: vẽ thêm một trang (route) ngoài trang đại diện. */
  z.object({ type: z.literal('ui.addPage'), route: z.string().trim().min(1).max(200).startsWith('/') }),
  z.object({ type: z.literal('ui.request'), text: z.string().trim().min(3).max(2000), scope: z.enum(['ui', 'business']).optional() }),
  z.object({ type: z.literal('ui.approve') }),
  /** M11: đổi màu giao diện theo SRS; rỗng là về màu trong tài liệu (S2-134). */
  z.object({ type: z.literal('ui.colors'), colors: z.record(z.string(), z.string().regex(/^#[0-9a-fA-F]{6}$/)) }),
  z.object({ type: z.literal('ui.openBrowser') }),
  /** M11 xin ảnh chụp của tab vừa mở (S2-80: view chỉ mang ảnh trang đầu mỗi hướng). */
  z.object({ type: z.literal('ui.shots'), paths: z.array(z.string().max(200)).min(1).max(8) }),
  /** M10 Bộ tri thức: thêm, sao chép, lưu, xóa loại của tôi; nhập, xuất file JSON. */
  z.object({ type: z.literal('kb.add') }),
  z.object({ type: z.literal('kb.copy'), id: z.string().max(60) }),
  z.object({ type: z.literal('kb.save'), id: z.string().max(60), system: KnowledgeSystem }),
  z.object({ type: z.literal('kb.remove'), id: z.string().max(60) }),
  z.object({ type: z.literal('kb.import') }),
  z.object({ type: z.literal('kb.export') }),
  z.object({ type: z.literal('kb.srsCopy') }),
  z.object({ type: z.literal('kb.srsOpen') }),
  /** M6 Story: xuất báo cáo Markdown của dự án đang xem (hỏi chỗ lưu). */
  z.object({ type: z.literal('story.export') }),
  /** M5 GitHub: đọc lại, khởi tạo git cho khung, đẩy lên repo private, mở repo, chép lệnh clone. */
  z.object({ type: z.literal('gh.refresh') }),
  z.object({ type: z.literal('gh.init') }),
  z.object({ type: z.literal('gh.push') }),
  z.object({ type: z.literal('gh.open') }),
  z.object({ type: z.literal('gh.copyClone') }),
  /** M5 Kho: tên repo (chỉ trước lần đẩy đầu), topics, nhánh chính. null = theo mặc định của AIPSO. */
  z.object({ type: z.literal('gh.config'), repoName: z.string().max(60).nullable(), topics: z.array(z.string().max(50)).max(20), branch: z.string().max(100).nullable() }),
  /** M12 Cài đặt: đổi một Settings aipso.*; mở settings.json của người dùng. */
  z.object({ type: z.literal('settings.set'), patch: SettingsPatch }),
  z.object({ type: z.literal('settings.openJson') }),
]);
export type ToExtension = z.infer<typeof ToExtension>;

/** Extension → webview. */
export const ToWebview = z.discriminatedUnion('type', [
  z.object({ type: z.literal('state'), screen: ScreenId, project: ProjectFile.nullable(), env: EnvReport.nullable(), filter: NavFilter.optional() }),
  z.object({ type: z.literal('env.report'), report: EnvReport }),
  z.object({ type: z.literal('run.snapshot'), snapshot: TeamSnapshot }),
  z.object({ type: z.literal('ai.status'), status: AiStatus }),
  z.object({ type: z.literal('projects.list'), projects: z.array(ProjectSummary) }),
  z.object({
    type: z.literal('usage.report'),
    report: UsageReport,
    ai: AiStatus.pick({ mode: true, apiKeySet: true }),
    /** Gói Claude (S2-89): giá gói, sức chứa ước tính, token chưa cache tháng này (lời gọi AI + Build), tỉ giá. null = API key. */
    plan: z.object({ usdPerMonth: z.number().positive(), tokensPerMonth: z.number().positive(), monthTokens: z.number().nonnegative(), vndPerUsd: z.number().positive() }).nullable().optional(),
  }),
  /** M8 Dashboard: chỉ số thật của các dự án trên máy. */
  z.object({ type: z.literal('dashboard.state'), view: DashboardView }),
  /** Khung bên: số đếm, dự án gần đây, đội Agent, môi trường, hạn mức, kết nối AI. */
  z.object({ type: z.literal('sidebar.state'), state: SidebarState }),
  /** M6 Story: dòng thời gian của dự án đang mở (null = chưa chọn dự án). */
  z.object({ type: z.literal('story.state'), view: StoryView.nullable() }),
  z.object({ type: z.literal('m1.state'), state: z.lazy(() => NewProjectState) }),
  /** Kết quả tìm skill cho ô skill ở M1 (đã lọc stack, xếp nguồn tin cậy trước); error khi mất mạng. */
  z.object({ type: z.literal('skills.results'), query: z.string(), results: z.array(SkillCandidate), error: z.string().nullable() }),
  z.object({ type: z.literal('error'), message: z.string() }),
  /** M10: loại có sẵn, loại của tôi, loại vừa thêm/lưu để chọn, lỗi kiểm cấu trúc. */
  z.object({ type: z.literal('gh.state'), view: GithubView }),
  /** M11: yêu cầu vừa gửi giống đổi nghiệp vụ (term: từ khóa của đề khớp được), hỏi người dùng có mở phiếu không. */
  z.object({ type: z.literal('ui.confirmBusiness'), text: z.string(), term: z.string() }),
  /** M11: ảnh chụp đã xin (đường dẫn → data URI). */
  z.object({ type: z.literal('ui.shots'), shots: z.record(z.string(), z.string()) }),
  z.object({ type: z.literal('kb.state'), builtIn: z.array(KnowledgeSystem), mine: z.array(KnowledgeSystem), select: z.string().nullable(), error: z.string().nullable() }),
  /** M12 Cài đặt: bảng model, gói nhanh, Settings hiện tại (AiStatus đi riêng qua ai.status). */
  z.object({ type: z.literal('settings.state'), view: SettingsView }),
  /** Dự án đang làm việc (M2, M3, M4); null khi chưa chọn dự án. */
  z.object({ type: z.literal('project.view'), view: z.lazy(() => ProjectView).nullable() }),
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
  /** File SRS AI vừa viết (S2-129): màn chuyển sang "Tài liệu". */
  srsFile: z.string().optional(),
  /** Mockup mẫu đang chọn (S2-139). */
  mockup: z.string().optional(),
  /** Màu đọc được ở mục Giao diện của tài liệu đang chọn (S2-134); không có bảng màu thì không có khóa. */
  srsColors: z.array(z.string()).optional(),
  /** Thành phần môi trường còn thiếu (UC-04 1b). */
  envMissing: z.array(z.string()),
  /** Đã hết hạn mức tháng và chọn tạm dừng (UC-04 6a). */
  limitOver: z.boolean(),
  presets: z.record(ModelPreset, z.record(LlmAgent, z.string())),
  modelIds: z.array(z.string()),
  preset: ModelPreset,
  models: z.record(LlmAgent, z.string()),
  errors: z.record(z.string(), z.string()),
  /** Loại hệ thống chọn được ở "Bộ tri thức" (có sẵn + của tôi). */
  systems: z.array(z.object({ name: z.string(), features: z.number().int(), mine: z.boolean() })).default([]),
});
export type NewProjectState = z.infer<typeof NewProjectState>;

/** Dữ liệu dự án đang làm việc cho M2 (đề xuất, câu hỏi), M3 (điểm duyệt thiết kế) và M4 (kết quả). */
/** Gợi ý của Agent tư vấn độc lập (S2-121), lưu ở .aipso/metrics/advice.json. */
/** request: câu yêu cầu viết sẵn, đưa thẳng vào "Yêu cầu bổ sung". */
const AdviceItem = z.object({ title: z.string().min(1), detail: z.string().min(1), request: z.string().optional() });
/** 20 chỉ là chặn phình; số mục do Agent quyết theo dự án. */
export const Advice = z.object({ upgrades: z.array(AdviceItem).max(20), watch: z.array(AdviceItem).max(20), tokens: z.number() });
export type Advice = z.infer<typeof Advice>;

export const ProjectView = z.object({
  advice: Advice.nullable().optional(),
  /** Lần "Chạy kiểm thử" gần nhất (S2-150). */
  testRun: z.object({ at: z.string(), steps: z.array(G3Step) }).optional(),
  /** Bản deploy trên máy (S2-147): link chỉ có khi web còn trả lời. */
  deploy: z.object({ state: z.enum(['off', 'busy', 'on']), step: z.string().optional(), url: z.string().optional(), lan: z.string().optional(), public: z.string().optional(), canStop: z.boolean().optional() }).optional(),
  dir: z.string(),
  name: z.string(),
  runMode: z.enum(['auto', 'review']),
  /** Đề xuất của Spec Agent và mã băm (M2 gửi lại để biết đã xem đúng bản). */
  proposal: z.object({ hash: z.string(), data: Proposal }).nullable(),
  /** Câu hỏi nối tiếp (vòng 2) của Spec sau câu trả lời của người dùng. */
  followups: FollowUps.nullable().optional(),
  /** Mức Nâng cao: tài liệu đã quyết khía cạnh nào trong K1–K10 (S2-26). */
  coverage: Coverage.nullable().optional(),
  /** Skill tìm được trên skills.sh theo ý người dùng ở M1 (S2-24) và skill đã chọn ở M2 (null: chưa chọn). */
  skillCandidates: SkillCandidates.nullable().optional(),
  skillsPicked: z.array(z.string()).nullable().optional(),
  confirmed: Confirmed.nullable(),
  /** Câu trả lời đã lưu ở input/answers.json (khớp đề xuất hiện tại). */
  answers: z.record(z.string(), z.string()).nullable(),
  review: QualityReview.nullable(),
  /** Lỗ hổng của Agent Phản biện (tick thêm); không bật hoặc dữ liệu cũ thì không có. */
  criticReview: CriticReview.nullable().optional(),
  /** Lỗ hổng Agent đã sửa xong (lấy từ phiếu đã đóng), để hiện tiến độ sửa (S2-151). */
  fixedIssues: z.array(z.object({ target: z.string(), message: z.string() })).optional(),
  /** Giờ (ISO) extension hẹn tự chạy tiếp sau khi hết hạn mức gói Claude; không hẹn thì không có. */
  autoResumeAt: z.string().nullable().optional(),
  architecture: ArchitectureDoc.nullable(),
  /** Kiểm sức chịu kiến trúc với lộ trình (FR-55). */
  archReview: ArchReview.nullable().optional(),
  /** Kết quả Agent UX/UI (M11, M4). */
  ui: UiDoc.nullable().optional(),
  /** Ảnh chụp: đường dẫn trong .aipso/design/ui → URI webview (extension điền). */
  uiShots: z.record(z.string(), z.string()).optional(),
  /** Hướng người dùng vừa chọn ở M11 (input/ui-choice.json); khác ui.chosen nghĩa là Agent UX/UI đang/sẽ vẽ lại. */
  uiChoice: z.string().nullable().optional(),
  /** Giao diện theo SRS (S2-134): màu trong tài liệu và màu đang dùng (sau khi đổi ở M11). */
  uiSrsColors: z.object({ base: z.record(z.string(), z.string()), current: z.record(z.string(), z.string()) }).optional(),
  /** Trang của thiết kế chưa có mockup (route, tên): M11 cho bấm "Vẽ thêm". */
  uiMorePages: z.array(z.object({ route: z.string(), name: z.string() })).optional(),
  /** Người dùng đã bấm "Duyệt giao diện" cho bản ui.json hiện tại. */
  uiApproved: z.boolean().optional(),
  designHash: z.string().nullable(),
  designApproved: z.boolean(),
  scaffold: ScaffoldReport.nullable(),
  /** G3 chạy thật trên khung (design/g3.json); chưa chạy thì không có. */
  g3: G3Report.nullable().optional(),
  /** Tài liệu bàn giao đã tạo (S2-156); stale: nên tạo lại. */
  docs: z.object({ guide: z.object({ stale: z.boolean() }).optional(), deploy: z.object({ stale: z.boolean() }).optional(), report: z.object({ stale: z.boolean() }).optional() }).optional(),
  /** Kiểm SEO bằng code (S2-155); chưa có khung thì không có. */
  seo: z.object({ ready: z.boolean(), noAlt: z.array(z.string()) }).optional(),
  /** Token cả dự án (mọi lần chạy): lời gọi AI (runs/<id>/calls.jsonl) và Build (token mới, không tính đọc cache). */
  usage: z
    .object({
      tokensIn: z.number().int().nonnegative(),
      tokensOut: z.number().int().nonnegative(),
      byAgent: z.array(z.object({ agent: z.string(), tokensIn: z.number().int().nonnegative(), tokensOut: z.number().int().nonnegative(), calls: z.number().int().nonnegative() })),
    })
    .optional(),
  /** Chi phí AI cả dự án qua mọi lần chạy: tổng, một lần chạy không lỗi, phần do lỗi (L-50). */
  cost: ProjectCost.optional(),
  /** Build Agent: yêu cầu build (input/build.json), kết quả từng phần (modules/<phần>/module.json), số worker của M1. */
  build: z.object({ request: BuildRequest.nullable(), parts: z.array(BuildPartResult), workers: z.number().int().min(1) }).optional(),
  /**
   * Tiến độ chức năng (M3, S2-86): mỗi requirement, module chứa nó, phần build phụ trách (mã việc build-…), thứ tự build,
   * số test nghiệm thu. Có từ khi Spec viết xong requirement; phần build chỉ có khi đã dựng khung.
   */
  reqs: z.array(z.object({
    id: z.string(),
    title: z.string(),
    desc: z.string().default(''),
    module: z.string().nullable(),
    part: z.string().nullable(),
    order: z.number().int().nonnegative(),
    tests: z.number().int().nonnegative(),
  })).optional(),
  /**
   * Quy đổi tiền ở M3 (S2-88): giá USD / 1 triệu token theo model đang đặt của từng Agent và tỉ giá VNĐ (Settings
   * aipso.cost.vndPerUsd). Extension điền; webview tính tiền từ token của từng việc.
   */
  pricing: z.object({
    vndPerUsd: z.number().positive(),
    /**
     * Gói Claude (S2-89): giá gói tháng (USD) và sức chứa ước tính (token chưa cache mỗi tháng). Tiền gói của một lần chạy =
     * token chưa cache × giá gói ÷ sức chứa. null = dùng API key.
     */
    plan: z.object({ usdPerMonth: z.number().positive(), tokensPerMonth: z.number().positive() }).nullable().default(null),
    agents: z.record(z.string(), z.object({ model: z.string(), usdInPerM: z.number().nonnegative(), usdOutPerM: z.number().nonnegative() })),
  }).optional(),
  /** Tab File: tài liệu chính có trong thư mục khung (đường dẫn tương đối). */
  files: z.array(z.string()).optional(),
  /** Tab Cấu hình: cách chạy hiện tại của dự án (input/run-options.json). */
  options: z.object({ runMode: z.enum(['auto', 'review']), workers: z.number().int(), buildAfterScaffold: z.boolean(), compareUi: z.boolean().optional(), acceptance: z.boolean().optional(), testLevels: z.array(TestLevel).optional(), agents: z.object({ accept: z.boolean(), critic: z.boolean() }).optional() }).nullable().optional(),
  /** Yêu cầu Agent Trích xuất đọc từ tài liệu (đầu vào "Từ tài liệu yêu cầu"). */
  extracted: Extracted.nullable().optional(),
  /** Từ khóa nghiệp vụ của đề (Mô hình nghiệp vụ): M11 nhận ra yêu cầu đổi nghiệp vụ để hỏi mở phiếu. */
  businessTerms: z.array(z.string()).optional(),
  /** Đội Agent đang chạy (extension điền): here = chạy chính dự án này; name = tên dự án đang chạy. Không chạy thì null. */
  busy: z.object({ here: z.boolean(), name: z.string() }).nullable().optional(),
  /** Đã xong cả 4 bước (khung qua G3, build xong phần tích hợp): mở ô "Yêu cầu bổ sung" (S2-75). */
  done4: z.boolean().optional(),
  /** Các yêu cầu bổ sung của dự án, theo mã. */
  changes: z.array(ChangeRequest).optional(),
  /** Phần AIPSO hiểu của yêu cầu đang chờ duyệt ở M2 ("Có điểm duyệt"). */
  changeIntake: z.object({ id: z.string(), intake: ChangeIntake }).nullable().optional(),
});
export type ProjectView = z.infer<typeof ProjectView>;
