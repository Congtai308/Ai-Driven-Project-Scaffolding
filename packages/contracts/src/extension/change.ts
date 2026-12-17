import { z } from 'zod';
import { Question } from './artifacts.js';
import { Feature } from './store.js';

/**
 * Yêu cầu bổ sung (CR) sau khi dự án đã xong 4 bước: người dùng gõ bằng lời, đội Agent chỉ làm phần chênh
 * (spec docs/superpowers/specs/2026-12-17-yeu-cau-bo-sung-design.md).
 */

const IsoDate = z.iso.datetime();
const Text = z.string().trim().min(1);
const ChangeId = z.string().regex(/^CR-\d{2,}$/);

/** feature: chức năng, bảng, trường, module; ui: chỉ giao diện; both: cả hai. */
export const ChangeKind = z.enum(['feature', 'ui', 'both']);
export type ChangeKind = z.infer<typeof ChangeKind>;

/** Tóm tắt phần chênh của một CR (M3, Story, Tổng quan). */
export const ChangeSummary = z.object({
  added: z.array(z.string()),
  modified: z.array(z.string()),
  removed: z.array(z.string()),
  modules: z.array(z.string()),
  pages: z.array(z.string()),
  parts: z.array(z.string()),
  files: z.array(z.string()),
  notes: z.array(z.string()),
});
export type ChangeSummary = z.infer<typeof ChangeSummary>;

/** .aipso/requests/CR-xx.json: một yêu cầu bổ sung và trạng thái của nó. */
export const ChangeRequest = z.object({
  id: ChangeId,
  text: z.string().trim().min(1).max(4000),
  createdAt: IsoDate,
  status: z.enum(['queued', 'running', 'paused', 'done', 'failed', 'cancelled']),
  kind: ChangeKind.optional(),
  runId: z.string().optional(),
  /** Bản sao .aipso/ trước CR (thư mục trong globalStorage) và commit khung trước CR, để "Hủy yêu cầu". */
  backup: z.object({ aipso: z.string(), khungHead: z.string() }).optional(),
  summary: ChangeSummary.optional(),
});
export type ChangeRequest = z.infer<typeof ChangeRequest>;

/** .aipso/requests/CR-xx.intake.json: Agent tiếp nhận hiểu yêu cầu thành gì. */
export const ChangeIntake = z.object({
  kind: ChangeKind,
  summary: Text,
  /** Chức năng thêm mới hoặc sửa (theo id F..); chức năng mới có origin "cr". */
  features: z.array(Feature),
  /** Mã requirement người dùng muốn bỏ. */
  removeRequirements: z.array(z.string()),
  /** Trang và khối giao diện cần sửa; wholePage khi đổi bố cục cả trang. */
  uiTargets: z.array(z.object({ page: z.string(), parts: z.array(z.string()), wholePage: z.boolean() })),
  questions: z.array(Question),
  assumptions: z.array(z.string()),
});
export type ChangeIntake = z.infer<typeof ChangeIntake>;

/** Một CR đã áp vào dự án (input/changes.json), là đầu vào của Spec, Thiết kế, UX/UI. */
export const AppliedChange = z.object({ id: ChangeId, text: Text, kind: ChangeKind });
export type AppliedChange = z.infer<typeof AppliedChange>;
export const ChangeList = z.object({ changes: z.array(AppliedChange) });
export type ChangeList = z.infer<typeof ChangeList>;

/** Mã CR kế tiếp: CR-01 khi chưa có; số lớn nhất + 1 (2 chữ số trở lên). */
export function nextChangeId(existing: readonly string[]): string {
  const max = Math.max(0, ...existing.map((x) => /^CR-(\d+)$/.exec(x)?.[1]).filter((x): x is string => !!x).map(Number));
  return `CR-${String(max + 1).padStart(2, '0')}`;
}
