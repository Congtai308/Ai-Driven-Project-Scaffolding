import type { AgentId, EscalationLevel, GateId, PipelineStep, Ticket } from '@aipco/contracts';
import type { LlmImage } from '@aipco/llm';
import type { z } from 'zod';

/** Một việc: một Agent làm ra đúng một artifact. */
export interface TeamTask<T = unknown> {
  id: string;
  agent: AgentId;
  step: PipelineStep;
  /** Loại artifact đầu vào (output.kind của việc khác). */
  inputs: string[];
  /**
   * Đầu vào không bắt buộc: có việc làm ra trong kế hoạch (Agent được bật) thì chờ như đầu vào thường;
   * không có thì bỏ qua, ctx.inputs[k] là undefined. Agent tổng xử lý mọi tổ hợp bật/tắt Agent bằng cơ chế này.
   */
  optionalInputs?: string[];
  /**
   * Nâng cấp AIPSO đổi danh sách đầu vào của việc (S2-80): `retired` là đầu vào đã bỏ, `added` là đầu vào mới thêm. Dự án
   * cũ có kết quả ghi theo danh sách cũ: phần còn lại khớp thì giữ kết quả (như L-15), không làm lại việc và cả đội sau nó.
   */
  compat?: { retired?: string[]; added?: string[] };
  /** Phiên bản cách làm (phiên bản prompt): đổi thì checkpoint không còn khớp, việc chạy lại. */
  version?: string;
  /**
   * Dữ liệu người dùng mà việc đọc ngoài artifact (đề tài, câu trả lời M2, hướng giao diện, yêu cầu sửa, cách chạy…).
   * Agent tổng băm vào checkpoint: đổi thì việc và phần phía sau chạy lại, không bị "Đã có, bỏ qua".
   * Việc nào đọc TeamInput/approvals trong run() thì PHẢI khai báo ở đây (xem docs/NHAT-KY-SUA-LOI.md, lỗi L-01).
   */
  userInput?: unknown;
  /** userInput chỉ có khi người dùng chọn khác mặc định: bản cũ chưa ghi '@input' vẫn tính là đã đổi (S2-109). */
  strictInput?: boolean;
  output: { kind: string; path: string; schema: z.ZodType<T>; schemaVersion?: number };
  gateId?: GateId;
  /** Kiểm thêm sau schema; trả danh sách lỗi (rỗng = đạt). */
  gate?: (data: T, inputs: Record<string, unknown>) => string[];
  /**
   * Kiểm lại kết quả cũ ngoài mã băm (Build Agent: commit của module còn trong lịch sử git). Checkpoint khớp mà trả false
   * thì việc chạy lại như chưa làm.
   */
  stillValid?: (data: T) => Promise<boolean>;
  /**
   * Việc đắt chạy lại sẽ phải làm lại toàn bộ thì trả câu mô tả để Agent tổng hỏi trước (R9); null khi giữ được phần lớn.
   * Tính bằng code từ đầu vào và bản cũ, không gọi AI.
   */
  redo?: (inputs: Record<string, unknown>, previous: PreviousResult) => string | null;
  run: (ctx: AgentContext) => Promise<T>;
}

export interface TicketDraft {
  artifact: string;
  severity: Ticket['severity'];
  title: string;
  detail: string;
  /** Số vòng sửa tối đa cho phiếu này (mặc định theo Agent tổng). Phản biện dùng 1. */
  maxRounds?: number;
}

export interface CallRequest {
  /** Phiên bản prompt (đổi prompt = tăng phiên bản); vào khóa cache và bản ghi lời gọi. */
  promptVersion: string;
  system: string;
  user: string;
  /** Mặc định do cầu nối AI chọn theo Settings của Agent và nấc làm lại. */
  model?: string;
  maxTokens?: number;
  /** Ảnh gửi kèm (Agent UX/UI gửi ảnh chụp mockup); vào khóa cache. */
  images?: LlmImage[];
  /** Bỏ qua kết quả trong cache: lần trước cùng prompt này đã cho câu trả lời không đạt (L-36). Bản mới vẫn được lưu. */
  fresh?: boolean;
  /** Bên gọi chia nhỏ được việc này: bị cắt thì báo OutputTruncatedError ngay, không gọi lại với trần cao hơn (L-46). */
  split?: boolean;
  /** Gọi lại vì lần trước trả sai định dạng: tính vào phần tốn thêm do lỗi. */
  formatRetry?: boolean;
}

/** Ai gọi: cầu nối AI dùng để chọn model và ghi bản ghi lời gọi. */
export interface CallerInfo {
  agent: AgentId;
  taskId: string;
  level: EscalationLevel;
}

