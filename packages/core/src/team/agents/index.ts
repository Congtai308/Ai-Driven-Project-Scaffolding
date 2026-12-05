import type { Approvals } from '@aipco/contracts';
import type { TeamTask } from '../types';
import { acceptTask, confirmTask, domainTask, fromDocs, proposeTask, specTask, type TeamInput } from './analysis';
import { archTask } from './arch';
import { approveDesignTask, designTask, scaffoldTask, type ScaffoldWriter } from './build';
import { archStressTask, criticTask } from './critic';
import { extractTasks } from './extract';
import { approveUiFinalTask, approveUiTask, uxDirectionTask, uxPagesTask, type UxOptions } from './ux';
import { uiBriefTask } from './ux-brief';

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
  /** Agent UX/UI (E1): bật khi runner truyền thư mục skill và thư mục design/ui của dự án. */
  ux?: Omit<UxOptions, 'topic'>;
}

/**
 * Đội Agent thật, bản POC theo SRS: phân tích (Spec đề xuất → chốt ở M2 → Spec viết requirements → Mô hình nghiệp vụ
 * → Tiêu chí chấp nhận → Phản biện, cổng G1) → thiết kế (Kiến trúc G2a → Phản biện kiến trúc → thiết kế module G2 → điểm duyệt) → dựng khung (G3).
 * Phản biện kiểm sức chịu kiến trúc với lộ trình trước thiết kế module (FR-55).
 * Agent UX/UI (khi có tùy chọn ux): ui-brief → chia hướng → duyệt ở M11 → vẽ đủ trang → duyệt giao diện; Agent sửa khung và Build chưa có.
 */
export function aipsoTasks(o: AipsoTeamOptions): TeamTask[] {
  const ux = o.ux ? { ...o.ux, topic: o.input.topic } : null;
  const scaffold = scaffoldTask(o.input, o.writer, o.packsDir);
  return [
    // Đầu vào "Từ tài liệu yêu cầu": Agent Trích xuất đọc song song từng phần rồi gộp (UC-20).
    ...(o.input.topic.source.kind === 'docs' ? extractTasks(o.input.docs) : []),
    proposeTask(o.input),
    confirmTask(o.input),
    specTask(o.input),
    domainTask(o.input),
    acceptTask(),
    criticTask(fromDocs(o.input)),
    archTask(),
    // Phản biện kiểm sức chịu kiến trúc với lộ trình trước G2 (FR-55).
    archStressTask(),
    designTask(o.input, o.packsDir),
    approveDesignTask(o.input, o.approvals),
    // Agent UX/UI song song nhánh Kiến trúc; dựng khung chờ giao diện được duyệt (SRS 2.6).
    ...(ux ? [uiBriefTask(o.input.topic), uxDirectionTask(ux), approveUiTask(o.input), uxPagesTask(ux, o.input), approveUiFinalTask(o.input, o.approvals)] : []),
    o.ux ? { ...scaffold, inputs: [...scaffold.inputs, 'uiFinal'] } : scaffold,
  ] as TeamTask[];
}
