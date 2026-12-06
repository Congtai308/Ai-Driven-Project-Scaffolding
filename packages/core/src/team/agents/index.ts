import type { Approvals } from '@aipco/contracts';
import type { TeamTask } from '../types';
import { acceptTask, confirmTask, domainTask, fromDocs, proposeTask, specTask, type TeamInput } from './analysis';
import { archTask } from './arch';
import { approveDesignTask, designTask, scaffoldTask, type ScaffoldWriter } from './build';
import { archStressTask, criticTask, qualityTask } from './critic';
import { extractTasks } from './extract';
import { approveUiFinalTask, approveUiTask, uxDirectionTask, uxPagesTask, type UxOptions } from './ux';
import { uiBriefTask } from './ux-brief';
import { g3Task, type G3Runtime } from './g3';

export * from './analysis';
export * from './arch';
export * from './build';
export * from './convert';
export * from './critic';
export * from './data';
export * from './extract';
export * from './g3';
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
  /** G3 chạy thật + Agent sửa khung (UC-18, UC-24): có thì thêm việc g3 sau dựng khung. */
  runtime?: G3Runtime;
}

/**
 * Đội Agent thật, bản POC theo SRS. Bắt buộc: Trích xuất (khi có tài liệu), Spec (đề xuất → chốt M2 → requirements),
 * Mô hình nghiệp vụ, chấm chất lượng G1 bằng code, Kiến trúc (G2a), thiết kế module (G2), điểm duyệt, dựng khung (G3).
 * Tick thêm ở M1 (input.agents, mặc định bật cả ba): Tiêu chí chấp nhận; Phản biện (AI chỉ bắt lỗi nặng 1 vòng + kiểm sức
 * chịu kiến trúc với lộ trình); UX/UI (khi có tùy chọn ux): ui-brief → chia hướng → duyệt M11 → vẽ đủ trang → duyệt giao diện.
 * Agent tắt thì không có trong kế hoạch; các việc phía sau khai báo đầu vào không bắt buộc nên Agent tổng tự xử lý.
 */
export function aipsoTasks(o: AipsoTeamOptions): TeamTask[] {
  const on = { accept: true, critic: true, ux: true, ...o.input.agents };
  const ux = o.ux && on.ux ? { ...o.ux, topic: o.input.topic } : null;
  return [
    // Đầu vào "Từ tài liệu yêu cầu": Agent Trích xuất đọc song song từng phần rồi gộp (UC-20).
    ...(o.input.topic.source.kind === 'docs' ? extractTasks(o.input.docs) : []),
    proposeTask(o.input),
    confirmTask(o.input),
    specTask(o.input),
    domainTask(o.input),
    ...(on.accept ? [acceptTask()] : []),
    qualityTask(),
    ...(on.critic ? [criticTask(fromDocs(o.input))] : []),
    archTask(),
    // Phản biện kiểm sức chịu kiến trúc với lộ trình trước G2 (FR-55), chỉ ghi vào báo cáo.
    ...(on.critic ? [archStressTask()] : []),
    designTask(o.input, o.packsDir),
    approveDesignTask(o.input, o.approvals),
    // Agent UX/UI song song nhánh Kiến trúc; dựng khung chờ giao diện được duyệt (uiFinal là đầu vào không bắt buộc của dựng khung).
    ...(ux ? [uiBriefTask(o.input.topic), uxDirectionTask(ux), approveUiTask(o.input), uxPagesTask(ux, o.input), approveUiFinalTask(o.input, o.approvals)] : []),
    scaffoldTask(o.input, o.writer, o.packsDir),
    ...(o.runtime ? [g3Task(o.input, o.runtime, { packsDir: o.packsDir })] : []),
  ] as TeamTask[];
}