export interface CallResult {
  text: string;
  tokensIn: number;
  tokensOut: number;
  cacheHit: boolean;
}

/** Bản trước của một việc: dữ liệu, đầu vào đã dùng và các đầu vào nay đã đổi. */
export interface PreviousResult {
  data: unknown;
  /** Đầu vào lúc làm ra bản trước; không tìm lại được bản cũ thì không có khóa. */
  inputs: Record<string, unknown>;
  /** Đầu vào khác bản hiện tại ('@version' là phiên bản prompt). */
  changed: string[];
}

/** Thứ Agent tổng đưa cho một việc khi chạy. */
export interface LotStore {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

export interface AgentContext {
  runId: string;
  taskId: string;
  attempt: number;
  /** Số lần việc này đã xong trong lần chạy hiện tại (0 = lần đầu; từ 1 là chạy lại sau phiếu). */
  pass: number;
  level: EscalationLevel;
  inputs: Record<string, unknown>;
  /** Kết quả đang có trên đĩa của chính việc này (chưa bị sửa tay): Agent chỉ vá phần đổi thay vì viết lại từ đầu (L-49). */
  previous?: PreviousResult;
  /** Lỗi cổng lần trước và phiếu mở gửi việc này. */
  /** Hủy khi người dùng bấm Tạm dừng (việc chạy lệnh dài truyền xuống tiến trình con). */
  signal?: AbortSignal;
  feedback: string[];
  /** Lần chạy này người dùng chỉ chọn sửa một lỗ hổng: không tự mở phiếu cho phần còn lại. */
  onlyPicked?: boolean;
  /** Đã trượt đúng các lỗi này từ hai lần liền: prompt sẽ y hệt lần trước nên phải gọi AI thật, không lấy cache (L-36). */
  stuck?: boolean;
  /** Báo tiến độ trong việc dài (M3 hiện ở dòng việc): nhánh, vòng sửa, đang ghép. */
  progress(note: string): void;
  /** Token của phiên Claude Code có công cụ (Agent sửa khung, Build Agent) không đi qua call(): cộng vào tổng và ngân sách. */
  usage(tokensIn: number, tokensOut: number): void;
  openTicket(t: TicketDraft): void;
  /**
   * Kho câu trả lời đã đạt của việc đang dở (.aipso/tmp/lots): một lô lỗi, hết hạn mức hay tạm dừng thì lần làm lại không
   * trả tiền cho lô đã xong. `get` chỉ trả câu của lượt chạy trước; việc chạy xong thì kho bị bỏ.
   */
  lots?: LotStore;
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

/** Đầu ra bị cắt ở trần token: gửi lại y nguyên vẫn bị cắt, phải chia nhỏ việc. Giữ token đã tốn để ngân sách không thiếu. */
export class OutputTruncatedError extends Error {
  constructor(message: string, readonly tokensIn = 0, readonly tokensOut = 0) {
    super(message);
    this.name = 'OutputTruncatedError';
  }
}

/**
 * AI không dùng được và làm lại cũng không khỏi (chưa đăng nhập, sai key, model không dùng được):
 * Agent tổng tạm dừng ngay với lý do "ai", message là việc người dùng cần làm rồi bấm Chạy tiếp.
 */
export class AiUnavailableError extends Error {
  /** resumeAt: giờ mở lại (ISO) khi hết hạn mức gói Claude; extension hẹn giờ tự chạy tiếp. */
  constructor(message: string, readonly resumeAt?: string) {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

/**
 * Việc cần người dùng quyết (FR-42, M2 xác nhận chức năng, điểm duyệt thiết kế): Agent tổng tạm dừng với lý do review,
 * không tính lần thử. Người dùng xác nhận xong thì chạy tiếp từ việc này.
 */
/**
 * Máy chưa sẵn sàng (cổng bận, Docker tắt, ổ đĩa hoặc RAM thiếu): dừng với lý do "env" kèm lời nhắn. Khác AwaitUserError
 * (chờ người dùng duyệt ở một màn): trước đây dùng AwaitUserError nên màn hình hiện "Duyệt và chạy tiếp", người dùng bấm
 * mãi mà không biết phải tắt cổng hay dọn ổ đĩa (L-19).
 */
export class EnvBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EnvBlockedError';
  }
}

/** Agent chưa làm xong sau các vòng sửa (G3, task build, G4, ghép module): dừng, người dùng xem lỗi rồi Chạy tiếp (L-28). */
export class NeedsFixError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NeedsFixError';
  }
}

export class AwaitUserError extends Error {
  constructor(readonly screen: string, message: string) {
    super(message);
    this.name = 'AwaitUserError';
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
