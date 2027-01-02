import {
  artifactOf,
  Ticket,
  type EscalationLevel,
  type PauseReason,
  type PipelineStep,
  type TeamRunStatus,
  type StepState,
  type TeamEvent,
  type TeamEventInput,
} from '@aipco/contracts';
import { z } from 'zod';
import { sha256, stableJson } from '../util';
import { openLots } from './lots';
import { criticalOrder, DEFAULT_CONCURRENCY, downstreamOf, inputsIn, inScope, LEVEL_TABLE, MAX_TICKET_ROUNDS, producerOf, RATE_LIMIT_WAIT_MS, validatePlan } from './plan';
import { AiUnavailableError, AwaitUserError, EnvBlockedError, NeedsFixError, OutputTruncatedError, RateLimitError, type AgentContext, type CallerInfo, type CallRequest, type CallResult, type Clock, type PreviousResult, type RunStore, type TeamTask, type TicketDraft } from './types';

/** Ngân sách do người dùng đặt; không có giá trị mặc định (bỏ trống = không giới hạn). */
export interface TeamBudget {
  maxTokens?: number;
  maxMs?: number;
  maxAttemptsPerTask?: number;
}

export interface TeamControl {
  paused: boolean;
  /** Hủy khi người dùng bấm Tạm dừng: việc chạy lệnh dài (G3, Build) dừng ngay thay vì chạy hết. */
  signal?: AbortSignal;
  /** Hủy khi người dùng bấm Dừng ngay: cả lời gọi AI đang chờ cũng dừng, kết quả dở của việc đang làm bỏ đi. */
  halt?: AbortSignal;
}

export interface TeamOptions {
  runId: string;
  tasks: TeamTask[];
  store: RunStore;
  clock: Clock;
  /** Mặc định 'scaffold': dừng ở khung project chạy được. */
  untilStep?: PipelineStep;
  concurrency?: number;
  budget?: TeamBudget;
  maxTicketRounds?: number;
  llm?: (req: CallRequest, who: CallerInfo) => Promise<CallResult>;
  control?: TeamControl;
  onEvent?: (e: TeamEvent) => void;
  /**
   * Phiếu nghiêm trọng còn lại sau khi hết vòng sửa: 'pause' (Có điểm duyệt) tạm dừng cho người dùng quyết,
   * 'accept' (Agent tự quyết) ghi nhận rồi đi tiếp. Phiếu thường hết vòng luôn được ghi nhận (đóng, resolution accepted).
   */
  leftoverTickets?: 'pause' | 'accept';
  /**
   * Phiếu tạo từ mốc này (ISO, thường là lúc người dùng chốt M2) tính vào số vòng đã dùng: bấm Chạy tiếp sau khi
   * hết hạn mức không mở thêm vòng mới. Không đặt thì mỗi lần chạy tính vòng từ 0.
   */
  ticketsSince?: string | null;
  /** Việc khai `redo` sắp làm lại toàn bộ thì tạm dừng hỏi; bấm Chạy tiếp (cùng đầu vào) là đồng ý (R9). */
  confirmRedo?: boolean;
}

export interface TeamResult {
  status: TeamRunStatus;
  tokensIn: number;
  tokensOut: number;
  pauseReason: PauseReason | null;
}

export function levelFor(attempt: number): EscalationLevel {
  let level: EscalationLevel = 'normal';
  for (const r of LEVEL_TABLE) if (attempt >= r.from) level = r.level;
  return level;
}

/**
 * Trượt y hệt bấy nhiêu lần liền thì dừng lý do "fix" cho người dùng xem lỗi (L-36). "Làm lại đến khi đạt" chỉ có nghĩa khi
 * mỗi lần ra kết quả khác; lỗi lặp nguyên văn 10 lần (đã qua model mạnh hơn và nấc chia nhỏ) thì chạy tiếp cũng không khỏi.
 */
export const STUCK_LIMIT = 10;

type TaskRun = { status: 'pending' | 'running' | 'done'; attempt: number; problems: string[]; same: number; ticketRounds: number; stale: boolean; passes: number };

/** Bản ngay trước của một artifact bước phân tích. */
const historyPath = (kind: string) => `history/${kind}.json`;
const HistoryEntry = z.object({ hash: z.string(), data: z.unknown() });
/** Việc đã hỏi "làm lại toàn bộ?" → mã băm đầu vào lúc hỏi. */
const REDO_ASKED = 'design/redo-asked.json';
const RedoAsked = z.record(z.string(), z.string());

