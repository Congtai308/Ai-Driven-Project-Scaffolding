import { z } from 'zod';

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
    /** Vòng sửa của Build Agent + lần Agent tổng làm lại việc. */
    retries: Int,
    /** Lần đội Agent phải dừng chờ bạn (duyệt, phiếu còn lại, tạm dừng tay). */
    interventions: Int,
  }),
  /** Token theo Agent: lời gọi AI (calls.jsonl) + phiên Claude Code của Build Agent. */
  byAgent: z.array(z.object({ agent: z.string(), tokens: Int })),
  runs: z.array(DashboardRun),
});
export type DashboardView = z.infer<typeof DashboardView>;

/** Một mốc trên Story (M6), đọc từ run.json, steps.jsonl, kết quả build từng phần. */
export const StoryEvent = z.object({
  at: z.string(),
  kind: z.enum(['run', 'gate', 'build', 'pause']),
  title: z.string(),
  detail: z.string(),
  tone: z.enum(['pos', 'neg', 'warn', 'blue', 'muted']),
});
export type StoryEvent = z.infer<typeof StoryEvent>;

/** Story (M6): dòng thời gian thật của một dự án, mới nhất trước, kèm tóm tắt và giả định Agent tự quyết. */
export const StoryView = z.object({
  project: z.string(),
  summary: DashboardView.shape.kpi,
  events: z.array(StoryEvent),
  /** Dòng giả định trong DECISIONS.md của khung (Agent tự quyết thay vì hỏi). */
  assumptions: z.array(z.string()),
});
export type StoryView = z.infer<typeof StoryView>;
