import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { callUsd, COST_EXTRA, STORE_PATHS, tokenUsd, type CostExtra, type CostPart, type LlmCallRecord, type ProjectCost } from '@aipco/contracts';
import { readRun, type RunData } from './run-report';

const zero = (): CostPart => ({ calls: 0, tokensIn: 0, tokensOut: 0, cacheRead: 0, usd: 0 });
const plus = (a: CostPart, b: CostPart) => {
  a.calls += b.calls;
  a.tokensIn += b.tokensIn;
  a.tokensOut += b.tokensOut;
  a.cacheRead += b.cacheRead;
  a.usd += b.usd;
};
const ofCall = (c: LlmCallRecord): CostPart => ({ calls: 1, tokensIn: c.tokensIn, tokensOut: c.tokensOut, cacheRead: c.cacheReadTokens ?? 0, usd: callUsd(c) });

/** Prompt chỉ dùng để sửa lại hoặc kiểm lại: một lần chạy không lỗi không gọi tới. Vòng tự nhìn và sửa của UX/UI là việc thường. */
const FIX_PROMPT = /^(?!ux-).*(-fix\b|-verify\b|test-review\b)/;

interface Call { rec: LlmCallRecord; bad: boolean }
/** Một lượt làm của một việc: từ lúc bắt đầu tới lúc xong, trượt cổng hoặc bị ngắt. */
interface Exec { done: boolean; calls: Call[] }

/** Chia lời gọi của một lần chạy vào từng lượt làm, theo mốc thời gian của sự kiện. */
function execsOf(d: RunData): Map<string, Exec[]> {
  const spans = new Map<string, { from: number; to: number; done: boolean }[]>();
  const close = (task: string, at: number, done: boolean) => {
    const s = spans.get(task)?.at(-1);
    if (s && s.to === Infinity) Object.assign(s, { to: at, done });
  };
  for (const e of d.events) {
    const at = Date.parse(e.at);
    if (e.kind === 'task.start') {
      close(e.taskId, at, false);
      spans.set(e.taskId, [...(spans.get(e.taskId) ?? []), { from: at, to: Infinity, done: false }]);
    } else if (e.kind === 'task.done') close(e.taskId, at, true);
    else if (e.kind === 'gate' && !e.passed) close(e.taskId, at, false);
    else if (e.kind === 'task.fail') close(e.taskId, at, false);
  }
  // Bản ghi cũ không đánh dấu lời gọi bị cắt: nhật ký lần chạy có token của đúng lời gọi đó.
  const cut = d.log.filter((l) => l.event === 'call.truncated').map((l) => `${l.taskId}|${l.data?.tokenVao}|${l.data?.tokenRa}`);
  const out = new Map<string, Exec[]>([...spans].map(([k, xs]) => [k, xs.map((x) => ({ done: x.done, calls: [] }))]));
  for (const rec of d.calls) {
    const at = Date.parse(rec.at);
    const list = spans.get(rec.taskId) ?? [];
    let i = list.findLastIndex((s) => s.from <= at);
    if (i < 0) {
      out.set(rec.taskId, [...(out.get(rec.taskId) ?? []), { done: false, calls: [] }]);
      i = out.get(rec.taskId)!.length - 1;
    }
    out.get(rec.taskId)![i]!.calls.push({ rec, bad: !!rec.bad || cut.includes(`${rec.taskId}|${rec.tokensIn}|${rec.tokensOut}`) });
  }
  return out;
}

/**
 * Lời gọi chạy song song trả số hạn mức lệch thứ tự (11% rồi 10% rồi 7%). Chỉ tụt quá mức này mới là hạn mức vừa mở lại
 * (L-51: coi mọi lần tụt là mở lại làm hạn mức tuần 13% thành 290%, tiền gói sai hàng chục lần).
 */
const QUOTA_RESET_DROP = 10;

