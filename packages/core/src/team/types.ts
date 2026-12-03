import type { AgentId, EscalationLevel, GateId, PipelineStep, Ticket } from '@aipco/contracts';
import type { z } from 'zod';

/** Một việc: một Agent làm ra đúng một artifact. */
export interface TeamTask<T = unknown> {
  id: string;
  agent: AgentId;
  step: PipelineStep;
  /** Loại artifact đầu vào (output.kind của việc khác). */
  inputs: string[];
  output: { kind: string; path: string; schema: z.ZodType<T>; schemaVersion?: number };
  gateId?: GateId;
  /** Kiểm thêm sau schema; trả danh sách lỗi (rỗng = đạt). */
  gate?: (data: T, inputs: Record<string, unknown>) => string[];
  run: (ctx: AgentContext) => Promise<T>;
}

export interface TicketDraft {
  artifact: string;
  severity: Ticket['severity'];
  title: string;
  detail: string;
}

export interface CallRequest {
  model: string;
  promptVersion: string;
  system: string;
  user: string;
}

export interface CallResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
  cacheHit: boolean;
}

/** Thứ Agent tổng đưa cho một việc khi chạy. */
export interface AgentContext {
  runId: string;
  taskId: string;
  attempt: number;
  level: EscalationLevel;
  inputs: Record<string, unknown>;
  /** Lỗi cổng lần trước và phiếu mở gửi việc này. */
  feedback: string[];
  openTicket(t: TicketDraft): void;
  call(req: CallRequest): Promise<CallResult>;
}

/** Kho .aipso/ nhìn từ Agent tổng; đường dẫn tương đối trong .aipso/. */
export interface RunStore {
  /** null khi chưa có file. */
  read<T>(rel: string, schema: z.ZodType<T>): Promise<T | null>;
  write(rel: string, data: unknown): Promise<void>;
  append(rel: string, line: unknown): Promise<void>;
  /** Tên file trong thư mục; [] khi chưa có thư mục. */
  list(relDir: string): Promise<string[]>;
}

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

/** Agent ném lỗi này khi gặp hạn mức (429): Agent tổng chờ rồi chạy lại, không tính lần thử. */
export class RateLimitError extends Error {
  constructor(readonly retryAfterMs?: number) {
    super('Gặp giới hạn tần suất (429)');
    this.name = 'RateLimitError';
  }
}

/** Mô tả cách một Agent hoạt động (theo SRS mục 2.2); sinh ra docs/agents/<agent>.md. */
export interface AgentProfile {
  agent: AgentId;
  name: string;
  role: string;
  engine: 'code' | 'llm' | 'claude-code';
  reads: string[];
  writes: string[];
  flow: string[];
  gate: string[];
  onFail: string[];
  tickets: string[];
  parallel: string;
  srs: string[];
}
