import { redact, type RunLogEntry } from '@aipco/contracts';
import type { CodeAgent } from './code-agent';
import type { Shell } from './shell';

export type RunLog = (e: Omit<RunLogEntry, 'at'>) => void;

/** Ghi mỗi phiên Claude Code có công cụ một dòng nhật ký (S2-97): model, thời gian, token, công cụ đã gọi, cách kết thúc. */
export function loggedCodeAgent(agent: CodeAgent, log: RunLog, now: () => number = Date.now): CodeAgent {
  return {
    async run(o) {
      const t0 = now();
      const tools = new Map<string, number>();
      const base = { source: 'claude-code' as const, event: 'session' };
      const about = { nhan: o.label ?? '', model: o.model ?? 'mặc định', tiepPhien: !!o.resume, kyTuPrompt: o.prompt.length };
      try {
        const r = await agent.run({
          ...o,
          onProgress: (p) => {
            if (p.tool) tools.set(p.tool, (tools.get(p.tool) ?? 0) + 1);
            o.onProgress?.(p);
          },
        });
        const ms = Math.max(0, now() - t0);
        const end = o.signal?.aborted ? 'tam-dung' : r.unavailable ? 'khong-dung-duoc' : r.limitKind === 'plan' ? 'het-han-muc' : r.limitKind === 'rate' ? 'cho-429' : /Quá thời gian/.test(r.text) ? 'het-gio' : r.code !== 0 ? 'loi' : 'xong';
        const bad = end !== 'xong' && end !== 'tam-dung';
        log({
          ...base,
          level: bad ? (end === 'cho-429' || end === 'het-han-muc' ? 'warn' : 'error') : 'info',
          message: `${o.label ?? 'phiên'}: ${end}${bad ? ` – ${redact(r.unavailable ?? r.text, 400)}` : ''}`,
          durationMs: ms,
          data: {
            ...about, ketThuc: end, maThoat: r.code, phien: r.sessionId, tokenVao: r.tokensIn, tokenRa: r.tokensOut, tokenCache: r.cacheReadTokens, nguCanh: r.contextTokens ?? 0, ...(r.costUsd !== undefined ? { usd: Math.round(r.costUsd * 1e6) / 1e6 } : {}),
            congCu: [...tools].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}×${n}`).join(' '),
          },
        });
        return r;
      } catch (e) {
        log({ ...base, level: 'error', message: `${o.label ?? 'phiên'}: ${redact(e instanceof Error ? e.message : String(e))}`, durationMs: Math.max(0, now() - t0), data: { ...about, ketThuc: 'loi' } });
        throw e;
      }
    },
  };
}

/** Ghi mỗi lệnh hệ thống (npm, docker, git, playwright) một dòng nhật ký; lệnh lỗi kèm các dòng cuối. */
export function loggedShell(shell: Shell, log: RunLog): Shell {
  return {
    ...shell,
    async run(cmd, args, o) {
      const r = await shell.run(cmd, args, o);
      const line = redact([cmd, ...args].join(' '), 200);
      const aborted = !!o.signal?.aborted;
      const bad = r.code !== 0 && !aborted;
      log({
        level: bad ? 'warn' : 'info',
        source: 'shell',
        event: 'command',
        message: bad ? `${line}: ${r.timedOut ? 'hết giờ' : `mã thoát ${r.code}`}\n${redact(r.tail)}` : line,
        durationMs: r.ms,
        data: { lenh: line, maThoat: r.code, hetGio: r.timedOut, ...(aborted ? { tamDung: true } : {}) },
      });
      return r;
    },
  };
}