/** Hạn mức gói tăng bao nhiêu trong lúc chạy: theo mức cao nhất đã thấy của từng đợt, mở lại thì tính từ 0. */
function quotaOf(runs: RunData[]): ProjectCost['quota'] {
  let week = 0;
  let fiveHour = 0;
  let usd = 0;
  let seen = 0;
  for (const d of runs) {
    const peak: { week?: number; fiveHour?: number } = {};
    let started = false;
    const up = (key: 'week' | 'fiveHour', now: number | undefined) => {
      const high = peak[key];
      if (now === undefined) return 0;
      if (high === undefined || now > high) {
        peak[key] = now;
        return high === undefined ? 0 : now - high;
      }
      if (high - now <= QUOTA_RESET_DROP) return 0;
      peak[key] = now;
      return now;
    };
    for (const c of [...d.calls].sort((a, b) => a.at.localeCompare(b.at))) {
      if (started) usd += c.cacheHit ? 0 : callUsd(c);
      if (!c.quota) continue;
      seen++;
      week += up('week', c.quota.week);
      fiveHour += up('fiveHour', c.quota.fiveHour);
      started = true;
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  // Anthropic báo hạn mức tròn tới 1%: dưới 3 điểm thì sai số quá lớn để suy ra sức chứa.
  return seen ? { week: round(week), fiveHour: round(fiveHour), weekUsd: week >= 3 && usd > 0 ? usd / (week / 100) : null } : null;
}

/** Tính chi phí dự án từ dữ liệu các lần chạy (theo thứ tự thời gian). `parts`: token Build của dự án cũ chưa có nhật ký phiên. Hàm thuần. */
/** Việc đã xong mà sau đó làm lại (không tính lượt vá, cache, yêu cầu bổ sung): trả lại lần hai, theo việc (R9). */
export function redoneByTask(runs: RunData[]): { task: string; calls: number; tokensIn: number; tokensOut: number }[] {
  const byTask = new Map<string, Exec[]>();
  for (const d of runs.filter((x) => !x.run?.cr)) for (const [k, xs] of execsOf(d)) byTask.set(k, [...(byTask.get(k) ?? []), ...xs]);
  return [...byTask].flatMap(([task, execs]) => {
    const first = execs.findIndex((e) => e.done);
    const calls = first < 0 ? [] : execs.slice(first + 1).flatMap((e) => e.calls).filter((c) => !c.rec.cacheHit && !FIX_PROMPT.test(c.rec.promptVersion));
    const sum = (f: (c: Call) => number) => calls.reduce((n, c) => n + f(c), 0);
    return calls.length ? [{ task, calls: calls.length, tokensIn: sum((c) => c.rec.tokensIn), tokensOut: sum((c) => c.rec.tokensOut) }] : [];
  });
}

export function costOfRuns(runs: RunData[], parts: { tokensIn: number; tokensOut: number; cacheReadTokens: number }[] = []): ProjectCost {
  const total = zero();
  const clean = zero();
  const extra = Object.fromEntries(COST_EXTRA.map((k) => [k, zero()])) as Record<CostExtra, CostPart>;
  const unfinished: string[] = [];
  const main = runs.filter((d) => !d.run?.cr);
  const byTask = new Map<string, Exec[]>();
  for (const d of main) for (const [k, xs] of execsOf(d)) byTask.set(k, [...(byTask.get(k) ?? []), ...xs]);
  for (const d of runs.filter((x) => x.run?.cr)) for (const c of d.calls) if (!c.cacheHit) plus(extra.change, ofCall(c));

  const useful = (c: Call) => !c.bad && !FIX_PROMPT.test(c.rec.promptVersion);
  for (const [task, execs] of byTask) {
    const paid = execs.flatMap((e) => e.calls).filter((c) => !c.rec.cacheHit);
    if (!paid.length && !execs.some((e) => e.calls.length)) continue;
    // Lượt sạch: lượt xong đầu tiên; lượt xong chỉ gồm vá lỗi thì lấy lượt làm đủ trước nó. Chưa xong lần nào: lượt đi xa nhất.
    const first = execs.findIndex((e) => e.done);
    const upTo = first < 0 ? execs : execs.slice(0, first + 1);
    const full = upTo.filter((e) => e.calls.some(useful));
    const pick = first >= 0 && execs[first]!.calls.some(useful) ? execs[first]! : full.sort((a, b) => b.calls.filter(useful).length - a.calls.filter(useful).length)[0];
    if (first < 0 && paid.length) unfinished.push(task);
    const kept = new Set<Call>();
    for (const c of pick?.calls.filter(useful) ?? []) {
      if (!c.rec.cacheHit) {
        kept.add(c);
        continue;
      }
      // Lấy lại từ cache: tính đúng lời gọi gốc đã trả tiền ở lượt trước.
      const o = c.rec.original;
      const same = paid.filter((x) => !kept.has(x) && useful(x) && !pick!.calls.includes(x) && x.rec.promptVersion === c.rec.promptVersion && x.rec.at <= c.rec.at);
      const src = o ? same.find((x) => x.rec.tokensIn === o.tokensIn && x.rec.tokensOut === o.tokensOut) : same.at(-1);
      if (src) kept.add(src);
      else if (o) plus(clean, { calls: 1, tokensIn: o.tokensIn, tokensOut: o.tokensOut, cacheRead: 0, usd: callUsd({ ...c.rec, ...o, costUsd: o.costUsd }) });
    }
    const after = new Set(first < 0 ? [] : execs.slice(first + 1).flatMap((e) => e.calls));
    for (const c of paid) plus(kept.has(c) ? clean : c.bad ? extra.bad : after.has(c) || FIX_PROMPT.test(c.rec.promptVersion) ? extra.fix : extra.retry, ofCall(c.rec));
  }

  // Phiên Claude Code có công cụ (sửa khung, Build).
  let sessions = 0;
  for (const d of runs) for (const l of d.log) {
    if (l.source !== 'claude-code' || l.event !== 'session' || !l.data) continue;
    const n = (k: string) => Math.max(0, Math.round(Number(l.data![k]) || 0));
    const p: CostPart = { calls: 1, tokensIn: n('tokenVao'), tokensOut: n('tokenRa'), cacheRead: n('tokenCache'), usd: 0 };
    if (!p.tokensIn && !p.tokensOut) continue;
    p.usd = Number(l.data.usd) || (tokenUsd(String(l.data.model), p.tokensIn, p.tokensOut, p.cacheRead) ?? 0);
    const label = String(l.data.nhan ?? '');
    if (!label.startsWith('G3')) sessions++;
    const end = String(l.data.ketThuc ?? '');
    plus(d.run?.cr ? extra.change : /vòng sửa/.test(label) ? extra.fix : ['xong', 'tam-dung', 'het-han-muc'].includes(end) ? clean : extra.retry, p);
  }
  if (!sessions) for (const x of parts) plus(clean, { calls: 1, tokensIn: x.tokensIn, tokensOut: x.tokensOut, cacheRead: x.cacheReadTokens, usd: tokenUsd('claude-sonnet-5-6', x.tokensIn, x.tokensOut, x.cacheReadTokens) ?? 0 });

  for (const p of [clean, ...Object.values(extra)]) plus(total, p);
  return { total, clean, extra, unfinished, estimated: runs.some((d) => d.calls.some((c) => !c.cacheHit && c.costUsd === undefined && c.tokensIn > 0)), quota: quotaOf(runs) };
}

const memo = new Map<string, { key: string; data: RunData }>();

/** Đọc mọi lần chạy của dự án (lần chạy không đổi file thì dùng lại bản đã đọc) và tính chi phí. */
export function projectCost(aipsoDir: string, parts: Parameters<typeof costOfRuns>[1] = []): ProjectCost {
  const root = join(aipsoDir, 'runs');
  const ids = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
  const runs = ids.map((id) => {
    const key = [STORE_PATHS.run(id), STORE_PATHS.events(id), STORE_PATHS.calls(id), STORE_PATHS.log(id)].map((p) => {
      const s = statSync(join(aipsoDir, p), { throwIfNoEntry: false });
      return s ? `${s.size}:${s.mtimeMs}` : '-';
    }).join('|');
    const at = join(root, id);
    const hit = memo.get(at);
    if (hit?.key === key) return hit.data;
    const data = readRun(aipsoDir, id);
    memo.set(at, { key, data });
    return data;
  });
  return costOfRuns(runs, parts);
}
