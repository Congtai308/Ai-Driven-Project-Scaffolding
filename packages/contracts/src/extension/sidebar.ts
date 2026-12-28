import { z } from 'zod';
import { ProjectSummary } from './projects.js';
import { AgentId } from './team.js';

const Int = z.number().int().nonnegative();

/** Khung bên (thanh bên) theo mockup: số đếm, dự án gần đây, đội Agent, môi trường, hạn mức tháng, kết nối AI. */
export const SidebarState = z.object({
  projects: Int,
  /** Dự án đang chạy / đang chờ bạn. */
  running: Int,
  waiting: Int,
  recent: z.array(ProjectSummary).max(3),
  /** Dự án đang dừng (đã bấm Tạm dừng hoặc Dừng ngay, chưa dừng hẳn). */
  stoppingId: z.string().nullable().optional(),
  team: z.object({ status: z.enum(['idle', 'running', 'paused', 'done', 'failed']), agents: z.array(AgentId), active: Int, workers: Int }),
  /** null: chưa kiểm môi trường. */
  env: z.object({ ok: z.boolean(), missing: Int }).nullable(),
  /** Token đã dùng tháng này và hạn mức tháng bạn đặt (0 = chưa đặt). */
  usage: z.object({ tokens: Int, limit: Int }),
  ai: z.object({ label: z.string(), connected: z.boolean().nullable() }),
});
export type SidebarState = z.infer<typeof SidebarState>;
