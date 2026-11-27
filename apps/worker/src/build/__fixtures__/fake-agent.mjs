#!/usr/bin/env node
// Agent GIẢ thay Claude Code khi test (BUILD_AGENT_CMD): không gọi AI, không tốn tiền.
// Tick mọi task trong docs/TASKS.md, in stream-json giống Claude Code thật (spike 24/11) rồi thoát.
//   FAKE_EXIT=<mã>      mã thoát (mặc định 0; ≠ 0 → in lỗi xác thực ra stderr)
//   FAKE_SLEEP_MS=<ms>  ngủ trước khi xong (test hủy / quá giờ)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
const exit = Number(process.env.FAKE_EXIT ?? 0);
const sleep = Number(process.env.FAKE_SLEEP_MS ?? 0);
const cwd = process.cwd();
const session = 'fake-session-0001';

out({ type: 'system', subtype: 'init', session_id: session, cwd, model: 'fake', permissionMode: 'acceptEdits' });
if (exit !== 0) {
  process.stderr.write('Invalid API key · Please run /login\n');
  out({ type: 'result', subtype: 'error_during_execution', is_error: true, num_turns: 1, total_cost_usd: 0, session_id: session, result: 'Invalid API key · Please run /login' });
  process.exit(exit);
}
out({ type: 'assistant', message: { content: [{ type: 'text', text: 'Bắt đầu làm theo PROMPT.md' }] } });
out({ type: 'assistant', message: { content: [
  { type: 'tool_use', id: 'tu_be', name: 'Agent', input: { subagent_type: 'backend-dev', description: 'BE', prompt: 'làm làn backend' } },
  { type: 'tool_use', id: 'tu_fe', name: 'Agent', input: { subagent_type: 'frontend-dev', description: 'FE', prompt: 'làm làn frontend' } },
] } });
writeFileSync(join(cwd, 'backend-done.txt'), 'việc dở của Agent giả\n');
if (sleep) await new Promise((r) => setTimeout(r, sleep));

const tasksPath = join(cwd, 'docs', 'TASKS.md');
writeFileSync(tasksPath, readFileSync(tasksPath, 'utf8').replace(/- \[ \]/g, '- [x]'));
out({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'tu_ed', name: 'Edit', input: { file_path: tasksPath } }] } });
out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu_be', content: 'OK' }] } });
out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'tu_fe', content: 'OK' }] } });
out({ type: 'result', subtype: 'success', is_error: false, num_turns: 7, total_cost_usd: 0.01, session_id: session, result: 'Xong' });
