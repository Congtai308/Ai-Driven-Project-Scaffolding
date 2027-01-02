import { z } from 'zod';
import { ProjectCost } from './project-cost.js';
import { PipelineStep } from './steps.js';

const Int = z.number().int().nonnegative();

/** Một lần chạy đội Agent trên Dashboard (M8), đọc từ .aipso/runs/<id>/run.json. */
export const DashboardRun = z.object({
  project: z.string(),
  runId: z.string(),
  startedAt: z.string(),
  status: z.enum(['running', 'done', 'paused', 'failed']),
  minutes: z.number().nonnegative().nullable(),
  tokens: Int,
  pauseReason: z.string().nullable(),
});
export type DashboardRun = z.infer<typeof DashboardRun>;

const StepState = z.enum(['pending', 'running', 'done', 'paused', 'failed']);

/** Một dòng bảng "Theo dự án" trên Dashboard. */
export const DashboardProjectRow = z.object({
  id: z.string(),
  name: z.string(),
  steps: z.object({ analyze: StepState, design: StepState, scaffold: StepState, build: StepState }),
  runs: Int,
  tokens: Int,
  /** Tiền quy đổi theo giá API (USD), như kpi.valueUsd. */
  valueUsd: z.number().nonnegative().default(0),
  /** Token chưa cache (lời gọi AI + Build bỏ phần đọc lại cache): tính tiền theo gói Claude (S2-89). */
  freshTokens: z.number().nonnegative().default(0),
  /** Chi phí cả dự án: tổng và một lần chạy không lỗi (L-50), cùng nguồn với M3. */
  cost: ProjectCost.optional(),
  minutes: z.number().nonnegative().nullable(),
  tasksDone: Int,
  tasksTotal: Int,
  g4Passed: Int,
  g4Total: Int,
  lastRunAt: z.string().nullable(),
  lastStatus: z.enum(['running', 'done', 'paused', 'failed']).nullable(),
  /** Token theo ngày của 14 ngày gần nhất (cũ trước), cộng từ các lần chạy; cho đường nhỏ trên Dashboard. */
  spark: z.array(Int).default([]),
});
export type DashboardProjectRow = z.infer<typeof DashboardProjectRow>;

/** Một việc cần xử lý trên Dashboard; action cho biết nút đi đâu. */
export const DashboardIssue = z.object({
  tone: z.enum(['neg', 'warn', 'blue']),
  title: z.string(),
  detail: z.string(),
  projectId: z.string().nullable(),
  project: z.string().nullable(),
  action: z.enum(['review', 'resume', 'env', 'usage', 'build']).nullable(),
});
export type DashboardIssue = z.infer<typeof DashboardIssue>;

/**
 * Dashboard (M8): chỉ số thật của các dự án trên máy (không có số minh họa). Chỉ số chưa đo được thì null
 * (vd. chưa build, chưa có lời gọi tính tiền theo token).
 */
export const DashboardView = z.object({
  projects: z.array(z.object({ id: z.string(), name: z.string() })),
  /** Dự án đang xem; null = tất cả. */
  selected: z.string().nullable(),
  kpi: z.object({
    /** Task đã tick / tổng task trong docs/TASKS.md của các khung. */
    tasksDone: Int,
    tasksTotal: Int,
    /** Phần build đạt G4 / phần đã build. */
    g4Passed: Int,
    g4Total: Int,
    /** Tổng phút các lần chạy đã kết thúc. */
    minutes: z.number().nonnegative().nullable(),
    tokens: Int,
    /** Chi phí ước tính (API key); null = dùng gói Claude, không tính tiền theo token. */
    usd: z.number().nonnegative().nullable(),
    /** Tiền quy đổi mọi token theo giá API của model (lời gọi AI + phiên Claude Code của Build), USD; gói Claude cũng tính. */
    valueUsd: z.number().nonnegative().default(0),
    /** Token chưa cache (lời gọi AI + Build bỏ phần đọc lại cache): tính tiền theo gói Claude (S2-89). */
    freshTokens: z.number().nonnegative().default(0),
    /** Vòng sửa của Build Agent + lần Agent tổng làm lại việc. */
    retries: Int,
    /** Lần đội Agent phải dừng chờ bạn (duyệt, phiếu còn lại, tạm dừng tay). */
    interventions: Int,
  }),
  /** Token theo Agent: lời gọi AI (calls.jsonl) + phiên Claude Code của Build Agent. */
  byAgent: z.array(z.object({ agent: z.string(), tokens: Int })),
  runs: z.array(DashboardRun),
  /** Từng dự án: bước, lần chạy, token, task, G4, lần chạy cuối. */
  perProject: z.array(DashboardProjectRow).default([]),
  /** Việc cần xử lý, nặng trước: lần chạy lỗi, chờ duyệt, phiếu còn lại, G4 trượt, thiếu môi trường, chạm hạn mức. */
  issues: z.array(DashboardIssue).default([]),
  /** Kết quả các lần chạy (mọi lần, không chỉ 12 lần gần nhất) và lý do dừng. */
  runStats: z.object({ done: Int, paused: Int, failed: Int, running: Int, byReason: z.record(z.string(), Int) }).default({ done: 0, paused: 0, failed: 0, running: 0, byReason: {} }),
  /** Môi trường và hạn mức tháng (extension điền); null khi chưa kiểm. */
  /** Chất lượng: điểm G1 trung bình (spec/review.json), G3 đạt ngay lần đầu (design/g3.json rounds = 0) trên số khung đã chạy G3. */
  quality: z.object({ g1Avg: z.number().nullable(), g3FirstPass: Int, g3Total: Int }).default({ g1Avg: null, g3FirstPass: 0, g3Total: 0 }),
  /** Nhịp chạy 14 ngày: token theo buổi (0 sáng 5–12h, 1 chiều 12–18h, 2 tối còn lại) × ngày (cũ trước). */
  rhythm: z.array(z.array(Int)).default([]),
  /** Chi phí và token tháng này cho ô lớn của Dashboard (extension lấy từ báo cáo Usage, mọi dự án); null khi chưa đọc. */
  money: z.object({
    label: z.string(),
    tokens: Int, tokensIn: Int, tokensOut: Int, calls: Int, cacheHits: Int,
    usd: z.number().nonnegative().nullable(),
    valueUsd: z.number().nonnegative().default(0),
    days: z.array(z.object({ date: z.string(), tokens: Int })),
    byModel: z.array(z.object({ model: z.string(), tokens: Int, usd: z.number().nonnegative().nullable() })),
    limitPercent: z.number().nonnegative().nullable(),
    limitTokens: Int,
  }).nullable().default(null),
  /** Tỉ giá quy đổi USD → VNĐ (Settings aipso.cost.vndPerUsd). */
  vndPerUsd: z.number().positive().default(26_000),
  /**
   * Gói Claude (chế độ subscription, S2-89): giá gói mỗi tháng (USD). Có thì chi phí thật của tháng là giá gói, số quy theo
   * giá API chỉ để tham khảo; null = dùng API key (chi phí thật là giá API).
   */
  plan: z.object({
    usdPerMonth: z.number().positive(),
    /** Sức chứa ước tính của gói: token chưa cache mỗi tháng (Settings aipso.cost.planTokensPerMonth). */
    tokensPerMonth: z.number().positive(),
    /** Token chưa cache AIPSO đã dùng trong tháng: lời gọi AI + phiên Build (bỏ phần đọc lại cache). */
    monthTokens: z.number().nonnegative(),
  }).nullable().default(null),
  health: z.object({ envOk: z.boolean().nullable(), envMissing: z.array(z.string()), quotaPercent: z.number().nonnegative().nullable(), quotaLevel: z.enum(['none', 'ok', 'warn', 'over']) }).nullable().default(null),
});
export type DashboardView = z.infer<typeof DashboardView>;