const message = (e: unknown) => {
  // Lỗi khuôn (zod): một dòng mỗi lỗi kèm vị trí, thay vì khối JSON khó đọc trên M3.
  if (e instanceof z.ZodError) return e.issues.slice(0, 20).map((i) => `${i.path.join('.') || '(gốc)'}: ${i.message}`).join('; ');
  return e instanceof Error ? e.message : String(e);
};

/** Agent tổng: điều phối đội Agent bằng code theo SRS mục 2.2 (xem docs/agents/orchestrator.md). */
export async function runTeam(o: TeamOptions): Promise<TeamResult> {
  const { clock, store, runId } = o;
  const started = clock.now();
  const iso = () => new Date(clock.now()).toISOString();
  let seq = 0;
  let tokensIn = 0;
  let tokensOut = 0;
  const emit = (e: TeamEventInput) => o.onEvent?.({ ...e, seq: ++seq, at: iso(), runId } as TeamEvent);
  const stepState = new Map<PipelineStep, StepState>();
  const setStep = (step: PipelineStep, state: StepState) => {
    if (stepState.get(step) === state) return;
    stepState.set(step, state);
    emit({ kind: 'step', step, state });
  };
  const end = (status: TeamRunStatus, pauseReason: PauseReason | null): TeamResult => {
    // Bước đang dở: tạm dừng hoặc lỗi, để project.json và M3 không còn "đang làm".
    if (status !== 'done') for (const [step, state] of stepState) if (state === 'running') setStep(step, status === 'failed' ? 'failed' : 'paused');
    // Hết hạn mức AI xảy ra sau một lỗi khác trong cùng lần chạy: vẫn phải báo hạn mức và giờ mở lại (để hẹn chạy tiếp).
    if ((pauseReason === 'fix' || pauseReason === 'env') && aiDetail) pauseReason = 'ai';
    if (pauseReason === 'ai' && aiDetail) emit({ kind: 'pause', reason: pauseReason, detail: envDetail ? `${aiDetail} Ngoài ra: ${envDetail}` : aiDetail, ...(aiResumeAt ? { resumeAt: aiResumeAt } : {}) });
    else if (pauseReason === 'review' && awaiting) emit({ kind: 'pause', reason: pauseReason, detail: awaiting.message, ...(awaiting.screen ? { screen: awaiting.screen } : {}) });
    else if ((pauseReason === 'env' || pauseReason === 'fix') && envDetail) emit({ kind: 'pause', reason: pauseReason, detail: envDetail });
    else if (pauseReason) emit({ kind: 'pause', reason: pauseReason });
    emit({ kind: 'run.end', status, tokensIn, tokensOut, durationMs: Math.max(0, clock.now() - started) });
    return { status, tokensIn, tokensOut, pauseReason };
  };

  const untilStep = o.untilStep ?? 'scaffold';
  emit({ kind: 'run.start', untilStep });
  let tasks: TeamTask[];
  try {
    validatePlan(o.tasks);
    tasks = inScope(o.tasks, untilStep);
    validatePlan(tasks);
  } catch (e) {
    emit({ kind: 'task.fail', taskId: 'plan', reason: message(e) });
    return end('failed', null);
  }

  const order = criticalOrder(tasks);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const prod = producerOf(tasks);
  let limit = Math.max(1, o.concurrency ?? DEFAULT_CONCURRENCY);
  const maxRounds = o.maxTicketRounds ?? MAX_TICKET_ROUNDS;
  const budget = o.budget ?? {};
  emit({ kind: 'plan', order, concurrency: limit });

  const runs = new Map<string, TaskRun>(tasks.map((t) => [t.id, { status: 'pending', attempt: 0, problems: [], same: 0, ticketRounds: 0, stale: false, passes: 0 }]));
  const st = (id: string) => runs.get(id)!;
  const data = new Map<string, unknown>();
  const hashes = new Map<string, string>();

  // Phiếu cũ (lần chạy trước) vẫn còn hiệu lực.
  const tickets: Ticket[] = [];
  for (const f of await store.list('issues')) {
    if (!f.endsWith('.json')) continue;
    const t = await store.read(`issues/${f}`, Ticket).catch(() => null);
    if (t) tickets.push(t);
  }
  let ticketNo = Math.max(0, ...tickets.map((t) => Number(t.id.slice(2))));
  const openFor = (kind: string) => tickets.filter((t) => t.status === 'open' && t.artifact === kind);
  const handled = new Set<string>();
  const onlyPicked = tickets.some((t) => t.only && t.status === 'open');
  let ticketsBlocked = false;
  const leftover = o.leftoverTickets ?? 'pause';

  // Vòng phiếu đã dùng ở các lần chạy trước (cùng lần chốt M2) vẫn tính.
  if (o.ticketsSince != null) {
    const since = o.ticketsSince;
    for (const tk of tickets) {
      const owner = prod.get(tk.artifact);
      if (owner && tk.createdAt >= since) st(owner.id).ticketRounds = Math.max(st(owner.id).ticketRounds, tk.round);
    }
  }

  // Ghi file phiếu nối tiếp theo từng phiếu (mở → chuyển vòng → đóng), không ghi chồng cùng lúc.
  const ticketWrites = new Map<string, Promise<void>>();
  /** Số vòng tối đa của một phiếu: riêng của phiếu (Phản biện 1 vòng) nhưng không quá mức của Agent tổng. */
  const limitOf = (tk: Ticket) => (tk.byUser ? Number.POSITIVE_INFINITY : Math.min(maxRounds, tk.maxRounds ?? maxRounds));
  const writeTicket = (tk: Ticket) => {
    const snap = { ...tk };
    const next = (ticketWrites.get(tk.id) ?? Promise.resolve()).then(() => store.write(`issues/${tk.id}.json`, snap));
    ticketWrites.set(tk.id, next);
    return next;
  };
  /** Hết vòng sửa: ghi nhận phiếu (đóng, resolution accepted) để lần sau không kéo việc chạy lại. */
  const acceptTicket = (tk: Ticket) => {
    tk.status = 'closed';
    tk.resolution = 'accepted';
    tk.closedAt = iso();
    void writeTicket(tk);
    emit({ kind: 'ticket.close', ticketId: tk.id });
  };
  /** Phiếu cùng artifact, tiêu đề, chi tiết đã được ghi nhận (accepted) trong lần chốt M2 hiện tại. */
  const acceptedBefore = (tk: Ticket) =>
    tickets.some((x) => x !== tk && x.resolution === 'accepted' && x.artifact === tk.artifact && x.title === tk.title && x.detail === tk.detail && (o.ticketsSince == null || x.createdAt >= o.ticketsSince));
  /** Phiếu mở mà Agent sở hữu đã hết vòng: phiếu thường ghi nhận; phiếu nghiêm trọng tạm dừng hoặc ghi nhận theo chế độ. */
  const settleExhausted = (tk: Ticket) => {
    if (tk.severity === 'critical' && leftover === 'pause') {
      ticketsBlocked = true;
      stop ??= 'tickets';
    } else acceptTicket(tk);
  };


  let stop: PauseReason | null = null;
  let aiDetail: string | undefined;
  let envDetail: string | undefined;
  let aiResumeAt: string | undefined;
  let awaiting: AwaitUserError | undefined;
  /**
   * Việc đang chờ người dùng duyệt ở bước phân tích/thiết kế: đứng chờ (cùng việc phụ thuộc), việc khác vẫn chạy để thời
   * gian người dùng xem M2/M11/M3 trùng thời gian AI làm việc. Hết việc chạy được thì dừng với lý do review.
   */
  const parked = new Set<string>();
  let fatal = false;
  const checkBudget = () => {
    if (budget.maxTokens !== undefined && tokensIn + tokensOut > budget.maxTokens) stop ??= 'budget';
    if (budget.maxMs !== undefined && clock.now() - started > budget.maxMs) stop ??= 'budget';
  };

  const repend = (id: string) => {
    // Dữ liệu phía trước đổi (phiếu): việc chờ duyệt hỏi lại theo bản mới khi dữ liệu xong.
    parked.delete(id);
    const r = st(id);
    if (r.status === 'running') r.stale = true;
    else if (r.status === 'done') {
      r.status = 'pending';
      r.attempt = 0;
      setStep(byId.get(id)!.step, 'running');
    }
  };

  // Sửa tại nguồn: phiếu mở gửi một việc đã xong → việc đó và phần phụ thuộc chạy lại.
  // Chạy sau mỗi việc, kể cả việc trượt cổng (Phản biện có thể vừa trượt vừa gửi phiếu).
  const routeTickets = () => {
    for (const tk of tickets) {
      if (tk.status !== 'open' || handled.has(tk.id)) continue;
      const owner = prod.get(tk.artifact);
      if (!owner || st(owner.id).status !== 'done') continue;
      const r = st(owner.id);
      handled.add(tk.id);
      if (r.ticketRounds < limitOf(tk)) {
        r.ticketRounds++;
        tk.round = r.ticketRounds;
        // Ghi lại số vòng: lần chạy sau (Chạy tiếp) tính vòng đã dùng từ file phiếu.
        void writeTicket(tk);
        emit({ kind: 'ticket.route', ticketId: tk.id, toTask: owner.id });
        repend(owner.id);
        for (const d of downstreamOf(tasks, owner.id)) repend(d);
      } else settleExhausted(tk); // Hết vòng: phiếu nghiêm trọng có thể chặn việc phía sau (G1 không đạt).
    }
  };

  /** Có việc phía sau đã ghi kết quả dựa trên đúng bản `hash` của dữ liệu `kind` (đã được dùng). */
  const consumed = async (kind: string, hash: string): Promise<boolean> => {
    for (const c of tasks) {
      if (!inputsIn(c, prod).includes(kind)) continue;
      const a = await store.read(c.output.path, artifactOf(c.output.schema)).catch(() => null);
      if (a?.meta.inputs[kind] === hash) return true;
    }
    return false;
  };

  /** Bản trước của việc đang làm lại, kèm đầu vào cũ (đọc từ history/ khi đầu vào đã đổi). */
  const previousOf = new Map<string, PreviousResult>();
  const previousResult = async (old: unknown, had: Record<string, string>, now: Record<string, string>, current: Record<string, unknown>): Promise<PreviousResult> => {
    const changed = [...new Set([...Object.keys(had), ...Object.keys(now)])].filter((k) => had[k] !== now[k]);
    const known: Record<string, unknown> = {};
    for (const k of Object.keys(had).filter((x) => !x.startsWith('@'))) {
      if (had[k] === now[k]) known[k] = current[k];
      else {
        const h = await store.read(historyPath(k), HistoryEntry).catch(() => null);
        if (h && h.hash === had[k]) known[k] = h.data;
      }
    }
    return { data: old, inputs: known, changed };
  };

  const afterDone = (t: TeamTask) => {
    if (tasks.filter((x) => x.step === t.step).every((x) => st(x.id).status === 'done')) setStep(t.step, 'done');
    routeTickets();
  };

  /** Chờ hết hạn 429; bấm Tạm dừng thì thôi chờ ngay (có khi phải chờ hàng giờ) (L-42). */
  const sleepOrPause = async (ms: number) => {
    const sig = o.control?.signal;
    if (!sig) return clock.sleep(ms);
    if (sig.aborted) return;
    let onAbort = () => {};
    await Promise.race([clock.sleep(ms), new Promise<void>((resolve) => sig.addEventListener('abort', (onAbort = resolve as () => void), { once: true }))]);
    sig.removeEventListener('abort', onAbort);
  };

  async function runOne(t: TeamTask): Promise<void> {
    const r = st(t.id);
    if (!stepState.has(t.step) || stepState.get(t.step) === 'pending') setStep(t.step, 'running');
    const inputs: Record<string, unknown> = {};
    const inHashes: Record<string, string> = {};
    for (const k of inputsIn(t, prod)) {
      inputs[k] = data.get(k);
      inHashes[k] = hashes.get(k)!;
    }
    // Đổi cách làm (phiên bản prompt) thì kết quả cũ không còn dùng được.
    if (t.version) inHashes['@version'] = sha256(t.version);
    // Dữ liệu người dùng ngoài artifact (chọn hướng, yêu cầu sửa, câu trả lời M2…): đổi thì không bỏ qua.
    if (t.userInput !== undefined) inHashes['@input'] = sha256(stableJson(t.userInput));
    const kind = t.output.kind;
    const Art = artifactOf(t.output.schema);

    // Checkpoint: đầu vào không đổi, dữ liệu không bị sửa tay, không còn phiếu mở → bỏ qua.
    if (r.attempt === 0) {
      // Phiếu mở từ lần trước mà Agent sở hữu đã hết vòng (tính từ ticketsSince): xử lý như phiếu hết vòng, không làm lại việc.
      for (const tk of openFor(kind)) if (!handled.has(tk.id) && r.ticketRounds >= limitOf(tk)) {
        handled.add(tk.id);
        settleExhausted(tk);
      }
      if (stop === 'tickets') {
        r.status = 'pending';
        return;
      }
      const prev = await store.read(t.output.path, Art).catch(() => null);
      // Artifact ghi trước khi có userInput (dự án cũ, chưa có '@input'): việc dùng AI (có version) giữ kết quả để không
      // gọi AI lại cả đội khi cập nhật AIPSO; việc chạy bằng code (duyệt, chốt, dựng khung) rẻ nên vẫn kiểm lại (L-01).
      const legacy = !!prev && t.version !== undefined && !t.strictInput && !('@input' in prev.meta.inputs);
      const want = legacy ? Object.fromEntries(Object.entries(inHashes).filter(([k]) => k !== '@input')) : inHashes;
      const intact = !!prev && sha256(stableJson(prev.data)) === prev.meta.hash && !openFor(kind).length;
      // Đầu vào đã bỏ không còn so; đầu vào mới thêm mà bản cũ chưa có thì chưa so (compat, S2-80).
      const had: Record<string, string> = prev ? Object.fromEntries(Object.entries(prev.meta.inputs).filter(([k]) => !t.compat?.retired?.includes(k))) : {};
      const wanted = Object.fromEntries(Object.entries(want).filter(([k]) => !(t.compat?.added?.includes(k) && !(k in had))));
      let fresh = intact && stableJson(had) === stableJson(wanted);
      // Nâng cấp AIPSO chỉ đổi phiên bản prompt (đầu vào khác giữ nguyên) mà bước sau đã dùng đúng kết quả này: giữ kết quả,
      // không gọi AI lại và không kéo cả đội chạy lại (L-15). Chưa bước nào dùng thì làm lại theo prompt mới.
      if (!fresh && intact && t.version !== undefined && '@version' in had) {
        const sameButVersion = stableJson({ ...had, '@version': wanted['@version'] }) === stableJson(wanted);
        if (sameButVersion) fresh = await consumed(kind, prev!.meta.hash);
      }
      if (prev && !fresh && sha256(stableJson(prev.data)) === prev.meta.hash) previousOf.set(t.id, await previousResult(prev.data, prev.meta.inputs, inHashes, inputs));
      else previousOf.delete(t.id);
      if (prev && fresh && (!t.stillValid || (await t.stillValid(prev.data)))) {
        // Giữ nhờ compat: ghi lại danh sách đầu vào mới (dữ liệu, mã băm giữ nguyên) để lần sau đầu vào mới đổi thì nhận ra.
        if (t.compat && stableJson(prev.meta.inputs) !== stableJson(want) && stableJson(had) === stableJson(wanted)) {
          await store.write(t.output.path, { meta: { ...prev.meta, inputs: inHashes }, data: prev.data });
        }
        data.set(kind, prev.data);
        hashes.set(kind, prev.meta.hash);
        r.status = 'done';
        emit({ kind: 'task.skip', taskId: t.id, agent: t.agent, step: t.step });
        // Báo lại kết quả cổng của bản đã có để M3 không hiện "chưa" (L-05). Tính lại từ dữ liệu cũ: bản được ghi
        // nhờ chấp nhận phiếu (G3 còn lỗi) thì vẫn báo trượt, không báo đạt sai.
        if (t.gateId) {
          const problems = t.gate?.(prev.data, inputs) ?? [];
          emit({ kind: 'gate', taskId: t.id, gateId: t.gateId, passed: !problems.length, problems });
        }
        afterDone(t);
        return;
      }
      // Làm lại toàn bộ tốn nhiều: hỏi trước (R9). Phiếu đang mở là vòng sửa tự động, không hỏi.
      const before = previousOf.get(t.id);
      if (o.confirmRedo && t.redo && before && !openFor(kind).length) {
        let why: string | null = null;
        try {
          why = t.redo(inputs, before);
        } catch {
          // Ước tính hỏng (dữ liệu bản cũ lạ) thì cứ chạy như trước; lỗi thật sẽ lộ ở run().
        }
        const key = sha256(stableJson(inHashes));
        const asked = why ? ((await store.read(REDO_ASKED, RedoAsked).catch(() => null)) ?? {}) : {};
        if (why && asked[t.id] !== key) {
          r.status = 'pending';
          // Đang dừng vì chuyện khác thì người dùng không thấy câu hỏi: không ghi "đã hỏi", lần sau hỏi.
          if (stop) return;
          // Đặt trước khi ghi file để việc đang chạy không chen lý do dừng khác; hơn cả việc đang chờ duyệt màn khác.
          stop = 'review';
          awaiting = new AwaitUserError('', `${why}. Phần này tốn nhiều hạn mức. Bấm "Chạy tiếp" để làm; chưa muốn tốn thì để yên, hoặc hoàn lại thay đổi đầu vào.`);
          await store.write(REDO_ASKED, { ...asked, [t.id]: key });
          return;
        }
      }
    }

    r.attempt++;
    const level = levelFor(r.attempt);
    emit({ kind: 'task.start', taskId: t.id, agent: t.agent, step: t.step, attempt: r.attempt, level });
    const t0 = clock.now();
    const writes: Promise<void>[] = [];
    const openedNow: Ticket[] = [];
    const lots = await openLots(store, t.id);
    const ctx: AgentContext = {
      lots,
      ...(onlyPicked ? { onlyPicked } : {}),
      runId,
      taskId: t.id,
      attempt: r.attempt,
      pass: r.passes,
      level,
      inputs,
      ...(o.control?.signal ? { signal: o.control.signal } : {}),
      ...(previousOf.has(t.id) ? { previous: previousOf.get(t.id)! } : {}),
      feedback: [...r.problems, ...openFor(kind).map((tk) => `[${tk.severity}] ${tk.title}: ${tk.detail}`)],
      ...(r.same >= 2 ? { stuck: true } : {}),
      progress: (note: string) => emit({ kind: 'task.progress', taskId: t.id, note }),
      usage: (tin: number, tout: number) => {
        tokensIn += tin;
        tokensOut += tout;
        emit({ kind: 'call', taskId: t.id, tokensIn: tin, tokensOut: tout, cacheHit: false });
      },
      openTicket: (d: TicketDraft) => {
        const owner = prod.get(d.artifact);
        if (!owner) throw new Error(`Phiếu gửi artifact ${d.artifact} không có trong kế hoạch`);
        const tk: Ticket = {
          id: `T-${String(++ticketNo).padStart(3, '0')}`,
          scope: 'agent',
          fromAgent: t.agent,
          toAgent: owner.agent,
          fromModule: null,
          toModule: null,
          artifact: d.artifact,
          severity: d.severity,
          title: d.title,
          detail: d.detail,
          status: 'open',
          round: 0,
          createdAt: iso(),
          closedAt: null,
          ...(d.maxRounds ? { maxRounds: d.maxRounds } : {}),
        };
        tickets.push(tk);
        openedNow.push(tk);
        writes.push(writeTicket(tk));
        emit({ kind: 'ticket.open', ticket: tk });
        // Người dùng đã chấp nhận phiếu y hệt (bấm Chạy tiếp sau khi hết vòng): ghi nhận luôn, không dừng lặp lại.
        if (acceptedBefore(tk)) acceptTicket(tk);
      },
      call: async (req) => {
        if (!o.llm) throw new AiUnavailableError('Chưa cấu hình AI cho bộ chạy');
        const res = await o.llm(req, { agent: t.agent, taskId: t.id, level }).catch((e: unknown) => {
          // Lượt bị cắt đã tốn token thật: tính vào ngân sách và M3 rồi mới báo cho Agent chia nhỏ (L-46).
          if (e instanceof OutputTruncatedError && e.tokensIn + e.tokensOut) ctx.usage?.(e.tokensIn, e.tokensOut);
          throw e;
        });
        tokensIn += res.tokensIn;
        tokensOut += res.tokensOut;
        emit({ kind: 'call', taskId: t.id, tokensIn: res.tokensIn, tokensOut: res.tokensOut, cacheHit: res.cacheHit });
        return res;
      },
    };

    let out: unknown;
    let outOk = false;
    let problems: string[] = [];
    /** Dừng ngay: việc đang dở làm lại khi Chạy tiếp, không tính lần thử (phần AI đã trả lời xong còn trong cache). */
    const halted = async () => {
      if (!o.control?.halt?.aborted) return false;
      r.attempt--;
      await Promise.all(writes);
      stop ??= 'user';
      r.status = 'pending';
      return true;
    };
    try {
      out = await t.run(ctx);
      // Agent có thể nuốt lỗi lời gọi bị hủy rồi trả bản thiếu: không nhận.
      if (await halted()) return;
      // Việc đã chạy hết: cổng có trượt thì làm lại từ đầu như thường, không lấy câu trả lời bị từ chối.
      await lots.drop();
    } catch (e) {
      if (await halted()) return;
      if (e instanceof RateLimitError) {
        // 429: chờ, giảm song song, không tính lần thử.
        r.attempt--;
        const waitMs = e.retryAfterMs ?? RATE_LIMIT_WAIT_MS;
        emit({ kind: 'ratelimit', taskId: t.id, waitMs });
        if (limit > 1) {
          emit({ kind: 'concurrency', from: limit, to: limit - 1 });
          limit--;
        }
        await Promise.all(writes);
        await sleepOrPause(waitMs);
        r.status = 'pending';
        return;
      }
      if (e instanceof AiUnavailableError) {
        // Làm lại không khỏi: dừng ngay, không tính lần thử, giữ lời nhắn cho người dùng.
        r.attempt--;
        await Promise.all(writes);
        aiDetail ??= e.message;
        aiResumeAt ??= e.resumeAt;
        stop ??= 'ai';
        r.status = 'pending';
        return;
      }
      if (e instanceof EnvBlockedError || e instanceof NeedsFixError) {
        // Máy chưa sẵn sàng / Agent chưa xong sau các vòng sửa: không tính lần thử, không leo nấc; dừng báo người dùng.
        r.attempt--;
        await Promise.all(writes);
        // Người dùng sẽ sửa hoặc đổi model rồi Chạy tiếp: không để kho lô trả lại đúng câu trả lời cũ (L-74).
        if (e instanceof NeedsFixError) await lots.drop();
        envDetail ??= e.message;
        stop ??= e instanceof NeedsFixError ? 'fix' : 'env';
        // Cổng cùng tên của bước trước (khung tĩnh) đã "đạt": ghi rõ cổng chạy thật chưa đạt để M3 không hiện "G3 đạt".
        if (e instanceof NeedsFixError && t.gateId) emit({ kind: 'gate', taskId: t.id, gateId: t.gateId, passed: false, problems: [e.message] });
        r.status = 'pending';
        return;
      }
      if (e instanceof AwaitUserError) {
        // Chờ người dùng, không tính lần thử. Phân tích/thiết kế: chỉ việc này (và việc phụ thuộc) đứng chờ, báo ngay.
        // Dựng khung, build dùng chung thư mục code (G3, Build sửa file): dừng nhận việc mới như cũ.
        r.attempt--;
        await Promise.all(writes);
        awaiting ??= e;
        r.status = 'pending';
        if (t.step === 'analyze' || t.step === 'design') {
          parked.add(t.id);
          emit({ kind: 'await', taskId: t.id, screen: e.screen, detail: e.message });
        } else stop ??= 'review';
        return;
      }
      // Người dùng bấm Tạm dừng nên lệnh dài bị hủy: không phải Agent làm sai, không tính lần thử, không báo trượt cổng (L-42).
      if (o.control?.signal?.aborted) {
        r.attempt--;
        await Promise.all(writes);
        stop ??= 'user';
        r.status = 'pending';
        return;
      }
      problems = [message(e)];
    }
    await Promise.all(writes);

    // Cổng sau mỗi Agent: schema rồi hàm kiểm riêng.
    if (!problems.length) {
      const parsed = t.output.schema.safeParse(out);
      if (!parsed.success) problems = parsed.error.issues.map((i) => `${i.path.length ? i.path.join('.') : '(gốc)'}: ${i.message}`);
      else {
        out = parsed.data;
        outOk = true;
        problems = t.gate?.(out, inputs) ?? [];
      }
    }
    emit({ kind: 'gate', taskId: t.id, gateId: t.gateId ?? null, passed: !problems.length, problems });

    // Cổng trượt mà việc đã mở phiếu (dữ liệu đúng schema): lỗi nằm ở Agent sở hữu, tự làm lại không đổi gì.
    // Chờ Agent sở hữu sửa xong (việc này chạy lại như việc phía sau); phiếu hết vòng mà được ghi nhận thì đi tiếp.
    if (problems.length && outOk && openedNow.length) {
      routeTickets();
      if (openedNow.some((tk) => tk.status === 'open')) {
        r.problems = [];
        r.same = 0;
        r.attempt = 0;
        r.status = 'pending';
        checkBudget();
        return;
      }
      problems = [];
    }

    if (!problems.length) {
      const hash = sha256(stableJson(out));
      const before = hashes.get(kind);
      // Bước phân tích: giữ bản vừa bị thay để việc phía sau biết đúng phần nào đổi, kể cả khi lần chạy bị ngắt giữa chừng (L-49).
      if (t.step === 'analyze') {
        const old = await store.read(t.output.path, Art).catch(() => null);
        if (old && old.meta.hash !== hash) await store.write(historyPath(kind), { hash: old.meta.hash, data: old.data });
      }
      await store.write(t.output.path, {
        meta: { kind, owner: t.agent, schemaVersion: t.output.schemaVersion ?? 1, inputs: inHashes, hash, runId, producedAt: iso() },
        data: out,
      });
      data.set(kind, out);
      hashes.set(kind, hash);
      r.passes++;
      for (const tk of openFor(kind)) {
        // Chạy lại theo phiếu mà kết quả y hệt: Agent sở hữu không sửa được (vd. lỗi mẫu của AIPSO). Không ghi "Đã sửa",
        // không tốn thêm vòng: xử lý như phiếu hết vòng (Có điểm duyệt thì dừng hỏi, Agent tự quyết thì ghi nhận) (L-06).
        if (tk.round > 0 && before === hash) {
          settleExhausted(tk);
          continue;
        }
        tk.status = 'closed';
        tk.resolution ??= 'fixed';
        tk.closedAt = iso();
        await writeTicket(tk);
        emit({ kind: 'ticket.close', ticketId: tk.id });
      }
      r.problems = [];
      r.same = 0;
      r.attempt = 0;
      emit({ kind: 'task.done', taskId: t.id, durationMs: Math.max(0, clock.now() - t0), hash });
      if (r.stale) {
        r.stale = false;
        r.status = 'pending';
      } else {
        r.status = 'done';
        afterDone(t);
      }
    } else {
      r.same = stableJson(problems) === stableJson(r.problems) ? r.same + 1 : 1;
      r.problems = problems;
      r.status = 'pending';
      if (r.same >= STUCK_LIMIT) {
        await lots.drop();
        envDetail ??= `Việc "${t.id}" trượt cùng một lỗi ${r.same} lần liền: ${problems.join('; ').slice(0, 500)}. Xem nhật ký trong .aipso/runs/${runId}/, sửa đầu vào hoặc đổi model rồi bấm Chạy tiếp.`;
        stop ??= 'fix';
      } else if (budget.maxAttemptsPerTask !== undefined && r.attempt + 1 > budget.maxAttemptsPerTask) stop ??= 'budget';
      else emit({ kind: 'retry', taskId: t.id, attempt: r.attempt + 1, level: levelFor(r.attempt + 1), reason: problems.join('; ') });
      routeTickets();
    }
    checkBudget();
  }

  const running = new Map<string, Promise<void>>();
  const ready = () =>
    order
      .map((id) => byId.get(id)!)
      .filter((t) => st(t.id).status === 'pending' && !parked.has(t.id) && inputsIn(t, prod).every((k) => st(prod.get(k)!.id).status === 'done'));

  for (;;) {
    if (o.control?.paused) stop ??= 'user';
    if (!stop && !fatal) {
      for (const t of ready()) {
        if (running.size >= limit) break;
        st(t.id).status = 'running';
        running.set(
          t.id,
          runOne(t)
            .catch((e: unknown) => {
              fatal = true;
              emit({ kind: 'task.fail', taskId: t.id, reason: message(e) });
            })
            .finally(() => running.delete(t.id)),
        );
      }
    }
    if (!running.size) break;
    await Promise.race(running.values());
  }

  await Promise.all(ticketWrites.values());
  // Hết việc chạy được mà còn việc chờ duyệt: dừng chờ người dùng.
  if (parked.size) stop ??= 'review';
  if (fatal) return end('failed', null);
  // Bấm Tạm dừng (hoặc chạm ngân sách) đúng lúc việc cuối đang chạy rồi việc đó vẫn xong: không còn gì để chạy tiếp,
  // nên lần chạy là xong, không ghi "tạm dừng" (L-13).
  if (stop && tasks.every((t) => st(t.id).status === 'done')) stop = null;
  if (stop) return end('paused', stop);
  if (ticketsBlocked) return end('paused', 'tickets');
  return end('done', null);
}
