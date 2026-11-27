/** Đọc output `claude -p --output-format stream-json` → sự kiện tiến độ build (spec 5.4, spike 24/11). */
export type BuildEvent =
  | { type: 'agent-start'; agent: string }
  | { type: 'agent-done'; agent: string }
  | { type: 'log'; message: string }
  | { type: 'edit'; path: string }
  | { type: 'result'; ok: boolean; costUsd: number | null; numTurns: number; sessionId: string; error?: string };

const MAX_LOG = 300;
const SUBAGENT_TOOLS = new Set(['Agent', 'Task']);
const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

interface ContentBlock { type?: string; text?: string; id?: string; name?: string; input?: Record<string, unknown>; tool_use_id?: string }
interface StreamLine {
  type?: string;
  subtype?: string;
  parent_tool_use_id?: string | null;
  message?: { content?: ContentBlock[] | string };
  is_error?: boolean;
  num_turns?: number;
  total_cost_usd?: number;
  session_id?: string;
  result?: string;
}

const clip = (s: string) => (s.length > MAX_LOG ? `${s.slice(0, MAX_LOG - 1)}…` : s);
const norm = (p: string) => p.replaceAll('\\', '/').replace(/\/+$/, '');

function relPath(file: string, cwd: string): string {
  const f = norm(file);
  const c = norm(cwd);
  if (c && c !== '.' && f.toLowerCase().startsWith(`${c.toLowerCase()}/`)) return f.slice(c.length + 1);
  return f.replace(/^\.\//, '');
}

export function createStreamParser(opts: { cwd: string }): { push(chunk: string): BuildEvent[]; end(): BuildEvent[] } {
  let buf = '';
  const pending = new Map<string, string>(); // tool_use_id → tên subagent

  const handle = (raw: string): BuildEvent[] => {
    const text = raw.trim();
    if (!text) return [];
    let e: StreamLine;
    try { e = JSON.parse(text) as StreamLine; } catch { return []; }
    const out: BuildEvent[] = [];

    if (e.type === 'result') {
      const ok = !e.is_error && (e.subtype === undefined || e.subtype === 'success');
      const ev: BuildEvent = { type: 'result', ok, costUsd: typeof e.total_cost_usd === 'number' ? e.total_cost_usd : null, numTurns: e.num_turns ?? 0, sessionId: e.session_id ?? '' };
      if (!ok) ev.error = clip(e.result ?? e.subtype ?? 'Agent lỗi');
      return [ev];
    }

    const content = Array.isArray(e.message?.content) ? e.message.content : [];
    if (e.type === 'assistant') {
      const top = !e.parent_tool_use_id; // chỉ lời của Agent chính, không lặp lời subagent
      for (const c of content) {
        if (c.type === 'text' && top && c.text?.trim()) out.push({ type: 'log', message: clip(c.text.trim()) });
        if (c.type !== 'tool_use' || !c.name) continue;
        if (SUBAGENT_TOOLS.has(c.name) && c.id) {
          const agent = String(c.input?.subagent_type ?? c.input?.description ?? 'subagent');
          pending.set(c.id, agent);
          out.push({ type: 'agent-start', agent });
        } else if (EDIT_TOOLS.has(c.name)) {
          const file = c.input?.file_path ?? c.input?.notebook_path;
          if (typeof file === 'string') out.push({ type: 'edit', path: relPath(file, opts.cwd) });
        }
      }
    } else if (e.type === 'user') {
      for (const c of content) {
        if (c.type !== 'tool_result' || !c.tool_use_id) continue;
        const agent = pending.get(c.tool_use_id);
        if (agent) { pending.delete(c.tool_use_id); out.push({ type: 'agent-done', agent }); }
      }
    }
    return out;
  };

  return {
    push(chunk) {
      buf += chunk;
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      return lines.flatMap(handle);
    },
    end() {
      const rest = buf;
      buf = '';
      return handle(rest);
    },
  };
}