/** Một mốc trên Story (M6), đọc từ run.json, steps.jsonl, kết quả build từng phần. */
export const StoryEvent = z.object({
  at: z.string(),
  kind: z.enum(['run', 'gate', 'build', 'pause']),
  title: z.string(),
  detail: z.string(),
  tone: z.enum(['pos', 'neg', 'warn', 'blue', 'muted']),
  /** Lần chạy chứa mốc này (null: không gắn được lần chạy nào). */
  runId: z.string().nullable().default(null),
  /** Mốc đội Agent dừng chờ bạn (duyệt, phiếu còn lại, bạn bấm Tạm dừng). */
  needsYou: z.boolean().default(false),
  /** Bước của mốc (Story theo 4 chương); không có thì xếp theo chương của mốc trước nó. */
  step: PipelineStep.nullable().optional(),
});
export type StoryEvent = z.infer<typeof StoryEvent>;

/** Một lần chạy trên Story (M6): số thứ tự, thời gian, kết quả. */
export const StoryRun = z.object({
  id: z.string(),
  /** Lần chạy thứ mấy của dự án (1 = đầu tiên). */
  n: z.number().int().positive(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  status: z.enum(['running', 'done', 'paused', 'failed']),
  pauseReason: z.string().nullable(),
  minutes: z.number().nonnegative().nullable(),
  tokens: Int,
  /** Lần chạy này làm gì, bằng lời thường. */
  label: z.string().default(''),
  /** Phút AI làm trong lần chạy (không tính lúc chờ); null khi không còn nhật ký. */
  activeMinutes: z.number().nonnegative().nullable().default(null),
});
export type StoryRun = z.infer<typeof StoryRun>;

/** Story (M6): dòng thời gian thật của một dự án, mới nhất trước, kèm tóm tắt và giả định Agent tự quyết. */
/** Một nhóm story trên Story (một phần build): tòa nhà trên thành phố. */
export const StoryGroup = z.object({
  name: z.string(),
  state: z.enum(['done', 'live', 'todo']),
  doneAt: z.string().nullable(),
  stories: z.array(z.string()),
});
export type StoryGroup = z.infer<typeof StoryGroup>;

export const StoryView = z.object({
  project: z.string(),
  summary: DashboardView.shape.kpi,
  events: z.array(StoryEvent),
  /** Dòng giả định trong DECISIONS.md của khung (Agent tự quyết thay vì hỏi). */
  assumptions: z.array(z.string()),
  /** Các lần chạy, mới nhất trước; mốc gắn vào lần chạy qua runId. */
  runs: z.array(StoryRun).default([]),
  /** Các nhóm story theo thứ tự build. */
  groups: z.array(StoryGroup).default([]),
  /** Phút AI thật sự làm (gộp các việc đã xong, bỏ lúc chờ); null khi không còn nhật ký. */
  activeMinutes: z.number().nonnegative().nullable().default(null),
  /** Đã làm đủ chức năng. */
  built: z.boolean().default(false),
  /** Phút của từng bước (cộng durationMs của lần chạy mới nhất có bước đó); vẽ thanh thời gian tỉ lệ. */
  stepMinutes: z.partialRecord(PipelineStep, z.number().nonnegative()).optional(),
});
export type StoryView = z.infer<typeof StoryView>;
