import type { Approvals } from '@aipco/contracts';
import type { TeamTask } from '../types';
import { acceptTask, confirmTask, domainTask, proposeTask, specTask, type TeamInput } from './analysis';
import { archTask } from './arch';
import { approveDesignTask, designTask, scaffoldTask, type ScaffoldWriter } from './build';
import { archStressTask, criticTask } from './critic';
import { extractTasks } from './extract';

export * from './analysis';
export * from './arch';
export * from './build';
export * from './convert';
export * from './critic';
export * from './data';
export * from './extract';
export * from './nfr';
export * from './report';
export * from './ux-brief';
export * from './ux';
export * from './ux-gates';

export interface AipsoTeamOptions {
  input: TeamInput;
  approvals: Approvals;
  writer: ScaffoldWriter;
  /** Thư mục stack-packs (bản .vsix đóng gói kèm). */
  packsDir?: string;
}

/**
 * Đội Agent thật, bản POC theo SRS: phân tích (Spec đề xuất → chốt ở M2 → Spec viết requirements → Mô hình nghiệp vụ
 * → Tiêu chí chấp nhận → Phản biện, cổng G1) → thiết kế (Kiến trúc G2a → Phản biện kiến trúc → thiết kế module G2 → điểm duyệt) → dựng khung (G3).
 * Phản biện kiểm sức chịu kiến trúc với lộ trình trước thiết kế module (FR-55).
 * Agent UX/UI, Agent sửa khung và Build chưa có trong bản này.
 */
export function aipsoTasks(o: AipsoTeamOptions): TeamTask[] {
  return [
    // Đầu vào "Từ tài liệu yêu cầu": Agent Trích xuất đọc song song từng phần rồi gộp (UC-20).
    ...(o.input.topic.source.kind === 'docs' ? extractTasks(o.input.docs) : []),
    proposeTask(o.input),
    confirmTask(o.input),
    specTask(o.input),
    domainTask(),
    acceptTask(),
    criticTask(),
    archTask(),
    // Phản biện kiểm sức chịu kiến trúc với lộ trình trước G2 (FR-55).
    archStressTask(),
    designTask(o.input, o.packsDir),
    approveDesignTask(o.input, o.approvals),
    scaffoldTask(o.input, o.writer, o.packsDir),
  ] as TeamTask[];
}
